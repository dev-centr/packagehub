import { loadSnapshot, readAccess, Snapshot, subscriptionMatches, VERSION } from "./api";
import type { PublisherRow, SubscriptionRow } from "./db";
import type { Env } from "./env";
import { BRAND_MARK_SVG, FLOW_DIAGRAM_SVG, ICONS, MOON_ICON, SUN_ICON } from "./icons";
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
const DISPATCH_TIP =
  "The repository_dispatch event type the subscriber receives, or \"polling only\" when its subscriptions.kdl has no dispatch node.";

const DOCS_URL = "https://dev-centr.github.io/packagehub/docs/";
const STORE_URL = "https://packagehub.dev";
const REPO_URL = "https://github.com/dev-centr/packagehub";
const BROKER_ORIGIN = "https://broker.packagehub.dev";

const BASE_CSS = `:root{
  color-scheme:light;
  --bg:#f6f7f9;--surface:#ffffff;--surface-2:#eef1f6;--text:#16191f;--muted:#545c6b;
  --border:#d5dae3;--border-strong:#c4cad4;--accent:#2f5bd3;--accent-text:#ffffff;--accent-soft:#e4ebfc;--link:#234bb8;
  --code-bg:#f0f2f6;--focus:#1d4ed8;--ok:#166534;--ok-soft:#e6f4ea;--warn:#9a6700;--warn-soft:#fff6e0;--err:#b91c1c;--err-soft:#fee2e2;
  --hero-edge:linear-gradient(180deg,hsl(232.4 72.3% 53.6%) 0%,hsl(227.1 65.6% 52.7%) 25%,hsl(358.6 90.8% 51.3%) 50%,hsl(216.4 81.7% 42.2%) 75%,hsl(232.4 70.8% 35.3%) 100%);
  --bg-dot:rgb(22 25 31 / 0.065);--dot-grid:rgb(47 91 211 / 0.085);--shadow-offset:rgb(22 25 31 / 0.07);
  --radius:10px;--font:system-ui,-apple-system,"Segoe UI",Roboto,Ubuntu,sans-serif;
  --mono:ui-monospace,"Cascadia Code","SFMono-Regular",Menlo,Consolas,monospace;
}
@media (prefers-color-scheme:dark){
  :root{
    color-scheme:dark;
    --bg:#0f1218;--surface:#171b23;--surface-2:#1f2530;--text:#e8ebf1;--muted:#a3abba;
    --border:#2e3544;--border-strong:#3e4758;--accent:#6d93f2;--accent-text:#0b1020;--accent-soft:#1f2b4a;--link:#8fb0ff;
    --code-bg:#121620;--focus:#9db8ff;--ok:#7ee787;--ok-soft:#162b1c;--warn:#f0b429;--warn-soft:#2b2414;--err:#f87171;--err-soft:#341717;
    --hero-edge:linear-gradient(180deg,hsl(232.4 80% 68%) 0%,hsl(227.1 73% 67%) 25%,hsl(358.6 95% 59%) 50%,hsl(216.4 89% 58%) 75%,hsl(232.4 78% 52%) 100%);
    --bg-dot:rgb(232 235 241 / 0.055);--dot-grid:rgb(143 176 255 / 0.09);--shadow-offset:rgb(0 0 0 / 0.42);
  }
}
/* Zero-JS manual theme flip: inverts the active OS color scheme cleanly. */
:root:has(#theme-flip:checked){
  color-scheme:dark;
  --bg:#0f1218;--surface:#171b23;--surface-2:#1f2530;--text:#e8ebf1;--muted:#a3abba;
  --border:#2e3544;--border-strong:#3e4758;--accent:#6d93f2;--accent-text:#0b1020;--accent-soft:#1f2b4a;--link:#8fb0ff;
  --code-bg:#121620;--focus:#9db8ff;--ok:#7ee787;--ok-soft:#162b1c;--warn:#f0b429;--warn-soft:#2b2414;--err:#f87171;--err-soft:#341717;
  --hero-edge:linear-gradient(180deg,hsl(232.4 80% 68%) 0%,hsl(227.1 73% 67%) 25%,hsl(358.6 95% 59%) 50%,hsl(216.4 89% 58%) 75%,hsl(232.4 78% 52%) 100%);
  --bg-dot:rgb(232 235 241 / 0.055);--dot-grid:rgb(143 176 255 / 0.09);--shadow-offset:rgb(0 0 0 / 0.42);
}
@media (prefers-color-scheme:dark){
  :root:has(#theme-flip:checked){
    color-scheme:light;
    --bg:#f6f7f9;--surface:#ffffff;--surface-2:#eef1f6;--text:#16191f;--muted:#545c6b;
    --border:#d5dae3;--border-strong:#c4cad4;--accent:#2f5bd3;--accent-text:#ffffff;--accent-soft:#e4ebfc;--link:#234bb8;
    --code-bg:#f0f2f6;--focus:#1d4ed8;--ok:#166534;--ok-soft:#e6f4ea;--warn:#9a6700;--warn-soft:#fff6e0;--err:#b91c1c;--err-soft:#fee2e2;
    --hero-edge:linear-gradient(180deg,hsl(232.4 72.3% 53.6%) 0%,hsl(227.1 65.6% 52.7%) 25%,hsl(358.6 90.8% 51.3%) 50%,hsl(216.4 81.7% 42.2%) 75%,hsl(232.4 70.8% 35.3%) 100%);
    --bg-dot:rgb(22 25 31 / 0.065);--dot-grid:rgb(47 91 211 / 0.085);--shadow-offset:rgb(22 25 31 / 0.07);
  }
}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{
  margin:0;min-height:100vh;display:flex;flex-direction:column;
  background-color:var(--bg);background-image:radial-gradient(var(--bg-dot) 1px,transparent 1px);background-size:22px 22px;
  color:var(--text);font:15.5px/1.55 var(--font);-webkit-font-smoothing:antialiased;
}
a{color:var(--link);text-underline-offset:2px}
a:focus-visible,summary:focus-visible,.theme-toggle:focus-visible,.btn:focus-visible,.tab:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
code,pre{font-family:var(--mono);font-size:0.86rem}
code{background:var(--code-bg);padding:0.12em 0.38em;border-radius:5px}
pre{margin:0;padding:0.8rem 0.95rem;background:var(--code-bg);border:1px solid var(--border);border-radius:8px;overflow-x:auto;line-height:1.45}
pre code{background:transparent;padding:0;font-size:0.81rem}
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.skip{position:absolute;left:-999px;top:8px;background:var(--surface);color:var(--text);padding:8px 12px;border:1px solid var(--border);border-radius:8px;z-index:20}
.skip:focus{left:16px}

.site-header{background:var(--surface);border-bottom:1px solid var(--border);position:sticky;top:0;z-index:10}
.bar{max-width:74rem;margin:0 auto;padding:0 1.25rem;min-height:58px;display:flex;align-items:center;gap:0.75rem}
.brand{display:inline-flex;align-items:center;gap:0.625rem;color:var(--text);text-decoration:none;font-weight:700;letter-spacing:-0.02em;margin-right:auto;white-space:nowrap}
.brand-mark{display:inline-grid;place-items:center;width:30px;height:30px;border-radius:8px;overflow:hidden;flex:none}
.brand-mark svg{width:30px;height:30px;display:block}
.brand-sub{color:var(--muted);font-weight:500;letter-spacing:0}
.nav-inline{display:flex;align-items:center;gap:0.15rem}
.nav-inline a{color:var(--text);text-decoration:none;padding:0.45rem 0.7rem;border-radius:8px;font-size:0.92rem;font-weight:500;min-height:38px;display:inline-flex;align-items:center;white-space:nowrap}
.nav-inline a:hover,.nav-inline a[aria-current="page"]{background:var(--surface-2)}
.nav-inline a[aria-current="page"]{font-weight:650;color:var(--link)}
.theme-toggle{
  background:transparent;color:var(--text);border:1px solid var(--border);border-radius:8px;
  width:38px;height:38px;display:inline-grid;place-items:center;cursor:pointer;flex:none;
}
.theme-toggle:hover{background:var(--surface-2)}
.theme-icon{display:block}
:root .icon-sun{display:none}:root .icon-moon{display:block}
@media (prefers-color-scheme:dark){:root .icon-sun{display:block}:root .icon-moon{display:none}}
:root:has(#theme-flip:checked) .icon-sun{display:block}:root:has(#theme-flip:checked) .icon-moon{display:none}
@media (prefers-color-scheme:dark){:root:has(#theme-flip:checked) .icon-sun{display:none}:root:has(#theme-flip:checked) .icon-moon{display:block}}
#theme-flip:focus-visible + .site-header .theme-toggle{outline:2px solid var(--focus);outline-offset:2px}

main{flex:1;width:100%;max-width:74rem;margin:0 auto;padding:1.75rem 1.25rem 3rem}

.hero{
  position:relative;overflow:hidden;background:var(--surface);background-image:radial-gradient(var(--dot-grid) 1px,transparent 1px);background-size:18px 18px;
  border:1px solid var(--border-strong);border-radius:16px 8px 14px 10px;padding:1.75rem 1.75rem 1.5rem 2rem;box-shadow:4px 4px 0 var(--shadow-offset);
}
.hero::before{content:"";position:absolute;inset:0 auto 0 0;width:5px;background:var(--hero-edge);pointer-events:none}
.hero-compact{padding:1.35rem 1.5rem 1.25rem 1.8rem}
.eyebrow{
  display:inline-flex;align-items:center;gap:0.45rem;font-size:0.78rem;font-weight:650;letter-spacing:0.02em;
  color:var(--link);background:var(--accent-soft);border:1px solid var(--border);border-radius:999px;padding:0.2rem 0.65rem;margin:0 0 0.75rem;
}
.hero h1{margin:0 0 0.55rem;font-size:clamp(1.6rem,3vw,2.2rem);line-height:1.18;letter-spacing:-0.028em;max-width:26ch}
.hero-compact h1{font-size:clamp(1.35rem,2.4vw,1.75rem);max-width:none}
.lede{margin:0 0 1.15rem;color:var(--muted);font-size:1.02rem;max-width:66ch}
.hero-actions{display:flex;flex-wrap:wrap;gap:0.6rem;margin-bottom:1.35rem}
.hero-compact .hero-actions{margin-bottom:0}
.btn{
  display:inline-flex;align-items:center;justify-content:center;gap:0.4rem;min-height:40px;padding:0.5rem 0.95rem;
  border-radius:8px;border:1px solid var(--border-strong);background:var(--surface);color:var(--text);
  font:inherit;font-size:0.92rem;font-weight:600;text-decoration:none;
}
.btn:hover{background:var(--surface-2);text-decoration:none}
.btn-primary{background:var(--accent);border-color:var(--accent);color:var(--accent-text)}
.btn-primary:hover{filter:brightness(1.07);background:var(--accent)}

.flow-wrap{
  margin-top:0.25rem;padding:0.9rem 1rem 0.75rem;border:1px solid var(--border);border-radius:10px;background:var(--bg);
}
.flow-svg{display:block;width:100%;height:auto;font-family:var(--font)}

.stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0.85rem;margin:1.25rem 0 0}
.stat{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:0.95rem 1.05rem}
.stat-label{margin:0;font-size:0.8rem;font-weight:600;color:var(--muted)}
.stat-val{margin:0.2rem 0 0.1rem;font-size:1.6rem;font-weight:750;letter-spacing:-0.02em;line-height:1.1;font-variant-numeric:tabular-nums}
.stat-sub{margin:0;font-size:0.78rem;color:var(--muted)}

.idle-note{
  margin:1rem 0 0;padding:0.75rem 1rem;border-radius:var(--radius);border:1px solid var(--border);background:var(--surface-2);
  color:var(--muted);font-size:0.9rem;display:flex;align-items:center;gap:0.55rem;flex-wrap:wrap;
}
.dot-live{width:8px;height:8px;border-radius:50%;background:var(--ok);display:inline-block;flex:none}

section.block{margin-top:2.25rem}
.sec-head{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:0.5rem 1rem;margin-bottom:0.85rem}
.sec-head h2{margin:0;font-size:1.25rem;letter-spacing:-0.018em}
.sec-head p{margin:0;color:var(--muted);font-size:0.92rem}

.steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1rem}
.step{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:1.1rem 1.15rem;display:flex;flex-direction:column;gap:0.6rem;min-width:0}
.step-num{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:999px;background:var(--accent-soft);color:var(--link);font-size:0.82rem;font-weight:700;flex:none}
.step-head{display:flex;align-items:center;gap:0.55rem}
.step-head h3{margin:0;font-size:1rem;letter-spacing:-0.01em}
.step p{margin:0;font-size:0.9rem;color:var(--muted)}
.steps-note{margin:0.85rem 0 0;font-size:0.88rem;color:var(--muted)}

.view-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.6rem 1rem;margin-bottom:1rem}
.tabs{display:inline-flex;background:var(--surface-2);border:1px solid var(--border);border-radius:8px;padding:3px;gap:2px}
.tab{padding:0.35rem 0.75rem;border-radius:6px;font-size:0.86rem;font-weight:600;color:var(--muted);text-decoration:none}
.tab:hover{color:var(--text)}
.tab[aria-current="page"]{background:var(--surface);color:var(--text);box-shadow:0 1px 2px var(--shadow-offset)}
.api-links{display:flex;flex-wrap:wrap;align-items:center;gap:0.45rem 0.75rem;font-size:0.84rem;color:var(--muted)}
.api-links a{text-decoration:none;font-family:var(--mono);font-size:0.8rem}
.api-links a:hover{text-decoration:underline}

.panels{display:flex;flex-direction:column;gap:1rem}
.panel{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);overflow:hidden}
.panel-head{display:flex;align-items:center;justify-content:space-between;gap:0.75rem;padding:0.8rem 1rem;border-bottom:1px solid var(--border);background:var(--surface-2)}
.panel-head h3{margin:0;font-size:0.96rem;display:flex;align-items:center;gap:0.45rem}
.count-pill{font-size:0.75rem;font-weight:650;color:var(--muted);background:var(--surface);border:1px solid var(--border);border-radius:999px;padding:0.1rem 0.5rem;font-variant-numeric:tabular-nums}
.panel-body{padding:0.95rem 1rem}
.table-wrap{overflow-x:auto}
table{border-collapse:collapse;width:100%;font-size:0.88rem}
th,td{border-bottom:1px solid var(--border);padding:0.55rem 0.75rem;text-align:left;vertical-align:top}
tbody tr:last-child td{border-bottom:none}
th{font-size:0.78rem;font-weight:650;color:var(--muted);background:var(--surface-2);white-space:nowrap}
th[title]{text-decoration:underline dotted;cursor:help}
.empty{margin:0;color:var(--muted);font-size:0.9rem}

.pill{display:inline-flex;align-items:center;padding:0.12rem 0.5rem;border-radius:999px;font-size:0.76rem;font-weight:650;border:1px solid var(--border);background:var(--surface-2);color:var(--muted);white-space:nowrap}
.pill-ok{color:var(--ok);background:var(--ok-soft);border-color:color-mix(in srgb,var(--ok) 35%,transparent)}
.pill-warn{color:var(--warn);background:var(--warn-soft);border-color:color-mix(in srgb,var(--warn) 35%,transparent)}
.pill-err{color:var(--err);background:var(--err-soft);border-color:color-mix(in srgb,var(--err) 35%,transparent)}

.glossary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0.85rem;margin-top:1.1rem}
.gloss{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:0.85rem 1rem}
.gloss dt{font-size:0.84rem;font-weight:700;margin:0 0 0.25rem}
.gloss dd{margin:0;font-size:0.84rem;color:var(--muted);line-height:1.45}

.site-footer{margin-top:auto;border-top:1px solid var(--border);background:var(--surface)}
.foot-inner{max-width:74rem;margin:0 auto;padding:1.25rem;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.75rem 1.5rem;font-size:0.86rem;color:var(--muted)}
.foot-links{display:flex;flex-wrap:wrap;gap:0.5rem 1.15rem}
.foot-links a{color:var(--muted);text-decoration:none}
.foot-links a:hover{color:var(--text);text-decoration:underline}

@media (max-width:900px){
  .stats{grid-template-columns:repeat(2,minmax(0,1fr))}
  .steps,.glossary{grid-template-columns:minmax(0,1fr)}
}
@media (max-width:680px){
  .bar{flex-wrap:wrap;padding:0.6rem 1rem;gap:0.5rem}
  .nav-inline{order:3;width:100%;overflow-x:auto;padding-bottom:0.2rem}
  .hero{padding:1.25rem 1.1rem 1.15rem 1.35rem}
  main{padding:1.25rem 0.9rem 2.25rem}
  .stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:0.65rem}
}`;

const COMBINED_CSS = `.who,.sig{display:inline-flex;align-items:center;gap:0.4rem}
.icon{flex:none;opacity:0.82}
.avatar{border-radius:4px;flex:none;background:var(--border)}
.pub-link{color:var(--text);text-decoration:none;font-weight:600}
.pub-link:hover,.pub-link:focus-visible{text-decoration:underline;color:var(--link)}
.pub-row td{border-bottom:none;font-weight:600;padding-top:0.85rem;background:var(--surface)}
.pub-row td .sig,.pub-row .when{font-weight:400}
.sub-row>td{padding:0 1rem 0.9rem 2.25rem;background:var(--surface)}
table.subs{background:var(--surface-2);border-left:3px solid var(--accent);border-radius:0 6px 6px 0;font-size:0.84rem;overflow:hidden}
table.subs th{background:transparent;color:var(--muted)}
.when,.err{color:var(--muted);font-size:0.8rem}
.st{font-weight:650}
.st-delivered{color:var(--ok)}
.st-failed{color:var(--err)}
.st-retrying,.st-pending,.st-sending{color:var(--warn)}`;

const GLOSSARY_HTML = `<dl class="glossary" aria-label="Column guide">
<div class="gloss"><dt>Subscribed via</dt><dd>${h(VIA_TIP)}</dd></div>
<div class="gloss"><dt>Releases followed</dt><dd>${h(FOLLOWS_TIP)}</dd></div>
<div class="gloss"><dt>Dispatch</dt><dd>${h(DISPATCH_TIP)}</dd></div>
</dl>`;

function renderPage(opts: {
  title: string;
  description: string;
  path: string;
  activeNav: "overview" | "combined";
  extraCss?: string;
  body: string;
}): Response {
  const canonical = `${BROKER_ORIGIN}${opts.path}`;
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(opts.title)}</title>
<meta name="description" content="${h(opts.description)}">
<meta name="color-scheme" content="light dark">
<link rel="canonical" href="${h(canonical)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta property="og:title" content="${h(opts.title)}">
<meta property="og:description" content="${h(opts.description)}">
<meta property="og:url" content="${h(canonical)}">
<meta property="og:site_name" content="PackageHub Release Broker">
<style>
${BASE_CSS}
${opts.extraCss ?? ""}
</style>
</head>
<body>
<input type="checkbox" id="theme-flip" class="sr-only" aria-label="Toggle color theme">
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <div class="bar">
    <a class="brand" href="/">
      <span class="brand-mark" aria-hidden="true">${BRAND_MARK_SVG}</span>
      <span>PackageHub <span class="brand-sub">Release Broker</span></span>
    </a>
    <nav class="nav-inline" aria-label="Main">
      <a href="/"${opts.activeNav === "overview" ? ' aria-current="page"' : ""}>Overview</a>
      <a href="/v2"${opts.activeNav === "combined" ? ' aria-current="page"' : ""}>By publisher</a>
      <a href="${STORE_URL}">Library Store</a>
      <a href="${DOCS_URL}">Docs</a>
      <a href="/api/graph">JSON API</a>
    </nav>
    <label for="theme-flip" class="theme-toggle" title="Toggle light / dark theme" aria-label="Toggle light or dark theme">${SUN_ICON}${MOON_ICON}</label>
  </div>
</header>
<main id="main">
${opts.body}
</main>
<footer class="site-footer">
  <div class="foot-inner">
    <span>PackageHub Release Broker v${h(VERSION)} · Cloudflare free plan · Zero-JS status page</span>
    <nav class="foot-links" aria-label="Footer">
      <a href="${STORE_URL}">Library Store</a>
      <a href="/">Overview</a>
      <a href="/v2">By publisher</a>
      <a href="/api/graph">/api/graph</a>
      <a href="/api/deliveries">/api/deliveries</a>
      <a href="/api/health">/api/health</a>
      <a href="${REPO_URL}">GitHub</a>
      <a href="https://devcentr.org">devcentr.org</a>
    </nav>
  </div>
</footer>
</body>
</html>
`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

async function load(req: Request, env: Env): Promise<Snapshot | Response> {
  const access = readAccess(req, env);
  if (!access.ok) return new Response("Unauthorized", { status: 401, headers: { "www-authenticate": "Bearer" } });
  return loadSnapshot(env, access.includePrivate, 200);
}

function statusPill(value: string): string {
  const v = value.toLowerCase();
  const cls =
    v === "ok" || v === "active" || v === "delivered" || v === "present"
      ? "pill pill-ok"
      : v === "failed" || v === "error" || v === "missing" || v === "not-allowed"
        ? "pill pill-err"
        : v === "retrying" || v === "pending" || v === "sending" || v === "baseline"
          ? "pill pill-warn"
          : "pill";
  return `<span class="${cls}">${h(value)}</span>`;
}

function panel(title: string, count: number, head: (string | [string, string])[], rows: string[][], emptyMsg: string): string {
  const inner = rows.length
    ? `<div class="table-wrap"><table><thead><tr>${head
        .map((c) => (Array.isArray(c) ? `<th title="${h(c[1])}">${h(c[0])}</th>` : `<th>${h(c)}</th>`))
        .join("")}</tr></thead><tbody>${rows
        .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`)
        .join("")}</tbody></table></div>`
    : `<div class="panel-body"><p class="empty">${h(emptyMsg)}</p></div>`;
  return `<div class="panel"><div class="panel-head"><h3>${h(title)} <span class="count-pill">${count}</span></h3></div>${inner}</div>`;
}

/**
 * Primary human-readable overview page (`/`): explains what the broker is, shows the
 * 3-stage pipeline visually, walks through connecting in 3 steps, and displays live tables.
 */
export async function statusPage(req: Request, env: Env): Promise<Response> {
  const s = await load(req, env);
  if (s instanceof Response) return s;
  const brokerName = env.BROKER_NAME || "packagehub";
  const pageTitle = `${brokerName} release broker`;
  const isIdle = s.installations.length === 0 && s.publishers.length === 0;

  const kdlSample = `subscriptions version=1 {
  subscribe publisher="owner/lib" {
    line "1"        // optional prefix
    dispatch        // push on release
  }
}`;
  const ymlSample = `on:
  repository_dispatch:
    types: [upstream-release]
  schedule:
    - cron: '17 */6 * * *'`;

  const idleNote = isIdle
    ? `<p class="idle-note"><span class="dot-live" aria-hidden="true"></span><strong>Online &amp; waiting for connections.</strong> No repositories have installed the GitHub App yet — the tables below populate automatically as soon as the first repo connects.</p>`
    : "";

  const statsHtml = `<div class="stats" aria-label="Live broker summary">
  <div class="stat"><p class="stat-label">Installations</p><p class="stat-val">${s.installations.length}</p><p class="stat-sub">GitHub orgs &amp; accounts</p></div>
  <div class="stat"><p class="stat-label">Publishers watched</p><p class="stat-val">${s.publishers.length}</p><p class="stat-sub">GitHub, npm &amp; DUB</p></div>
  <div class="stat"><p class="stat-label">Active subscriptions</p><p class="stat-val">${s.subscriptions.length}</p><p class="stat-sub">Opted-in repo links</p></div>
  <div class="stat"><p class="stat-label">Recent deliveries</p><p class="stat-val">${s.deliveries.length}</p><p class="stat-sub">Dispatches recorded</p></div>
</div>`;

  const stepsHtml = `<section class="block" id="how-it-works">
  <div class="sec-head">
    <h2>Connect a repository in 3 steps</h2>
    <p>Works for GitHub releases (instant webhook) and npm or DUB packages (polled every 15 min).</p>
  </div>
  <div class="steps">
    <div class="step">
      <div class="step-head"><span class="step-num">1</span><h3>Install the GitHub App</h3></div>
      <p>Install the PackageHub Release Broker App on the publisher and/or subscriber repositories you want to connect. Short-lived installation tokens replace shared personal access tokens.</p>
    </div>
    <div class="step">
      <div class="step-head"><span class="step-num">2</span><h3>Declare subscriptions</h3></div>
      <p>Add <code>.github/subscriptions.kdl</code> to your subscriber repo (or add a <code>subscribes-&lt;repo&gt;</code> topic for same-owner publishers).</p>
      <pre><code>${h(kdlSample)}</code></pre>
    </div>
    <div class="step">
      <div class="step-head"><span class="step-num">3</span><h3>Listen in GitHub Actions</h3></div>
      <p>Trigger your workflow on <code>repository_dispatch</code> and keep a scheduled poll as your public fallback.</p>
      <pre><code>${h(ymlSample)}</code></pre>
    </div>
  </div>
  <p class="steps-note">Every delivery is logged with status and automatic backoff retries. Running on Cloudflare Workers + D1 free plan — open to everyone with light per-installation limits. See the <a href="${DOCS_URL}">documentation</a> for full setup details.</p>
</section>`;

  const liveHtml = `<section class="block" id="live-status">
  <div class="sec-head">
    <h2>Live broker activity</h2>
    <p>Real-time snapshot of connected accounts, tracked publishers, subscriptions, and delivery attempts.</p>
  </div>
  <div class="view-bar">
    <nav class="tabs" aria-label="Status view">
      <a class="tab" href="/" aria-current="page">All tables</a>
      <a class="tab" href="/v2">Grouped by publisher</a>
    </nav>
    <div class="api-links">
      <span>JSON:</span>
      <a href="/api/health">/api/health</a>
      <a href="/api/graph">/api/graph</a>
      <a href="/api/publishers">/api/publishers</a>
      <a href="/api/deliveries">/api/deliveries</a>
    </div>
  </div>
  <div class="panels">
    ${panel(
      "Installations",
      s.installations.length,
      ["Account", "Status", "Token", "Checked", "Error"],
      s.installations.map((i) => [
        h(i.account_login),
        statusPill(i.status),
        statusPill(i.token_status),
        h(i.token_checked_at ?? "—"),
        h([i.token_error, i.note].filter(Boolean).join("; ") || "—"),
      ]),
      "No GitHub App installations yet. Connected orgs and token health appear here.",
    )}
    ${panel(
      "Publishers",
      s.publishers.length,
      ["Publisher", "Signal", "Last tag", "Last release", "Poll"],
      s.publishers.map((p) => [
        `<strong>${h(p.name)}</strong>`,
        h(p.source === "github" && p.installation_id !== null ? "webhook" : `poll (${p.source})`),
        p.last_tag ? `<code>${h(p.last_tag)}</code>` : "—",
        h(p.last_release_at ?? "—"),
        h([p.poll_status, p.poll_error].filter(Boolean).join(": ") || "—"),
      ]),
      "No publishers tracked yet. Upstream GitHub repos, npm packages, and DUB packages appear here.",
    )}
    ${panel(
      "Subscriptions",
      s.subscriptions.length,
      ["Subscriber", "Publisher", ["Subscribed via", VIA_TIP], ["Releases followed", FOLLOWS_TIP], ["Dispatch", DISPATCH_TIP]],
      s.subscriptions.map((x) => [
        h(x.subscriber),
        h(x.publisher_name),
        h(viaLabel(x)),
        h(followsLabel(x.line)),
        x.dispatch
          ? `<code>${h(chooseEventType({ eventType: x.event_type, events: JSON.parse(x.events) as string[] }, env.DEFAULT_EVENT_TYPE || "upstream-release"))}</code>`
          : "polling only",
      ]),
      "No subscriptions declared yet. Repositories using .github/subscriptions.kdl or subscribes-<repo> topics appear here.",
    )}
    ${panel(
      "Recent deliveries",
      s.deliveries.length,
      ["#", "Release", "Subscriber", "Event", "Status", "Attempts", "Last error", "Updated"],
      s.deliveries.slice(0, 50).map((d) => [
        h(d.id),
        `${h(d.publisher)} <code>${h(d.tag)}</code>`,
        h(d.subscriber),
        `<code>${h(d.event_type)}</code>`,
        statusPill(d.status),
        h(d.attempts),
        h(d.last_error ?? "—"),
        h(d.updated_at),
      ]),
      "No deliveries sent yet. Dispatched repository_dispatch events and retry states appear here.",
    )}
  </div>
  ${GLOSSARY_HTML}
</section>`;

  return renderPage({
    title: pageTitle,
    description:
      "Trigger your repository's GitHub Actions workflow whenever an upstream GitHub repo, npm package, or DUB package publishes a new release.",
    path: "/",
    activeNav: "overview",
    body: `<section class="hero">
  <p class="eyebrow">PackageHub Release Broker · v${h(VERSION)} · Free &amp; open</p>
  <h1>Run your repo's CI whenever an upstream package releases.</h1>
  <p class="lede">GitHub has no built-in way to subscribe one repository to another's releases. This broker listens for upstream releases on GitHub, npm, and DUB and automatically sends a <code>repository_dispatch</code> event to every repo that opted in — no shared personal access tokens required.</p>
  <div class="hero-actions">
    <a class="btn btn-primary" href="#how-it-works">How to connect</a>
    <a class="btn" href="/v2">Grouped by publisher</a>
    <a class="btn" href="#live-status">Live broker activity</a>
  </div>
  <div class="flow-wrap">${FLOW_DIAGRAM_SVG}</div>
</section>
${statsHtml}
${idleNote}
${stepsHtml}
${liveHtml}`,
  });
}

const repoUrl = (fullName: string) => `https://github.com/${fullName}`;
const avatar = (owner: string) =>
  `<img class="avatar" src="https://github.com/${encodeURIComponent(owner)}.png?size=40" width="20" height="20" alt="" loading="lazy" referrerpolicy="no-referrer">`;
const link = (url: string, text: string) => `<a class="pub-link" href="${h(url)}">${h(text)}</a>`;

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
  const brokerName = env.BROKER_NAME || "packagehub";
  const pageTitle = `${brokerName} release broker: combined view`;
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
      : `<div class="table-wrap"><table class="subs"><thead><tr><th>Subscriber</th><th title="${h(VIA_TIP)}">Subscribed via</th><th title="${h(FOLLOWS_TIP)}">Releases followed</th><th title="${h(DISPATCH_TIP)}">Dispatch</th><th>Last delivery</th></tr></thead><tbody>${subs
          .map((x) => {
            const d = lastDelivery.get(`${p.key}->${x.subscriber}`);
            const event = chooseEventType(
              { eventType: x.event_type, events: JSON.parse(x.events) as string[] },
              env.DEFAULT_EVENT_TYPE || "upstream-release",
            );
            return `<tr><td>${repoCell(display.get(x.subscriber) ?? x.subscriber)}</td><td><span class="sig">${x.origin === "topic" ? ICONS.topic : ICONS.kdl}${h(viaLabel(x))}</span></td><td>${h(followsLabel(x.line))}</td><td>${x.dispatch ? `<code>${h(event)}</code>` : "polling only"}</td><td>${
              d
                ? `<span class="st st-${h(d.status)}">${h(d.status)}</span> ${h(d.tag)}${d.last_error ? ` <span class="err">${h(d.last_error)}</span>` : ""}`
                : "none yet"
            }</td></tr>`;
          })
          .join("")}</tbody></table></div>`;

  const bodyTable = rows.length
    ? `<div class="panel"><div class="table-wrap"><table class="pubs"><thead><tr><th>Publisher</th><th>Signal</th><th>Latest release</th><th>Subscribers</th></tr></thead>${rows
        .map(
          ({ p, subs }) =>
            `<tbody class="pub"><tr class="pub-row"><td>${publisherCell(p)}</td><td>${signal(p)}</td><td>${h(p.last_tag ?? "none yet")}${p.last_release_at ? ` <span class="when">${h(p.last_release_at.slice(0, 16).replace("T", " "))} UTC</span>` : ""}</td><td>${subs.length}</td></tr><tr class="sub-row"><td colspan="4">${subTable(p, subs)}</td></tr></tbody>`,
        )
        .join("")}</table></div></div>`
    : `<div class="panel"><div class="panel-body"><p class="empty">No publishers with subscribers yet. Install the GitHub App and add <code>.github/subscriptions.kdl</code> to see subscriptions grouped here.</p></div></div>`;

  const unmatched = s.subscriptions.filter((x) => !matched.has(x.id));

  return renderPage({
    title: pageTitle,
    description: "Every tracked publisher alongside the repositories subscribed to its releases via PackageHub Release Broker.",
    path: "/v2",
    activeNav: "combined",
    extraCss: COMBINED_CSS,
    body: `<section class="hero hero-compact">
  <p class="eyebrow">PackageHub Release Broker · v${h(VERSION)} · Combined view</p>
  <h1>Publishers &amp; Subscribers</h1>
  <p class="lede">Every tracked upstream publisher alongside the repositories subscribed to its releases. Scheduled polling in each subscriber remains the public fallback.</p>
  <div class="hero-actions">
    <a class="btn btn-primary" href="/">Overview &amp; setup guide</a>
    <a class="btn" href="/api/graph">JSON graph</a>
  </div>
</section>
<section class="block">
  <div class="view-bar">
    <nav class="tabs" aria-label="Status view">
      <a class="tab" href="/">All tables</a>
      <a class="tab" href="/v2" aria-current="page">Grouped by publisher</a>
    </nav>
    <div class="api-links">
      <span>${rows.length} publisher${rows.length === 1 ? "" : "s"} · ${s.subscriptions.length} subscription${s.subscriptions.length === 1 ? "" : "s"}</span>
    </div>
  </div>
  ${bodyTable}
  ${unmatched.length ? `<div class="panel" style="margin-top:1rem"><div class="panel-head"><h3>Subscriptions without a known publisher <span class="count-pill">${unmatched.length}</span></h3></div><div class="panel-body"><p class="empty">${unmatched.map((x) => h(`${x.subscriber} → ${x.publisher_name} (${viaLabel(x)})`)).join("<br>")}</p></div></div>` : ""}
  ${GLOSSARY_HTML}
</section>`,
  });
}
