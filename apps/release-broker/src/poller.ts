import type { ProducerRow } from "./db";
import type { Env } from "./env";
import { planDeliveries, recordRelease } from "./fanout";
import { GitHubClient } from "./github";
import type { ProducerSource } from "./producers";
import { errorText, nowIso, versionFromTag } from "./util";

export interface LatestRelease {
  tag: string;
  version: string | null;
  url: string | null;
  releasedAt: string | null;
  prerelease: boolean;
}

/**
 * A registry adapter answers "what is the latest release of <name>?". Add winget, PyPI, crates.io, ...
 * by writing one adapter and adding its prefix to producers.ts.
 */
export interface RegistryAdapter {
  source: ProducerSource;
  latest(name: string, env: Env, gh: GitHubClient, producer: ProducerRow): Promise<LatestRelease | null>;
}

const UA = (env: Env) => ({ "user-agent": `${env.BROKER_NAME || "pkgpub"}-release-broker`, accept: "application/json" });

export const npmAdapter: RegistryAdapter = {
  source: "npm",
  async latest(name, env) {
    const base = (env.NPM_REGISTRY_URL || "https://registry.npmjs.org").replace(/\/+$/, "");
    const res = await fetch(`${base}/${name.replace("/", "%2F")}/latest`, { headers: UA(env) });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`npm ${res.status}`);
    const data = (await res.json()) as { version?: string };
    if (!data.version) return null;
    return {
      tag: data.version,
      version: data.version,
      url: `https://www.npmjs.com/package/${name}/v/${data.version}`,
      releasedAt: null,
      prerelease: data.version.includes("-"),
    };
  },
};

export const dubAdapter: RegistryAdapter = {
  source: "dub",
  async latest(name, env) {
    const base = (env.DUB_REGISTRY_URL || "https://code.dlang.org").replace(/\/+$/, "");
    const pkg = name.split(":")[0];
    const res = await fetch(`${base}/api/packages/${encodeURIComponent(pkg)}/latest`, { headers: UA(env) });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`DUB ${res.status}`);
    const version = (await res.json()) as string | null;
    if (typeof version !== "string" || !version) return null;
    return {
      tag: version,
      version: version.replace(/^v/, ""),
      url: `https://code.dlang.org/packages/${pkg}`,
      releasedAt: null,
      prerelease: version.includes("-"),
    };
  },
};

/** GitHub producers that have not installed the App: read releases/latest with a subscriber's installation token (public repos). */
export const githubPollAdapter: RegistryAdapter = {
  source: "github",
  async latest(_name, env, gh, producer) {
    const sub = await env.DB.prepare(
      `SELECT rp.installation_id FROM subscriptions s JOIN repositories rp ON rp.full_name = s.subscriber
       JOIN installations i ON i.id = rp.installation_id WHERE s.producer = ?1 AND i.status = 'active' LIMIT 1`,
    )
      .bind(producer.key)
      .first<{ installation_id: number }>();
    if (!sub) return null;
    const rel = await gh.latestRelease(sub.installation_id, producer.name);
    if (!rel || rel.draft) return null;
    return {
      tag: rel.tag_name,
      version: versionFromTag(rel.tag_name),
      url: rel.html_url ?? null,
      releasedAt: rel.published_at ?? rel.created_at ?? null,
      prerelease: !!rel.prerelease,
    };
  },
};

export const adapters: Partial<Record<ProducerSource, RegistryAdapter>> = {
  npm: npmAdapter,
  dub: dubAdapter,
  github: githubPollAdapter,
};

export interface PollSummary {
  polled: number;
  baselined: number;
  released: number;
  planned: number;
  errors: number;
}

/**
 * Poll producers that have subscribers but no webhook: npm, DUB, and GitHub repos without the App.
 * The first poll records a baseline; a later change records a release and plans deliveries.
 */
export async function pollProducers(env: Env, gh: GitHubClient, opts: { now?: Date; limit?: number } = {}): Promise<PollSummary> {
  const now = opts.now ?? new Date();
  const ts = nowIso(now);
  const rows = await env.DB.prepare(
    `SELECT p.* FROM producers p
     WHERE (p.source <> 'github' OR p.installation_id IS NULL)
       AND EXISTS (SELECT 1 FROM subscriptions s WHERE s.producer = p.key)
     ORDER BY COALESCE(p.last_polled_at, '') ASC LIMIT ?1`,
  )
    .bind(opts.limit ?? 50)
    .all<ProducerRow>();
  const summary: PollSummary = { polled: 0, baselined: 0, released: 0, planned: 0, errors: 0 };
  for (const p of rows.results) {
    const adapter = adapters[p.source];
    if (!adapter) continue;
    summary.polled++;
    try {
      const latest = await adapter.latest(p.name, env, gh, p);
      if (!latest) {
        await setPoll(env, p.key, ts, "not-found", null);
        continue;
      }
      if (p.last_tag === null) {
        await env.DB.prepare("UPDATE producers SET last_version = ?2, last_tag = ?3, last_polled_at = ?4, poll_status = 'baseline', poll_error = NULL WHERE key = ?1")
          .bind(p.key, latest.version, latest.tag, ts)
          .run();
        summary.baselined++;
        continue;
      }
      if (latest.tag !== p.last_tag) {
        const input = {
          producer: p.key,
          source: p.source,
          tag: latest.tag,
          version: latest.version,
          url: latest.url,
          releasedAt: latest.releasedAt ?? ts,
          prerelease: latest.prerelease,
          private: false,
        };
        const { releaseId, isNew } = await recordRelease(env, input);
        if (isNew) {
          summary.released++;
          summary.planned += await planDeliveries(env, releaseId, input, now);
        }
      }
      await setPoll(env, p.key, ts, "ok", null);
    } catch (e) {
      summary.errors++;
      await setPoll(env, p.key, ts, "error", errorText(e));
    }
  }
  return summary;
}

async function setPoll(env: Env, key: string, ts: string, status: string, error: string | null): Promise<void> {
  await env.DB.prepare("UPDATE producers SET last_polled_at = ?2, poll_status = ?3, poll_error = ?4 WHERE key = ?1").bind(key, ts, status, error).run();
}
