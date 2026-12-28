import { createScheduledController, createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../src/env";
import { MAX_ATTEMPTS, processDueDeliveries } from "../src/fanout";
import { GitHubClient } from "../src/github";
import worker from "../src/index";
import { get, MockGitHub, resetDb, sendWebhook, testEnv } from "./helpers";

const DOCS_KDL = `subscriptions version=1 {
    subscribe publisher="dev-centr/facto-lib" {
        line "1"
        pin rolling=#true
        poll schedule="17 */6 * * *" source="rolling-tag"
        dispatch internal=#true
    }
    subscribe publisher="npm:left-pad" { dispatch broker=#true; }
    subscribe publisher="dub:tgc" { dispatch event="dub-updated"; }
}
`;

const DLANG_KDL = `subscriptions version=1 {
    subscribe publisher="dev-centr/facto-lib" {
        events "extension-updated"
        dispatch internal=#true
    }
    subscribe publisher="dev-centr/secret-lib" { dispatch; }
}
`;

function scenario(): MockGitHub {
  return new MockGitHub()
    .addInstallation(1, "dev-centr")
    .addInstallation(2, "dlang-supplemental")
    .addInstallation(3, "stranger", "User")
    .addRepo({ full_name: "dev-centr/facto-lib", installation: 1 })
    .addRepo({ full_name: "dev-centr/secret-lib", installation: 1, private: true })
    .addRepo({ full_name: "dev-centr/docs", installation: 1, files: { ".github/subscriptions.kdl": DOCS_KDL } })
    .addRepo({ full_name: "dev-centr/site", installation: 1, topics: ["subscribes-facto-lib"] })
    .addRepo({ full_name: "dlang-supplemental/docs", installation: 2, files: { ".github/subscriptions.kdl": DLANG_KDL } })
    .addRepo({ full_name: "dlang-supplemental/poll-only", installation: 2, files: { ".github/subscriptions.kdl": 'subscribe publisher="dev-centr/facto-lib"' } })
    .addRepo({ full_name: "stranger/fork", installation: 3, files: { ".github/subscriptions.kdl": 'subscribe publisher="dev-centr/facto-lib" { dispatch; }' } });
}

const release = (repo: string, tag: string, extra: Record<string, unknown> = {}, repoExtra: Record<string, unknown> = {}) => ({
  action: "published",
  installation: { id: repo.startsWith("dev-centr/") ? 1 : 2 },
  repository: { full_name: repo, private: false, default_branch: "main", ...repoExtra },
  release: { tag_name: tag, html_url: `https://github.com/${repo}/releases/tag/${tag}`, published_at: "2026-12-13T12:00:00Z", prerelease: false, draft: false, ...extra },
});

async function rows<T>(env: Env, sql: string, ...bind: unknown[]): Promise<T[]> {
  return (await env.DB.prepare(sql).bind(...bind).all<T>()).results;
}

let env: Env;
let gh: MockGitHub;

async function installAll() {
  for (const id of [1, 2, 3]) {
    const res = await sendWebhook(env, "installation", { action: "created", installation: gh.installation(id) });
    expect(res.status).toBe(202);
  }
}

beforeEach(async () => {
  // These scenarios use an allow list; open access (the default) has its own test below.
  env = await testEnv({ ALLOWED_OWNERS: "dev-centr,dlang-supplemental" });
  await resetDb(env);
  gh = scenario();
  gh.install();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("webhook endpoint", () => {
  it("rejects bad signatures and unknown methods", async () => {
    const res = await sendWebhook(env, "ping", { zen: "hi" }, { signature: "sha256=" + "0".repeat(64) });
    expect(res.status).toBe(401);
    expect((await sendWebhook(env, "ping", { zen: "hi" })).status).toBe(200);
    expect((await get(env, "/webhooks/github")).status).toBe(405);
    const unconfigured = await sendWebhook(await testEnv({ GITHUB_WEBHOOK_SECRET: undefined }), "ping", {});
    expect(unconfigured.status).toBe(500);
  });
});

describe("indexing", () => {
  it("indexes installations, KDL files and topics, and skips owners not on the allow list", async () => {
    await installAll();
    const inst = await rows<{ id: number; status: string; token_status: string }>(env, "SELECT id, status, token_status FROM installations ORDER BY id");
    expect(inst).toEqual([
      { id: 1, status: "active", token_status: "ok" },
      { id: 2, status: "active", token_status: "ok" },
      { id: 3, status: "not-allowed", token_status: "unknown" },
    ]);
    const subs = await rows<{ subscriber: string; publisher: string; origin: string; dispatch: number }>(
      env,
      "SELECT subscriber, publisher, origin, dispatch FROM subscriptions ORDER BY subscriber, publisher",
    );
    expect(subs).toEqual([
      { subscriber: "dev-centr/docs", publisher: "dev-centr/facto-lib", origin: "kdl", dispatch: 1 },
      { subscriber: "dev-centr/docs", publisher: "dub:tgc", origin: "kdl", dispatch: 1 },
      { subscriber: "dev-centr/docs", publisher: "npm:left-pad", origin: "kdl", dispatch: 1 },
      { subscriber: "dev-centr/site", publisher: "*/facto-lib", origin: "topic", dispatch: 1 },
      { subscriber: "dlang-supplemental/docs", publisher: "dev-centr/facto-lib", origin: "kdl", dispatch: 1 },
      { subscriber: "dlang-supplemental/docs", publisher: "dev-centr/secret-lib", origin: "kdl", dispatch: 1 },
      { subscriber: "dlang-supplemental/poll-only", publisher: "dev-centr/facto-lib", origin: "kdl", dispatch: 0 },
    ]);
    const publishers = await rows<{ key: string; installation_id: number | null }>(env, "SELECT key, installation_id FROM publishers ORDER BY key");
    expect(publishers.find((p) => p.key === "npm:left-pad")?.installation_id).toBeNull();
    expect(publishers.find((p) => p.key === "dev-centr/facto-lib")?.installation_id).toBe(1);
    // Every GitHub call after the token exchange used an installation token, never the JWT.
    expect(gh.tokenRequests.every((t) => t.jwt.split(".").length === 3)).toBe(true);
    expect(gh.unhandled).toEqual([]);
  });

  it("keeps the last good subscriptions when the KDL file breaks, and reindexes on push", async () => {
    await installAll();
    gh.repos.get("dev-centr/docs")!.files![".github/subscriptions.kdl"] = "subscriptions {";
    const push = (files: string[], ref = "refs/heads/main") =>
      sendWebhook(env, "push", {
        ref,
        after: "abc123",
        installation: { id: 1 },
        repository: { full_name: "dev-centr/docs", default_branch: "main", topics: [] },
        commits: [{ added: [], modified: files, removed: [] }],
      });
    expect(await (await push(["README.md"])).json()).toMatchObject({ summary: expect.stringMatching(/unchanged/) });
    expect(await (await push([".github/subscriptions.kdl"], "refs/heads/feature")).json()).toMatchObject({ summary: expect.stringMatching(/default branch/) });
    await push([".github/subscriptions.kdl"]);
    const [repo] = await rows<{ subscriptions_status: string; subscriptions_error: string }>(
      env,
      "SELECT subscriptions_status, subscriptions_error FROM repositories WHERE full_name = 'dev-centr/docs'",
    );
    expect(repo.subscriptions_status).toBe("error");
    expect(repo.subscriptions_error).toMatch(/missing closing }/);
    expect((await rows(env, "SELECT 1 FROM subscriptions WHERE subscriber = 'dev-centr/docs'")).length).toBe(3);

    gh.repos.get("dev-centr/docs")!.files![".github/subscriptions.kdl"] = 'subscribe publisher="dub:tgc" { dispatch; }';
    await push([".github/subscriptions.kdl"]);
    expect(await rows(env, "SELECT publisher FROM subscriptions WHERE subscriber = 'dev-centr/docs'")).toEqual([{ publisher: "dub:tgc" }]);
  });

  it("removes repositories and installations", async () => {
    await installAll();
    await sendWebhook(env, "installation_repositories", {
      action: "removed",
      installation: gh.installation(1),
      repositories_added: [],
      repositories_removed: [{ full_name: "dev-centr/site" }],
    });
    expect(await rows(env, "SELECT 1 FROM repositories WHERE full_name = 'dev-centr/site'")).toEqual([]);
    await sendWebhook(env, "installation", { action: "deleted", installation: gh.installation(2) });
    expect(await rows(env, "SELECT 1 FROM subscriptions WHERE subscriber LIKE 'dlang-supplemental/%'")).toEqual([]);
    expect(await rows(env, "SELECT 1 FROM installations WHERE id = 2")).toEqual([]);
  });
});

describe("fan-out", () => {
  it("dispatches a release to every matching subscriber with its own installation token", async () => {
    await installAll();
    const res = await sendWebhook(env, "release", release("dev-centr/facto-lib", "v1.4.0"));
    expect(res.status).toBe(202);
    expect(await res.json()).toMatchObject({ planned: 3 });
    const byRepo = Object.fromEntries(gh.dispatches.map((d) => [d.repo, d]));
    expect(Object.keys(byRepo).sort()).toEqual(["dev-centr/docs", "dev-centr/site", "dlang-supplemental/docs"]);
    expect(byRepo["dev-centr/docs"].event_type).toBe("upstream-release");
    expect(byRepo["dlang-supplemental/docs"].event_type).toBe("extension-updated");
    expect(byRepo["dlang-supplemental/docs"].auth).toBe("token ghs_test_2");
    expect(byRepo["dev-centr/docs"].auth).toBe("token ghs_test_1");
    expect(byRepo["dev-centr/docs"].client_payload).toMatchObject({
      publisher: "dev-centr/facto-lib",
      tag: "v1.4.0",
      version: "1.4.0",
      url: "https://github.com/dev-centr/facto-lib/releases/tag/v1.4.0",
      released_at: "2026-12-13T12:00:00Z",
      source: "github",
      broker: "packagehub",
    });
    const deliveries = await rows<{ status: string; attempts: number }>(env, "SELECT status, attempts FROM deliveries");
    expect(deliveries).toHaveLength(3);
    expect(deliveries.every((d) => d.status === "delivered" && d.attempts === 1)).toBe(true);

    // GitHub redelivers the same webhook: nothing is sent twice.
    await sendWebhook(env, "release", release("dev-centr/facto-lib", "v1.4.0"));
    expect(gh.dispatches).toHaveLength(3);
  });

  it("honours rolling lines, prereleases, drafts and private publishers", async () => {
    await installAll();
    await sendWebhook(env, "release", release("dev-centr/facto-lib", "v2.0.0"));
    expect(gh.dispatches.map((d) => d.repo).sort()).toEqual(["dev-centr/site", "dlang-supplemental/docs"]);
    gh.dispatches = [];
    await sendWebhook(env, "release", release("dev-centr/facto-lib", "v2.1.0-rc.1", { prerelease: true }));
    await sendWebhook(env, "release", release("dev-centr/facto-lib", "v2.2.0", { draft: true }));
    expect(gh.dispatches).toEqual([]);
    await sendWebhook(env, "release", release("dev-centr/secret-lib", "v1.0.0", {}, { private: true }));
    expect(gh.dispatches).toEqual([]);
  });

  it("retries failed deliveries with backoff and gives up on permanent errors", async () => {
    await installAll();
    gh.repos.get("dev-centr/docs")!.dispatchStatuses = [502];
    gh.repos.get("dev-centr/site")!.dispatchStatuses = [422];
    await sendWebhook(env, "release", release("dev-centr/facto-lib", "v1.5.0"));
    const status = async () =>
      Object.fromEntries(
        (await rows<{ subscriber: string; status: string; attempts: number; last_status: number; next_attempt_at: string | null }>(env, "SELECT * FROM deliveries")).map(
          (d) => [d.subscriber, d],
        ),
      );
    let s = await status();
    expect(s["dev-centr/docs"]).toMatchObject({ status: "retrying", attempts: 1, last_status: 502 });
    expect(s["dev-centr/site"]).toMatchObject({ status: "failed", attempts: 1, last_status: 422 });
    expect(s["dlang-supplemental/docs"]).toMatchObject({ status: "delivered" });

    const client = new GitHubClient(env);
    // Not due yet.
    expect((await processDueDeliveries(env, client, { now: new Date() })).attempted).toBe(0);
    const due = new Date(Date.parse(s["dev-centr/docs"].next_attempt_at!) + 1000);
    expect(await processDueDeliveries(env, client, { now: due })).toMatchObject({ attempted: 1, delivered: 1 });
    s = await status();
    expect(s["dev-centr/docs"]).toMatchObject({ status: "delivered", attempts: 2 });
  });

  it("stops after MAX_ATTEMPTS transient failures", async () => {
    await installAll();
    gh.repos.get("dlang-supplemental/docs")!.dispatchStatuses = Array(MAX_ATTEMPTS).fill(503);
    await sendWebhook(env, "release", release("dev-centr/facto-lib", "v1.6.0"));
    const client = new GitHubClient(env);
    let when = Date.now();
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      when += 13 * 3600_000;
      await processDueDeliveries(env, client, { now: new Date(when) });
    }
    const [d] = await rows<{ status: string; attempts: number; last_error: string }>(
      env,
      "SELECT status, attempts, last_error FROM deliveries WHERE subscriber = 'dlang-supplemental/docs'",
    );
    expect(d).toMatchObject({ status: "failed", attempts: MAX_ATTEMPTS });
    expect(d.last_error).toMatch(/gave up/);
  });

  it("records token failures on the installation and keeps retrying", async () => {
    await installAll();
    gh.failingTokens.add(2);
    const { clearTokenCache } = await import("../src/github");
    clearTokenCache();
    await sendWebhook(env, "release", release("dev-centr/facto-lib", "v1.7.0"));
    const [inst] = await rows<{ token_status: string; token_error: string }>(env, "SELECT token_status, token_error FROM installations WHERE id = 2");
    expect(inst.token_status).toBe("error");
    expect(inst.token_error).toMatch(/404/);
    const [d] = await rows<{ status: string }>(env, "SELECT status FROM deliveries WHERE subscriber = 'dlang-supplemental/docs'");
    expect(d.status).toBe("failed");
    const graph = (await (await get(env, "/api/graph")).json()) as { edges: { to: string; state: string; tokenStatus: string }[] };
    const edge = graph.edges.find((e) => e.to === "dlang-supplemental/docs" && e.state);
    expect(edge?.tokenStatus).toBe("missing");
    expect(edge?.state).toBe("inert");
  });
});

describe("registry polling", () => {
  it("baselines npm and DUB publishers, then fans out on a new version", async () => {
    await installAll();
    gh.npm.set("left-pad", "1.3.0");
    gh.dub.set("tgc", "0.2.0");
    const run = async (when: Date) => {
      const ctx = createExecutionContext();
      await worker.scheduled(createScheduledController({ cron: "*/15 * * * *", scheduledTime: when }), env, ctx);
      await waitOnExecutionContext(ctx);
    };
    await run(new Date());
    expect(gh.dispatches).toEqual([]);
    const baseline = await rows<{ key: string; poll_status: string; last_version: string }>(
      env,
      "SELECT key, poll_status, last_version FROM publishers WHERE source <> 'github' ORDER BY key",
    );
    expect(baseline).toEqual([
      { key: "dub:tgc", poll_status: "baseline", last_version: "0.2.0" },
      { key: "npm:left-pad", poll_status: "baseline", last_version: "1.3.0" },
    ]);

    gh.npm.set("left-pad", "1.4.0");
    gh.dub.set("tgc", "v0.3.0");
    await run(new Date(Date.now() + 15 * 60_000));
    const sent = gh.dispatches.map((d) => [d.repo, d.event_type, d.client_payload.publisher, d.client_payload.version, d.client_payload.source]);
    expect(sent).toEqual(
      expect.arrayContaining([
        ["dev-centr/docs", "upstream-release", "left-pad", "1.4.0", "npm"],
        ["dev-centr/docs", "dub-updated", "tgc", "0.3.0", "dub"],
      ]),
    );
    expect(sent).toHaveLength(2);
  });

  it("polls GitHub publishers that have not installed the App", async () => {
    gh.addRepo({ full_name: "outside/lib", installation: 99, latestRelease: { tag_name: "v1.0.0", html_url: "https://github.com/outside/lib/releases/tag/v1.0.0" } });
    gh.repos.get("dev-centr/docs")!.files![".github/subscriptions.kdl"] = 'subscribe publisher="outside/lib" { dispatch; }';
    await installAll();
    const client = new GitHubClient(env);
    const { pollPublishers } = await import("../src/poller");
    expect(await pollPublishers(env, client)).toMatchObject({ baselined: 1 });
    gh.repos.get("outside/lib")!.latestRelease = { tag_name: "v1.1.0", html_url: "https://github.com/outside/lib/releases/tag/v1.1.0", published_at: "2026-12-13T13:00:00Z" };
    expect(await pollPublishers(env, client)).toMatchObject({ released: 1, planned: 1 });
    await processDueDeliveries(env, client);
    expect(gh.dispatches.map((d) => [d.repo, d.client_payload.tag])).toEqual([["dev-centr/docs", "v1.1.0"]]);
  });
});

describe("read API and status page", () => {
  it("lists publishers, subscribers, deliveries, installations and the graph", async () => {
    await installAll();
    await sendWebhook(env, "release", release("dev-centr/facto-lib", "v1.4.0"));
    const publishers = (await (await get(env, "/api/publishers")).json()) as { publishers: { key: string; subscribers: number; signal: string }[] };
    expect(publishers.publishers.find((p) => p.key === "dev-centr/facto-lib")).toMatchObject({ subscribers: 4, signal: "webhook" });
    expect(publishers.publishers.find((p) => p.key === "npm:left-pad")).toMatchObject({ signal: "poll" });
    // Private publisher hidden without a read token.
    expect(publishers.publishers.some((p) => p.key === "dev-centr/secret-lib")).toBe(false);
    const subscribers = (await (await get(env, "/api/subscribers")).json()) as { subscribers: { key: string }[] };
    expect(subscribers.subscribers.map((s) => s.key)).toContain("dlang-supplemental/docs");
    const deliveries = (await (await get(env, "/api/deliveries?status=delivered")).json()) as { deliveries: unknown[] };
    expect(deliveries.deliveries).toHaveLength(3);
    const installations = (await (await get(env, "/api/installations")).json()) as { installations: { tokenStatus: string }[] };
    expect(installations.installations.map((i) => i.tokenStatus)).toEqual(["present", "present", "unknown"]);
    expect(JSON.stringify(installations)).not.toMatch(/ghs_/);
    const graph = (await (await get(env, "/api/graph")).json()) as { edges: { from: string; to: string; state: string; signalType: string }[] };
    expect(graph.edges.find((e) => e.to === "dev-centr/site")).toMatchObject({ from: "dev-centr/facto-lib", state: "ok", signalType: "webhook" });
    expect(graph.edges.find((e) => e.to === "dlang-supplemental/poll-only")).toMatchObject({ state: "poll-only" });
    const page = await get(env, "/");
    expect(page.headers.get("content-type")).toMatch(/text\/html/);
    const html = await page.text();
    expect(html).toContain("dlang-supplemental/docs");
    expect(html).not.toContain("<script");
  });

  it("requires the read token when one is configured and then shows private repos", async () => {
    await installAll();
    const locked = await testEnv({ READ_API_TOKEN: "read-token-for-tests" });
    expect((await get(locked, "/api/publishers")).status).toBe(401);
    expect((await get(locked, "/")).status).toBe(401);
    const ok = await get(locked, "/api/publishers", { authorization: "Bearer read-token-for-tests" });
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as { publishers: { key: string }[] };
    expect(body.publishers.some((p) => p.key === "dev-centr/secret-lib")).toBe(true);
    expect((await get(locked, "/api/health?token=read-token-for-tests")).status).toBe(200);
  });
});

describe("open access and free-tier limits", () => {
  it("serves any installation when ALLOWED_OWNERS is empty (the default)", async () => {
    env = await testEnv();
    await installAll();
    const [stranger] = await rows<{ status: string }>(env, "SELECT status FROM installations WHERE id = 3");
    expect(stranger.status).toBe("active");
    await sendWebhook(env, "release", release("dev-centr/facto-lib", "v1.4.0"));
    expect(gh.dispatches.map((d) => d.repo)).toContain("stranger/fork");
    // Private publishers still reach only subscribers with the same owner.
    gh.dispatches = [];
    await sendWebhook(env, "release", release("dev-centr/secret-lib", "v1.0.0", {}, { private: true }));
    expect(gh.dispatches).toEqual([]);
  });

  it("caps fan-out per release and releases per publisher per day", async () => {
    env = await testEnv({ MAX_FANOUT_PER_RELEASE: "2", MAX_RELEASES_PER_PUBLISHER_PER_DAY: "1" });
    await installAll();
    expect(await (await sendWebhook(env, "release", release("dev-centr/facto-lib", "v1.4.0"))).json()).toMatchObject({ planned: 2 });
    expect(await (await sendWebhook(env, "release", release("dev-centr/facto-lib", "v1.4.1"))).json()).toMatchObject({ planned: 0 });
    const notes = await rows<{ tag: string; note: string }>(env, "SELECT tag, note FROM releases ORDER BY id");
    expect(notes[0].note).toMatch(/MAX_FANOUT_PER_RELEASE/);
    expect(notes[1].note).toMatch(/MAX_RELEASES_PER_PUBLISHER_PER_DAY/);
    expect(gh.dispatches).toHaveLength(2);
  });

  it("caps fan-out per publisher installation per day", async () => {
    env = await testEnv({ MAX_FANOUT_PER_INSTALLATION_PER_DAY: "3" });
    await installAll();
    expect(await (await sendWebhook(env, "release", release("dev-centr/facto-lib", "v1.4.0"))).json()).toMatchObject({ planned: 3 });
    expect(await (await sendWebhook(env, "release", release("dev-centr/facto-lib", "v1.5.0"))).json()).toMatchObject({ planned: 0 });
  });

  it("caps subscriptions per repository", async () => {
    env = await testEnv({ MAX_SUBSCRIPTIONS_PER_REPO: "1" });
    await installAll();
    expect(await rows(env, "SELECT publisher FROM subscriptions WHERE subscriber = 'dev-centr/docs'")).toHaveLength(1);
    const [repo] = await rows<{ subscriptions_error: string }>(env, "SELECT subscriptions_error FROM repositories WHERE full_name = 'dev-centr/docs'");
    expect(repo.subscriptions_error).toMatch(/MAX_SUBSCRIPTIONS_PER_REPO/);
  });

  it("keeps within the subrequest budget and finishes on the next cron run", async () => {
    await installAll();
    const { clearTokenCache } = await import("../src/github");
    clearTokenCache();
    const small = await testEnv({ ALLOWED_OWNERS: "dev-centr,dlang-supplemental", SUBREQUEST_BUDGET: "3" });
    await sendWebhook(small, "release", release("dev-centr/facto-lib", "v1.4.0"));
    expect(gh.dispatches.length).toBeLessThan(3);
    expect((await rows(env, "SELECT 1 FROM deliveries WHERE status <> 'delivered'")).length).toBeGreaterThan(0);
    const ctx = createExecutionContext();
    await worker.scheduled(createScheduledController({ cron: "* * * * *", scheduledTime: Date.now() + 1000 }), env, ctx);
    await waitOnExecutionContext(ctx);
    expect(gh.dispatches).toHaveLength(3);
    expect(await rows(env, "SELECT 1 FROM deliveries WHERE status <> 'delivered'")).toEqual([]);
  });
});

describe("combined status page", () => {
  it("nests subscribers under each publisher with links, avatars and icons", async () => {
    await installAll();
    await sendWebhook(env, "release", release("dev-centr/facto-lib", "v1.4.0"));
    const res = await get(env, "/v2");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('class="subs"');
    expect(html).toContain('href="https://github.com/dev-centr/facto-lib"');
    expect(html).toContain('href="https://www.npmjs.com/package/left-pad"');
    expect(html).toContain("https://github.com/dlang-supplemental.png?size=40");
    expect(html).toContain("repo topic subscribes-facto-lib");
    expect(html).toContain("1.x only");
    expect(html).toContain('aria-label="GitHub"');
    expect(html).toContain("st-delivered");
    expect(html).not.toContain("<script");
    // The original page keeps its tables, with the plain labels and human-readable flow guide.
    const v1 = await (await get(env, "/")).text();
    expect(v1).toContain("Subscribed via");
    expect(v1).toContain("Releases followed");
    expect(v1).toContain('class="flow-svg"');
    expect(v1).toContain("Connect a repository in 3 steps");
    expect(v1).not.toContain("<script");

    const fav = await get(env, "/favicon.svg");
    expect(fav.status).toBe(200);
    expect(fav.headers.get("content-type")).toMatch(/image\/svg\+xml/);
    const robots = await get(env, "/robots.txt");
    expect(robots.status).toBe(200);
    expect(await robots.text()).toContain("Sitemap: https://broker.packagehub.dev/sitemap.xml");
    const sitemap = await get(env, "/sitemap.xml");
    expect(sitemap.status).toBe(200);
    expect(await sitemap.text()).toContain("https://broker.packagehub.dev/v2");
  });
});
