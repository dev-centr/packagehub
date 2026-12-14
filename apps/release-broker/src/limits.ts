import type { Env } from "./env";

/**
 * Free-tier guard rails. Cloudflare Workers Free allows 50 external subrequests (fetch calls) per
 * invocation, so every GitHub, npm and DUB call takes one unit from a per-invocation budget and work
 * that does not fit is left for the next cron run. The caps below keep one installation from using
 * the whole broker. Each can be changed with a variable of the same name in wrangler.jsonc.
 */
export const DEFAULT_LIMITS = {
  /** External fetches per invocation (Workers Free allows 50; keep a margin). */
  SUBREQUEST_BUDGET: 45,
  /** Subscriptions honoured per subscriber repository; extra ones are ignored with a warning. */
  MAX_SUBSCRIPTIONS_PER_REPO: 50,
  /** Subscriptions honoured across all repositories of one installation. */
  MAX_SUBSCRIPTIONS_PER_INSTALLATION: 1000,
  /** Repositories indexed per installation. */
  MAX_REPOS_PER_INSTALLATION: 500,
  /** Subscribers one release can reach. */
  MAX_FANOUT_PER_RELEASE: 300,
  /** Deliveries the publishers of one installation can cause per 24 hours. */
  MAX_FANOUT_PER_INSTALLATION_PER_DAY: 2000,
  /** Releases per publisher per 24 hours that fan out; later ones are recorded but not delivered. */
  MAX_RELEASES_PER_PUBLISHER_PER_DAY: 20,
} as const;

export type LimitName = keyof typeof DEFAULT_LIMITS;

export function limit(env: Env, name: LimitName): number {
  const raw = (env as unknown as Record<string, unknown>)[name];
  const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_LIMITS[name];
}

export class BudgetExhausted extends Error {
  constructor() {
    super("subrequest budget for this invocation is used up; the next cron run continues");
    this.name = "BudgetExhausted";
  }
}

/** Counts external fetches in one invocation. */
export class Budget {
  constructor(public remaining: number) {}
  static for(env: Env): Budget {
    return new Budget(limit(env, "SUBREQUEST_BUDGET"));
  }
  has(n = 1): boolean {
    return this.remaining >= n;
  }
  take(n = 1): void {
    if (this.remaining < n) throw new BudgetExhausted();
    this.remaining -= n;
  }
}
