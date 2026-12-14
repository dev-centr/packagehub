import { clearPublisherInstallation, getInstallation, removeRepositories, replaceSubscriptions, RepositoryRow, upsertInstallation, upsertPublisher } from "./db";
import type { Env } from "./env";
import { GhRepo, GitHubClient } from "./github";
import { KdlParseError } from "./kdl";
import { BudgetExhausted, limit } from "./limits";
import { parseSubscriptions, SubscriptionSpec, topicSubscriptions } from "./subscriptions";
import { errorText, nowIso } from "./util";

export const SUBSCRIPTIONS_PATH = ".github/subscriptions.kdl";

/** repositories.needs_index: 0 up to date, 1 read subscriptions.kdl again, 2 also refresh repository metadata (topics, branch). */
export const NEEDS_FILE = 1;
export const NEEDS_META = 2;

export interface IndexResult {
  repo: string;
  status: "ok" | "missing" | "error";
  subscriptions: number;
  warnings: string[];
  error?: string;
}

/** Record or update a repository row without indexing it yet. */
export async function saveRepository(env: Env, installationId: number, repo: GhRepo, needsIndex: number): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO repositories (full_name, display_name, installation_id, default_branch, private, topics, needs_index)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
     ON CONFLICT(full_name) DO UPDATE SET display_name = ?2, installation_id = ?3,
       default_branch = COALESCE(?4, repositories.default_branch), private = ?5,
       topics = CASE WHEN ?8 THEN ?6 ELSE repositories.topics END,
       needs_index = MAX(repositories.needs_index, ?7)`,
  )
    .bind(
      repo.full_name.toLowerCase(),
      repo.full_name,
      installationId,
      repo.default_branch ?? null,
      repo.private ? 1 : 0,
      JSON.stringify(repo.topics ?? []),
      needsIndex,
      repo.topics !== undefined ? 1 : 0,
    )
    .run();
}

/**
 * Record an installation and its repositories, then index as many as this invocation's subrequest
 * budget allows. The minute cron indexes the rest (repositories with needs_index > 0).
 */
export async function indexInstallation(
  env: Env,
  gh: GitHubClient,
  inst: { id: number; account: { login: string; type?: string } },
): Promise<{ listed: number; indexed: number }> {
  const status = await upsertInstallation(env, inst);
  if (status !== "active") return { listed: 0, indexed: 0 };
  const repos = await gh.listInstallationRepos(inst.id);
  const cap = limit(env, "MAX_REPOS_PER_INSTALLATION");
  const kept = repos.slice(0, cap);
  await env.DB.prepare("UPDATE installations SET note = ?2 WHERE id = ?1")
    .bind(inst.id, repos.length > cap ? `only the first ${cap} of ${repos.length} repositories are indexed (MAX_REPOS_PER_INSTALLATION)` : null)
    .run();
  for (const repo of kept) await saveRepository(env, inst.id, repo, NEEDS_FILE);
  const keep = new Set(kept.map((r) => r.full_name.toLowerCase()));
  const existing = await env.DB.prepare("SELECT full_name FROM repositories WHERE installation_id = ?1").bind(inst.id).all<{ full_name: string }>();
  const gone = existing.results.map((r) => r.full_name).filter((n) => !keep.has(n));
  if (gone.length) await removeRepositories(env, gone);
  const indexed = await indexPending(env, gh, { installationId: inst.id });
  return { listed: kept.length, indexed };
}

/** Index repositories flagged needs_index, oldest first, until the budget runs out. */
export async function indexPending(env: Env, gh: GitHubClient, opts: { installationId?: number; fullName?: string; max?: number } = {}): Promise<number> {
  const rows = await env.DB.prepare(
    `SELECT r.* FROM repositories r JOIN installations i ON i.id = r.installation_id
     WHERE r.needs_index > 0 AND i.status = 'active' AND (?1 IS NULL OR r.installation_id = ?1) AND (?2 IS NULL OR r.full_name = ?2)
     ORDER BY COALESCE(r.indexed_at, '') ASC LIMIT ?3`,
  )
    .bind(opts.installationId ?? null, opts.fullName?.toLowerCase() ?? null, opts.max ?? 100)
    .all<RepositoryRow>();
  let n = 0;
  for (const row of rows.results) {
    const cost = row.needs_index >= NEEDS_META ? 2 : 1;
    if (!gh.budget.has(cost)) break;
    try {
      let repo: GhRepo | null = { full_name: row.display_name, private: !!row.private, default_branch: row.default_branch ?? undefined, topics: JSON.parse(row.topics) as string[] };
      if (row.needs_index >= NEEDS_META) {
        repo = await gh.getRepo(row.installation_id, row.display_name);
        if (!repo) {
          await removeRepositories(env, [row.full_name]);
          continue;
        }
      }
      await indexRepository(env, gh, row.installation_id, repo);
      n++;
    } catch (e) {
      if (e instanceof BudgetExhausted) break;
      console.error(`index ${row.full_name} failed: ${errorText(e)}`);
    }
  }
  return n;
}

/**
 * Index one repository: it becomes a publisher (it has the App, so its releases arrive by webhook)
 * and, when it declares .github/subscriptions.kdl or subscribes-* topics, a subscriber.
 */
export async function indexRepository(env: Env, gh: GitHubClient, installationId: number, repo: GhRepo, ref?: string): Promise<IndexResult> {
  const inst = await getInstallation(env, installationId);
  const fullName = repo.full_name.toLowerCase();
  if (!inst || inst.status !== "active") return { repo: fullName, status: "error", subscriptions: 0, warnings: [], error: "installation not active" };
  await saveRepository(env, installationId, repo, 0);
  await upsertPublisher(env, { key: fullName, source: "github", name: repo.full_name, installationId, private: !!repo.private });

  let subs: SubscriptionSpec[] = [];
  let warnings: string[] = [];
  let status: IndexResult["status"] = "missing";
  let error: string | undefined;
  try {
    const text = await gh.getFileText(installationId, repo.full_name, SUBSCRIPTIONS_PATH, ref ?? repo.default_branch);
    if (text !== null) {
      const parsed = parseSubscriptions(text);
      subs = parsed.subscriptions.filter((s) => s.publisher !== fullName);
      warnings = parsed.warnings;
      status = "ok";
    }
  } catch (e) {
    if (e instanceof BudgetExhausted) throw e;
    status = "error";
    error = e instanceof KdlParseError ? `${SUBSCRIPTIONS_PATH}: ${e.message}` : errorText(e);
  }
  subs.push(...topicSubscriptions(repo.topics ?? [], subs).filter((s) => s.publisher !== `*/${fullName.split("/")[1]}`));
  if (status === "missing" && subs.length > 0) status = "ok";

  // Abuse guard rails: per repository, then per installation.
  const perRepo = limit(env, "MAX_SUBSCRIPTIONS_PER_REPO");
  if (subs.length > perRepo) {
    warnings.push(`only the first ${perRepo} of ${subs.length} subscriptions are used (MAX_SUBSCRIPTIONS_PER_REPO)`);
    subs = subs.slice(0, perRepo);
  }
  const others = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM subscriptions s JOIN repositories r ON r.full_name = s.subscriber WHERE r.installation_id = ?1 AND s.subscriber <> ?2",
  )
    .bind(installationId, fullName)
    .first<{ n: number }>();
  const room = Math.max(0, limit(env, "MAX_SUBSCRIPTIONS_PER_INSTALLATION") - (others?.n ?? 0));
  if (subs.length > room) {
    warnings.push(`only ${room} of ${subs.length} subscriptions are used: the installation reached MAX_SUBSCRIPTIONS_PER_INSTALLATION`);
    subs = subs.slice(0, room);
  }

  await env.DB.prepare(
    "UPDATE repositories SET subscriptions_status = ?2, subscriptions_error = ?3, indexed_at = ?4, needs_index = 0 WHERE full_name = ?1",
  )
    .bind(fullName, status, error ?? (warnings.length ? warnings.join("\n") : null), nowIso())
    .run();

  // On a KDL syntax error keep the last good subscriptions instead of silently unsubscribing.
  if (status !== "error") {
    await replaceSubscriptions(env, fullName, subs);
    for (const s of subs) {
      if (s.publisher.startsWith("*/")) continue;
      await upsertPublisher(env, { key: s.publisher, source: s.source, name: s.publisherName });
    }
  }
  return { repo: fullName, status, subscriptions: subs.length, warnings, error };
}

export async function removeInstallation(env: Env, installationId: number): Promise<void> {
  const repos = await env.DB.prepare("SELECT full_name FROM repositories WHERE installation_id = ?1").bind(installationId).all<{ full_name: string }>();
  await removeRepositories(env, repos.results.map((r) => r.full_name));
  await clearPublisherInstallation(env, installationId);
  await env.DB.prepare("DELETE FROM installations WHERE id = ?1").bind(installationId).run();
}

/**
 * Daily safety net (topic changes send no webhook): flag every repository of an active installation
 * for a metadata and subscriptions.kdl refresh. The minute cron works through them within its budget.
 */
export async function reindexAll(env: Env): Promise<number> {
  const res = await env.DB.prepare(
    "UPDATE repositories SET needs_index = 2 WHERE installation_id IN (SELECT id FROM installations WHERE status = 'active')",
  ).run();
  return res.meta.changes ?? 0;
}
