export const SITE_CSS = `
:root {
  color-scheme: light;
  --bg: #f7f8fa; --surface: #ffffff; --surface-2: #eef1f6; --text: #16191f; --muted: #545c6b;
  --border: #d5dae3; --accent: #2f5bd3; --accent-text: #ffffff; --accent-soft: #e4ebfc; --link: #234bb8;
  --code-bg: #f0f2f6; --focus: #1d4ed8; --warn-bg: #fff6e0; --warn-border: #e0b347;
  --radius: 10px; --font: system-ui, -apple-system, "Segoe UI", Roboto, Ubuntu, sans-serif;
  --mono: ui-monospace, "Cascadia Code", "SFMono-Regular", Menlo, Consolas, monospace;
}
:root[data-theme="dark"] {
  color-scheme: dark;
  --bg: #0f1218; --surface: #171b23; --surface-2: #1f2530; --text: #e8ebf1; --muted: #a3abba;
  --border: #2e3544; --accent: #6d93f2; --accent-text: #0b1020; --accent-soft: #1f2b4a; --link: #8fb0ff;
  --code-bg: #121620; --focus: #9db8ff; --warn-bg: #2b2414; --warn-border: #8a6d22;
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; background: var(--bg); color: var(--text); font: 16px/1.55 var(--font); }
a { color: var(--link); text-underline-offset: 2px; }
a:focus-visible, button:focus-visible, summary:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
code, pre { font-family: var(--mono); font-size: 0.92em; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.skip { position: absolute; left: -999px; top: 8px; background: var(--surface); padding: 8px 12px; z-index: 10; }
.skip:focus { left: 16px; }
.icon { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; }
.icon-moon { fill: currentColor; stroke: none; }

.site-header { background: var(--surface); border-bottom: 1px solid var(--border); position: sticky; top: 0; z-index: 5; }
.bar { max-width: 1200px; margin: 0 auto; padding: 0 16px; min-height: 56px; display: flex; align-items: center; gap: 16px; }
.brand { display: flex; align-items: center; gap: 10px; color: var(--text); text-decoration: none; font-weight: 650; margin-right: auto; }
.brand-mark { display: inline-grid; place-items: center; width: 32px; height: 32px; border-radius: 8px; background: var(--accent); color: var(--accent-text); font-size: 13px; letter-spacing: 0.5px; }
.brand-sub { color: var(--muted); font-weight: 500; }
.nav-inline { display: flex; gap: 4px; }
.nav-inline a, .menu nav a { color: var(--text); text-decoration: none; padding: 8px 10px; border-radius: 8px; min-height: 40px; display: inline-flex; align-items: center; }
.nav-inline a:hover, .nav-inline a:focus-visible, .menu nav a:hover { background: var(--surface-2); text-decoration: underline; }
.menu { display: none; position: relative; }
.menu summary { list-style: none; cursor: pointer; padding: 8px 12px; border: 1px solid var(--border); border-radius: 8px; min-height: 40px; display: flex; align-items: center; }
.menu summary::-webkit-details-marker { display: none; }
.menu nav { position: absolute; right: 0; top: calc(100% + 6px); background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 6px; display: flex; flex-direction: column; min-width: 200px; box-shadow: 0 8px 24px rgb(0 0 0 / 0.15); }
.theme-toggle { background: transparent; color: var(--text); border: 1px solid var(--border); border-radius: 8px; width: 40px; height: 40px; display: grid; place-items: center; cursor: pointer; }
.theme-toggle:hover { background: var(--surface-2); }
:root[data-theme="dark"] .icon-moon, :root:not([data-theme="dark"]) .icon-sun { display: none; }

main { max-width: 1200px; margin: 0 auto; padding: 24px 16px 48px; }
.hero h1 { font-size: 2rem; line-height: 1.2; margin: 8px 0 6px; }
.lede { color: var(--muted); font-size: 1.08rem; margin: 0 0 16px; max-width: 70ch; }
.search { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0 24px; }
.search input, .search select { font: inherit; font-size: 16px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text); min-height: 44px; }
.search input { flex: 1 1 260px; }
.btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 44px; padding: 10px 16px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; font-weight: 600; text-decoration: none; cursor: pointer; }
.btn:hover { background: var(--surface-2); text-decoration: underline; }
.btn-primary { background: var(--accent); border-color: var(--accent); color: var(--accent-text); }
.btn-primary:hover { background: var(--accent); filter: brightness(1.08); }
.btn-small { min-height: 32px; padding: 4px 10px; font-size: 0.9rem; }

.browse { display: grid; grid-template-columns: 240px 1fr; gap: 24px; align-items: start; }
.filters { position: sticky; top: 72px; }
.filter-group { margin-bottom: 16px; }
.filter-group summary { font-weight: 650; cursor: pointer; padding: 6px 0; min-height: 32px; }
.pills { list-style: none; margin: 6px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.pill { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 4px 10px; border-radius: 999px; border: 1px solid var(--border); background: var(--surface); color: var(--text); text-decoration: none; font-size: 0.92rem; }
.pill:hover { border-color: var(--accent); text-decoration: underline; }
.pill.is-current { background: var(--accent-soft); border-color: var(--accent); font-weight: 650; }
.count { color: var(--muted); font-size: 0.82rem; }
.results-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 12px; justify-content: space-between; }
.results-head h2 { font-size: 1.15rem; margin: 0 0 12px; }
.cards { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; }
.card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 14px 16px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.card-top { display: flex; align-items: center; gap: 8px; justify-content: space-between; }
.card h3 { margin: 0; font-size: 1.08rem; overflow-wrap: anywhere; }
.card h3 a { color: var(--text); text-decoration: none; }
.card h3 a:hover { text-decoration: underline; }
.card-meta { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; color: var(--muted); font-size: 0.88rem; }
.card-meta span + span::before { content: "·"; margin-right: 6px; }
.card-summary { margin: 0; overflow-wrap: anywhere; }
.badge { font-size: 0.78rem; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--border); white-space: nowrap; }
.badge-accent { background: var(--accent-soft); border-color: var(--accent); }
.tags { list-style: none; margin: auto 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: 0.88rem; }
.tags a { color: var(--muted); display: inline-flex; min-height: 24px; align-items: center; }
.empty { color: var(--muted); }
.pager { display: flex; gap: 16px; align-items: center; margin-top: 20px; }
.clear { min-height: 24px; display: inline-flex; align-items: center; }

.crumbs ol { list-style: none; display: flex; flex-wrap: wrap; gap: 6px; padding: 0; margin: 0 0 12px; color: var(--muted); font-size: 0.92rem; }
.crumbs li + li::before { content: "/"; margin-right: 6px; }
.library-head h1 { font-size: 2rem; margin: 0 0 4px; overflow-wrap: anywhere; }
.library-head .lede { margin-top: 10px; }
.actions { display: flex; flex-wrap: wrap; gap: 10px; margin: 8px 0; }
.get-app { color: var(--muted); font-size: 0.92rem; margin: 6px 0 0; }
.open-fallback { margin-top: 12px; padding: 12px 16px; border: 1px solid var(--warn-border); background: var(--warn-bg); border-radius: var(--radius); }
.open-fallback p { margin: 4px 0; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.library-body { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 28px; margin-top: 20px; }
.library-main h2 { font-size: 1.2rem; margin: 20px 0 10px; }
.snippet { margin-bottom: 12px; }
.snippet-label { margin: 0 0 4px; font-weight: 600; font-size: 0.9rem; color: var(--muted); }
.snippet-body { display: flex; gap: 8px; align-items: flex-start; }
.snippet pre { flex: 1; min-width: 0; margin: 0; background: var(--code-bg); border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; overflow-x: auto; white-space: pre; }
.table-wrap { overflow-x: auto; }
table { border-collapse: collapse; width: 100%; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); }
th, td { text-align: left; padding: 8px 12px; border-bottom: 1px solid var(--border); }
th { font-size: 0.88rem; color: var(--muted); }
.library-facts dl { margin: 0; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 6px 16px; }
.library-facts dl > div { padding: 10px 0; border-bottom: 1px solid var(--border); }
.library-facts dl > div:last-child { border-bottom: 0; }
.library-facts dt { font-size: 0.85rem; color: var(--muted); }
.library-facts dd { margin: 2px 0 0; overflow-wrap: anywhere; }

.readme-section { margin-top: 24px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 16px 20px; }
.readme-head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--border); margin-bottom: 16px; }
.readme-head h2 { margin: 0; font-size: 1.2rem; }
.readme-title-row { display: flex; flex-direction: column; gap: 4px; }
.readme-meta { margin: 0; font-size: 0.88rem; color: var(--muted); display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.readme-langs-compact { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
.readme-lang-select { font: inherit; font-size: 0.92rem; padding: 6px 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text); min-height: 36px; }
.readme-lang-all { font-size: 0.88rem; color: var(--muted); max-width: 100%; }
.readme-lang-all summary { cursor: pointer; text-align: right; }
.readme-lang-all .pills { margin-top: 8px; justify-content: flex-end; }
.readme-fallback-note { margin: 0 0 12px; padding: 8px 12px; border: 1px solid var(--warn-border); background: var(--warn-bg); border-radius: 8px; font-size: 0.92rem; }
.readme-body { overflow-wrap: anywhere; }
.readme-body[dir="rtl"] { text-align: right; }
.readme-body h3 { font-size: 1.25rem; margin: 16px 0 8px; }
.readme-body h4 { font-size: 1.08rem; margin: 14px 0 6px; }
.readme-body h5 { font-size: 0.98rem; margin: 12px 0 6px; }
.readme-body h3:first-child, .readme-body h4:first-child { margin-top: 0; }
.readme-body p { margin: 8px 0; }
.readme-body ul, .readme-body ol { margin: 8px 0; padding-inline-start: 22px; }
.readme-body pre { background: var(--code-bg); border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; overflow-x: auto; }
.readme-body blockquote { margin: 10px 0; padding: 4px 14px; border-inline-start: 3px solid var(--accent); color: var(--muted); }
.readme-body img { max-width: 100%; height: auto; border-radius: 6px; }
.readme-body hr { border: 0; border-top: 1px solid var(--border); margin: 16px 0; }
.readme-plain { white-space: pre-wrap; }

.site-footer { border-top: 1px solid var(--border); background: var(--surface); }
.footer-cols { max-width: 1200px; margin: 0 auto; padding: 28px 16px 8px; display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 20px; }
.footer-head { font-size: 0.85rem; color: var(--muted); margin: 0 0 8px; }
.footer-cols ul { list-style: none; margin: 0; padding: 0; }
.footer-cols li a { font-size: 16px; color: var(--text); text-decoration: none; display: inline-flex; min-height: 32px; align-items: center; }
.footer-cols li a:hover, .footer-cols li a:focus-visible { text-decoration: underline; color: var(--link); }
.footer-note { max-width: 1200px; margin: 0 auto; padding: 8px 16px 28px; color: var(--muted); font-size: 0.88rem; }

@media (max-width: 860px) {
  .browse { grid-template-columns: 1fr; }
  .filters { position: static; }
  .library-body { grid-template-columns: 1fr; }
}
@media (max-width: 640px) {
  .nav-inline { display: none; }
  .menu { display: block; }
  .brand-sub { display: none; }
  .hero h1, .library-head h1 { font-size: 1.6rem; }
}
`;
