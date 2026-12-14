import { loadSnapshot, readAccess, VERSION } from "./api";
import type { Env } from "./env";
import { escapeHtml as h } from "./util";

/** Minimal read-only status page. Same data and access rules as the read API. */
export async function statusPage(req: Request, env: Env): Promise<Response> {
  const access = readAccess(req, env);
  if (!access.ok) return new Response("Unauthorized", { status: 401, headers: { "www-authenticate": "Bearer" } });
  const s = await loadSnapshot(env, access.includePrivate, 50);
  const name = `${env.BROKER_NAME || "pkgpub"} release broker`;
  const table = (head: string[], rows: unknown[][]) =>
    rows.length
      ? `<table><thead><tr>${head.map((c) => `<th>${h(c)}</th>`).join("")}</tr></thead><tbody>${rows
          .map((r) => `<tr>${r.map((c) => `<td>${h(c)}</td>`).join("")}</tr>`)
          .join("")}</tbody></table>`
      : `<p class="empty">None yet.</p>`;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(name)}</title>
<style>
:root{color-scheme:light dark;--fg:#1b1f24;--bg:#fff;--muted:#57606a;--line:#d0d7de}
@media (prefers-color-scheme:dark){:root{--fg:#e6edf3;--bg:#0d1117;--muted:#8b949e;--line:#30363d}}
body{font:15px/1.5 system-ui,sans-serif;color:var(--fg);background:var(--bg);max-width:72rem;margin:0 auto;padding:1.5rem}
h1{font-size:1.4rem}h2{font-size:1.1rem;margin-top:2rem}p.lead,.empty{color:var(--muted)}
table{border-collapse:collapse;width:100%;font-size:14px}th,td{border-bottom:1px solid var(--line);padding:.35rem .5rem;text-align:left;vertical-align:top}
code{font-size:13px}
</style></head><body>
<h1>${h(name)}</h1>
<p class="lead">Repos subscribe to releases by installing the GitHub App and declaring <code>.github/subscriptions.kdl</code>. Scheduled polling in each subscriber stays the fallback. Version ${VERSION}. JSON: <a href="api/graph">/api/graph</a>, <a href="api/deliveries">/api/deliveries</a>.</p>
<h2>Installations</h2>
${table(["Account", "Status", "Token", "Checked", "Error"], s.installations.map((i) => [i.account_login, i.status, i.token_status, i.token_checked_at ?? "", i.token_error ?? ""]))}
<h2>Producers</h2>
${table(["Producer", "Signal", "Last tag", "Last release", "Poll"], s.producers.map((p) => [p.name, p.source === "github" && p.installation_id !== null ? "webhook" : `poll (${p.source})`, p.last_tag ?? "", p.last_release_at ?? "", [p.poll_status, p.poll_error].filter(Boolean).join(": ")]))}
<h2>Subscriptions</h2>
${table(["Subscriber", "Producer", "Origin", "Line", "Dispatch", "Event"], s.subscriptions.map((x) => [x.subscriber, x.producer_name, x.origin, x.line ?? "any", x.dispatch ? "yes" : "poll only", x.event_type ?? ""]))}
<h2>Recent deliveries</h2>
${table(["#", "Release", "Subscriber", "Event", "Status", "Attempts", "Last error", "Updated"], s.deliveries.map((d) => [d.id, `${d.producer} ${d.tag}`, d.subscriber, d.event_type, d.status, d.attempts, d.last_error ?? "", d.updated_at]))}
</body></html>
`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
