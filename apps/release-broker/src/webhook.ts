import { getInstallation, logWebhook, removeRepositories, upsertInstallation, upsertPublisher } from "./db";
import { verifyWebhookSignature } from "./crypto";
import type { Env } from "./env";
import { planDeliveries, processDueDeliveries, recordRelease, ReleaseInput } from "./fanout";
import { GhRepo, GitHubClient } from "./github";
import { indexInstallation, indexPending, indexRepository, NEEDS_META, removeInstallation, saveRepository, SUBSCRIPTIONS_PATH } from "./indexer";
import { limit } from "./limits";
import { errorText, json, versionFromTag } from "./util";

interface Result {
  status: number;
  summary: string;
  [k: string]: unknown;
}

type Payload = Record<string, any>;

export async function handleGitHubWebhook(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (!env.GITHUB_WEBHOOK_SECRET) return json({ error: "webhook secret is not configured" }, 500);
  const body = await req.text();
  if (!(await verifyWebhookSignature(env.GITHUB_WEBHOOK_SECRET, body, req.headers.get("x-hub-signature-256")))) {
    return json({ error: "invalid signature" }, 401);
  }
  const event = req.headers.get("x-github-event") ?? "";
  let payload: Payload;
  try {
    payload = JSON.parse(body) as Payload;
  } catch {
    return json({ error: "body is not JSON" }, 400);
  }
  const gh = new GitHubClient(env);
  const background = (label: string, p: Promise<unknown>) =>
    ctx.waitUntil(p.catch((e) => console.error(`${label} failed: ${errorText(e)}`)));
  let result: Result;
  try {
    result = await route(event, payload, env, gh, background);
  } catch (e) {
    result = { status: 500, summary: `error: ${errorText(e)}` };
  }
  await logWebhook(env, req.headers.get("x-github-delivery"), event, payload.action ?? null, payload.repository?.full_name ?? null, result.summary);
  return json(result, result.status);
}

async function route(
  event: string,
  p: Payload,
  env: Env,
  gh: GitHubClient,
  background: (label: string, p: Promise<unknown>) => void,
): Promise<Result> {
  const installationId: number | undefined = p.installation?.id;
  switch (event) {
    case "ping":
      return { status: 200, summary: "pong" };

    case "installation": {
      const inst = p.installation;
      if (p.action === "deleted") {
        await removeInstallation(env, inst.id);
        return { status: 200, summary: `installation ${inst.id} removed` };
      }
      if (p.action === "suspend") {
        await upsertInstallation(env, inst, "suspended");
        return { status: 200, summary: `installation ${inst.id} suspended` };
      }
      const status = await upsertInstallation(env, inst, "active");
      if (status !== "active") return { status: 202, summary: `installation ${inst.id} (${inst.account.login}) is not on ALLOWED_OWNERS` };
      background("index installation", indexInstallation(env, gh, inst));
      return { status: 202, summary: `indexing installation ${inst.id} (${inst.account.login})` };
    }

    case "installation_repositories": {
      const inst = p.installation;
      const status = await upsertInstallation(env, inst);
      const removed: GhRepo[] = p.repositories_removed ?? [];
      if (removed.length) await removeRepositories(env, removed.map((r) => r.full_name));
      const added: GhRepo[] = p.repositories_added ?? [];
      if (status === "active" && added.length) {
        const cap = limit(env, "MAX_REPOS_PER_INSTALLATION");
        const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM repositories WHERE installation_id = ?1").bind(inst.id).first<{ n: number }>();
        for (const r of added.slice(0, Math.max(0, cap - (count?.n ?? 0)))) await saveRepository(env, inst.id, r, NEEDS_META);
        background("index added repositories", indexPending(env, gh, { installationId: inst.id }));
      }
      return { status: 202, summary: `${added.length} added, ${removed.length} removed` };
    }

    case "push": {
      const repo: GhRepo = p.repository;
      if (!installationId || !(await activeInstallation(env, installationId))) return { status: 202, summary: "ignored: installation not active" };
      const branch = repo.default_branch;
      if (p.ref !== `refs/heads/${branch}`) return { status: 202, summary: "ignored: not the default branch" };
      const touched = (p.commits ?? []).some((c: Payload) =>
        [...(c.added ?? []), ...(c.modified ?? []), ...(c.removed ?? [])].includes(SUBSCRIPTIONS_PATH),
      );
      if (!touched) return { status: 202, summary: `ignored: ${SUBSCRIPTIONS_PATH} unchanged` };
      background("reindex on push", indexRepository(env, gh, installationId, repo, p.after));
      return { status: 202, summary: `reindexing ${repo.full_name}` };
    }

    case "repository": {
      const repo: GhRepo = p.repository;
      if (p.action === "deleted" || p.action === "transferred") {
        await removeRepositories(env, [repo.full_name]);
        return { status: 200, summary: `${repo.full_name} removed` };
      }
      if (p.action === "renamed" && p.changes?.repository?.name?.from) {
        const owner = repo.full_name.split("/")[0];
        await removeRepositories(env, [`${owner}/${p.changes.repository.name.from}`]);
      }
      if (!installationId || !(await activeInstallation(env, installationId))) return { status: 202, summary: "ignored: installation not active" };
      await saveRepository(env, installationId, repo, NEEDS_META);
      background("reindex repository", indexPending(env, gh, { fullName: repo.full_name }));
      return { status: 202, summary: `reindexing ${repo.full_name}` };
    }

    case "release": {
      if (p.action !== "published") return { status: 202, summary: `ignored: release ${p.action}` };
      const rel = p.release;
      const repo: GhRepo = p.repository;
      if (rel.draft) return { status: 202, summary: "ignored: draft" };
      if (!installationId || !(await activeInstallation(env, installationId))) return { status: 202, summary: "ignored: installation not active" };
      const key = repo.full_name.toLowerCase();
      await upsertPublisher(env, { key, source: "github", name: repo.full_name, installationId, private: !!repo.private });
      const input: ReleaseInput = {
        publisher: key,
        source: "github",
        tag: rel.tag_name,
        version: versionFromTag(rel.tag_name),
        url: rel.html_url ?? null,
        releasedAt: rel.published_at ?? rel.created_at ?? null,
        prerelease: !!rel.prerelease,
        private: !!repo.private,
      };
      const { releaseId, isNew } = await recordRelease(env, input);
      const planned = await planDeliveries(env, releaseId, input);
      if (planned) background("deliver release", processDueDeliveries(env, gh, { releaseId }));
      return { status: 202, summary: `${repo.full_name} ${rel.tag_name}: ${planned} subscriber(s)${isNew ? "" : " (release already recorded)"}`, releaseId, planned };
    }

    default:
      return { status: 202, summary: `ignored event ${event}` };
  }
}

async function activeInstallation(env: Env, id: number): Promise<boolean> {
  const inst = await getInstallation(env, id);
  return inst?.status === "active";
}

