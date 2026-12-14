import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env as bindings } from "cloudflare:workers";
import { vi } from "vitest";
import { signWebhookBody } from "../src/crypto";
import type { Env } from "../src/env";
import { clearTokenCache, GhRelease } from "../src/github";
import worker from "../src/index";

export const WEBHOOK_SECRET = "test-webhook-secret";
export const APP_ID = "424242";

/** RSA key generated per test run; exported as PKCS#1 PEM, the format GitHub hands out. */
let keyPair: Promise<{ pkcs1Pem: string; pkcs8Pem: string; publicKey: CryptoKey }> | undefined;
export function testKeys() {
  keyPair ??= (async () => {
    const kp = (await crypto.subtle.generateKey(
      { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
      true,
      ["sign", "verify"],
    )) as CryptoKeyPair;
    const der = new Uint8Array((await crypto.subtle.exportKey("pkcs8", kp.privateKey)) as ArrayBuffer);
    // PrivateKeyInfo: 30 82 LL LL | 02 01 00 | 30 0d ... (15 bytes) | 04 82 LL LL | RSAPrivateKey
    if (der[22] !== 0x04 || der[23] !== 0x82) throw new Error("unexpected PKCS#8 layout");
    const pem = (label: string, bytes: Uint8Array) =>
      `-----BEGIN ${label}-----\n${btoa(String.fromCharCode(...bytes)).match(/.{1,64}/g)!.join("\n")}\n-----END ${label}-----\n`;
    return { pkcs1Pem: pem("RSA PRIVATE KEY", der.slice(26)), pkcs8Pem: pem("PRIVATE KEY", der), publicKey: kp.publicKey };
  })();
  return keyPair;
}

export async function testEnv(over: Partial<Env> = {}): Promise<Env> {
  const keys = await testKeys();
  return {
    ...(bindings as unknown as Env),
    BROKER_NAME: "pkgpub",
    DEFAULT_EVENT_TYPE: "upstream-release",
    GITHUB_API_URL: "https://api.github.test",
    NPM_REGISTRY_URL: "https://npm.test",
    DUB_REGISTRY_URL: "https://dub.test",
    ALLOWED_OWNERS: "dev-centr,dlang-supplemental",
    GITHUB_APP_ID: APP_ID,
    GITHUB_APP_PRIVATE_KEY: keys.pkcs1Pem,
    GITHUB_WEBHOOK_SECRET: WEBHOOK_SECRET,
    READ_API_TOKEN: undefined,
    ...over,
  };
}

export async function resetDb(env: Env): Promise<void> {
  await env.DB.batch(
    ["deliveries", "releases", "subscriptions", "producers", "repositories", "installations", "webhook_log"].map((t) => env.DB.prepare(`DELETE FROM ${t}`)),
  );
  clearTokenCache();
}

export async function sendWebhook(env: Env, event: string, payload: unknown, opts: { signature?: string } = {}): Promise<Response> {
  const body = JSON.stringify(payload);
  const signature = opts.signature ?? (await signWebhookBody(WEBHOOK_SECRET, body));
  const ctx = createExecutionContext();
  const res = await worker.fetch(
    new Request("https://broker.test/webhooks/github", {
      method: "POST",
      headers: { "x-github-event": event, "x-github-delivery": crypto.randomUUID(), "x-hub-signature-256": signature, "content-type": "application/json" },
      body,
    }),
    env,
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return res;
}

export async function get(env: Env, path: string, headers: Record<string, string> = {}): Promise<Response> {
  const ctx = createExecutionContext();
  const res = await worker.fetch(new Request(`https://broker.test${path}`, { headers }), env, ctx);
  await waitOnExecutionContext(ctx);
  return res;
}

export interface MockRepo {
  full_name: string;
  installation: number;
  private?: boolean;
  default_branch?: string;
  topics?: string[];
  files?: Record<string, string>;
  latestRelease?: GhRelease;
  /** Statuses returned by successive dispatches; 204 once empty. */
  dispatchStatuses?: number[];
}

export interface Dispatch {
  repo: string;
  auth: string;
  event_type: string;
  client_payload: Record<string, unknown>;
}

/** In-memory GitHub API plus npm and DUB registries. Install with mock.install(). */
export class MockGitHub {
  repos = new Map<string, MockRepo>();
  accounts = new Map<number, { login: string; type: string }>();
  dispatches: Dispatch[] = [];
  tokenRequests: { installation: number; jwt: string }[] = [];
  failingTokens = new Set<number>();
  npm = new Map<string, string>();
  dub = new Map<string, string>();
  unhandled: string[] = [];

  addInstallation(id: number, login: string, type = "Organization"): this {
    this.accounts.set(id, { login, type });
    return this;
  }

  addRepo(r: MockRepo): this {
    this.repos.set(r.full_name.toLowerCase(), { default_branch: "main", topics: [], files: {}, ...r });
    return this;
  }

  installation(id: number) {
    const a = this.accounts.get(id)!;
    return { id, account: { login: a.login, type: a.type } };
  }

  repoJson(r: MockRepo) {
    return { full_name: r.full_name, private: !!r.private, default_branch: r.default_branch, topics: r.topics };
  }

  install(): void {
    vi.spyOn(globalThis, "fetch").mockImplementation((input: RequestInfo | URL, init?: RequestInit) => this.handle(new Request(input, init)));
  }

  private tokenInstallation(req: Request): number | null {
    const m = /^token ghs_test_(\d+)$/.exec(req.headers.get("authorization") ?? "");
    return m ? Number(m[1]) : null;
  }

  private async handle(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const j = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
    const notFound = () => j({ message: "Not Found" }, 404);
    if (url.host === "npm.test") {
      const name = decodeURIComponent(url.pathname.slice(1).replace(/\/latest$/, ""));
      const v = this.npm.get(name);
      return v ? j({ name, version: v }) : notFound();
    }
    if (url.host === "dub.test") {
      const m = /^\/api\/packages\/([^/]+)\/latest$/.exec(url.pathname);
      const v = m && this.dub.get(decodeURIComponent(m[1]));
      return v ? j(v) : notFound();
    }
    if (url.host !== "api.github.test") {
      this.unhandled.push(req.url);
      return new Response("no route", { status: 599 });
    }
    let m = /^\/app\/installations\/(\d+)\/access_tokens$/.exec(url.pathname);
    if (m && req.method === "POST") {
      const id = Number(m[1]);
      const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
      this.tokenRequests.push({ installation: id, jwt });
      if (jwt.split(".").length !== 3) return j({ message: "A JSON web token could not be decoded" }, 401);
      if (this.failingTokens.has(id) || !this.accounts.has(id)) return notFound();
      return j({ token: `ghs_test_${id}`, expires_at: new Date(Date.now() + 3600_000).toISOString() }, 201);
    }
    const inst = this.tokenInstallation(req);
    if (inst === null) return j({ message: "Bad credentials" }, 401);
    if (url.pathname === "/installation/repositories") {
      const page = Number(url.searchParams.get("page") ?? 1);
      const repos = page === 1 ? [...this.repos.values()].filter((r) => r.installation === inst).map((r) => this.repoJson(r)) : [];
      return j({ total_count: repos.length, repositories: repos });
    }
    m = /^\/repos\/([^/]+\/[^/]+)(\/.*)?$/.exec(url.pathname);
    if (!m) return notFound();
    const repo = this.repos.get(m[1].toLowerCase());
    if (!repo || (repo.installation !== inst && repo.private)) return notFound();
    const rest = m[2] ?? "";
    if (rest === "" && req.method === "GET") return j(this.repoJson(repo));
    if (rest.startsWith("/contents/")) {
      const file = repo.files?.[decodeURIComponent(rest.slice("/contents/".length))];
      return file === undefined ? notFound() : new Response(file, { status: 200 });
    }
    if (rest === "/releases/latest") return repo.latestRelease ? j(repo.latestRelease) : notFound();
    if (rest === "/dispatches" && req.method === "POST") {
      if (repo.installation !== inst) return notFound();
      const body = (await req.json()) as { event_type: string; client_payload: Record<string, unknown> };
      const status = repo.dispatchStatuses?.shift() ?? 204;
      if (status === 204) this.dispatches.push({ repo: repo.full_name, auth: req.headers.get("authorization")!, ...body });
      return status === 204 ? new Response(null, { status }) : j({ message: `mock status ${status}` }, status);
    }
    return notFound();
  }
}
