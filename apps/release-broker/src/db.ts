import type { Env } from "./env";
import type { PublisherSource } from "./publishers";
import type { SubscriptionSpec } from "./subscriptions";
import { nowIso, parseOwners } from "./util";

export interface InstallationRow {
  id: number;
  account_login: string;
  account_type: string | null;
  status: "active" | "suspended" | "not-allowed";
  token_status: "ok" | "error" | "unknown";
  token_checked_at: string | null;
  token_expires_at: string | null;
  token_error: string | null;
  note: string | null;
}

export interface RepositoryRow {
  full_name: string;
  display_name: string;
  installation_id: number;
  default_branch: string | null;
  private: number;
  topics: string;
  subscriptions_status: string;
  subscriptions_error: string | null;
  indexed_at: string | null;
  needs_index: number;
}

export interface PublisherRow {
  key: string;
  source: PublisherSource;
  name: string;
  installation_id: number | null;
  private: number;
  last_version: string | null;
  last_tag: string | null;
  last_release_at: string | null;
  last_polled_at: string | null;
  poll_status: string | null;
  poll_error: string | null;
}

export interface SubscriptionRow {
  id: number;
  subscriber: string;
  publisher: string;
  publisher_name: string;
  source: string;
  origin: string;
  events: string;
  line: string | null;
  rolling: number | null;
  prerelease: number;
  dispatch: number;
  event_type: string | null;
  poll_schedule: string | null;
  poll_source: string | null;
  refresh: string | null;
  frozen_lockfile: number | null;
  indexed_at: string;
}

export interface DeliveryRow {
  id: number;
  release_id: number;
  subscriber: string;
  event_type: string;
  status: "pending" | "sending" | "retrying" | "delivered" | "failed";
  attempts: number;
  last_status: number | null;
  last_error: string | null;
  next_attempt_at: string | null;
  delivered_at: string | null;
  created_at: string;
  updated_at: string;
}

export function isOwnerAllowed(env: Env, login: string): boolean {
  const allowed = parseOwners(env.ALLOWED_OWNERS);
  return allowed.size === 0 || allowed.has(login.toLowerCase());
}

export async function upsertInstallation(
  env: Env,
  inst: { id: number; account: { login: string; type?: string } },
  status?: "active" | "suspended",
): Promise<InstallationRow["status"]> {
  const now = nowIso();
  const effective = isOwnerAllowed(env, inst.account.login) ? (status ?? "active") : "not-allowed";
  await env.DB.prepare(
    `INSERT INTO installations (id, account_login, account_type, status, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?5)
     ON CONFLICT(id) DO UPDATE SET account_login = ?2, account_type = ?3, status = ?4, updated_at = ?5`,
  )
    .bind(inst.id, inst.account.login, inst.account.type ?? null, effective, now)
    .run();
  return effective;
}

export async function getInstallation(env: Env, id: number): Promise<InstallationRow | null> {
  return env.DB.prepare("SELECT * FROM installations WHERE id = ?1").bind(id).first<InstallationRow>();
}

export async function setInstallationStatus(env: Env, id: number, status: InstallationRow["status"]): Promise<void> {
  await env.DB.prepare("UPDATE installations SET status = ?2, updated_at = ?3 WHERE id = ?1").bind(id, status, nowIso()).run();
}

export async function recordTokenStatus(
  env: Env,
  id: number,
  status: "ok" | "error",
  error: string | null,
  expiresAt: string | null,
): Promise<void> {
  await env.DB.prepare(
    "UPDATE installations SET token_status = ?2, token_error = ?3, token_expires_at = ?4, token_checked_at = ?5 WHERE id = ?1",
  )
    .bind(id, status, error, expiresAt, nowIso())
    .run();
}

export async function upsertPublisher(
  env: Env,
  p: { key: string; source: PublisherSource; name: string; installationId?: number | null; private?: boolean },
): Promise<void> {
  // installation_id and private only move when the caller knows them (a repo with the App installed).
  await env.DB.prepare(
    `INSERT INTO publishers (key, source, name, installation_id, private, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6)
     ON CONFLICT(key) DO UPDATE SET
       name = CASE WHEN ?4 IS NOT NULL OR publishers.source <> 'github' THEN ?3 ELSE publishers.name END,
       installation_id = COALESCE(?4, publishers.installation_id),
       private = CASE WHEN ?4 IS NOT NULL THEN ?5 ELSE publishers.private END`,
  )
    .bind(p.key, p.source, p.name, p.installationId ?? null, p.private ? 1 : 0, nowIso())
    .run();
}

export async function clearPublisherInstallation(env: Env, installationId: number, keys?: string[]): Promise<void> {
  if (keys) {
    for (const k of keys) {
      await env.DB.prepare("UPDATE publishers SET installation_id = NULL WHERE key = ?1 AND installation_id = ?2").bind(k, installationId).run();
    }
  } else {
    await env.DB.prepare("UPDATE publishers SET installation_id = NULL WHERE installation_id = ?1").bind(installationId).run();
  }
}

export async function replaceSubscriptions(env: Env, subscriber: string, subs: SubscriptionSpec[]): Promise<void> {
  const now = nowIso();
  const stmts = [env.DB.prepare("DELETE FROM subscriptions WHERE subscriber = ?1").bind(subscriber)];
  for (const s of subs) {
    stmts.push(
      env.DB.prepare(
        `INSERT INTO subscriptions (subscriber, publisher, publisher_name, source, origin, events, line, rolling, prerelease, dispatch,
           event_type, poll_schedule, poll_source, refresh, frozen_lockfile, indexed_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)`,
      ).bind(
        subscriber,
        s.publisher,
        s.publisherName,
        s.source,
        s.origin,
        JSON.stringify(s.events),
        s.line,
        s.rolling === null ? null : s.rolling ? 1 : 0,
        s.prerelease ? 1 : 0,
        s.dispatch ? 1 : 0,
        s.eventType,
        s.pollSchedule,
        s.pollSource,
        s.refresh,
        s.frozenLockfile === null ? null : s.frozenLockfile ? 1 : 0,
        now,
      ),
    );
  }
  await env.DB.batch(stmts);
}

export async function removeRepositories(env: Env, fullNames: string[]): Promise<void> {
  for (const name of fullNames.map((n) => n.toLowerCase())) {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM subscriptions WHERE subscriber = ?1").bind(name),
      env.DB.prepare("DELETE FROM repositories WHERE full_name = ?1").bind(name),
      env.DB.prepare("UPDATE publishers SET installation_id = NULL WHERE key = ?1").bind(name),
    ]);
  }
}

export async function logWebhook(
  env: Env,
  guid: string | null,
  event: string,
  action: string | null,
  repository: string | null,
  summary: string,
): Promise<void> {
  await env.DB.prepare(
    "INSERT INTO webhook_log (delivery_guid, event, action, repository, summary, received_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
  )
    .bind(guid, event, action, repository, summary.slice(0, 500), nowIso())
    .run();
}
