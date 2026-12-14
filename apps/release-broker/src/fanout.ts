import type { DeliveryRow, SubscriptionRow } from "./db";
import type { Env } from "./env";
import { GitHubClient, GitHubError } from "./github";
import { BudgetExhausted, limit } from "./limits";
import type { PublisherSource } from "./publishers";
import { chooseEventType } from "./subscriptions";
import { errorText, isPrereleaseVersion, lineMatches, nowIso, ownerOf, parseOwners } from "./util";

export interface ReleaseInput {
  /** Publisher key (owner/repo lowercase, npm:name, dub:name). */
  publisher: string;
  source: PublisherSource;
  tag: string;
  version: string | null;
  url: string | null;
  releasedAt: string | null;
  prerelease: boolean;
  /** Private GitHub publishers only fan out to subscribers with the same owner. */
  private: boolean;
}

/** Backoff after attempt n (1-based): 1 min, 5 min, 30 min, 2 h, 12 h; the 6th failure is final. */
export const RETRY_DELAYS_S = [60, 300, 1800, 7200, 43200];
export const MAX_ATTEMPTS = RETRY_DELAYS_S.length + 1;
const LEASE_S = 300;

export async function recordRelease(env: Env, r: ReleaseInput): Promise<{ releaseId: number; isNew: boolean }> {
  const ins = await env.DB.prepare(
    `INSERT OR IGNORE INTO releases (publisher, source, tag, version, url, released_at, prerelease, received_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`,
  )
    .bind(r.publisher, r.source, r.tag, r.version, r.url, r.releasedAt, r.prerelease ? 1 : 0, nowIso())
    .run();
  const row = await env.DB.prepare("SELECT id FROM releases WHERE publisher = ?1 AND tag = ?2").bind(r.publisher, r.tag).first<{ id: number }>();
  await env.DB.prepare(
    "UPDATE publishers SET last_version = COALESCE(?2, last_version), last_tag = ?3, last_release_at = ?4 WHERE key = ?1",
  )
    .bind(r.publisher, r.version, r.tag, r.releasedAt ?? nowIso())
    .run();
  return { releaseId: row!.id, isNew: (ins.meta.changes ?? 0) > 0 };
}

type MatchRow = SubscriptionRow & { installation_id: number };

/** Find matching subscribers and create one pending delivery per (subscriber, event_type). Idempotent. */
export async function planDeliveries(env: Env, releaseId: number, r: ReleaseInput, now = new Date()): Promise<number> {
  const repoName = r.source === "github" ? r.publisher.split("/")[1] : null;
  const rows = await env.DB.prepare(
    `SELECT s.*, rp.installation_id FROM subscriptions s
     JOIN repositories rp ON rp.full_name = s.subscriber
     JOIN installations i ON i.id = rp.installation_id
     WHERE (s.publisher = ?1 OR s.publisher = ?2) AND s.dispatch = 1 AND i.status = 'active'`,
  )
    .bind(r.publisher, repoName ? `*/${repoName}` : null)
    .all<MatchRow>();

  const allowed = parseOwners(env.ALLOWED_OWNERS);
  const publisherOwner = r.source === "github" ? ownerOf(r.publisher) : null;
  const prerelease = r.prerelease || isPrereleaseVersion(r.version);
  const planned = new Map<string, { subscriber: string; eventType: string }>();
  for (const s of rows.results) {
    if (s.subscriber === r.publisher) continue;
    const subOwner = ownerOf(s.subscriber);
    if (s.publisher.startsWith("*/")) {
      // Topic discovery is internal only: same owner, or both owners on the allow list.
      const internal = subOwner === publisherOwner || (allowed.has(subOwner) && allowed.has(publisherOwner ?? ""));
      if (!internal) continue;
    }
    if (r.private && subOwner !== publisherOwner) continue;
    if (prerelease && !s.prerelease) continue;
    if (!lineMatches(s.line, r.version)) continue;
    const eventType = chooseEventType({ eventType: s.event_type, events: JSON.parse(s.events) as string[] }, env.DEFAULT_EVENT_TYPE || "upstream-release");
    planned.set(`${s.subscriber}\u0000${eventType}`, { subscriber: s.subscriber, eventType });
  }
  if (planned.size === 0) return 0;

  // Abuse guard rails (free tier): releases per publisher per day, fan-out per release, fan-out per installation per day.
  const dayAgo = nowIso(new Date(now.getTime() - 86400_000));
  let targets = [...planned.values()];
  const notes: string[] = [];
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM releases WHERE publisher = ?1 AND received_at > ?2 AND id <> ?3")
    .bind(r.publisher, dayAgo, releaseId)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= limit(env, "MAX_RELEASES_PER_PUBLISHER_PER_DAY")) {
    notes.push(`not delivered: more than ${limit(env, "MAX_RELEASES_PER_PUBLISHER_PER_DAY")} releases in 24 hours (MAX_RELEASES_PER_PUBLISHER_PER_DAY)`);
    targets = [];
  }
  const perRelease = limit(env, "MAX_FANOUT_PER_RELEASE");
  if (targets.length > perRelease) {
    notes.push(`${targets.length - perRelease} subscribers skipped (MAX_FANOUT_PER_RELEASE)`);
    targets = targets.slice(0, perRelease);
  }
  const pub = await env.DB.prepare("SELECT installation_id FROM publishers WHERE key = ?1").bind(r.publisher).first<{ installation_id: number | null }>();
  if (pub?.installation_id && targets.length) {
    const used = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM deliveries d JOIN releases rl ON rl.id = d.release_id JOIN publishers p ON p.key = rl.publisher
       WHERE p.installation_id = ?1 AND d.created_at > ?2 AND d.release_id <> ?3`,
    )
      .bind(pub.installation_id, dayAgo, releaseId)
      .first<{ n: number }>();
    const room = Math.max(0, limit(env, "MAX_FANOUT_PER_INSTALLATION_PER_DAY") - (used?.n ?? 0));
    if (targets.length > room) {
      notes.push(`${targets.length - room} subscribers skipped: the publisher's installation reached MAX_FANOUT_PER_INSTALLATION_PER_DAY`);
      targets = targets.slice(0, room);
    }
  }
  if (notes.length) await env.DB.prepare("UPDATE releases SET note = ?2 WHERE id = ?1").bind(releaseId, notes.join("; ")).run();
  if (targets.length === 0) return 0;
  const ts = nowIso(now);
  await env.DB.batch(
    targets.map((p) =>
      env.DB.prepare(
        `INSERT OR IGNORE INTO deliveries (release_id, subscriber, event_type, status, attempts, next_attempt_at, created_at, updated_at)
         VALUES (?1, ?2, ?3, 'pending', 0, ?4, ?4, ?4)`,
      ).bind(releaseId, p.subscriber, p.eventType, ts),
    ),
  );
  return targets.length;
}

type DueRow = DeliveryRow & {
  publisher: string;
  publisher_name: string | null;
  source: string;
  tag: string;
  version: string | null;
  url: string | null;
  released_at: string | null;
  installation_id: number | null;
  display_name: string | null;
};

export interface ProcessSummary {
  attempted: number;
  delivered: number;
  retrying: number;
  failed: number;
}

/** Send due deliveries (pending, retrying, or sending with an expired lease). */
export async function processDueDeliveries(
  env: Env,
  gh: GitHubClient,
  opts: { now?: Date; releaseId?: number; limit?: number } = {},
): Promise<ProcessSummary> {
  const now = opts.now ?? new Date();
  const ts = nowIso(now);
  const rows = await env.DB.prepare(
    `SELECT d.*, rl.publisher, p.name AS publisher_name, rl.source, rl.tag, rl.version, rl.url, rl.released_at,
            rp.installation_id, rp.display_name
     FROM deliveries d
     JOIN releases rl ON rl.id = d.release_id
     LEFT JOIN publishers p ON p.key = rl.publisher
     LEFT JOIN repositories rp ON rp.full_name = d.subscriber
     WHERE d.status IN ('pending', 'retrying', 'sending') AND (d.next_attempt_at IS NULL OR d.next_attempt_at <= ?1)
       AND (?2 IS NULL OR d.release_id = ?2)
     ORDER BY d.id LIMIT ?3`,
  )
    .bind(ts, opts.releaseId ?? null, opts.limit ?? 100)
    .all<DueRow>();

  const summary: ProcessSummary = { attempted: 0, delivered: 0, retrying: 0, failed: 0 };
  for (const d of rows.results) {
    // A token mint and the dispatch may both need a fetch; leave the rest for the next run.
    if (!gh.budget.has(2)) break;
    // Claim with a lease so the webhook's waitUntil and the cron do not both send it.
    const lease = nowIso(new Date(now.getTime() + LEASE_S * 1000));
    const claim = await env.DB.prepare(
      "UPDATE deliveries SET status = 'sending', next_attempt_at = ?2, updated_at = ?3 WHERE id = ?1 AND status = ?4 AND attempts = ?5",
    )
      .bind(d.id, lease, ts, d.status, d.attempts)
      .run();
    if ((claim.meta.changes ?? 0) === 0) continue;
    summary.attempted++;
    const outcome = await attempt(env, gh, d);
    if (outcome.kind === "deferred") {
      summary.attempted--;
      await env.DB.prepare("UPDATE deliveries SET status = ?2, next_attempt_at = ?3 WHERE id = ?1").bind(d.id, d.status === "sending" ? "retrying" : d.status, ts).run();
      break;
    }
    const attempts = d.attempts + 1;
    if (outcome.kind === "delivered") {
      summary.delivered++;
      await env.DB.prepare(
        "UPDATE deliveries SET status = 'delivered', attempts = ?2, last_status = ?3, last_error = NULL, delivered_at = ?4, next_attempt_at = NULL, updated_at = ?4 WHERE id = ?1",
      )
        .bind(d.id, attempts, outcome.status, ts)
        .run();
    } else if (outcome.kind === "retry" && attempts < MAX_ATTEMPTS) {
      summary.retrying++;
      const delay = Math.max(RETRY_DELAYS_S[attempts - 1], outcome.retryAfter ?? 0);
      await env.DB.prepare(
        "UPDATE deliveries SET status = 'retrying', attempts = ?2, last_status = ?3, last_error = ?4, next_attempt_at = ?5, updated_at = ?6 WHERE id = ?1",
      )
        .bind(d.id, attempts, outcome.status, outcome.error, nowIso(new Date(now.getTime() + delay * 1000)), ts)
        .run();
    } else {
      summary.failed++;
      const err = outcome.kind === "retry" ? `gave up after ${attempts} attempts: ${outcome.error}` : outcome.error;
      await env.DB.prepare(
        "UPDATE deliveries SET status = 'failed', attempts = ?2, last_status = ?3, last_error = ?4, next_attempt_at = NULL, updated_at = ?5 WHERE id = ?1",
      )
        .bind(d.id, attempts, outcome.status, err, ts)
        .run();
    }
  }
  return summary;
}

type Outcome =
  | { kind: "delivered"; status: number }
  | { kind: "retry"; status: number | null; error: string; retryAfter?: number | null }
  | { kind: "failed"; status: number | null; error: string }
  | { kind: "deferred" };

async function attempt(env: Env, gh: GitHubClient, d: DueRow): Promise<Outcome> {
  if (d.installation_id === null || !d.display_name) {
    return { kind: "failed", status: null, error: "subscriber no longer has the App installed" };
  }
  const payload = {
    publisher: d.publisher_name ?? d.publisher,
    tag: d.tag,
    version: d.version,
    url: d.url,
    released_at: d.released_at,
    source: d.source,
    broker: env.BROKER_NAME || "packagehub",
    delivery_id: d.id,
  };
  try {
    const res = await gh.dispatch(d.installation_id, d.display_name, d.event_type, payload);
    if (res.status === 204 || res.status === 200) return { kind: "delivered", status: res.status };
    const error = `${res.status} ${res.message ?? ""}`.trim();
    if (res.rateLimited || res.status === 401 || res.status === 408 || res.status >= 500) {
      return { kind: "retry", status: res.status, error, retryAfter: res.retryAfter };
    }
    // 403 without rate limiting: the App lacks contents:write on this repo. 404/422: gone or invalid.
    return { kind: "failed", status: res.status, error };
  } catch (e) {
    if (e instanceof BudgetExhausted) return { kind: "deferred" };
    const status = e instanceof GitHubError && e.status ? e.status : null;
    if (status === 404 || status === 403) return { kind: "failed", status, error: errorText(e) };
    return { kind: "retry", status, error: errorText(e) };
  }
}
