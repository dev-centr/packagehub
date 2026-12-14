/** Crons (keep in sync with wrangler.jsonc). Workers Free allows 5 cron triggers per account; this uses 2. */
/** Every minute: send due deliveries, index flagged repositories, and every 15th minute poll registries. */
export const MINUTE_CRON = "* * * * *";
/** Daily at 03:07 UTC: flag every repository for a refresh and prune the webhook log. */
export const REINDEX_CRON = "7 3 * * *";
/** Registry polling runs on minutes divisible by this. */
export const POLL_EVERY_MINUTES = 15;
