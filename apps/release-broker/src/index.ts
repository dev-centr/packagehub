import { handleApi } from "./api";
import { REINDEX_CRON } from "./crons";
import type { Env } from "./env";
import { processDueDeliveries } from "./fanout";
import { GitHubClient } from "./github";
import { reindexAll } from "./indexer";
import { pollProducers } from "./poller";
import { statusPage } from "./status-page";
import { json, nowIso } from "./util";
import { handleGitHubWebhook } from "./webhook";

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    if (path === "/webhooks/github") {
      if (req.method !== "POST") return json({ error: "method not allowed" }, 405, { allow: "POST" });
      return handleGitHubWebhook(req, env, ctx);
    }
    if (req.method !== "GET" && req.method !== "HEAD") return json({ error: "method not allowed" }, 405, { allow: "GET, HEAD" });
    if (path === "/") return statusPage(req, env);
    if (path.startsWith("/api/")) return handleApi(req, env, path);
    return json({ error: "not found" }, 404);
  },

  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const gh = new GitHubClient(env);
    const now = new Date(controller.scheduledTime);
    if (controller.cron === REINDEX_CRON) {
      const indexed = await reindexAll(env, gh);
      await env.DB.prepare("DELETE FROM webhook_log WHERE received_at < ?1")
        .bind(nowIso(new Date(now.getTime() - 30 * 86400_000)))
        .run();
      console.log(`reindexed ${indexed} repositories`);
      return;
    }
    const poll = await pollProducers(env, gh, { now });
    const sent = await processDueDeliveries(env, gh, { now });
    console.log(JSON.stringify({ poll, deliveries: sent }));
  },
} satisfies ExportedHandler<Env>;
