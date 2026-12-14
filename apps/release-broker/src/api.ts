import type { DeliveryRow, InstallationRow, PublisherRow, RepositoryRow, SubscriptionRow } from "./db";
import type { Env } from "./env";
import { chooseEventType } from "./subscriptions";
import { json, ownerOf, parseOwners } from "./util";

export const VERSION = "0.2.0";

/** Whether a subscription points at a publisher. Topic subscriptions ("*\/repo") match same-owner publishers, or both owners on ALLOWED_OWNERS. */
export function subscriptionMatches(sub: Pick<SubscriptionRow, "publisher" | "subscriber">, pub: Pick<PublisherRow, "key" | "source">, env: Env): boolean {
  if (sub.publisher === pub.key) return true;
  if (!sub.publisher.startsWith("*/") || pub.source !== "github" || pub.key.split("/")[1] !== sub.publisher.slice(2)) return false;
  const allowed = parseOwners(env.ALLOWED_OWNERS);
  const a = ownerOf(sub.subscriber);
  const b = ownerOf(pub.key);
  return a === b || (allowed.has(a) && allowed.has(b));
}

/** Read access: with READ_API_TOKEN set, a matching bearer token (or ?token=) sees everything; otherwise only public repos. */
export function readAccess(req: Request, env: Env): { ok: boolean; includePrivate: boolean } {
  if (!env.READ_API_TOKEN) return { ok: true, includePrivate: false };
  const url = new URL(req.url);
  const auth = req.headers.get("authorization");
  const given = auth?.startsWith("Bearer ") ? auth.slice(7) : url.searchParams.get("token");
  const ok = given !== null && timingSafeEqual(given, env.READ_API_TOKEN);
  return { ok, includePrivate: ok };
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export type TokenStatus = "present" | "missing" | "unknown";
const tokenStatusOf = (s: string | null | undefined): TokenStatus => (s === "ok" ? "present" : s === "error" ? "missing" : "unknown");

export interface Snapshot {
  installations: InstallationRow[];
  repositories: RepositoryRow[];
  publishers: PublisherRow[];
  subscriptions: SubscriptionRow[];
  deliveries: (DeliveryRow & { publisher: string; tag: string; version: string | null })[];
}

/** Everything the API and status page show, with private repos filtered out unless allowed. */
export async function loadSnapshot(env: Env, includePrivate: boolean, deliveryLimit = 200): Promise<Snapshot> {
  const [inst, repos, prods, subs, dels] = await env.DB.batch([
    env.DB.prepare("SELECT id, account_login, account_type, status, token_status, token_checked_at, token_expires_at, token_error FROM installations ORDER BY account_login"),
    env.DB.prepare("SELECT * FROM repositories ORDER BY full_name"),
    env.DB.prepare("SELECT * FROM publishers ORDER BY key"),
    env.DB.prepare("SELECT * FROM subscriptions ORDER BY publisher, subscriber"),
    env.DB.prepare(
      `SELECT d.*, rl.publisher, rl.tag, rl.version FROM deliveries d JOIN releases rl ON rl.id = d.release_id ORDER BY d.id DESC LIMIT ?1`,
    ).bind(deliveryLimit),
  ]);
  const repositories = repos.results as unknown as RepositoryRow[];
  const publishers = prods.results as unknown as PublisherRow[];
  const privateRepos = new Set(repositories.filter((r) => r.private).map((r) => r.full_name));
  for (const p of publishers) if (p.private) privateRepos.add(p.key);
  const visible = (name: string) => includePrivate || !privateRepos.has(name);
  return {
    installations: inst.results as unknown as InstallationRow[],
    repositories: repositories.filter((r) => visible(r.full_name)),
    publishers: publishers.filter((p) => visible(p.key)),
    subscriptions: (subs.results as unknown as SubscriptionRow[]).filter((s) => visible(s.subscriber) && visible(s.publisher)),
    deliveries: (dels.results as unknown as Snapshot["deliveries"]).filter((d) => visible(d.subscriber) && visible(d.publisher)),
  };
}

/** Graph for Vibrato's dependency-status graph: publishers and subscribers as nodes, one update-signal edge per subscription. */
export function buildGraph(s: Snapshot, env: Env) {
  const tokenByInstallation = new Map(s.installations.map((i) => [i.id, i.token_status]));
  const repoByName = new Map(s.repositories.map((r) => [r.full_name, r]));
  const lastDelivery = new Map<string, Snapshot["deliveries"][number]>();
  for (const d of s.deliveries) {
    const k = `${d.publisher}->${d.subscriber}`;
    if (!lastDelivery.has(k)) lastDelivery.set(k, d);
  }
  const nodes = new Map<string, { id: string; kind: "repo" | "package"; source: string; name: string; installed: boolean }>();
  for (const p of s.publishers) nodes.set(p.key, { id: p.key, kind: p.source === "github" ? "repo" : "package", source: p.source, name: p.name, installed: p.installation_id !== null });
  for (const r of s.repositories) if (!nodes.has(r.full_name)) nodes.set(r.full_name, { id: r.full_name, kind: "repo", source: "github", name: r.display_name, installed: true });

  const edges = s.subscriptions.flatMap((sub) => {
    // Topic subscriptions (*\/repo) resolve to known publishers with that repo name.
    const targets = sub.publisher.startsWith("*/")
      ? s.publishers.filter((p) => subscriptionMatches(sub, p, env)).map((p) => p.key)
      : [sub.publisher];
    return targets.map((from) => {
      const repo = repoByName.get(sub.subscriber);
      const tokenStatus = tokenStatusOf(repo ? tokenByInstallation.get(repo.installation_id) : undefined);
      const last = lastDelivery.get(`${from}->${sub.subscriber}`);
      const publisher = s.publishers.find((p) => p.key === from);
      const state = !sub.dispatch
        ? "poll-only"
        : tokenStatus === "missing"
          ? "inert"
          : last?.status === "failed"
            ? "broken"
            : last?.status === "delivered"
              ? "ok"
              : "unverified";
      return {
        id: `broker:${from}->${sub.subscriber}`,
        kind: "update-signal",
        signalType: "webhook",
        relay: `${env.BROKER_NAME || "packagehub"}-release-broker`,
        from,
        to: sub.subscriber,
        eventType: sub.dispatch ? chooseEventType({ eventType: sub.event_type, events: JSON.parse(sub.events) as string[] }, env.DEFAULT_EVENT_TYPE || "upstream-release") : null,
        trigger: publisher?.source === "github" && publisher.installation_id !== null ? "release webhook" : "broker poll",
        tokenStatus: sub.dispatch ? tokenStatus : "n/a",
        state,
        subscription: { origin: sub.origin, line: sub.line, events: JSON.parse(sub.events) as string[], dispatch: !!sub.dispatch, pollSchedule: sub.poll_schedule },
        lastDelivery: last ? { id: last.id, status: last.status, tag: last.tag, at: last.delivered_at ?? last.updated_at, error: last.last_error } : null,
      };
    });
  });
  return { nodes: [...nodes.values()], edges };
}

export async function handleApi(req: Request, env: Env, path: string): Promise<Response> {
  const access = readAccess(req, env);
  if (!access.ok) return json({ error: "unauthorized" }, 401, { "www-authenticate": "Bearer" });
  const url = new URL(req.url);
  const q = (k: string) => url.searchParams.get(k)?.toLowerCase() ?? null;
  if (path === "/api/health") return json({ ok: true, name: `${env.BROKER_NAME || "packagehub"}-release-broker`, version: VERSION });

  const s = await loadSnapshot(env, access.includePrivate, Math.min(Number(url.searchParams.get("limit") ?? 200) || 200, 1000));
  switch (path) {
    case "/api/publishers": {
      const counts = new Map<string, number>();
      for (const sub of s.subscriptions) counts.set(sub.publisher, (counts.get(sub.publisher) ?? 0) + 1);
      return json({
        publishers: s.publishers.map((p) => ({
          key: p.key,
          source: p.source,
          name: p.name,
          signal: p.source === "github" && p.installation_id !== null ? "webhook" : "poll",
          lastTag: p.last_tag,
          lastVersion: p.last_version,
          lastReleaseAt: p.last_release_at,
          lastPolledAt: p.last_polled_at,
          pollStatus: p.poll_status,
          pollError: p.poll_error,
          subscribers: (counts.get(p.key) ?? 0) + (p.source === "github" ? (counts.get(`*/${p.key.split("/")[1]}`) ?? 0) : 0),
        }))
          // Every installed repository is a potential publisher; list the ones that matter unless ?all=1.
          .filter((p) => url.searchParams.get("all") === "1" || p.subscribers > 0 || p.lastTag !== null),
      });
    }
    case "/api/subscribers":
      return json({
        subscribers: s.repositories
          .map((r) => ({
            repo: r.display_name,
            key: r.full_name,
            installationId: r.installation_id,
            defaultBranch: r.default_branch,
            topics: JSON.parse(r.topics) as string[],
            subscriptionsStatus: r.subscriptions_status,
            subscriptionsError: r.subscriptions_error,
            indexedAt: r.indexed_at,
            subscriptions: s.subscriptions.filter((sub) => sub.subscriber === r.full_name).length,
          }))
          .filter((r) => r.subscriptions > 0 || r.subscriptionsStatus === "error"),
      });
    case "/api/subscriptions":
      return json({
        subscriptions: s.subscriptions
          .filter((sub) => (!q("publisher") || sub.publisher === q("publisher")) && (!q("subscriber") || sub.subscriber === q("subscriber")))
          .map((sub) => ({ ...sub, events: JSON.parse(sub.events) as string[], dispatch: !!sub.dispatch, prerelease: !!sub.prerelease })),
      });
    case "/api/deliveries":
      return json({
        deliveries: s.deliveries.filter(
          (d) =>
            (!q("status") || d.status === q("status")) &&
            (!q("publisher") || d.publisher === q("publisher")) &&
            (!q("subscriber") || d.subscriber === q("subscriber")),
        ),
      });
    case "/api/installations":
      return json({
        installations: s.installations.map((i) => ({
          id: i.id,
          account: i.account_login,
          type: i.account_type,
          status: i.status,
          tokenStatus: tokenStatusOf(i.token_status),
          tokenCheckedAt: i.token_checked_at,
          tokenExpiresAt: i.token_expires_at,
          tokenError: i.token_error,
        })),
      });
    case "/api/graph":
      return json(buildGraph(s, env));
    default:
      return json({ error: "not found" }, 404);
  }
}
