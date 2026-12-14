/** Bindings and settings. Secrets come from "wrangler secret put" or .dev.vars, never from the repo. */
export interface Env {
  DB: D1Database;
  /** Product name used in the User-Agent and dispatch payloads. Kept in one setting so it is easy to rename. */
  BROKER_NAME: string;
  /** repository_dispatch event_type when a subscription does not choose one. */
  DEFAULT_EVENT_TYPE: string;
  GITHUB_API_URL: string;
  NPM_REGISTRY_URL: string;
  DUB_REGISTRY_URL: string;
  /** Optional comma-separated installation account logins allowed to use the broker. Empty (the default) serves anyone. */
  ALLOWED_OWNERS?: string;
  GITHUB_APP_ID?: string;
  /** The App private key PEM (PKCS#1 as GitHub issues it, or PKCS#8). Literal "\n" sequences are accepted. */
  GITHUB_APP_PRIVATE_KEY?: string;
  GITHUB_WEBHOOK_SECRET?: string;
  /** When set, the read API and status page need "Authorization: Bearer <token>" (or ?token=) and show private repos. */
  READ_API_TOKEN?: string;
  /** Optional overrides of the free-tier limits in limits.ts (numbers as strings are fine). */
  SUBREQUEST_BUDGET?: string;
  MAX_SUBSCRIPTIONS_PER_REPO?: string;
  MAX_SUBSCRIPTIONS_PER_INSTALLATION?: string;
  MAX_REPOS_PER_INSTALLATION?: string;
  MAX_FANOUT_PER_RELEASE?: string;
  MAX_FANOUT_PER_INSTALLATION_PER_DAY?: string;
  MAX_RELEASES_PER_PUBLISHER_PER_DAY?: string;
}
