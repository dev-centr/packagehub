import {
  clearProducerInstallation,
  getInstallation,
  removeRepositories,
  replaceSubscriptions,
  upsertInstallation,
  upsertProducer,
} from "./db";
import type { Env } from "./env";
import { GhRepo, GitHubClient } from "./github";
import { KdlParseError } from "./kdl";
import { parseSubscriptions, SubscriptionSpec, topicSubscriptions } from "./subscriptions";
import { errorText, nowIso } from "./util";

export const SUBSCRIPTIONS_PATH = ".github/subscriptions.kdl";

export interface IndexResult {
  repo: string;
  status: "ok" | "missing" | "error";
  subscriptions: number;
  warnings: string[];
  error?: string;
}

/** Index every repository of an installation and drop repositories it no longer covers. */
export async function indexInstallation(
  env: Env,
  gh: GitHubClient,
  inst: { id: number; account: { login: string; type?: string } },
): Promise<IndexResult[]> {
  const status = await upsertInstallation(env, inst);
  if (status !== "active") return [];
  const repos = await gh.listInstallationRepos(inst.id);
  const results: IndexResult[] = [];
  for (const repo of repos) results.push(await indexRepository(env, gh, inst.id, repo));
  const keep = new Set(repos.map((r) => r.full_name.toLowerCase()));
  const existing = await env.DB.prepare("SELECT full_name FROM repositories WHERE installation_id = ?1")
    .bind(inst.id)
    .all<{ full_name: string }>();
  const gone = existing.results.map((r) => r.full_name).filter((n) => !keep.has(n));
  if (gone.length) await removeRepositories(env, gone);
  return results;
}

/**
 * Index one repository: it becomes a producer (it has the App, so its releases arrive by webhook)
 * and, when it declares .github/subscriptions.kdl or subscribes-* topics, a subscriber.
 */
export async function indexRepository(env: Env, gh: GitHubClient, installationId: number, repo: GhRepo, ref?: string): Promise<IndexResult> {
  const inst = await getInstallation(env, installationId);
  const fullName = repo.full_name.toLowerCase();
  if (!inst || inst.status !== "active") return { repo: fullName, status: "error", subscriptions: 0, warnings: [], error: "installation not active" };
  const now = nowIso();
  await upsertProducer(env, { key: fullName, source: "github", name: repo.full_name, installationId, private: !!repo.private });

  let subs: SubscriptionSpec[] = [];
  let warnings: string[] = [];
  let status: IndexResult["status"] = "missing";
  let error: string | undefined;
  try {
    const text = await gh.getFileText(installationId, repo.full_name, SUBSCRIPTIONS_PATH, ref ?? repo.default_branch);
    if (text !== null) {
      const parsed = parseSubscriptions(text);
      subs = parsed.subscriptions.filter((s) => s.producer !== fullName);
      warnings = parsed.warnings;
      status = "ok";
    }
  } catch (e) {
    status = "error";
    error = e instanceof KdlParseError ? `${SUBSCRIPTIONS_PATH}: ${e.message}` : errorText(e);
  }
  const topics = repo.topics ?? [];
  subs.push(...topicSubscriptions(topics, subs).filter((s) => s.producer !== `*/${fullName.split("/")[1]}`));
  if (status === "missing" && subs.length > 0) status = "ok";

  await env.DB.prepare(
    `INSERT INTO repositories (full_name, display_name, installation_id, default_branch, private, topics, subscriptions_status, subscriptions_error, indexed_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
     ON CONFLICT(full_name) DO UPDATE SET display_name = ?2, installation_id = ?3, default_branch = ?4, private = ?5, topics = ?6,
       subscriptions_status = ?7, subscriptions_error = ?8, indexed_at = ?9`,
  )
    .bind(
      fullName,
      repo.full_name,
      installationId,
      repo.default_branch ?? null,
      repo.private ? 1 : 0,
      JSON.stringify(topics),
      status,
      error ?? (warnings.length ? warnings.join("\n") : null),
      now,
    )
    .run();

  // On a KDL syntax error keep the last good subscriptions instead of silently unsubscribing.
  if (status !== "error") {
    await replaceSubscriptions(env, fullName, subs);
    for (const s of subs) {
      if (s.producer.startsWith("*/")) continue;
      await upsertProducer(env, { key: s.producer, source: s.source, name: s.producerName });
    }
  }
  return { repo: fullName, status, subscriptions: subs.length, warnings, error };
}

export async function removeInstallation(env: Env, installationId: number): Promise<void> {
  const repos = await env.DB.prepare("SELECT full_name FROM repositories WHERE installation_id = ?1")
    .bind(installationId)
    .all<{ full_name: string }>();
  await removeRepositories(env, repos.results.map((r) => r.full_name));
  await clearProducerInstallation(env, installationId);
  await env.DB.prepare("DELETE FROM installations WHERE id = ?1").bind(installationId).run();
}

/** Daily safety net: reindex every active installation (topics changes do not send webhooks). */
export async function reindexAll(env: Env, gh: GitHubClient): Promise<number> {
  const rows = await env.DB.prepare("SELECT id, account_login, account_type FROM installations WHERE status = 'active'").all<{
    id: number;
    account_login: string;
    account_type: string | null;
  }>();
  let n = 0;
  for (const r of rows.results) {
    try {
      n += (await indexInstallation(env, gh, { id: r.id, account: { login: r.account_login, type: r.account_type ?? undefined } })).length;
    } catch (e) {
      console.error(`reindex installation ${r.id} failed: ${errorText(e)}`);
    }
  }
  return n;
}
