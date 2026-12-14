import { recordTokenStatus } from "./db";
import { createAppJwt, importAppPrivateKey } from "./crypto";
import type { Env } from "./env";
import { Budget } from "./limits";
import { errorText } from "./util";

export interface GhRepo {
  id?: number;
  full_name: string;
  private?: boolean;
  default_branch?: string;
  topics?: string[];
  archived?: boolean;
}

export interface GhRelease {
  tag_name: string;
  html_url?: string;
  published_at?: string | null;
  created_at?: string;
  prerelease?: boolean;
  draft?: boolean;
}

export class GitHubError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "GitHubError";
  }
}

/** Installation tokens live only in isolate memory, never in D1 or logs. */
const tokenCache = new Map<number, { token: string; expiresAt: number }>();
export function clearTokenCache(): void {
  tokenCache.clear();
}

async function messageOf(res: Response): Promise<string> {
  try {
    const text = await res.text();
    try {
      const j = JSON.parse(text) as { message?: string };
      if (j.message) return j.message.slice(0, 300);
    } catch {}
    return text.slice(0, 300) || res.statusText;
  } catch {
    return res.statusText;
  }
}

export class GitHubClient {
  private key?: Promise<CryptoKey>;
  readonly budget: Budget;
  constructor(
    private readonly env: Env,
    budget?: Budget,
  ) {
    this.budget = budget ?? Budget.for(env);
  }

  private get base(): string {
    return (this.env.GITHUB_API_URL || "https://api.github.com").replace(/\/+$/, "");
  }

  private headers(auth: string, accept = "application/vnd.github+json"): Record<string, string> {
    return {
      authorization: auth,
      accept,
      "user-agent": `${this.env.BROKER_NAME || "packagehub"}-release-broker`,
      "x-github-api-version": "2022-11-28",
    };
  }

  async appJwt(nowMs = Date.now()): Promise<string> {
    if (!this.env.GITHUB_APP_ID || !this.env.GITHUB_APP_PRIVATE_KEY) {
      throw new GitHubError("GitHub App credentials are not configured (GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY)", 0);
    }
    this.key ??= importAppPrivateKey(this.env.GITHUB_APP_PRIVATE_KEY);
    return createAppJwt(this.env.GITHUB_APP_ID, await this.key, nowMs);
  }

  /** Short-lived installation access token (1 hour), cached until 5 minutes before expiry. Status goes to D1, the token does not. */
  async installationToken(installationId: number): Promise<string> {
    const cached = tokenCache.get(installationId);
    if (cached && cached.expiresAt - Date.now() > 5 * 60_000) return cached.token;
    let res: Response;
    this.budget.take();
    try {
      res = await fetch(`${this.base}/app/installations/${installationId}/access_tokens`, {
        method: "POST",
        headers: this.headers(`Bearer ${await this.appJwt()}`),
      });
    } catch (e) {
      await recordTokenStatus(this.env, installationId, "error", `network: ${errorText(e)}`, null);
      throw new GitHubError(`installation token: ${errorText(e)}`, 0);
    }
    if (!res.ok) {
      const msg = await messageOf(res);
      await recordTokenStatus(this.env, installationId, "error", `${res.status} ${msg}`, null);
      throw new GitHubError(`installation token: ${res.status} ${msg}`, res.status);
    }
    const data = (await res.json()) as { token: string; expires_at: string };
    tokenCache.set(installationId, { token: data.token, expiresAt: Date.parse(data.expires_at) });
    await recordTokenStatus(this.env, installationId, "ok", null, data.expires_at);
    return data.token;
  }

  async request(installationId: number, method: string, path: string, opts: { body?: unknown; accept?: string } = {}): Promise<Response> {
    const token = await this.installationToken(installationId);
    this.budget.take();
    const headers = this.headers(`token ${token}`, opts.accept);
    if (opts.body !== undefined) headers["content-type"] = "application/json";
    const res = await fetch(`${this.base}${path}`, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
    if (res.status === 401) tokenCache.delete(installationId);
    return res;
  }

  async listInstallationRepos(installationId: number): Promise<GhRepo[]> {
    const out: GhRepo[] = [];
    for (let page = 1; page <= 50; page++) {
      const res = await this.request(installationId, "GET", `/installation/repositories?per_page=100&page=${page}`);
      if (!res.ok) throw new GitHubError(`list repositories: ${res.status} ${await messageOf(res)}`, res.status);
      const data = (await res.json()) as { repositories: GhRepo[] };
      out.push(...data.repositories);
      if (data.repositories.length < 100) break;
    }
    return out;
  }

  async getRepo(installationId: number, fullName: string): Promise<GhRepo | null> {
    const res = await this.request(installationId, "GET", `/repos/${fullName}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new GitHubError(`get ${fullName}: ${res.status} ${await messageOf(res)}`, res.status);
    return (await res.json()) as GhRepo;
  }

  /** File text at ref, or null when the file does not exist. */
  async getFileText(installationId: number, fullName: string, path: string, ref?: string): Promise<string | null> {
    const q = ref ? `?ref=${encodeURIComponent(ref)}` : "";
    const res = await this.request(installationId, "GET", `/repos/${fullName}/contents/${path}${q}`, {
      accept: "application/vnd.github.raw+json",
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new GitHubError(`read ${fullName}/${path}: ${res.status} ${await messageOf(res)}`, res.status);
    return res.text();
  }

  async latestRelease(installationId: number, fullName: string): Promise<GhRelease | null> {
    const res = await this.request(installationId, "GET", `/repos/${fullName}/releases/latest`);
    if (res.status === 404) return null;
    if (!res.ok) throw new GitHubError(`latest release of ${fullName}: ${res.status} ${await messageOf(res)}`, res.status);
    return (await res.json()) as GhRelease;
  }

  /** POST /repos/{owner}/{repo}/dispatches. Returns status and message; 204 means accepted. */
  async dispatch(
    installationId: number,
    fullName: string,
    eventType: string,
    clientPayload: Record<string, unknown>,
  ): Promise<{ status: number; message: string | null; retryAfter: number | null; rateLimited: boolean }> {
    const res = await this.request(installationId, "POST", `/repos/${fullName}/dispatches`, {
      body: { event_type: eventType, client_payload: clientPayload },
    });
    const ra = res.headers.get("retry-after");
    const rateLimited = res.status === 429 || (res.status === 403 && (res.headers.get("x-ratelimit-remaining") === "0" || !!ra));
    return {
      status: res.status,
      message: res.status === 204 ? null : await messageOf(res),
      retryAfter: ra && /^\d+$/.test(ra) ? Number(ra) : null,
      rateLimited,
    };
  }
}
