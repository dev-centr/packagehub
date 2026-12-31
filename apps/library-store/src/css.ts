import { GRAIN_HASH } from "./assets";
import { shortHash } from "./hash";

export const SITE_CSS = `
@font-face {
  font-family: "Inter Variable";
  font-style: normal;
  font-display: swap;
  font-weight: 100 900;
  src: url("/fonts/inter-latin-ext-opsz-normal.woff2") format("woff2-variations");
  unicode-range: U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF;
}
@font-face {
  font-family: "Inter Variable";
  font-style: normal;
  font-display: swap;
  font-weight: 100 900;
  src: url("/fonts/inter-latin-opsz-normal.woff2") format("woff2-variations");
  unicode-range: U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD;
}
@font-face {
  font-family: "DM Sans Variable";
  font-style: normal;
  font-display: swap;
  font-weight: 100 1000;
  src: url("/fonts/dm-sans-latin-ext-opsz-normal.woff2") format("woff2-variations");
  unicode-range: U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF;
}
@font-face {
  font-family: "DM Sans Variable";
  font-style: normal;
  font-display: swap;
  font-weight: 100 1000;
  src: url("/fonts/dm-sans-latin-opsz-normal.woff2") format("woff2-variations");
  unicode-range: U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD;
}
:root {
  color-scheme: light;
  --bg: #f6f7f9; --surface: #ffffff; --surface-2: #eef1f6; --text: #16191f; --muted: #545c6b;
  --paper: #ffffff; --hero-bg: rgb(255 255 255 / 0.88); --surface-featured: #ffffff; --footer-bg: #efece6;
  --hero-edge: linear-gradient(180deg, hsl(232.4 72.3% 53.6%) 0%, hsl(227.1 65.6% 52.7%) 12.5%, hsl(229.9 81.2% 41.2%) 20.9%, hsl(227.7 81.8% 32.2%) 31.4%, hsl(229.5 79.9% 44.4%) 32.5%, hsl(351.1 82.5% 22%) 37%, hsl(358.6 90.8% 51.3%) 42.1%, hsl(348.6 83.3% 26.7%) 47.2%, hsl(216.4 81.7% 42.2%) 51.7%, hsl(232.4 76.9% 30%) 57%, hsl(224.2 69.9% 52.6%) 66.2%, hsl(232.4 70.8% 35.3%) 100%);
  --border: #d5dae3; --border-strong: #c4cad4; --accent: #2f5bd3; --accent-text: #ffffff; --accent-soft: #e4ebfc; --link: #234bb8;
  --code-bg: #f0f2f6; --focus: #1d4ed8; --warn-bg: #fff6e0; --warn-border: #e0b347;
  --icon-empty-border: #c4cad4; --icon-bg: #ffffff;
  --bg-dot: rgb(22 25 31 / 0.075); --dot-grid: rgb(47 91 211 / 0.09); --hatch-line: rgb(22 25 31 / 0.05); --granite-opacity: 0.06;
  --shadow-offset: rgb(22 25 31 / 0.08); --shadow-offset-accent: rgb(47 91 211 / 0.16); --grain-opacity: 0.07;
  --star-fill: #e09f1f; --star-track: #cfd5e0; --verified: #0f766e; --verified-soft: #e0f5f2;
  --rising: #2f5bd3; --rising-soft: #e4ebfc; --solid: #166534; --solid-soft: #e6f4ea;
  --radius: 10px; --font: "Inter Variable", system-ui, -apple-system, "Segoe UI", Roboto, Ubuntu, sans-serif;
  --font-display: "DM Sans Variable", "Inter Variable", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --mono: ui-monospace, "Cascadia Code", "SFMono-Regular", Menlo, Consolas, monospace;
}
:root[data-theme="dark"] {
  color-scheme: dark;
  --bg: #0f1218; --surface: #171b23; --surface-2: #1f2530; --text: #e8ebf1; --muted: #a3abba;
  --paper: #151922; --hero-bg: rgb(23 27 35 / 0.88); --surface-featured: #191e27; --footer-bg: #171513;
  --hero-edge: linear-gradient(180deg, hsl(232.4 80% 68%) 0%, hsl(227.1 73% 67%) 12.5%, hsl(229.9 88% 57%) 20.9%, hsl(227.7 89% 49%) 31.4%, hsl(229.5 87% 60%) 32.5%, hsl(351.1 85% 30%) 37%, hsl(358.6 95% 59%) 42.1%, hsl(348.6 85% 33%) 47.2%, hsl(216.4 89% 58%) 51.7%, hsl(232.4 84% 47%) 57%, hsl(224.2 77% 67%) 66.2%, hsl(232.4 78% 52%) 100%);
  --border: #2e3544; --border-strong: #3e4758; --accent: #6d93f2; --accent-text: #0b1020; --accent-soft: #1f2b4a; --link: #8fb0ff;
  --code-bg: #121620; --focus: #9db8ff; --warn-bg: #2b2414; --warn-border: #8a6d22;
  --icon-empty-border: #3a4354; --icon-bg: #1f2530;
  --bg-dot: rgb(232 235 241 / 0.065); --dot-grid: rgb(143 176 255 / 0.1); --hatch-line: rgb(232 235 241 / 0.045); --granite-opacity: 0.06;
  --shadow-offset: rgb(0 0 0 / 0.42); --shadow-offset-accent: rgb(109 147 242 / 0.24); --grain-opacity: 0.055;
  --star-fill: #f0b429; --star-track: #353e4f; --verified: #5eead4; --verified-soft: #132f2d;
  --rising: #8fb0ff; --rising-soft: #1f2b4a; --solid: #7ee787; --solid-soft: #162b1c;
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; background-color: var(--bg); background-image: radial-gradient(var(--bg-dot) 1px, transparent 1px); background-size: 22px 22px; color: var(--text); font: 16px/1.55 var(--font); font-optical-sizing: auto; font-feature-settings: "cv02", "cv03", "cv04", "cv11"; -webkit-font-smoothing: antialiased; position: relative; }
body::before { content: ""; position: fixed; inset: 0; pointer-events: none; z-index: 0; opacity: var(--grain-opacity); background-image: url("/assets/grain.svg?v=${GRAIN_HASH}"); background-repeat: repeat; background-size: 160px 160px; }
a { color: var(--link); text-underline-offset: 2px; }
img { max-width: 100%; height: auto; }
a:focus-visible, button:focus-visible, summary:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
code, pre { font-family: var(--mono); font-size: 0.92em; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.skip { position: absolute; left: -999px; top: 8px; background: var(--surface); padding: 8px 12px; z-index: 10; }
.skip:focus { left: 16px; }
.icon { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; }
.icon-moon { fill: currentColor; stroke: none; }

.site-header { background: var(--surface); border-bottom: 1px solid var(--border); position: sticky; top: 0; z-index: 5; }
.bar { max-width: 1200px; margin: 0 auto; padding: 0 16px; min-height: 56px; display: flex; align-items: center; gap: 16px; }
.brand { display: flex; align-items: center; gap: 10px; color: var(--text); text-decoration: none; font-family: var(--font-display); font-weight: 700; letter-spacing: -0.018em; margin-right: auto; }
.brand-mark { display: inline-grid; place-items: center; width: 32px; height: 32px; border-radius: 8px; overflow: hidden; flex-shrink: 0; }
.brand-mark svg { width: 32px; height: 32px; display: block; }
.brand-sub { color: var(--muted); font-family: var(--font); font-weight: 500; letter-spacing: 0; }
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

main { max-width: 1200px; margin: 0 auto; padding: 24px 16px 48px; position: relative; z-index: 1; }
body[data-ui-check-page="directory"] .hero, .icon-guide .hero { position: relative; overflow: hidden; background-color: var(--hero-bg); backdrop-filter: blur(2px); background-image: radial-gradient(var(--dot-grid) 1px, transparent 1px); background-size: 18px 18px; border: 1px solid var(--border-strong); border-radius: 18px 6px 14px 8px; padding: 20px 24px 18px 26px; margin-bottom: 24px; box-shadow: 4px 4px 0 var(--shadow-offset); }
body[data-ui-check-page="directory"] .hero { border-bottom: 0; border-radius: 18px 6px 0 0; padding: 20px 24px 10px 26px; margin-bottom: 0; box-shadow: 4px 0 0 var(--shadow-offset); }
body[data-ui-check-page="directory"] .hero::before, .icon-guide .hero::before { content: ""; position: absolute; inset: 0 auto 0 0; width: 5px; background: var(--hero-edge); pointer-events: none; z-index: 2; }
body[data-ui-check-page="directory"] .hero::before { background-size: 100% 145%; background-position: top; }
body[data-ui-check-page="directory"] .hero::after, .icon-guide .hero::after { content: ""; position: absolute; inset: 0 0 0 auto; width: min(38%, 360px); background-image: repeating-linear-gradient(-45deg, var(--hatch-line) 0 1px, transparent 1px 8px); -webkit-mask-image: linear-gradient(to left, #000 18%, transparent 100%); mask-image: linear-gradient(to left, #000 18%, transparent 100%); pointer-events: none; }
body[data-ui-check-page="directory"] .hero > *, .icon-guide .hero > * { position: relative; z-index: 1; }
body[data-ui-check-page="directory"] .hero .lede { margin-bottom: 4px; }
.search-dock-sentinel { height: 0; margin: 0; padding: 0; }
.search-dock {
  position: sticky;
  top: var(--header-h, 57px);
  z-index: 4;
  overflow: hidden;
  background-color: var(--hero-bg);
  backdrop-filter: blur(8px);
  background-image: radial-gradient(var(--dot-grid) 1px, transparent 1px);
  background-size: 18px 18px;
  border: 1px solid var(--border-strong);
  border-top: 0;
  border-radius: 0 0 14px 8px;
  padding: 10px 24px 16px 26px;
  margin-bottom: 24px;
  box-shadow: 4px 4px 0 var(--shadow-offset);
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.18s ease, box-shadow 0.18s ease, background-color 0.18s ease;
}
.search-dock::before { content: ""; position: absolute; inset: 0 auto 0 0; width: 5px; background: var(--hero-edge); background-size: 100% 240%; background-position: bottom; pointer-events: none; z-index: 2; }
.search-dock > * { position: relative; z-index: 1; }
.search-dock .search { margin: 0; align-items: center; }
.search-dock-preview { display: none; }
.search-dock.is-stuck {
  background-color: var(--surface);
  border-top: 1px solid var(--border-strong);
  border-radius: 0 0 12px 12px;
  box-shadow: 0 10px 28px rgb(0 0 0 / 0.16);
}
.search-dock.is-stuck .search-dock-preview { display: inline-flex; flex-shrink: 0; }
.search-dock.is-stuck.is-hidden {
  transform: translateY(calc(-100% - 16px));
  opacity: 0;
  pointer-events: none;
}
.search-dock.is-stuck.is-revealed {
  transform: translateY(0);
  opacity: 1;
  pointer-events: auto;
}
.search-dock-preview .preview-mode-btn { min-height: 36px; padding: 4px 10px; }
@media (prefers-reduced-motion: reduce) {
  .search-dock { transition: none; }
}
.hero h1 { font-family: var(--font-display); font-size: 2rem; font-weight: 700; letter-spacing: -0.028em; line-height: 1.2; margin: 8px 0 6px; }
.lede { color: var(--muted); font-size: 1.08rem; margin: 0 0 16px; max-width: 70ch; }
.search { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0 24px; }
.search input, .search select { font: inherit; font-size: 16px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text); min-height: 44px; }
.search input { flex: 1 1 260px; }
.select-wrap { position: relative; display: inline-flex; align-items: center; }
.select-wrap select { appearance: none; -webkit-appearance: none; width: 100%; padding-right: 38px; cursor: pointer; }
.select-caret { position: absolute; right: 11px; top: 50%; transform: translateY(-50%); width: 16px; height: 16px; color: var(--muted); pointer-events: none; transition: color 0.14s ease; }
.select-wrap:hover .select-caret, .select-wrap:focus-within .select-caret { color: var(--text); }
.btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 44px; padding: 10px 16px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; font-weight: 600; text-decoration: none; cursor: pointer; }
.btn:hover { background: var(--surface-2); text-decoration: underline; }
.btn-primary { background: var(--accent); border-color: var(--accent); color: var(--accent-text); }
.btn-primary:hover { background: var(--accent); filter: brightness(1.08); }
.btn-demo { border-color: var(--accent); color: var(--link); background: var(--accent-soft); }
.btn-demo:hover { filter: brightness(0.97); }
.btn-small { min-height: 32px; padding: 4px 10px; font-size: 0.9rem; }

.browse { display: grid; grid-template-columns: 240px 1fr; gap: 24px; align-items: start; }
.filters { position: sticky; top: 72px; overflow: hidden; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 14px 16px; }
.filters::before {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 0;
  opacity: var(--granite-opacity);
  background-image:
    url("/textures/granite-r0.webp?v=c21b774f"),
    url("/textures/granite-r90.webp?v=c21b774f"),
    url("/textures/granite-fx.webp?v=c21b774f"),
    url("/textures/granite-r180.webp?v=c21b774f"),
    url("/textures/granite-fx-r90.webp?v=c21b774f"),
    url("/textures/granite-r270.webp?v=c21b774f"),
    url("/textures/granite-fx-r180.webp?v=c21b774f"),
    url("/textures/granite-fx-r270.webp?v=c21b774f");
  background-repeat: repeat;
  background-size: 157px 163px, 173px 167px, 181px 191px, 193px 179px, 163px 197px, 199px 157px, 167px 181px, 191px 173px;
  background-position: 13px 29px, -47px 71px, 89px -31px, -23px -61px, 67px 113px, -83px 19px, 41px -43px, -59px 97px;
}
.filters > * { position: relative; z-index: 1; }
.filter-group { margin-bottom: 16px; }
.filter-group summary { font-weight: 650; cursor: pointer; padding: 6px 0; min-height: 32px; }
.pills { list-style: none; margin: 6px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.pill { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 4px 10px; border-radius: 999px; border: 1px solid var(--border); background: var(--surface); color: var(--text); text-decoration: none; font-size: 0.92rem; }
.pill:hover { border-color: var(--accent); text-decoration: underline; }
.pill.is-current { background: var(--accent-soft); border-color: var(--accent); font-weight: 650; }
.count { color: var(--muted); font-size: 0.82rem; }
.results-head { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; justify-content: space-between; margin-bottom: 12px; }
.results-head h2 { font-family: var(--font-display); font-size: 1.15rem; font-weight: 650; letter-spacing: -0.02em; margin: 0; }
.results-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
.sort-bar .pills { margin: 0; gap: 5px; }
.sort-bar .pill { min-height: 28px; padding: 3px 9px; font-size: 0.84rem; }
.preview-mode-switch, .shot-mode-switch { display: inline-flex; align-items: center; padding: 2px; border: 1px solid var(--border); border-radius: 999px; background: var(--surface-2); gap: 2px; }
.preview-mode-btn, .shot-mode-btn { display: inline-flex; align-items: center; gap: 5px; min-height: 24px; padding: 2px 9px; border: 1px solid transparent; border-radius: 999px; background: transparent; color: var(--muted); font: inherit; font-size: 0.82rem; font-weight: 550; line-height: 1.2; cursor: pointer; transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease; }
.preview-mode-btn:hover, .shot-mode-btn:hover { color: var(--text); }
.preview-mode-btn.is-current, .shot-mode-btn.is-active { background: var(--surface); border-color: var(--accent); color: var(--text); font-weight: 650; box-shadow: 0 1px 2px rgb(0 0 0 / 0.08); }
.preview-icon { width: 14px; height: 14px; flex-shrink: 0; }
.publisher-banner { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 12px 16px; margin-bottom: 14px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); }
.publisher-banner-icon { width: 36px; height: 36px; border-radius: 8px; border: 1px solid var(--border); background: var(--icon-bg); object-fit: contain; padding: 2px; flex-shrink: 0; }
.publisher-banner-title { margin: 0; font-size: 1rem; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.publisher-banner-sub { margin: 2px 0 0; font-size: 0.86rem; color: var(--muted); }
.publisher-banner .clear { margin-left: auto; }
.cards { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; }
.card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 14px 16px; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.card-visual { padding-bottom: 12px; }
.card.card-featured { border-color: var(--border-strong); border-radius: 14px 6px 12px 8px; box-shadow: 3px 3px 0 var(--shadow-offset-accent); }
.card-head { display: flex; align-items: flex-start; gap: 10px; min-width: 0; }
.card-head-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.card-top { display: flex; align-items: flex-start; gap: 8px; justify-content: space-between; min-width: 0; }
.org-badge { flex-shrink: 0; width: 26px; height: 26px; border-radius: 6px; border: 1px solid var(--border); background: var(--icon-bg); padding: 2px; display: inline-grid; place-items: center; overflow: hidden; transition: border-color 0.14s ease, transform 0.14s ease; }
.org-badge:hover { border-color: var(--accent); transform: scale(1.06); }
.org-badge.is-verified { border-color: var(--verified); }
.org-badge img { width: 100%; height: 100%; object-fit: contain; display: block; border-radius: 3px; }
.card-rating { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-height: 20px; }
.stars-svg { display: block; flex-shrink: 0; }
.stars-track { fill: var(--star-track); }
.stars-fill { fill: var(--star-fill); }
.rating-num { font-size: 0.85rem; font-weight: 650; color: var(--text); font-variant-numeric: tabular-nums; }
.tier-pill { font-size: 0.72rem; font-weight: 600; padding: 1px 7px; border-radius: 999px; white-space: nowrap; }
.tier-rising { background: var(--rising-soft); color: var(--rising); border: 1px solid var(--rising); }
.tier-solid { background: var(--solid-soft); color: var(--solid); border: 1px solid var(--solid); }
.card-preview { display: block; width: 100%; max-width: 100%; min-width: 0; border-radius: 7px; overflow: hidden; border: 1px solid var(--border); background: var(--surface-2); aspect-ratio: 16 / 10; line-height: 0; }
.card-preview img { width: 100%; max-width: 100%; height: 100%; display: block; object-fit: cover; object-position: top center; transform-origin: top center; transition: transform 0.18s ease; }
.card-preview.is-wide img { width: 100%; max-width: 100%; height: auto; object-fit: contain; object-position: top center; }
.card-preview:hover img { transform: scale(1.025); }
.card-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: auto; min-height: 44px; }
.card-tags-wrap { flex: 1; min-width: 0; height: 44px; max-height: 44px; overflow: hidden; display: flex; align-items: center; }
.badge-verified { background: var(--verified-soft); border-color: var(--verified); color: var(--verified); text-decoration: none; }
.fact-publisher { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; line-height: 1.3; }
.fact-publisher a:not(.badge) { line-height: 1.3; }
.fact-org-icon { width: 22px; height: 22px; border-radius: 5px; border: 1px solid var(--border); background: var(--icon-bg); object-fit: contain; padding: 2px; flex-shrink: 0; display: block; }
.fact-publisher .badge-verified { display: inline-flex; align-items: center; line-height: 1.2; padding: 2px 8px; }
.rating-card { position: relative; overflow: hidden; background: var(--surface-featured); border: 1px solid var(--border-strong); border-left: 3px solid var(--star-fill); border-radius: 14px 6px 12px 8px; padding: 16px 18px; margin-bottom: 14px; box-shadow: 3px 3px 0 var(--shadow-offset); }
.rating-card::after { content: ""; position: absolute; top: 0; right: 0; width: 112px; height: 76px; background-image: radial-gradient(var(--dot-grid) 1.15px, transparent 1.15px); background-size: 10px 10px; -webkit-mask-image: radial-gradient(circle at top right, #000 0%, transparent 72%); mask-image: radial-gradient(circle at top right, #000 0%, transparent 72%); pointer-events: none; }
.rating-card > * { position: relative; z-index: 1; }
.rating-card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 0; }
.rating-card-head h2 { margin: 0; font-size: 0.95rem; color: var(--muted); font-weight: 600; }
.rating-card-score { display: flex; align-items: center; gap: 10px; padding: 14px 0; margin: 10px 0 14px; border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
.rating-value { display: inline-flex; align-items: baseline; gap: 4px; line-height: 1; }
.rating-big { font-size: 1.45rem; font-weight: 700; line-height: 1; font-variant-numeric: tabular-nums; }
.rating-outof { font-size: 0.88rem; line-height: 1; color: var(--muted); }
.rating-axes { display: flex; flex-direction: column; gap: 12px; }
.rating-axis-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; font-size: 0.88rem; margin-bottom: 5px; }
.rating-axis-head strong { font-variant-numeric: tabular-nums; flex-shrink: 0; }
.axis-meter { width: 100%; height: 8px; border-radius: 999px; overflow: hidden; background: var(--surface-2); border: 0; display: block; appearance: none; }
.axis-meter::-webkit-meter-bar { background: var(--surface-2); border-radius: 999px; border: 0; }
.axis-meter::-webkit-meter-optimum-value { background: var(--star-fill); border-radius: 999px; }
.axis-meter::-webkit-meter-suboptimum-value { background: var(--accent); border-radius: 999px; }
.axis-meter::-webkit-meter-even-less-good-value { background: var(--muted); border-radius: 999px; }
.axis-meter::-moz-meter-bar { background: var(--star-fill); border-radius: 999px; }
.publisher-grid { list-style: none; margin: 12px 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 10px; }
.publisher-item { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg); min-width: 0; }
.publisher-item.is-verified { border-color: var(--verified); }
.publisher-item-icon { width: 32px; height: 32px; border-radius: 6px; border: 1px solid var(--border); background: var(--icon-bg); object-fit: contain; padding: 2px; flex-shrink: 0; }
.publisher-item-body { min-width: 0; flex: 1; display: flex; flex-direction: column; }
.publisher-item-name { font-weight: 600; font-size: 0.92rem; color: var(--text); text-decoration: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.publisher-item-name:hover { text-decoration: underline; color: var(--link); }
.publisher-item-meta { font-size: 0.78rem; color: var(--muted); }
.lib-icon { flex-shrink: 0; display: inline-grid; place-items: center; overflow: hidden; }
.lib-icon-card { width: 40px; height: 40px; border-radius: 10px; }
.lib-icon-detail { width: 56px; height: 56px; border-radius: 14px; }
.lib-icon-mini { width: 22px; height: 22px; border-radius: 6px; }
.lib-icon-img { border: 1px solid var(--border); background: var(--icon-bg); padding: 4px; }
.lib-icon-img img { width: 100%; height: 100%; object-fit: contain; display: block; }
.lib-icon-empty { border: 1.5px solid var(--icon-empty-border); background: var(--bg); }
.lib-icon-x { width: 58%; height: 58%; fill: none; stroke: var(--icon-empty-border); stroke-width: 1.75; stroke-linecap: round; display: block; }
.icon-nudge { margin: 16px 0 0; font-size: 0.88rem; color: var(--muted); line-height: 1.45; }
.library-title-row { display: flex; align-items: center; gap: 14px; margin-bottom: 6px; }
.library-title-text { min-width: 0; flex: 1; }
.library-title-text h1 { margin: 0 0 2px; }
.card h3 { margin: 0; font-family: var(--font-display); font-size: 1.05rem; font-weight: 650; letter-spacing: -0.015em; line-height: 1.25; overflow-wrap: anywhere; flex: 1; min-width: 0; }
.card h3 a { color: var(--text); text-decoration: none; }
.card h3 a:hover { text-decoration: underline; }
.card-meta { display: flex; flex-wrap: nowrap; align-items: center; gap: 6px; margin: 2px 0 0; color: var(--muted); font-size: 0.85rem; line-height: 1.35; min-width: 0; overflow: hidden; white-space: nowrap; }
.card-meta > span { display: inline-flex; align-items: center; }
.card-meta > span + span::before { content: "·"; margin-right: 6px; flex-shrink: 0; }
.card-meta .meta-eco, .card-meta .meta-ver { flex-shrink: 0; }
.card-meta .meta-license { flex: 1 1 auto; min-width: 0; overflow: hidden; }
.card-meta .meta-license-text { display: block; min-width: 0; overflow: hidden; white-space: nowrap; }
.card-meta .meta-license-text.is-faded { -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 18px), transparent); mask-image: linear-gradient(to right, #000 calc(100% - 18px), transparent); }
.library-head .card-meta { flex-wrap: wrap; overflow: visible; }
.card-summary { margin: 0; overflow-wrap: anywhere; }
.badge { font-size: 0.75rem; padding: 1px 7px; border-radius: 999px; border: 1px solid var(--border); white-space: nowrap; }
.badge-accent { background: var(--accent-soft); border-color: var(--accent); }
.tags { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; align-items: center; row-gap: 4px; column-gap: 10px; font-size: 0.85rem; line-height: 20px; max-height: 44px; overflow: hidden; }
.tags a { color: var(--muted); display: inline-flex; height: 20px; line-height: 20px; align-items: center; }
.tags a.tag-oss { font-size: 0.72rem; font-weight: 600; letter-spacing: 0.02em; padding: 0 6px; height: 18px; line-height: 18px; border-radius: 999px; border: 1px solid var(--border); background: var(--surface-2); color: var(--muted); text-decoration: none; }
.tags a.tag-oss:hover { border-color: var(--accent); color: var(--link); }
.empty { color: var(--muted); }
.pager { display: flex; gap: 16px; align-items: center; margin-top: 20px; }
.clear { min-height: 24px; display: inline-flex; align-items: center; }

.crumbs ol { list-style: none; display: flex; flex-wrap: wrap; gap: 6px; padding: 0; margin: 0 0 12px; color: var(--muted); font-size: 0.92rem; }
.crumbs li + li::before { content: "/"; margin-right: 6px; }
.library-head h1 { font-family: var(--font-display); font-size: 2rem; font-weight: 700; letter-spacing: -0.028em; margin: 0 0 4px; overflow-wrap: anywhere; }
.library-head .lede { margin-top: 10px; }
.actions { display: flex; flex-wrap: wrap; gap: 10px; margin: 8px 0; }
.get-app { color: var(--muted); font-size: 0.92rem; margin: 6px 0 0; }
.open-fallback { margin-top: 12px; padding: 12px 16px; border: 1px solid var(--warn-border); background: var(--warn-bg); border-radius: var(--radius); }
.open-fallback p { margin: 4px 0; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.library-body { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 28px; margin-top: 20px; }
.library-main h2 { font-family: var(--font-display); font-size: 1.2rem; font-weight: 650; letter-spacing: -0.02em; margin: 20px 0 10px; }
.snippet { margin-bottom: 12px; }
.snippet-label { margin: 0 0 4px; font-weight: 600; font-size: 0.9rem; color: var(--muted); }
.snippet-body { display: flex; gap: 8px; align-items: flex-start; }
.snippet pre { flex: 1; min-width: 0; margin: 0; background: var(--code-bg); border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; overflow-x: auto; white-space: pre; }
.table-wrap { overflow-x: auto; }
table { border-collapse: collapse; width: 100%; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); }
th, td { text-align: left; padding: 8px 12px; border-bottom: 1px solid var(--border); }
th { font-size: 0.88rem; color: var(--muted); }
.library-facts dl { margin: 0; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 6px 18px; }
.library-facts dl > div { padding: 11px 0; border-bottom: 1px solid var(--border); }
.library-facts dl > div:last-child { border-bottom: 0; }
.library-facts dt { font-size: 0.82rem; font-weight: 550; color: var(--muted); line-height: 1.3; }
.library-facts dd { margin: 4px 0 0; line-height: 1.45; overflow-wrap: anywhere; }

/* Screenshots gallery & lightbox */
.shots-section { margin: 16px 0 24px; }
.shots-section h2 { margin-top: 0; }
.shots-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 16px; margin-bottom: 12px; }
.shots-head h2 { margin: 0; }
.shot-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
.shot-theme-picker { display: inline-flex; align-items: center; gap: 8px; padding: 2px 4px 2px 6px; border: 1px solid var(--border); border-radius: 999px; background: var(--surface); }
.shot-theme-dots { display: inline-flex; align-items: center; gap: 2px; }
.theme-dot { width: 28px; height: 28px; padding: 0; border: 0; border-radius: 999px; background: transparent; display: inline-grid; place-items: center; cursor: pointer; }
.theme-dot-svg { width: 20px; height: 20px; display: block; border-radius: 999px; transition: transform 0.14s ease, box-shadow 0.14s ease; }
.theme-dot-ring { stroke: rgb(0 0 0 / 0.22); stroke-width: 1; }
:root[data-theme="dark"] .theme-dot-ring { stroke: rgb(255 255 255 / 0.3); }
.theme-dot:hover .theme-dot-svg, .theme-dot:focus-visible .theme-dot-svg { transform: scale(1.14); }
.theme-dot.is-active .theme-dot-svg { box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--accent); }
.shot-theme-name { display: inline-block; min-width: 78px; text-align: center; padding: 3px 10px; border-radius: 999px; border: 1px solid var(--border); background: var(--surface-2); color: var(--text); font-size: 0.82rem; font-weight: 600; line-height: 1.3; transition: border-color 0.12s ease, color 0.12s ease; }
.shot-theme-name.is-previewing { border-color: var(--accent); color: var(--link); }
.shot-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 14px; }
.shot-solo { display: block; }
.shot-card { margin: 0; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); overflow: hidden; }
:root.js .shot-card.is-filtered-out, .shot-card[hidden] { display: none; }
.shot-link { display: block; background: var(--surface-2); line-height: 0; overflow: hidden; }
.shot-link img { width: 100%; height: auto; display: block; object-fit: cover; transition: transform 0.18s ease; }
.shot-link:hover img { transform: scale(1.015); }
.shot-card figcaption { padding: 8px 12px; font-size: 0.88rem; color: var(--muted); border-top: 1px solid var(--border); }
.shot-lightbox { width: min(94vw, 1280px); max-height: 92vh; padding: 0; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); color: var(--text); box-shadow: 0 24px 64px rgb(0 0 0 / 0.45); }
.shot-lightbox::backdrop { background: rgb(0 0 0 / 0.72); }
.shot-lightbox-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 14px; border-bottom: 1px solid var(--border); background: var(--surface-2); }
.shot-lightbox-caption { font-weight: 600; font-size: 0.95rem; }
.shot-lightbox-actions { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.shot-lightbox-stage { padding: 12px; display: grid; place-items: center; background: var(--bg); overflow: auto; max-height: calc(92vh - 60px); }
.shot-lightbox-stage img { max-width: 100%; max-height: calc(92vh - 90px); height: auto; border-radius: 6px; }

/* =========================================================================
 * Framed, forge-themed README viewer
 * ========================================================================= */
.readme-frame {
  --rf-bg: #ffffff;
  --rf-chrome-bg: #f6f8fa;
  --rf-border: #d1d9e0;
  --rf-border-muted: #d1d9e0b3;
  --rf-fg: #1f2328;
  --rf-fg-muted: #59636e;
  --rf-accent: #fd8c73;
  --rf-link: #0969da;
  --rf-code-bg: #eff1f3;
  --rf-pre-bg: #f6f8fa;
  --rf-table-alt: #f6f8fa;
  --rf-quote-border: #d1d9e0;
  --rf-radius: 6px;
  --rf-shadow: none;
  --rf-line: 1.5;
  --rf-font: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif;
  --rf-note: #0969da; --rf-tip: #1a7f37; --rf-important: #8250df; --rf-warning: #9a6700; --rf-caution: #cf222e;

  margin-top: 24px;
  background: var(--rf-bg);
  color: var(--rf-fg);
  border: 1px solid var(--rf-border);
  border-radius: var(--rf-radius);
  box-shadow: var(--rf-shadow);
  overflow: hidden;
  font-family: var(--rf-font);
}

/* GitHub (Primer Light & Dark) */
:root[data-theme="dark"] .readme-forge-github {
  --rf-bg: #0d1117;
  --rf-chrome-bg: #151b23;
  --rf-border: #3d444d;
  --rf-border-muted: #3d444db3;
  --rf-fg: #f0f6fc;
  --rf-fg-muted: #9198a1;
  --rf-accent: #f78166;
  --rf-link: #4493f8;
  --rf-code-bg: #656c7633;
  --rf-pre-bg: #151b23;
  --rf-table-alt: #151b23;
  --rf-quote-border: #3d444d;
  --rf-note: #4493f8; --rf-tip: #3fb950; --rf-important: #ab7df8; --rf-warning: #d29922; --rf-caution: #f85149;
}

/* GitLab (Pajamas Light & Dark) */
.readme-forge-gitlab {
  --rf-bg: #ffffff;
  --rf-chrome-bg: #fbfafd;
  --rf-border: #ececef;
  --rf-border-muted: #ececef;
  --rf-fg: #333238;
  --rf-fg-muted: #626168;
  --rf-accent: #fc6d26;
  --rf-link: #1f75cb;
  --rf-code-bg: #ececef;
  --rf-pre-bg: #fbfafd;
  --rf-table-alt: #f9f9fb;
  --rf-quote-border: #bfbfbf;
  --rf-radius: 4px;
}
:root[data-theme="dark"] .readme-forge-gitlab {
  --rf-bg: #18171d;
  --rf-chrome-bg: #1f1e24;
  --rf-border: #3a383f;
  --rf-border-muted: #3a383f;
  --rf-fg: #ececef;
  --rf-fg-muted: #a4a3a8;
  --rf-accent: #fca326;
  --rf-link: #63a6e9;
  --rf-code-bg: #2c2a33;
  --rf-pre-bg: #1f1e24;
  --rf-table-alt: #212027;
  --rf-quote-border: #535158;
  --rf-note: #63a6e9; --rf-tip: #52b87a; --rf-important: #a989f5; --rf-warning: #e9be74; --rf-caution: #ec5941;
}

/* Codeberg / Forgejo */
.readme-forge-codeberg {
  --rf-bg: #ffffff;
  --rf-chrome-bg: #f4f5f6;
  --rf-border: #d4d4d5;
  --rf-border-muted: #e5e5e7;
  --rf-fg: #1b1c1d;
  --rf-fg-muted: #5a5d62;
  --rf-accent: #2185d0;
  --rf-link: #2185d0;
  --rf-code-bg: #eff1f4;
  --rf-pre-bg: #f4f5f6;
  --rf-table-alt: #f8f9fa;
  --rf-quote-border: #2185d0;
  --rf-radius: 5px;
}
:root[data-theme="dark"] .readme-forge-codeberg {
  --rf-bg: #21242b;
  --rf-chrome-bg: #282c34;
  --rf-border: #3e4451;
  --rf-border-muted: #333842;
  --rf-fg: #dfe2e8;
  --rf-fg-muted: #9da5b4;
  --rf-accent: #52a3e8;
  --rf-link: #61afef;
  --rf-code-bg: #2c313a;
  --rf-pre-bg: #282c34;
  --rf-table-alt: #262a32;
  --rf-quote-border: #52a3e8;
  --rf-note: #61afef; --rf-tip: #98c379; --rf-important: #c678dd; --rf-warning: #e5c07b; --rf-caution: #e06c75;
}

/* Bitbucket (Atlassian Design System) */
.readme-forge-bitbucket {
  --rf-bg: #ffffff;
  --rf-chrome-bg: #f4f5f7;
  --rf-border: #dfe1e6;
  --rf-border-muted: #ebecf0;
  --rf-fg: #172b4d;
  --rf-fg-muted: #44546f;
  --rf-accent: #0052cc;
  --rf-link: #0052cc;
  --rf-code-bg: #f1f2f4;
  --rf-pre-bg: #f4f5f7;
  --rf-table-alt: #f7f8f9;
  --rf-quote-border: #0052cc;
  --rf-radius: 4px;
}
:root[data-theme="dark"] .readme-forge-bitbucket {
  --rf-bg: #1d2125;
  --rf-chrome-bg: #22272b;
  --rf-border: #38414a;
  --rf-border-muted: #2c333a;
  --rf-fg: #dee4ea;
  --rf-fg-muted: #9fadbc;
  --rf-accent: #579dff;
  --rf-link: #579dff;
  --rf-code-bg: #2c333a;
  --rf-pre-bg: #22272b;
  --rf-table-alt: #21262b;
  --rf-quote-border: #579dff;
  --rf-note: #579dff; --rf-tip: #4bce97; --rf-important: #9f8fef; --rf-warning: #f5cd47; --rf-caution: #f87168;
}

/* Generic Studio / Editorial Preset */
.readme-forge-generic {
  --rf-bg: #fffdf9;
  --rf-chrome-bg: #f4f1ea;
  --rf-border: #dfd9cc;
  --rf-border-muted: #e9e4d8;
  --rf-fg: #1f1d1a;
  --rf-fg-muted: #5f5b52;
  --rf-accent: #2f5bd3;
  --rf-link: #234bb8;
  --rf-code-bg: #efebe2;
  --rf-pre-bg: #f6f3ec;
  --rf-table-alt: #f8f5ee;
  --rf-quote-border: #2f5bd3;
  --rf-radius: 12px;
  --rf-shadow: 0 2px 12px rgb(31 29 26 / 0.06);
  --rf-line: 1.65;
}
:root[data-theme="dark"] .readme-forge-generic {
  --rf-bg: #16181e;
  --rf-chrome-bg: #1d2028;
  --rf-border: #2f3442;
  --rf-border-muted: #262a36;
  --rf-fg: #e9ecf3;
  --rf-fg-muted: #a1a8b8;
  --rf-accent: #7da0f8;
  --rf-link: #97b5ff;
  --rf-code-bg: #232734;
  --rf-pre-bg: #1c1f29;
  --rf-table-alt: #1a1d26;
  --rf-quote-border: #7da0f8;
  --rf-shadow: 0 4px 18px rgb(0 0 0 / 0.28);
  --rf-note: #7da0f8; --rf-tip: #4fd18b; --rf-important: #b197fc; --rf-warning: #f0c351; --rf-caution: #f87171;
}

.readme-chrome {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 0 14px;
  min-height: 46px;
  background: var(--rf-chrome-bg);
  border-bottom: 1px solid var(--rf-border);
}
.readme-chrome-left { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; min-width: 0; }
.readme-tab {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 11px 6px 9px;
  border-bottom: 2px solid transparent;
  color: var(--rf-fg);
}
.readme-tab.is-active { border-bottom-color: var(--rf-accent); }
.readme-tab h2 { margin: 0; font-size: 0.9rem; font-weight: 600; line-height: 1.2; color: var(--rf-fg); }
.readme-icon { flex-shrink: 0; color: var(--rf-fg-muted); }
.readme-file-meta { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 0.8rem; color: var(--rf-fg-muted); }
.readme-file-meta code { background: var(--rf-code-bg); padding: 1px 6px; border-radius: 4px; color: var(--rf-fg); font-size: 0.78rem; }
.readme-file-meta .badge { border-color: var(--rf-border); color: var(--rf-fg-muted); }
.readme-chrome-right { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 6px 0; }
.readme-ctrl {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 28px;
  padding: 3px 10px;
  border: 1px solid var(--rf-border);
  border-radius: 6px;
  background: var(--rf-bg);
  color: var(--rf-fg);
  font-size: 0.82rem;
  font-weight: 500;
  text-decoration: none;
  cursor: pointer;
}
.readme-ctrl:hover { background: var(--rf-code-bg); text-decoration: none; }
.readme-outline { position: relative; }
.readme-outline summary { list-style: none; }
.readme-outline summary::-webkit-details-marker { display: none; }
.readme-outline-menu {
  position: absolute;
  right: 0;
  top: calc(100% + 4px);
  z-index: 6;
  width: min(300px, 80vw);
  max-height: 360px;
  overflow-y: auto;
  background: var(--rf-bg);
  border: 1px solid var(--rf-border);
  border-radius: 8px;
  padding: 6px;
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.16);
}
.readme-outline-menu ul { list-style: none; margin: 0; padding: 0; }
.readme-outline-menu a { display: block; padding: 4px 8px; border-radius: 4px; font-size: 0.84rem; color: var(--rf-fg); text-decoration: none; }
.readme-outline-menu a:hover { background: var(--rf-code-bg); color: var(--rf-link); }
.readme-outline-menu .outline-l2 a { padding-left: 18px; color: var(--rf-fg-muted); }
.readme-outline-menu .outline-l3 a { padding-left: 28px; color: var(--rf-fg-muted); font-size: 0.8rem; }
.readme-outline-menu .outline-l4 a { padding-left: 38px; color: var(--rf-fg-muted); font-size: 0.78rem; }

.readme-langs .pills { margin: 0; gap: 4px; }
.readme-langs .pill { min-height: 28px; padding: 2px 9px; font-size: 0.8rem; border-color: var(--rf-border); background: var(--rf-bg); color: var(--rf-fg); }
.readme-langs .pill.is-current { border-color: var(--rf-accent); background: var(--rf-code-bg); }
.readme-langs-compact { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; }
.readme-lang-select { font: inherit; font-size: 0.82rem; padding: 3px 8px; border: 1px solid var(--rf-border); border-radius: 6px; background: var(--rf-bg); color: var(--rf-fg); min-height: 28px; }
.readme-lang-all { font-size: 0.78rem; color: var(--rf-fg-muted); }
.readme-lang-all summary { cursor: pointer; text-align: right; }
.readme-lang-all .pills { margin-top: 6px; justify-content: flex-end; }
.readme-fallback-note { margin: 12px 24px 0; padding: 8px 12px; border: 1px solid var(--warn-border); background: var(--warn-bg); border-radius: 6px; font-size: 0.9rem; color: var(--text); }

/* GitHub-faithful markdown-body typography */
.readme-body {
  padding: 28px 32px;
  font-size: 16px;
  line-height: var(--rf-line);
  color: var(--rf-fg);
  overflow-wrap: anywhere;
}
.readme-body[dir="rtl"] { text-align: right; }
.readme-body > *:first-child { margin-top: 0 !important; }
.readme-body > *:last-child { margin-bottom: 0 !important; }
.readme-body a { color: var(--rf-link); text-decoration: none; }
.readme-body a:hover { text-decoration: underline; }
.readme-body h3, .readme-body h4, .readme-body h5, .readme-body h6 {
  position: relative;
  margin-top: 24px;
  margin-bottom: 16px;
  font-weight: 600;
  line-height: 1.25;
  color: var(--rf-fg);
  scroll-margin-top: 72px;
}
.readme-body [data-md-level="1"] { font-size: 2em; padding-bottom: 0.3em; border-bottom: 1px solid var(--rf-border-muted); }
.readme-body [data-md-level="2"] { font-size: 1.5em; padding-bottom: 0.3em; border-bottom: 1px solid var(--rf-border-muted); }
.readme-body [data-md-level="3"] { font-size: 1.25em; }
.readme-body [data-md-level="4"] { font-size: 1em; }
.readme-body [data-md-level="5"] { font-size: 0.875em; }
.readme-body [data-md-level="6"] { font-size: 0.85em; color: var(--rf-fg-muted); }
.readme-body .heading-anchor {
  margin-inline-start: 6px;
  color: var(--rf-fg-muted);
  opacity: 0;
  text-decoration: none;
  font-weight: 400;
  transition: opacity 0.12s ease;
}
.readme-body h3:hover .heading-anchor,
.readme-body h4:hover .heading-anchor,
.readme-body h5:hover .heading-anchor,
.readme-body h6:hover .heading-anchor,
.readme-body .heading-anchor:focus-visible { opacity: 1; text-decoration: none; }
.readme-body p, .readme-body blockquote, .readme-body ul, .readme-body ol, .readme-body dl, .readme-body .table-wrap, .readme-body pre, .readme-body details {
  margin-top: 0;
  margin-bottom: 16px;
}
.readme-body [align="center"] { text-align: center; }
.readme-body [align="right"] { text-align: right; }
.readme-body [align="left"] { text-align: left; }
.readme-body p[align="center"] img, .readme-body div[align="center"] img { margin-left: auto; margin-right: auto; }
.readme-body ul, .readme-body ol { padding-inline-start: 2em; }
.readme-body li + li { margin-top: 0.25em; }
.readme-body ul.contains-task-list { list-style: none; padding-inline-start: 1.4em; }
.readme-body li.task-list-item input[type="checkbox"] { margin: 0 0.45em 0.15em -1.2em; vertical-align: middle; }
.readme-body blockquote {
  margin-inline: 0;
  padding: 0 1em;
  color: var(--rf-fg-muted);
  border-inline-start: 0.25em solid var(--rf-quote-border);
}
.readme-body blockquote > :last-child { margin-bottom: 0; }
.readme-body code {
  padding: 0.2em 0.4em;
  font-size: 85%;
  background: var(--rf-code-bg);
  border-radius: 6px;
}
.readme-body pre {
  padding: 16px;
  overflow-x: auto;
  font-size: 85%;
  line-height: 1.45;
  background: var(--rf-pre-bg);
  border: 1px solid var(--rf-border-muted);
  border-radius: 6px;
}
.readme-body pre code { padding: 0; font-size: 100%; background: transparent; border-radius: 0; }
.readme-body kbd {
  display: inline-block;
  padding: 3px 5px;
  font: 11px/10px var(--mono);
  color: var(--rf-fg);
  vertical-align: middle;
  background: var(--rf-pre-bg);
  border: 1px solid var(--rf-border);
  border-bottom-color: var(--rf-border);
  border-radius: 6px;
  box-shadow: inset 0 -1px 0 var(--rf-border);
}
.readme-body hr { height: 0.25em; padding: 0; margin: 24px 0; background-color: var(--rf-border-muted); border: 0; }
.readme-body img { max-width: 100%; height: auto; box-sizing: content-box; border-style: none; }
.readme-body picture { display: inline-block; max-width: 100%; }
.readme-body .table-wrap { width: 100%; overflow-x: auto; }
.readme-body table { width: max-content; max-width: 100%; border-collapse: collapse; background: var(--rf-bg); border: 0; }
.readme-body th, .readme-body td { padding: 6px 13px; border: 1px solid var(--rf-border); color: var(--rf-fg); }
.readme-body th { font-weight: 600; background: var(--rf-bg); }
.readme-body tbody tr:nth-child(2n) { background: var(--rf-table-alt); }
.readme-body details { border: 1px solid var(--rf-border-muted); border-radius: 6px; padding: 8px 12px; background: var(--rf-pre-bg); }
.readme-body details > summary { cursor: pointer; font-weight: 600; }
.readme-body details[open] > summary { margin-bottom: 8px; }
.readme-plain { white-space: pre-wrap; margin: 0; }

/* GitHub Alerts */
.markdown-alert {
  padding: 0.5rem 1rem;
  margin-bottom: 16px;
  color: inherit;
  border-inline-start: 0.25em solid var(--rf-note);
  background: transparent;
}
.markdown-alert > :last-child { margin-bottom: 0; }
.markdown-alert .markdown-alert-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 500;
  line-height: 1;
  margin-bottom: 8px;
  color: var(--rf-note);
}
.markdown-alert .octicon { fill: currentColor; flex-shrink: 0; }
.markdown-alert-tip { border-inline-start-color: var(--rf-tip); }
.markdown-alert-tip .markdown-alert-title { color: var(--rf-tip); }
.markdown-alert-important { border-inline-start-color: var(--rf-important); }
.markdown-alert-important .markdown-alert-title { color: var(--rf-important); }
.markdown-alert-warning { border-inline-start-color: var(--rf-warning); }
.markdown-alert-warning .markdown-alert-title { color: var(--rf-warning); }
.markdown-alert-caution { border-inline-start-color: var(--rf-caution); }
.markdown-alert-caution .markdown-alert-title { color: var(--rf-caution); }

/* GitHub dark/light image fragment toggles */
:root[data-theme="dark"] .gh-light-only { display: none !important; }
:root:not([data-theme="dark"]) .gh-dark-only { display: none !important; }

/* Icon guide (/icons) */
.icon-guide .hero { margin-bottom: 16px; }
.icon-coverage-line { margin: 0; font-size: 0.96rem; color: var(--text); }
.icon-legend { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 14px; margin: 18px 0 18px; }
.icon-legend-item { display: flex; align-items: center; gap: 14px; padding: 14px 16px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); }
.icon-legend-title { margin: 0 0 2px; font-weight: 650; }
.icon-legend-desc { margin: 0; font-size: 0.9rem; color: var(--muted); }
.example-mark { width: 32px; height: 32px; color: var(--muted); display: block; }
.icon-jump { margin: 0 0 28px; }
.res-section { margin: 32px 0; scroll-margin-top: 72px; }
.res-section h2 { font-family: var(--font-display); font-size: 1.35rem; font-weight: 650; letter-spacing: -0.02em; margin: 0 0 6px; }
.res-intro { margin: 0 0 14px; color: var(--muted); max-width: 72ch; }
.res-grid { list-style: none; margin: 0 0 14px; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
.res-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 14px 16px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.res-card-featured { border-color: var(--accent); }
.res-card-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 6px 10px; }
.res-card h3 { margin: 0; font-size: 1.02rem; }
.res-card h3 a { color: var(--text); text-decoration: none; }
.res-card h3 a:hover { color: var(--link); text-decoration: underline; }
.res-card p { margin: 0; font-size: 0.92rem; color: var(--muted); overflow-wrap: anywhere; }
.res-tier { font-size: 0.75rem; padding: 1px 7px; border-radius: 999px; border: 1px solid var(--border); color: var(--muted); white-space: nowrap; }
.res-note { margin: 10px 0 0; padding: 10px 14px; border-left: 3px solid var(--border); background: var(--surface); border-radius: 0 var(--radius) var(--radius) 0; color: var(--muted); font-size: 0.92rem; max-width: 76ch; }
.icon-checklist { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 12px 18px; max-width: 72ch; }
.icon-checklist h3 { margin: 0 0 6px; font-size: 1rem; }
.icon-checklist ul { margin: 0; padding-left: 1.25em; font-size: 0.93rem; color: var(--muted); }
.icon-checklist li + li { margin-top: 4px; }
.icon-spec-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; margin-bottom: 14px; }
.missing-icons-list { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 12px 16px; }
.missing-icons-list summary { cursor: pointer; font-weight: 650; }
.missing-list { list-style: none; margin: 12px 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 8px 16px; }
.missing-list li { display: flex; align-items: center; gap: 8px; min-width: 0; font-size: 0.93rem; }
.missing-meta { color: var(--muted); font-size: 0.82rem; }
.missing-repo { margin-left: auto; font-size: 0.82rem; white-space: nowrap; }

.site-footer { position: relative; z-index: 1; overflow: hidden; border-top: 1px dashed var(--border-strong); background-color: var(--footer-bg); --footer-fade-angle: 112deg; }
.site-footer::before { content: ""; position: absolute; inset: 0; pointer-events: none; z-index: 0; background-image: repeating-linear-gradient(45deg, var(--hatch-line) 0 1px, transparent 1px 12px), repeating-linear-gradient(-45deg, var(--hatch-line) 0 1px, transparent 1px 12px); -webkit-mask-image: linear-gradient(var(--footer-fade-angle), rgb(0 0 0 / 1) 8%, rgb(0 0 0 / 0) 86%); mask-image: linear-gradient(var(--footer-fade-angle), rgb(0 0 0 / 1) 8%, rgb(0 0 0 / 0) 86%); }
.site-footer > * { position: relative; z-index: 1; }
.footer-cols { max-width: 1200px; margin: 0 auto; padding: 28px 16px 8px; display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 20px; }
.footer-head { font-size: 0.85rem; color: var(--muted); margin: 0 0 8px; }
.footer-cols ul { list-style: none; margin: 0; padding: 0; }
.footer-cols li a { font-size: 16px; color: var(--text); text-decoration: none; display: inline-flex; min-height: 32px; align-items: center; }
.footer-cols li a:hover, .footer-cols li a:focus-visible { text-decoration: underline; color: var(--link); }
.footer-note { max-width: 1200px; margin: 0 auto; padding: 8px 16px 28px; color: var(--muted); font-size: 0.88rem; }

@media (max-width: 860px) {
  .browse { grid-template-columns: 1fr; }
  .filters { position: relative; top: auto; }
  .library-body { grid-template-columns: 1fr; }
  .readme-body { padding: 18px 16px; }
}
@media (max-width: 640px) {
  .nav-inline { display: none; }
  .menu { display: block; }
  .brand-sub { display: none; }
  .icon-guide .hero { padding: 16px 16px 14px 20px; }
  body[data-ui-check-page="directory"] .hero { padding: 16px 16px 8px 20px; }
  .search-dock { padding: 8px 16px 14px 20px; }
  .hero h1, .library-head h1 { font-size: 1.6rem; }
  .library-title-row { align-items: flex-start; gap: 12px; }
}

/* =========================================================================
 * Architectural Analytics Deck, Multi-Tier Badges & Host Envelope Visuals
 * ========================================================================= */
:root {
  --niche: #6d28d9; --niche-soft: #f3e8ff;
  --legacy: #b45309; --legacy-soft: #fef3c7;
  --caution: #b91c1c; --caution-soft: #fee2e2;
  --m-arch: #2f5bd3; --m-arch-bg: #dbe4fb; --m-arch-lost: #9db6f3;
  --m-cap: #0f766e; --m-cap-bg: #d4f0ec; --m-cap-lost: #7fcfc5;
  --m-int: #7c3aed; --m-int-bg: #e9ddfc; --m-int-lost: #b999f5;
  --m-cov: #d97706; --m-cov-bg: #fdead2; --m-cov-lost: #f5b96b;
  --m-mnt: #15803d; --m-mnt-bg: #d6f3e0; --m-mnt-lost: #7ed49d;
  --cap-good: #166534; --cap-good-soft: #e6f4ea;
  --cap-mid: #475569; --cap-mid-soft: #eef2f6;
  --cap-warn: #92400e; --cap-warn-soft: #fef3c7;
  --cap-bad: #991b1b; --cap-bad-soft: #fee2e2;
}
:root[data-theme="dark"] {
  --niche: #c4b5fd; --niche-soft: #2a1d4a;
  --legacy: #fbbf24; --legacy-soft: #33250d;
  --caution: #f87171; --caution-soft: #3b1719;
  --m-arch: #6d93f2; --m-arch-bg: #1c2640; --m-arch-lost: #3b5699;
  --m-cap: #2dd4bf; --m-cap-bg: #122d2c; --m-cap-lost: #1f6b64;
  --m-int: #a78bfa; --m-int-bg: #251c3d; --m-int-lost: #543f91;
  --m-cov: #fbbf24; --m-cov-bg: #332510; --m-cov-lost: #7d5b1a;
  --m-mnt: #4ade80; --m-mnt-bg: #132b1c; --m-mnt-lost: #256c40;
  --cap-good: #7ee787; --cap-good-soft: #152b1d;
  --cap-mid: #a3abba; --cap-mid-soft: #1f2530;
  --cap-warn: #fbbf24; --cap-warn-soft: #33250d;
  --cap-bad: #f87171; --cap-bad-soft: #3b1719;
}

.tier-niche { background: var(--niche-soft); color: var(--niche); border: 1px solid var(--niche); }
.tier-legacy { background: var(--legacy-soft); color: var(--legacy); border: 1px solid var(--legacy); }
.tier-caution { background: var(--caution-soft); color: var(--caution); border: 1px solid var(--caution); }
.card-warn-pill { font-size: 0.72rem; font-weight: 600; padding: 1px 6px; border-radius: 999px; background: var(--caution-soft); color: var(--caution); border: 1px solid var(--caution); white-space: nowrap; font-variant-numeric: tabular-nums; }
.card-env-pill { font-size: 0.72rem; font-weight: 500; padding: 1px 6px; border-radius: 999px; background: var(--surface-2); color: var(--muted); border: 1px solid var(--border); white-space: nowrap; font-variant-numeric: tabular-nums; }
.scope-switch .pills { margin: 0; gap: 4px; }
.scope-switch .pill { min-height: 28px; padding: 3px 9px; font-size: 0.82rem; }
.axis-mult { font-size: 0.76rem; color: var(--caution); font-weight: 600; font-variant-numeric: tabular-nums; }
.rating-env-note { margin: 0 0 6px; font-size: 0.84rem; color: var(--muted); line-height: 1.4; }
.rating-area-note { margin: 0 0 12px; font-size: 0.84rem; color: var(--muted); }
.rating-raw-area { font-size: 0.8rem; }
.rating-jump { margin: 12px 0 0; font-size: 0.85rem; }

.analytics-deck {
  background: var(--surface);
  border: 1px solid var(--border-strong);
  border-radius: 14px 6px 12px 8px;
  padding: 18px 20px;
  margin: 18px 0 24px;
  box-shadow: 3px 3px 0 var(--shadow-offset);
  scroll-margin-top: 72px;
}
.analytics-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 14px;
}
.analytics-title-group { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.analytics-head h2 { margin: 0; font-family: var(--font-display); font-size: 1.2rem; font-weight: 650; }
.badge-area { background: var(--accent-soft); border-color: var(--accent); color: var(--link); font-variant-numeric: tabular-nums; }
.analytics-score-summary { display: inline-flex; align-items: baseline; gap: 4px; font-variant-numeric: tabular-nums; }
.analytics-big { font-size: 1.6rem; font-weight: 700; line-height: 1; }
.analytics-outof { font-size: 0.92rem; color: var(--muted); }
.analytics-scope-tag { font-size: 0.78rem; color: var(--muted); margin-left: 6px; }

.seg-bar-wrap { position: relative; margin-bottom: 16px; }
.seg-bar-caption { margin: 0 0 8px; font-size: 0.85rem; color: var(--muted); }
.seg-bar-svg { width: 100%; height: auto; display: block; overflow: visible; }
.seg-hit { cursor: pointer; outline: none; }
.seg-hit-rect { fill: transparent; stroke: transparent; stroke-width: 2; transition: fill 0.12s ease, stroke 0.12s ease; }
.seg-hit:hover .seg-hit-rect, .seg-hit:focus-visible .seg-hit-rect, .seg-hit.is-hovered .seg-hit-rect { fill: rgb(255 255 255 / 0.16); stroke: var(--focus); }
.seg-tooltip {
  position: absolute;
  left: var(--tip-x, 0px);
  top: var(--tip-y, 0px);
  z-index: 20;
  max-width: min(320px, calc(100% - 8px));
  padding: 9px 12px;
  border-radius: 8px;
  background: var(--surface);
  border: 1px solid var(--border-strong);
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.18);
  color: var(--text);
  font-size: 0.82rem;
  line-height: 1.4;
  pointer-events: none;
}
.seg-tooltip[hidden] { display: none; }
.seg-tip-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-bottom: 2px; }
.seg-tip-title { font-weight: 700; }
.seg-tip-weight { color: var(--muted); font-size: 0.76rem; white-space: nowrap; }
.seg-tip-score { font-weight: 650; font-variant-numeric: tabular-nums; }
.seg-tip-delta { color: var(--caution); font-size: 0.76rem; font-weight: 600; font-variant-numeric: tabular-nums; }
.seg-tip-delta.is-clean { color: var(--muted); font-weight: 500; }
.seg-tip-reasons { margin: 4px 0 0; color: var(--muted); font-size: 0.76rem; line-height: 1.35; }
.seg-tip-hint { margin: 5px 0 0; color: var(--link); font-size: 0.75rem; font-weight: 600; }
.seg-bg-arch { fill: var(--m-arch-bg); }
.seg-bg-cap { fill: var(--m-cap-bg); }
.seg-bg-int { fill: var(--m-int-bg); }
.seg-bg-cov { fill: var(--m-cov-bg); }
.seg-bg-mnt { fill: var(--m-mnt-bg); }
.seg-lost-arch { fill: var(--m-arch-lost); }
.seg-lost-cap { fill: var(--m-cap-lost); }
.seg-lost-int { fill: var(--m-int-lost); }
.seg-lost-cov { fill: var(--m-cov-lost); }
.seg-lost-mnt { fill: var(--m-mnt-lost); }
.seg-fill-arch { fill: var(--m-arch); }
.seg-fill-cap { fill: var(--m-cap); }
.seg-fill-int { fill: var(--m-int); }
.seg-fill-cov { fill: var(--m-cov); }
.seg-fill-mnt { fill: var(--m-mnt); }
.seg-score-lbl { font-size: 11px; font-weight: 700; fill: var(--text); font-family: var(--font); }
.seg-axis-lbl { font-size: 10px; font-weight: 500; fill: var(--muted); font-family: var(--font); }
.seg-env-line { stroke: var(--caution); stroke-width: 2; stroke-dasharray: 4 2; }
.seg-env-lbl { font-size: 10px; font-weight: 700; fill: var(--caution); font-family: var(--font); }

.seg-legend { list-style: none; margin: 10px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px 10px; font-size: 0.84rem; }
.seg-legend-item { display: flex; max-width: 100%; }
.seg-legend-btn {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  padding: 6px 10px;
  border-radius: 7px;
  border: 1px solid var(--border);
  background: var(--surface-2);
  color: var(--text);
  text-decoration: none;
  max-width: 100%;
  transition: border-color 0.12s ease, background-color 0.12s ease, transform 0.12s ease;
}
.seg-legend-btn:hover, .seg-legend-btn:focus-visible, .seg-legend-btn.is-hovered {
  background: var(--accent-soft);
  border-color: var(--accent);
  color: var(--text);
  text-decoration: none;
}
.seg-legend-main { display: inline-flex; align-items: flex-start; gap: 6px; min-width: 0; flex: 1 1 auto; }
.seg-swatch { width: 10px; height: 10px; border-radius: 3px; flex-shrink: 0; margin-top: 0.28em; }
.seg-swatch-arch { background: var(--m-arch); }
.seg-swatch-cap { background: var(--m-cap); }
.seg-swatch-int { background: var(--m-int); }
.seg-swatch-cov { background: var(--m-cov); }
.seg-swatch-mnt { background: var(--m-mnt); }
.seg-legend-label { min-width: 0; line-height: 1.3; overflow-wrap: break-word; }
.seg-legend-w { color: var(--muted); font-size: 0.78rem; white-space: nowrap; }
.seg-legend-metrics { display: inline-flex; align-items: baseline; gap: 6px; margin-left: auto; flex-shrink: 0; }
.seg-legend-val { font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
.seg-legend-arrow { color: var(--muted); font-size: 0.8rem; transition: transform 0.12s ease, color 0.12s ease; }
.seg-legend-btn:hover .seg-legend-arrow, .seg-legend-btn:focus-visible .seg-legend-arrow, .seg-legend-btn.is-hovered .seg-legend-arrow { color: var(--link); transform: translateX(2px); }
.seg-delta { font-size: 0.74rem; color: var(--caution); font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.seg-delta.is-clean { color: var(--muted); font-weight: 500; }

.envelope-card {
  background: var(--bg);
  border: 1px solid var(--border);
  border-left: 3px solid var(--legacy);
  border-radius: 8px;
  padding: 12px 14px;
  margin-bottom: 16px;
}
.envelope-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 4px; }
.envelope-head h3 { margin: 0; font-size: 0.96rem; font-weight: 650; }
.envelope-factor { font-size: 0.8rem; font-weight: 700; color: var(--legacy); font-variant-numeric: tabular-nums; }
.envelope-copy { margin: 0 0 8px; font-size: 0.88rem; color: var(--muted); }
.envelope-svg { width: 100%; height: auto; display: block; }
.env-lbl { font-size: 11px; fill: var(--muted); font-family: var(--font); font-weight: 500; }
.env-val { font-size: 12px; fill: var(--text); font-family: var(--font); font-weight: 700; }
.env-track { fill: var(--surface-2); }
.env-tick { stroke: var(--border); stroke-width: 1; }
.env-fill-intrinsic { fill: var(--m-arch); }
.env-fill-host { fill: var(--legacy); }
.env-fill-global { fill: var(--m-mnt); }
.env-ceil-line { stroke: var(--legacy); stroke-width: 1.5; stroke-dasharray: 4 3; }

.analytics-grid { display: grid; grid-template-columns: minmax(260px, 340px) minmax(0, 1fr); gap: 20px; align-items: start; }
.radar-panel { background: var(--bg); border: 1px solid var(--border); border-radius: 10px; padding: 14px; }
.radar-panel h3, .arch-block h3 { margin: 0 0 8px; font-size: 0.94rem; font-weight: 650; }
.radar-svg { width: 100%; height: auto; display: block; margin: 0 auto; }
.radar-ring { fill: none; stroke: var(--border); stroke-width: 1; }
.radar-ring-outer { stroke: var(--border-strong); stroke-width: 1.25; }
.radar-spoke { stroke: var(--border); stroke-width: 1; }
.radar-tick { font-size: 9px; fill: var(--muted); font-family: var(--font); }
.radar-host-env { fill: none; stroke: var(--legacy); stroke-width: 1.75; stroke-dasharray: 3 3; }
.radar-raw { fill: none; stroke: var(--muted); stroke-width: 1.5; stroke-dasharray: 5 3; }
.radar-fill { fill: var(--accent); fill-opacity: 0.24; stroke: var(--accent); stroke-width: 2; }
.radar-fill-solid { fill: var(--solid); fill-opacity: 0.22; stroke: var(--solid); }
.radar-fill-rising { fill: var(--rising); fill-opacity: 0.24; stroke: var(--rising); }
.radar-fill-niche { fill: var(--niche); fill-opacity: 0.22; stroke: var(--niche); }
.radar-fill-legacy { fill: var(--legacy); fill-opacity: 0.24; stroke: var(--legacy); }
.radar-fill-caution { fill: var(--caution); fill-opacity: 0.22; stroke: var(--caution); }
.radar-dot { stroke: var(--surface); stroke-width: 1.5; }
.radar-dot-arch { fill: var(--m-arch); }
.radar-dot-cap { fill: var(--m-cap); }
.radar-dot-int { fill: var(--m-int); }
.radar-dot-cov { fill: var(--m-cov); }
.radar-dot-mnt { fill: var(--m-mnt); }
.radar-lbl { font-size: 11px; font-weight: 600; fill: var(--text); font-family: var(--font); }
.radar-lbl-val { font-size: 10px; fill: var(--muted); font-family: var(--font); }
.radar-legend { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px 12px; font-size: 0.8rem; color: var(--muted); }
.radar-legend li { display: inline-flex; align-items: center; gap: 5px; }
.rl-swatch { width: 12px; height: 3px; border-radius: 2px; display: inline-block; }
.rl-eff { background: var(--accent); height: 8px; opacity: 0.65; }
.rl-raw { border-top: 2px dashed var(--muted); height: 0; }
.rl-host { border-top: 2px dotted var(--legacy); height: 0; }
.radar-note { margin: 8px 0 0; font-size: 0.8rem; color: var(--muted); line-height: 1.4; }

.arch-details-panel { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.arch-takeaway { margin: 0; padding: 10px 12px; background: var(--surface-2); border-left: 3px solid var(--accent); border-radius: 0 8px 8px 0; font-size: 0.94rem; font-weight: 500; line-height: 1.45; }
.cap-chips { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.cap-chip { display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px; border-radius: 999px; font-size: 0.8rem; border: 1px solid var(--border); }
.cap-k { color: var(--muted); font-weight: 500; }
.cap-v { font-weight: 650; }
.cap-good { background: var(--cap-good-soft); border-color: var(--cap-good); color: var(--cap-good); }
.cap-good .cap-k { color: var(--cap-good); opacity: 0.82; }
.cap-mid { background: var(--cap-mid-soft); border-color: var(--border-strong); color: var(--cap-mid); }
.cap-warn { background: var(--cap-warn-soft); border-color: var(--cap-warn); color: var(--cap-warn); }
.cap-warn .cap-k { color: var(--cap-warn); opacity: 0.85; }
.cap-bad { background: var(--cap-bad-soft); border-color: var(--cap-bad); color: var(--cap-bad); }
.cap-bad .cap-k { color: var(--cap-bad); opacity: 0.85; }

.modifiers-list, .caveats-list, .related-list { margin: 0; padding-left: 1.1em; font-size: 0.86rem; line-height: 1.45; }
.modifiers-list li + li, .caveats-list li + li, .related-list li + li { margin-top: 5px; }
.modifiers-list { list-style: none; padding-left: 0; }
.mod-factor { display: inline-block; font-size: 0.76rem; font-weight: 700; padding: 0 5px; border-radius: 4px; background: var(--caution-soft); color: var(--caution); font-variant-numeric: tabular-nums; margin-right: 4px; }
.mod-axis { font-weight: 650; }
.mod-clean { margin: 0; font-size: 0.86rem; color: var(--cap-good); background: var(--cap-good-soft); padding: 6px 10px; border-radius: 6px; border: 1px solid var(--cap-good); }
.related-list { list-style: none; padding-left: 0; }

.axis-page { display: flex; flex-direction: column; gap: 18px; }
.axis-hero {
  background: var(--surface);
  border: 1px solid var(--border-strong);
  border-radius: 14px 6px 12px 8px;
  padding: 20px 22px;
  box-shadow: 3px 3px 0 var(--shadow-offset);
}
.axis-hero-top { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 12px 20px; margin-bottom: 10px; }
.axis-hero h1 { margin: 0; font-family: var(--font-display); font-size: 1.65rem; line-height: 1.2; letter-spacing: -0.02em; }
.axis-hero .lede { margin: 0 0 14px; }
.axis-hero .actions { display: flex; flex-wrap: wrap; gap: 8px; }

.axis-tabs { display: flex; flex-wrap: wrap; gap: 8px; }
.axis-tab {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 12px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  text-decoration: none;
  font-size: 0.88rem;
  font-weight: 550;
}
.axis-tab:hover, .axis-tab:focus-visible { border-color: var(--accent); background: var(--accent-soft); text-decoration: none; }
.axis-tab.is-current { border-color: var(--accent); background: var(--accent-soft); color: var(--link); font-weight: 700; }
.axis-tab .seg-swatch { margin-top: 0; }
.axis-tab-val { font-variant-numeric: tabular-nums; font-weight: 700; color: var(--muted); }
.axis-tab.is-current .axis-tab-val { color: var(--link); }

.axis-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 18px 20px;
}
.axis-card h2, .axis-section h2 { margin: 0 0 10px; font-family: var(--font-display); font-size: 1.18rem; font-weight: 650; }
.axis-section-lede { margin: -4px 0 12px; font-size: 0.92rem; color: var(--muted); }
.axis-math-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(135px, 1fr)); gap: 10px; margin-bottom: 12px; }
.axis-math-cell { background: var(--surface-2); border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; display: flex; flex-direction: column; gap: 2px; }
.axis-math-k { font-size: 0.78rem; color: var(--muted); }
.axis-math-v { font-size: 1.1rem; font-weight: 700; font-variant-numeric: tabular-nums; }
.axis-math-v.is-penalized { color: var(--caution); }
.axis-card .envelope-card { margin-bottom: 0; }

.ai-explain-card {
  background: var(--surface);
  border: 1px solid var(--border-strong);
  border-left: 4px solid var(--accent);
  border-radius: var(--radius);
  padding: 18px 20px;
}
.ai-explain-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; margin-bottom: 10px; }
.ai-explain-head h2 { margin: 0; font-family: var(--font-display); font-size: 1.18rem; font-weight: 650; }
.ai-badge {
  display: inline-flex;
  align-items: center;
  font-size: 0.76rem;
  font-weight: 650;
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--surface-2);
  border: 1px solid var(--border);
  color: var(--muted);
}
.ai-badge.is-ai { background: var(--accent-soft); border-color: var(--accent); color: var(--link); }
.ai-summary { margin: 0 0 14px; font-size: 0.98rem; line-height: 1.55; }
.ai-cols { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 20px; margin-bottom: 12px; }
.ai-cols h3 { margin: 0 0 6px; font-size: 0.9rem; font-weight: 650; }
.ai-list { margin: 0; padding-left: 1.15em; font-size: 0.9rem; line-height: 1.48; }
.ai-list li + li { margin-top: 4px; }
.ai-rec { margin: 0; padding: 10px 12px; border-radius: 8px; background: var(--surface-2); font-size: 0.92rem; line-height: 1.45; }
.ai-footnote { margin: 10px 0 0; font-size: 0.8rem; color: var(--muted); }
.ai-retry-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-top: 10px; }
.ai-retry-row .ai-footnote { margin: 0; }
.ai-retry-status { font-size: 0.8rem; color: var(--muted); }

.criteria-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.criterion-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 15px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.criterion-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.criterion-head h3 { margin: 0; font-size: 1rem; font-weight: 650; line-height: 1.3; }
.criterion-emphasis {
  font-size: 0.72rem;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--surface-2);
  border: 1px solid var(--border);
  color: var(--muted);
  white-space: nowrap;
  flex-shrink: 0;
}
.criterion-measure { margin: 0; font-size: 0.9rem; color: var(--muted); line-height: 1.48; }
.criterion-meta { margin: 0; display: grid; gap: 6px; font-size: 0.84rem; border-top: 1px solid var(--border); padding-top: 8px; }
.criterion-meta dt { font-weight: 650; color: var(--text); font-size: 0.78rem; }
.criterion-meta dd { margin: 1px 0 0; color: var(--muted); line-height: 1.4; }
.criterion-ai-note { margin: 0; padding: 8px 10px; border-left: 3px solid var(--accent); background: var(--accent-soft); border-radius: 0 6px 6px 0; font-size: 0.85rem; line-height: 1.45; }
.criterion-ai-note[hidden] { display: none; }

.band-table-wrap { overflow-x: auto; }
.band-table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
.band-table th, .band-table td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--border); vertical-align: top; }
.band-table tbody tr:last-child td { border-bottom: 0; }
.band-row.is-current { background: var(--accent-soft); }
.axis-extra-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 14px; }

@media (max-width: 720px) {
  .analytics-grid { grid-template-columns: 1fr; }
  .ai-cols, .criteria-grid { grid-template-columns: 1fr; }
}
`;

export const SITE_CSS_HASH = shortHash(SITE_CSS);
