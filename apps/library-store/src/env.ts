export interface Env {
  DB: D1Database;
  /** Canonical origin of the Library Store, e.g. https://packagehub.dev */
  SITE_URL: string;
  /** Where people get Library Toolbox when the deep link finds no app. */
  LIBTOOLBOX_DOWNLOAD_URL: string;
  /** PackageHub docs (catalog API, deep links). */
  DOCS_URL: string;
  /** Release broker status page. */
  BROKER_URL: string;
  /** Optional Gemini API key (Cloudflare Worker secret) for live scoring explanations. */
  GEMINI_API_KEY?: string;
  /** Optional Gemini model override (defaults to gemini-3.5-flash-lite). */
  GEMINI_MODEL?: string;
}
