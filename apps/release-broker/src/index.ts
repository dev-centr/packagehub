import { handleApi } from "./api";
import { POLL_EVERY_MINUTES, REINDEX_CRON } from "./crons";
import type { Env } from "./env";
import { processDueDeliveries } from "./fanout";
import { GitHubClient } from "./github";
import { indexPending, reindexAll } from "./indexer";
import { BRAND_MARK_SVG } from "./icons";
import { pollPublishers } from "./poller";
import { statusPage, statusPageCombined } from "./status-page";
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
    if (path === "/v2") return statusPageCombined(req, env);
    if (path === "/favicon.svg") {
      return new Response(BRAND_MARK_SVG, {
        headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": "public, max-age=86400" },
      });
    }
    if (path === "/robots.txt") {
      return new Response("User-agent: *\nAllow: /\nSitemap: https://broker.packagehub.dev/sitemap.xml\n", {
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=86400" },
      });
    }
    if (path === "/sitemap.xml") {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://broker.packagehub.dev/</loc></url>\n  <url><loc>https://broker.packagehub.dev/v2</loc></url>\n</urlset>\n`;
      return new Response(xml, {
        headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=86400" },
      });
    }
    if (path.startsWith("/api/")) return handleApi(req, env, path);
    return json({ error: "not found" }, 404);
  },

  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const gh = new GitHubClient(env);
    const now = new Date(controller.scheduledTime);
    if (controller.cron === REINDEX_CRON) {
      const indexed = await reindexAll(env);
      await env.DB.prepare("DELETE FROM webhook_log WHERE received_at < ?1")
        .bind(nowIso(new Date(now.getTime() - 30 * 86400_000)))
        .run();
      console.log(`flagged ${indexed} repositories for a refresh`);
      return;
    }
    // One shared budget of external fetches per run: deliveries first, then indexing, then polling.
    const deliveries = await processDueDeliveries(env, gh, { now });
    const indexed = await indexPending(env, gh);
    const poll = now.getUTCMinutes() % POLL_EVERY_MINUTES === 0 || controller.cron === "*/15 * * * *" ? await pollPublishers(env, gh, { now }) : null;
    // Releases the poll just found go out in the same run when the budget allows; otherwise next minute.
    const fromPoll = poll && poll.planned > 0 ? await processDueDeliveries(env, gh, { now }) : null;
    console.log(JSON.stringify({ deliveries, indexed, poll, fromPoll, budgetLeft: gh.budget.remaining }));
  },
} satisfies ExportedHandler<Env>;
