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
  function label() {
    if (!toggle) return;
    var next = root.dataset.theme === "dark" ? "light" : "dark";
    toggle.setAttribute("aria-label", "Switch to " + next + " theme");
    toggle.title = "Switch to " + next + " theme";
  }
  label();
  if (toggle) toggle.addEventListener("click", function () {
    var next = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem("ph-theme", next); } catch (e) {}
    label();
  });
  // An OS theme change clears the manual choice so the page follows the system again.
  media.addEventListener("change", function (e) {
    try { localStorage.removeItem("ph-theme"); } catch (err) {}
    root.dataset.theme = e.matches ? "dark" : "light";
    label();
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
          return text({ browse: "/", library: "/libraries/{id}", api: api, docs: document.body.getAttribute("data-docs") || "", deepLink: "libtoolbox://library/{ecosystem}/{id}" });
        }
      });
      mc.registerTool({
        name: "search_libraries",
        description: "Search the Library Store catalog. Returns library cards with id, name, ecosystem, version and license.",
        inputSchema: { type: "object", properties: {
          q: { type: "string", description: "Keywords" },
          ecosystem: { type: "string", description: "web, flutter, qt or d" },
          tag: { type: "string", description: "A tag such as lit or material" }
        } },
        execute: function (input) {
          var p = new URLSearchParams();
          ["q", "ecosystem", "tag"].forEach(function (k) { if (input && input[k]) p.set(k, input[k]); });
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

export const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#2f5bd3"/><path d="M8 9h9a5 5 0 0 1 0 10h-5v5H8z" fill="#fff"/><rect x="12" y="13" width="5" height="2" rx="1" fill="#2f5bd3"/></svg>
`;
