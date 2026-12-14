import { loadSnapshot, readAccess, Snapshot, subscriptionMatches, VERSION } from "./api";
import type { PublisherRow, SubscriptionRow } from "./db";
import type { Env } from "./env";
import { ICONS } from "./icons";
import { chooseEventType } from "./subscriptions";
import { escapeHtml as h } from "./util";

/** Plain-language labels shared by both pages. */
export const viaLabel = (s: Pick<SubscriptionRow, "origin" | "publisher">): string =>
  s.origin === "topic" ? `repo topic subscribes-${s.publisher.slice(2)}` : "subscriptions.kdl";
export const followsLabel = (line: string | null): string => (line ? `${line.replace(/^v/i, "")}.x only` : "all releases");

const VIA_TIP =
  "How the subscriber signed up: a .github/subscriptions.kdl file in the subscriber repo, or a GitHub topic subscribes-<publisher repo name> on the subscriber repo (same-owner publishers only).";
const FOLLOWS_TIP =
  "Which releases are delivered. The subscription's line setting is a version prefix: line \"0.5\" delivers 0.5.x releases only, \"1\" delivers 1.x.y. No line means every release.";
const DISPATCH_TIP = "The repository_dispatch event type the subscriber receives, or \"polling only\" when its subscriptions.kdl has no dispatch node.";

const LEGEND = `<dl class="legend">
<dt>Subscribed via</dt><dd>${h(VIA_TIP)}</dd>
<dt>Releases followed</dt><dd>${h(FOLLOWS_TIP)}</dd>
<dt>Dispatch</dt><dd>${h(DISPATCH_TIP)}</dd>
</dl>`;

const BASE_CSS = `:root{color-scheme:light dark;--fg:#1b1f24;--bg:#fff;--muted:#57606a;--line:#d0d7de;--sub:#f6f8fa}
@media (prefers-color-scheme:dark){:root{--fg:#e6edf3;--bg:#0d1117;--muted:#8b949e;--line:#30363d;--sub:#161b22}}
body{font:15px/1.5 system-ui,sans-serif;color:var(--fg);background:var(--bg);max-width:72rem;margin:0 auto;padding:1.5rem}
h1{font-size:1.4rem}h2{font-size:1.1rem;margin-top:2rem}p.lead,.empty,.legend dd{color:var(--muted)}
table{border-collapse:collapse;width:100%;font-size:14px}th,td{border-bottom:1px solid var(--line);padding:.35rem .5rem;text-align:left;vertical-align:top}
th[title]{text-decoration:underline dotted;cursor:help}
code{font-size:13px}.legend{font-size:13px;margin:.75rem 0 0}.legend dt{font-weight:600;margin-top:.4rem}.legend dd{margin:0 0 0 1rem}`;

function page(title: string, css: string, body: string): Response {
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(title)}</title>
<style>
${BASE_CSS}
${css}
</style></head><body>
${body}
</body></html>
`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

async function load(req: Request, env: Env): Promise<Snapshot | Response> {
  const access = readAccess(req, env);
  if (!access.ok) return new Response("Unauthorized", { status: 401, headers: { "www-authenticate": "Bearer" } });
  return loadSnapshot(env, access.includePrivate, 200);
}

/** The original status page: one table per kind of record. Same data and access rules as the read API. */
export async function statusPage(req: Request, env: Env): Promise<Response> {
  const s = await load(req, env);
  if (s instanceof Response) return s;
  const name = `${env.BROKER_NAME || "packagehub"} release broker`;
  const table = (head: (string | [string, string])[], rows: unknown[][]) =>
    rows.length
      ? `<table><thead><tr>${head
          .map((c) => (Array.isArray(c) ? `<th title="${h(c[1])}">${h(c[0])}</th>` : `<th>${h(c)}</th>`))
          .join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${h(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`
      : `<p class="empty">None yet.</p>`;
  return page(
    name,
    "",
    `<h1>${h(name)}</h1>
<p class="lead">Repos subscribe to releases by installing the GitHub App and declaring <code>.github/subscriptions.kdl</code>. Scheduled polling in each subscriber is the fallback plan. Version ${VERSION}. <a href="v2">Combined view</a>. JSON: <a href="api/graph">/api/graph</a>, <a href="api/deliveries">/api/deliveries</a>.</p>
<h2>Installations</h2>
${table(["Account", "Status", "Token", "Checked", "Error"], s.installations.map((i) => [i.account_login, i.status, i.token_status, i.token_checked_at ?? "", [i.token_error, i.note].filter(Boolean).join("; ")]))}
<h2>Publishers</h2>
${table(["Publisher", "Signal", "Last tag", "Last release", "Poll"], s.publishers.map((p) => [p.name, p.source === "github" && p.installation_id !== null ? "webhook" : `poll (${p.source})`, p.last_tag ?? "", p.last_release_at ?? "", [p.poll_status, p.poll_error].filter(Boolean).join(": ")]))}
<h2>Subscriptions</h2>
${table(["Subscriber", "Publisher", ["Subscribed via", VIA_TIP], ["Releases followed", FOLLOWS_TIP], ["Dispatch", DISPATCH_TIP]], s.subscriptions.map((x) => [x.subscriber, x.publisher_name, viaLabel(x), followsLabel(x.line), x.dispatch ? chooseEventType({ eventType: x.event_type, events: JSON.parse(x.events) as string[] }, env.DEFAULT_EVENT_TYPE || "upstream-release") : "polling only"]))}
${LEGEND}
<h2>Recent deliveries</h2>
${table(["#", "Release", "Subscriber", "Event", "Status", "Attempts", "Last error", "Updated"], s.deliveries.slice(0, 50).map((d) => [d.id, `${d.publisher} ${d.tag}`, d.subscriber, d.event_type, d.status, d.attempts, d.last_error ?? "", d.updated_at]))}`,
  );
}

const repoUrl = (fullName: string) => `https://github.com/${fullName}`;
const avatar = (owner: string) =>
  `<img class="avatar" src="https://github.com/${encodeURIComponent(owner)}.png?size=40" width="20" height="20" alt="" loading="lazy" referrerpolicy="no-referrer">`;
const link = (url: string, text: string) => `<a href="${h(url)}">${h(text)}</a>`;

function publisherCell(p: PublisherRow): string {
  if (p.source === "npm") return `<span class="who">${ICONS.npm}${link(`https://www.npmjs.com/package/${p.name}`, p.name)}</span>`;
  if (p.source === "dub") return `<span class="who">${ICONS.dub}${link(`https://code.dlang.org/packages/${p.name.split(":")[0]}`, p.name)}</span>`;
  return `<span class="who">${avatar(p.name.split("/")[0])}${ICONS.github}${link(repoUrl(p.name), p.name)}</span>`;
}

function repoCell(fullName: string): string {
  return `<span class="who">${avatar(fullName.split("/")[0])}${link(repoUrl(fullName), fullName)}</span>`;
}

/**
 * Combined view (/v2): one row per publisher, with its subscribers in a nested table underneath.
 * Avatars are the owner's GitHub avatar; ecosystem marks are inline Simple Icons (CC0).
 */
export async function statusPageCombined(req: Request, env: Env): Promise<Response> {
  const s = await load(req, env);
  if (s instanceof Response) return s;
  const name = `${env.BROKER_NAME || "packagehub"} release broker`;
  const display = new Map(s.repositories.map((r) => [r.full_name, r.display_name]));
  const lastDelivery = new Map<string, Snapshot["deliveries"][number]>();
  for (const d of s.deliveries) {
    const k = `${d.publisher}->${d.subscriber}`;
    if (!lastDelivery.has(k)) lastDelivery.set(k, d);
  }
  const matched = new Set<number>();
  const rows = s.publishers
    .map((p) => {
      const subs = s.subscriptions.filter((x) => subscriptionMatches(x, p, env));
      subs.forEach((x) => matched.add(x.id));
      return { p, subs };
    })
    .filter(({ p, subs }) => subs.length > 0 || p.last_tag !== null);

  const signal = (p: PublisherRow) =>
    p.source === "github" && p.installation_id !== null
      ? `<span class="sig">${ICONS.webhook}release webhook</span>`
      : `<span class="sig">${ICONS.poll}polled every 15 min</span>`;

  const subTable = (p: PublisherRow, subs: SubscriptionRow[]) =>
    subs.length === 0
      ? `<p class="empty">No subscribers yet.</p>`
      : `<table class="subs"><thead><tr><th>Subscriber</th><th title="${h(VIA_TIP)}">Subscribed via</th><th title="${h(FOLLOWS_TIP)}">Releases followed</th><th title="${h(DISPATCH_TIP)}">Dispatch</th><th>Last delivery</th></tr></thead><tbody>${subs
          .map((x) => {
            const d = lastDelivery.get(`${p.key}->${x.subscriber}`);
            const event = chooseEventType({ eventType: x.event_type, events: JSON.parse(x.events) as string[] }, env.DEFAULT_EVENT_TYPE || "upstream-release");
            return `<tr><td>${repoCell(display.get(x.subscriber) ?? x.subscriber)}</td><td><span class="sig">${x.origin === "topic" ? ICONS.topic : ICONS.kdl}${h(viaLabel(x))}</span></td><td>${h(followsLabel(x.line))}</td><td>${x.dispatch ? `<code>${h(event)}</code>` : "polling only"}</td><td>${
              d ? `<span class="st st-${h(d.status)}">${h(d.status)}</span> ${h(d.tag)}${d.last_error ? ` <span class="err">${h(d.last_error)}</span>` : ""}` : "none yet"
            }</td></tr>`;
          })
          .join("")}</tbody></table>`;

  const body = rows.length
    ? `<table class="pubs"><thead><tr><th>Publisher</th><th>Signal</th><th>Latest release</th><th>Subscribers</th></tr></thead>${rows
        .map(
          ({ p, subs }) =>
            `<tbody class="pub"><tr class="pub-row"><td>${publisherCell(p)}</td><td>${signal(p)}</td><td>${h(p.last_tag ?? "none yet")}${p.last_release_at ? ` <span class="when">${h(p.last_release_at.slice(0, 16).replace("T", " "))} UTC</span>` : ""}</td><td>${subs.length}</td></tr><tr class="sub-row"><td colspan="4">${subTable(p, subs)}</td></tr></tbody>`,
        )
        .join("")}</table>`
    : `<p class="empty">No publishers with subscribers yet.</p>`;
  const unmatched = s.subscriptions.filter((x) => !matched.has(x.id));

  return page(
    `${name}: combined view`,
    `a{color:inherit;text-decoration:none}a:hover,a:focus-visible{text-decoration:underline}
.who,.sig{display:inline-flex;align-items:center;gap:.4rem}.icon{flex:none;opacity:.8}
.avatar{border-radius:4px;flex:none;background:var(--line)}
.pub-row td{border-bottom:none;font-weight:600;padding-top:.75rem}.pub-row td .sig,.pub-row .when{font-weight:400}
.sub-row>td{padding:0 0 .75rem 2.2rem}
table.subs{background:var(--sub);border-left:3px solid var(--line);font-size:13px}table.subs th{font-weight:600;color:var(--muted)}
.when,.err{color:var(--muted);font-size:12px}.st{font-weight:600}.st-delivered{color:#1a7f37}.st-failed{color:#cf222e}.st-retrying,.st-pending,.st-sending{color:#9a6700}
@media (prefers-color-scheme:dark){.st-delivered{color:#3fb950}.st-failed{color:#f85149}.st-retrying,.st-pending,.st-sending{color:#d29922}}`,
    `<h1>${h(name)}: combined view</h1>
<p class="lead">Each publisher with the repositories subscribed to it. <a href="./">Separate tables</a>. Scheduled polling in each subscriber is the fallback plan.</p>
${body}
${unmatched.length ? `<h2>Subscriptions without a known publisher</h2><p class="empty">${unmatched.map((x) => h(`${x.subscriber} → ${x.publisher_name} (${viaLabel(x)})`)).join("<br>")}</p>` : ""}
${LEGEND}`,
  );
}
