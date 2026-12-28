import { shortHash } from "./hash";

/** Static assets served by the Worker itself (no build step, no assets binding needed). */

export const THEME_BOOT_JS = `(function () {
  try {
    var saved = localStorage.getItem("ph-theme");
    var sys = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    document.documentElement.dataset.theme = saved === "dark" || saved === "light" ? saved : sys;
  } catch (e) {}
})();
`;

export const SITE_JS = `(function () {
  "use strict";
  var root = document.documentElement;
  var media = window.matchMedia("(prefers-color-scheme: dark)");
  var toggle = document.getElementById("theme-toggle");

  // Keep <picture><source media="(prefers-color-scheme: ...)"> inside READMEs in sync with manual theme toggles.
  function syncThemePictures() {
    var isDark = root.dataset.theme === "dark";
    var sources = document.querySelectorAll("source[data-theme-media]");
    for (var i = 0; i < sources.length; i++) {
      var mode = sources[i].getAttribute("data-theme-media");
      if (mode === "dark") sources[i].setAttribute("media", isDark ? "all" : "not all");
      else if (mode === "light") sources[i].setAttribute("media", isDark ? "not all" : "all");
    }
  }

  function label() {
    if (!toggle) return;
    var next = root.dataset.theme === "dark" ? "light" : "dark";
    toggle.setAttribute("aria-label", "Switch to " + next + " theme");
    toggle.title = "Switch to " + next + " theme";
  }
  // Randomized vertical blue gradient with a narrow blood-red -> bright-red -> blood-red vein on the hero left edge.
  var heroEls = document.querySelectorAll('body[data-ui-check-page="directory"] .hero, .icon-guide .hero');
  var heroRecipe = null;
  function buildHeroRecipe() {
    var r = function (a, b) { return a + Math.random() * (b - a); };
    var stops = [];
    var redPos = r(20, 80);
    var hw = r(3.5, 6.5);
    var addBlue = function (pos) {
      stops.push({ pos: Math.max(0, Math.min(100, pos)), kind: "blue", h: r(214, 234), s: Math.random(), l: Math.random() });
    };
    addBlue(0);
    addBlue(100);
    addBlue(redPos - hw - 4.5);
    addBlue(redPos + hw + 4.5);
    var count = 4 + Math.floor(Math.random() * 5);
    for (var i = 0; i < count; i++) {
      var p = r(6, 94);
      if (Math.abs(p - redPos) < hw + 5.5) continue;
      addBlue(p);
    }
    stops.push({ pos: redPos - hw, kind: "blood", h: r(348, 356), s: Math.random(), l: Math.random() });
    stops.push({ pos: redPos, kind: "bright", h: r(353, 359), s: Math.random(), l: Math.random() });
    stops.push({ pos: redPos + hw, kind: "blood", h: r(348, 356), s: Math.random(), l: Math.random() });
    stops.sort(function (a, b) { return a.pos - b.pos; });
    return stops;
  }
  function applyHeroEdge() {
    if (!heroEls.length) return;
    if (!heroRecipe) heroRecipe = buildHeroRecipe();
    var isDark = root.dataset.theme === "dark";
    var parts = [];
    for (var i = 0; i < heroRecipe.length; i++) {
      var st = heroRecipe[i];
      var s, l;
      if (st.kind === "blue") {
        s = isDark ? 68 + st.s * 24 : 62 + st.s * 22;
        l = isDark ? 46 + st.l * 26 : 28 + st.l * 28;
      } else if (st.kind === "blood") {
        s = isDark ? 80 + st.s * 8 : 76 + st.s * 10;
        l = isDark ? 29 + st.l * 6 : 22 + st.l * 6;
      } else {
        s = isDark ? 94 + st.s * 6 : 90 + st.s * 8;
        l = isDark ? 56 + st.l * 6 : 48 + st.l * 6;
      }
      parts.push("hsl(" + st.h.toFixed(1) + " " + s.toFixed(1) + "% " + l.toFixed(1) + "%) " + st.pos.toFixed(1) + "%");
    }
    var grad = "linear-gradient(180deg, " + parts.join(", ") + ")";
    for (var j = 0; j < heroEls.length; j++) {
      heroEls[j].style.setProperty("--hero-edge", grad);
    }
  }

  label();
  syncThemePictures();
  applyHeroEdge();
  var footerEl = document.querySelector(".site-footer");
  if (footerEl) footerEl.style.setProperty("--footer-fade-angle", Math.floor(Math.random() * 360) + "deg");
  if (toggle) toggle.addEventListener("click", function () {
    var next = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem("ph-theme", next); } catch (e) {}
    label();
    syncThemePictures();
    applyHeroEdge();
  });
  // An OS theme change clears the manual choice so the page follows the system again.
  media.addEventListener("change", function (e) {
    try { localStorage.removeItem("ph-theme"); } catch (err) {}
    root.dataset.theme = e.matches ? "dark" : "light";
    label();
    syncThemePictures();
    applyHeroEdge();
  });

  // Copy buttons on install snippets.
  document.addEventListener("click", function (e) {
    var btn = e.target && e.target.closest ? e.target.closest("button[data-copy]") : null;
    if (!btn || !navigator.clipboard) return;
    navigator.clipboard.writeText(btn.getAttribute("data-copy")).then(function () {
      var old = btn.textContent;
      btn.textContent = "Copied";
      setTimeout(function () { btn.textContent = old; }, 1500);
    });
  });

  // README language dropdown navigation (progressive enhancement over <details> links).
  var readmeSelect = document.getElementById("readme-lang-select");
  if (readmeSelect) {
    readmeSelect.addEventListener("change", function () {
      if (readmeSelect.value) window.location.href = readmeSelect.value;
    });
  }

  // Screenshot gallery lightbox (<dialog>).
  var dialog = document.getElementById("shot-lightbox");
  var shotLinks = Array.prototype.slice.call(document.querySelectorAll("a[data-lightbox-idx]"));
  if (dialog && shotLinks.length && typeof dialog.showModal === "function") {
    var imgEl = document.getElementById("shot-lightbox-img");
    var capEl = document.getElementById("shot-lightbox-caption");
    var rawEl = document.getElementById("shot-open-raw");
    var prevBtn = document.getElementById("shot-prev");
    var nextBtn = document.getElementById("shot-next");
    var closeBtn = document.getElementById("shot-close");
    var curIdx = 0;

    function showShot(idx) {
      curIdx = (idx + shotLinks.length) % shotLinks.length;
      var a = shotLinks[curIdx];
      var href = a.getAttribute("href") || "";
      var lbl = a.getAttribute("data-shot-label") || "";
      var alt = a.getAttribute("data-shot-alt") || lbl;
      imgEl.src = href;
      imgEl.alt = alt;
      capEl.textContent = shotLinks.length > 1 ? lbl + " (" + (curIdx + 1) + "/" + shotLinks.length + ")" : lbl;
      rawEl.href = href;
    }

    shotLinks.forEach(function (a, idx) {
      a.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        showShot(idx);
        dialog.showModal();
      });
    });
    if (prevBtn) prevBtn.addEventListener("click", function () { showShot(curIdx - 1); });
    if (nextBtn) nextBtn.addEventListener("click", function () { showShot(curIdx + 1); });
    if (closeBtn) closeBtn.addEventListener("click", function () { dialog.close(); });
    dialog.addEventListener("click", function (e) {
      if (e.target === dialog) dialog.close();
    });
    dialog.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft" && shotLinks.length > 1) showShot(curIdx - 1);
      else if (e.key === "ArrowRight" && shotLinks.length > 1) showShot(curIdx + 1);
    });
  }

  // Close README outline dropdown after clicking a heading link.
  document.addEventListener("click", function (e) {
    var link = e.target && e.target.closest ? e.target.closest(".readme-outline-menu a") : null;
    if (!link) return;
    var det = link.closest("details.readme-outline");
    if (det) det.open = false;
  });

  // "Open in Library Toolbox": try the deep link, then offer the download when nothing took it.
  var open = document.getElementById("open-in-app");
  var fallback = document.getElementById("open-fallback");
  if (open && fallback) {
    open.addEventListener("click", function () {
      var left = false;
      function gone() { left = true; }
      window.addEventListener("blur", gone, { once: true });
      document.addEventListener("visibilitychange", gone, { once: true });
      setTimeout(function () {
        window.removeEventListener("blur", gone);
        document.removeEventListener("visibilitychange", gone);
        if (!left && !document.hidden) fallback.hidden = false;
      }, 1800);
    });
  }

  // WebMCP: typed tools for agents, registered only when the browser offers document.modelContext.
  var mc = document.modelContext;
  if (mc && typeof mc.registerTool === "function") {
    var api = "/api/catalog/v1";
    function text(data) { return { content: [{ type: "text", text: JSON.stringify(data) }] }; }
    try {
      mc.registerTool({
        name: "get_site_entrypoints",
        description: "List the main routes of the PackageHub Library Store and its catalog API.",
        inputSchema: { type: "object", properties: {} },
        execute: function () {
          return text({ browse: "/", iconsGuide: "/icons", library: "/libraries/{id}", api: api, docs: document.body.getAttribute("data-docs") || "", deepLink: "libtoolbox://library/{ecosystem}/{id}" });
        }
      });
      mc.registerTool({
        name: "search_libraries",
        description: "Search the Library Store catalog. Returns library cards with id, name, ecosystem, rating, publisher, preview thumbnail, version and license.",
        inputSchema: { type: "object", properties: {
          q: { type: "string", description: "Keywords" },
          ecosystem: { type: "string", description: "web, flutter, qt or d" },
          tag: { type: "string", description: "A tag such as lit or material" },
          publisher: { type: "string", description: "Publisher id such as dlang-supplemental or adobe" },
          sort: { type: "string", description: "featured, rating, rising, solid, recent or name" }
        } },
        execute: function (input) {
          var p = new URLSearchParams();
          ["q", "ecosystem", "tag", "publisher", "sort"].forEach(function (k) { if (input && input[k]) p.set(k, input[k]); });
          return fetch(api + "/libraries?" + p.toString()).then(function (r) { return r.json(); }).then(text);
        }
      });
      mc.registerTool({
        name: "get_library",
        description: "Read one library's details: versions, install commands, download link and deep link.",
        inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
        execute: function (input) {
          return fetch(api + "/libraries/" + encodeURIComponent(input.id)).then(function (r) { return r.json(); }).then(text);
        }
      });
      mc.registerTool({
        name: "get_library_readme",
        description: "Read a library's README in the requested BCP 47 locale (or best match / default) plus available translations.",
        inputSchema: { type: "object", properties: {
          id: { type: "string" },
          lang: { type: "string", description: "Optional BCP 47 locale tag, e.g. en, ja, pt-BR, zh-CN, or default" }
        }, required: ["id"] },
        execute: function (input) {
          var q = input && input.lang ? "?lang=" + encodeURIComponent(input.lang) : "";
          return fetch(api + "/libraries/" + encodeURIComponent(input.id) + "/readme" + q).then(function (r) { return r.json(); }).then(text);
        }
      });
      mc.registerTool({
        name: "open_library_page",
        description: "Navigate this tab to a library's Library Store page.",
        inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
        execute: function (input) {
          window.location.href = "/libraries/" + encodeURIComponent(input.id);
          return text({ navigated: true });
        }
      });
    } catch (e) {}
  }
})();
`;

export const BRAND_MARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="32" height="32" aria-hidden="true"><defs><linearGradient id="phTile" x1="18" y1="2" x2="110" y2="126" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#2F5BD3"/><stop offset="0.5" stop-color="#2449BA"/><stop offset="1" stop-color="#1B378C"/></linearGradient><linearGradient id="phRim" x1="64" y1="1" x2="64" y2="127" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#7BA3FA" stop-opacity="0.72"/><stop offset="0.45" stop-color="#6D93F2" stop-opacity="0.24"/><stop offset="1" stop-color="#0F205C" stop-opacity="0.62"/></linearGradient><linearGradient id="phTop" x1="22" y1="8" x2="106" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#EEF4FF"/></linearGradient><linearGradient id="phRight" x1="68" y1="38" x2="114" y2="118" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#DCE9FF"/><stop offset="1" stop-color="#A3C1FC"/></linearGradient><linearGradient id="phLeft" x1="14" y1="42" x2="60" y2="118" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#96B7FB"/><stop offset="1" stop-color="#6D93F2"/></linearGradient><clipPath id="phCoreClip"><path d="M 62.4 46.72 A 3.2 3.2 0 0 1 65.6 46.72 L 78.16 53.98 A 3.2 3.2 0 0 1 79.76 56.75 L 79.76 71.25 A 3.2 3.2 0 0 1 78.16 74.02 L 65.6 81.28 A 3.2 3.2 0 0 1 62.4 81.28 L 49.84 74.02 A 3.2 3.2 0 0 1 48.24 71.25 L 48.24 56.75 A 3.2 3.2 0 0 1 49.84 53.98 L 62.4 46.72 Z"/></clipPath></defs><rect width="128" height="128" rx="28" fill="url(#phTile)"/><rect x="1" y="1" width="126" height="126" rx="27" fill="none" stroke="url(#phRim)" stroke-width="2"/><g transform="translate(64 64) scale(0.79) translate(-64 -64)"><path d="M 60.25 8.17 A 7.5 7.5 0 0 1 67.75 8.17 L 103.53 28.82 A 4.6 4.6 0 0 1 103.53 36.79 L 85.36 47.28 A 3.6 3.6 0 0 1 81.76 47.28 L 65.8 38.06 A 3.6 3.6 0 0 0 62.2 38.06 L 46.24 47.28 A 3.6 3.6 0 0 1 42.64 47.28 L 24.47 36.79 A 4.6 4.6 0 0 1 24.47 28.82 L 60.25 8.17 Z" fill="url(#phTop)"/><path d="M 114.23 88.67 A 7.5 7.5 0 0 1 110.48 95.17 L 74.7 115.82 A 4.6 4.6 0 0 1 67.8 111.84 L 67.8 90.86 A 3.6 3.6 0 0 1 69.6 87.74 L 85.56 78.53 A 3.6 3.6 0 0 0 87.36 75.41 L 87.36 56.98 A 3.6 3.6 0 0 1 89.16 53.86 L 107.33 43.37 A 4.6 4.6 0 0 1 114.23 47.36 L 114.23 88.67 Z" fill="url(#phRight)"/><path d="M 17.52 95.17 A 7.5 7.5 0 0 1 13.77 88.67 L 13.77 47.36 A 4.6 4.6 0 0 1 20.67 43.37 L 38.84 53.86 A 3.6 3.6 0 0 1 40.64 56.98 L 40.64 75.41 A 3.6 3.6 0 0 0 42.44 78.53 L 58.4 87.74 A 3.6 3.6 0 0 1 60.2 90.86 L 60.2 111.84 A 4.6 4.6 0 0 1 53.3 115.82 L 17.52 95.17 Z" fill="url(#phLeft)"/><g clip-path="url(#phCoreClip)"><path d="M 64 64 L 47.37 54.4 L 64 44.8 L 80.63 54.4 Z" fill="#FFFFFF"/><path d="M 64 64 L 80.63 54.4 L 80.63 73.6 L 64 83.2 Z" fill="#DCE9FF"/><path d="M 64 64 L 64 83.2 L 47.37 73.6 L 47.37 54.4 Z" fill="#9BBBFB"/></g></g></svg>`;

export const BRAND_GLYPH_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128" role="img" aria-label="PackageHub"><defs><linearGradient id="phgTop" x1="22" y1="8" x2="106" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#89ADFA"/><stop offset="1" stop-color="#6D93F2"/></linearGradient><linearGradient id="phgRight" x1="68" y1="38" x2="114" y2="118" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#3E6CE3"/><stop offset="1" stop-color="#2F5BD3"/></linearGradient><linearGradient id="phgLeft" x1="14" y1="42" x2="60" y2="118" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#264CB9"/><stop offset="1" stop-color="#1E3FA8"/></linearGradient><clipPath id="phgCoreClip"><path d="M 62.4 46.72 A 3.2 3.2 0 0 1 65.6 46.72 L 78.16 53.98 A 3.2 3.2 0 0 1 79.76 56.75 L 79.76 71.25 A 3.2 3.2 0 0 1 78.16 74.02 L 65.6 81.28 A 3.2 3.2 0 0 1 62.4 81.28 L 49.84 74.02 A 3.2 3.2 0 0 1 48.24 71.25 L 48.24 56.75 A 3.2 3.2 0 0 1 49.84 53.98 L 62.4 46.72 Z"/></clipPath></defs><path d="M 60.25 8.17 A 7.5 7.5 0 0 1 67.75 8.17 L 103.53 28.82 A 4.6 4.6 0 0 1 103.53 36.79 L 85.36 47.28 A 3.6 3.6 0 0 1 81.76 47.28 L 65.8 38.06 A 3.6 3.6 0 0 0 62.2 38.06 L 46.24 47.28 A 3.6 3.6 0 0 1 42.64 47.28 L 24.47 36.79 A 4.6 4.6 0 0 1 24.47 28.82 L 60.25 8.17 Z" fill="url(#phgTop)"/><path d="M 114.23 88.67 A 7.5 7.5 0 0 1 110.48 95.17 L 74.7 115.82 A 4.6 4.6 0 0 1 67.8 111.84 L 67.8 90.86 A 3.6 3.6 0 0 1 69.6 87.74 L 85.56 78.53 A 3.6 3.6 0 0 0 87.36 75.41 L 87.36 56.98 A 3.6 3.6 0 0 1 89.16 53.86 L 107.33 43.37 A 4.6 4.6 0 0 1 114.23 47.36 L 114.23 88.67 Z" fill="url(#phgRight)"/><path d="M 17.52 95.17 A 7.5 7.5 0 0 1 13.77 88.67 L 13.77 47.36 A 4.6 4.6 0 0 1 20.67 43.37 L 38.84 53.86 A 3.6 3.6 0 0 1 40.64 56.98 L 40.64 75.41 A 3.6 3.6 0 0 0 42.44 78.53 L 58.4 87.74 A 3.6 3.6 0 0 1 60.2 90.86 L 60.2 111.84 A 4.6 4.6 0 0 1 53.3 115.82 L 17.52 95.17 Z" fill="url(#phgLeft)"/><g clip-path="url(#phgCoreClip)"><path d="M 64 64 L 47.37 54.4 L 64 44.8 L 80.63 54.4 Z" fill="#B9D0FE"/><path d="M 64 64 L 80.63 54.4 L 80.63 73.6 L 64 83.2 Z" fill="#6D93F2"/><path d="M 64 64 L 64 83.2 L 47.37 73.6 L 47.37 54.4 Z" fill="#2F5BD3"/></g></svg>`;

export const EMPTY_ICON_X_SVG = `<svg class="lib-icon-x" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5"/></svg>`;

export const GRAIN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch"/></filter><rect width="160" height="160" filter="url(#g)" opacity="0.5"/></svg>`;

export const FAVICON_SVG = BRAND_MARK_SVG;

export const SITE_JS_HASH = shortHash(SITE_JS);
export const THEME_BOOT_HASH = shortHash(THEME_BOOT_JS);
export const BRAND_MARK_HASH = shortHash(BRAND_MARK_SVG);
export const GRAIN_HASH = shortHash(GRAIN_SVG);
export const FAVICON_HASH = shortHash(FAVICON_SVG);
