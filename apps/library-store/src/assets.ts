import { shortHash } from "./hash";

/** Static assets served by the Worker itself (no build step, no assets binding needed). */

export const THEME_BOOT_JS = `(function () {
  document.documentElement.classList.add("js");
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
  label();
  syncThemePictures();
  var footerEl = document.querySelector(".site-footer");
  if (footerEl) footerEl.style.setProperty("--footer-fade-angle", Math.floor(Math.random() * 360) + "deg");
  if (toggle) toggle.addEventListener("click", function () {
    var next = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem("ph-theme", next); } catch (e) {}
    label();
    syncThemePictures();
  });
  // An OS theme change clears the manual choice so the page follows the system again.
  media.addEventListener("change", function (e) {
    try { localStorage.removeItem("ph-theme"); } catch (err) {}
    root.dataset.theme = e.matches ? "dark" : "light";
    label();
    syncThemePictures();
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

  // Directory preview light/dark toggle (strictly Light/Dark, never theme variants) — synced across results-head and search-dock.
  var previewSwitches = Array.prototype.slice.call(document.querySelectorAll("[data-preview-switch]"));
  var previewBtns = [];
  previewSwitches.forEach(function (sw) {
    previewBtns = previewBtns.concat(Array.prototype.slice.call(sw.querySelectorAll("button[data-preview-mode]")));
  });
  var previewImgs = Array.prototype.slice.call(document.querySelectorAll('img[data-preview-dual="true"]'));
  function readSavedPreviewMode() {
    try {
      var v = localStorage.getItem("ph-preview-mode");
      return v === "dark" || v === "light" ? v : "";
    } catch (e) {
      return "";
    }
  }
  function applyPreviewMode(mode, persist) {
    var isDark = mode === "dark";
    previewBtns.forEach(function (btn) {
      var active = btn.getAttribute("data-preview-mode") === mode;
      btn.classList.toggle("is-current", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
    previewImgs.forEach(function (img) {
      var src = img.getAttribute(isDark ? "data-dark-src" : "data-light-src") || "";
      var srcset = img.getAttribute(isDark ? "data-dark-srcset" : "data-light-srcset") || "";
      var alt = img.getAttribute(isDark ? "data-dark-alt" : "data-light-alt") || "";
      if (src) img.setAttribute("src", src);
      if (srcset) img.setAttribute("srcset", srcset);
      else img.removeAttribute("srcset");
      if (alt) img.setAttribute("alt", alt);
    });
    if (persist) {
      try { localStorage.setItem("ph-preview-mode", mode); } catch (e) {}
      var previewHidden = document.querySelector('.search-dock form.search input[type="hidden"][name="preview"]');
      if (previewHidden) previewHidden.value = mode;
    }
  }
  if (previewSwitches.length && previewBtns.length) {
    var explicitPreview = previewSwitches[0].getAttribute("data-explicit-preview") || "";
    var savedPreview = readSavedPreviewMode();
    var initPreview = explicitPreview === "dark" || explicitPreview === "light"
      ? explicitPreview
      : (savedPreview || (root.dataset.theme === "dark" ? "dark" : "light"));
    applyPreviewMode(initPreview, false);
    previewBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var next = btn.getAttribute("data-preview-mode") === "dark" ? "dark" : "light";
        applyPreviewMode(next, true);
      });
    });
  }

  // Sticky scroll-reveal search dock (hides on scroll down past hero, reveals on scroll up or focus).
  var searchDock = document.querySelector("[data-search-dock]");
  var dockSentinel = document.querySelector("[data-search-dock-sentinel]");
  var siteHeader = document.querySelector(".site-header");
  if (searchDock && dockSentinel) {
    var headerH = 57;
    var lastY = window.scrollY || window.pageYOffset || 0;
    var ticking = false;
    var THRESHOLD = 8;
    var HIDE_GRACE = 40;

    function measureHeader() {
      headerH = siteHeader ? Math.round(siteHeader.getBoundingClientRect().height) : 57;
      root.style.setProperty("--header-h", headerH + "px");
    }

    function updateDock() {
      ticking = false;
      var y = window.scrollY || window.pageYOffset || 0;
      var sentinelTop = dockSentinel.getBoundingClientRect().top;
      if (sentinelTop > headerH) {
        searchDock.classList.remove("is-stuck", "is-hidden", "is-revealed");
        lastY = y;
        return;
      }
      searchDock.classList.add("is-stuck");
      if (searchDock.contains(document.activeElement)) {
        searchDock.classList.add("is-revealed");
        searchDock.classList.remove("is-hidden");
        lastY = y;
        return;
      }
      var dy = y - lastY;
      if (dy > THRESHOLD) {
        if (sentinelTop <= headerH - HIDE_GRACE) {
          searchDock.classList.add("is-hidden");
          searchDock.classList.remove("is-revealed");
        }
        lastY = y;
      } else if (dy < -THRESHOLD) {
        searchDock.classList.add("is-revealed");
        searchDock.classList.remove("is-hidden");
        lastY = y;
      }
    }

    measureHeader();
    updateDock();
    window.addEventListener("scroll", function () {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateDock);
      }
    }, { passive: true });
    window.addEventListener("resize", function () {
      measureHeader();
      updateDock();
    }, { passive: true });
    searchDock.addEventListener("focusin", function () {
      if (searchDock.classList.contains("is-stuck")) {
        searchDock.classList.add("is-revealed");
        searchDock.classList.remove("is-hidden");
      }
    });
  }

  // Details page screenshot light/dark & arbitrary theme variant switcher.
  var shotControls = document.querySelector("[data-shot-controls]");
  var shotGallery = document.querySelector("[data-shot-gallery]");
  if (shotControls && shotGallery) {
    var shotCards = Array.prototype.slice.call(shotGallery.querySelectorAll(".shot-card"));
    var modeBtns = Array.prototype.slice.call(shotControls.querySelectorAll("button[data-shot-mode]"));
    var themeDots = Array.prototype.slice.call(shotControls.querySelectorAll("button[data-shot-theme]"));
    var dotsWrap = shotControls.querySelector(".shot-theme-dots");
    var themeNameOut = shotControls.querySelector("[data-shot-theme-name]");
    var activeMode = shotControls.getAttribute("data-default-mode") || "";
    var activeTheme = shotControls.getAttribute("data-default-theme") || "";
    if (modeBtns.length) {
      var prefMode = readSavedPreviewMode() || (root.dataset.theme === "dark" ? "dark" : "light");
      if (prefMode === "dark" || prefMode === "light") activeMode = prefMode;
    }

    function themeDisplayName(id) {
      for (var i = 0; i < themeDots.length; i++) {
        if (themeDots[i].getAttribute("data-shot-theme") === id) {
          return themeDots[i].getAttribute("data-theme-name") || id;
        }
      }
      return id;
    }

    function cardMatches(card, mode, theme) {
      var cm = card.getAttribute("data-shot-mode") || "";
      var ct = card.getAttribute("data-shot-theme") || "";
      var okMode = !mode || !cm || cm === mode;
      var okTheme = !theme || !ct || ct === theme;
      return okMode && okTheme;
    }

    function applyShotFilter(lastChanged) {
      var matches = shotCards.filter(function (c) { return cardMatches(c, activeMode, activeTheme); });
      if (!matches.length && shotCards.length) {
        if (lastChanged === "theme" && activeTheme) {
          var byTheme = shotCards.find(function (c) { return (c.getAttribute("data-shot-theme") || "") === activeTheme; });
          if (byTheme) activeMode = byTheme.getAttribute("data-shot-mode") || activeMode;
        } else if (lastChanged === "mode" && activeMode) {
          var byMode = shotCards.find(function (c) { return (c.getAttribute("data-shot-mode") || "") === activeMode; });
          if (byMode) activeTheme = byMode.getAttribute("data-shot-theme") || activeTheme;
        }
        matches = shotCards.filter(function (c) { return cardMatches(c, activeMode, activeTheme); });
        if (!matches.length) matches = [shotCards[0]];
      }
      var matchSet = matches;
      shotCards.forEach(function (c) {
        var visible = matchSet.indexOf(c) >= 0;
        c.classList.toggle("is-filtered-out", !visible);
      });
      shotGallery.classList.toggle("shot-solo", matches.length === 1);
      shotGallery.classList.toggle("shot-grid", matches.length !== 1);
      modeBtns.forEach(function (btn) {
        var isOn = btn.getAttribute("data-shot-mode") === activeMode;
        btn.classList.toggle("is-active", isOn);
        btn.setAttribute("aria-pressed", isOn ? "true" : "false");
      });
      themeDots.forEach(function (dot) {
        var isOn = dot.getAttribute("data-shot-theme") === activeTheme;
        dot.classList.toggle("is-active", isOn);
        dot.setAttribute("aria-checked", isOn ? "true" : "false");
      });
      if (themeNameOut && activeTheme) {
        themeNameOut.textContent = themeDisplayName(activeTheme);
        themeNameOut.classList.remove("is-previewing");
      }
    }

    modeBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        activeMode = btn.getAttribute("data-shot-mode") || activeMode;
        applyShotFilter("mode");
      });
    });

    function previewDotName(dot) {
      if (!themeNameOut) return;
      themeNameOut.textContent = dot.getAttribute("data-theme-name") || "";
      themeNameOut.classList.add("is-previewing");
    }
    function restoreDotName() {
      if (!themeNameOut || !activeTheme) return;
      themeNameOut.textContent = themeDisplayName(activeTheme);
      themeNameOut.classList.remove("is-previewing");
    }

    themeDots.forEach(function (dot, idx) {
      dot.addEventListener("click", function () {
        activeTheme = dot.getAttribute("data-shot-theme") || activeTheme;
        applyShotFilter("theme");
      });
      dot.addEventListener("mouseenter", function () { previewDotName(dot); });
      dot.addEventListener("focus", function () { previewDotName(dot); });
      dot.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight" || e.key === "ArrowDown") {
          e.preventDefault();
          var next = themeDots[(idx + 1) % themeDots.length];
          activeTheme = next.getAttribute("data-shot-theme") || activeTheme;
          applyShotFilter("theme");
          next.focus();
        } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
          e.preventDefault();
          var prev = themeDots[(idx - 1 + themeDots.length) % themeDots.length];
          activeTheme = prev.getAttribute("data-shot-theme") || activeTheme;
          applyShotFilter("theme");
          prev.focus();
        }
      });
    });
    if (dotsWrap) {
      dotsWrap.addEventListener("mouseleave", restoreDotName);
      dotsWrap.addEventListener("focusout", function (e) {
        if (!dotsWrap.contains(e.relatedTarget)) restoreDotName();
      });
    }

    applyShotFilter("init");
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

    function visibleLinks() {
      return shotLinks.filter(function (a) {
        var card = a.closest(".shot-card");
        return !card || (!card.hidden && !card.classList.contains("is-filtered-out"));
      });
    }

    function showShot(idx) {
      var vis = visibleLinks();
      if (!vis.length) return;
      curIdx = (idx + vis.length) % vis.length;
      var a = vis[curIdx];
      var href = a.getAttribute("href") || "";
      var lbl = a.getAttribute("data-shot-label") || "";
      var alt = a.getAttribute("data-shot-alt") || lbl;
      imgEl.src = href;
      imgEl.alt = alt;
      capEl.textContent = vis.length > 1 ? lbl + " (" + (curIdx + 1) + "/" + vis.length + ")" : lbl;
      rawEl.href = href;
      if (prevBtn) prevBtn.hidden = vis.length <= 1;
      if (nextBtn) nextBtn.hidden = vis.length <= 1;
    }

    shotLinks.forEach(function (a) {
      a.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        var vis = visibleLinks();
        var idx = vis.indexOf(a);
        showShot(idx >= 0 ? idx : 0);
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
      if (e.key === "ArrowLeft" && visibleLinks().length > 1) showShot(curIdx - 1);
      else if (e.key === "ArrowRight" && visibleLinks().length > 1) showShot(curIdx + 1);
    });
  }

  // Close README outline dropdown after clicking a heading link.
  document.addEventListener("click", function (e) {
    var link = e.target && e.target.closest ? e.target.closest(".readme-outline-menu a") : null;
    if (!link) return;
    var det = link.closest("details.readme-outline");
    if (det) det.open = false;
  });

  // Architectural Analytics fitness bar hover/focus tooltips, truncated-only legend tooltips, and cross-highlighting.
  var segWraps = Array.prototype.slice.call(document.querySelectorAll("[data-seg-bar-wrap]"));
  segWraps.forEach(function (wrap) {
    var tip = wrap.querySelector(".seg-tooltip");
    var hits = Array.prototype.slice.call(wrap.querySelectorAll(".seg-hit"));
    var btns = Array.prototype.slice.call(wrap.querySelectorAll(".seg-legend-btn"));
    if (!tip) return;

    function clearEl(el) {
      while (el.firstChild) el.removeChild(el.firstChild);
    }

    function setHoverPair(axisKey, on) {
      hits.forEach(function (h) {
        if (h.getAttribute("data-axis-key") === axisKey) h.classList.toggle("is-hovered", on);
      });
      btns.forEach(function (b) {
        if (b.getAttribute("data-axis-key") === axisKey) b.classList.toggle("is-hovered", on);
      });
    }

    function positionTip(anchorEl) {
      var wr = wrap.getBoundingClientRect();
      var ar = anchorEl.getBoundingClientRect();
      tip.hidden = false;
      var tw = tip.offsetWidth || 220;
      var th = tip.offsetHeight || 64;
      var x = ar.left - wr.left + ar.width / 2 - tw / 2;
      x = Math.max(4, Math.min(x, Math.max(4, wr.width - tw - 4)));
      var y = ar.top - wr.top - th - 8;
      if (y < 0) y = ar.bottom - wr.top + 8;
      tip.style.setProperty("--tip-x", Math.round(x) + "px");
      tip.style.setProperty("--tip-y", Math.round(y) + "px");
    }

    function hideTip() {
      tip.hidden = true;
    }

    function showSegmentTip(hit) {
      clearEl(tip);
      var head = document.createElement("div");
      head.className = "seg-tip-head";
      var t = document.createElement("span");
      t.className = "seg-tip-title";
      t.textContent = hit.getAttribute("data-tip-title") || "";
      var w = document.createElement("span");
      w.className = "seg-tip-weight";
      w.textContent = (hit.getAttribute("data-tip-weight") || "") + " weight";
      head.appendChild(t);
      head.appendChild(w);
      tip.appendChild(head);

      var sc = document.createElement("div");
      sc.className = "seg-tip-score";
      sc.textContent = hit.getAttribute("data-tip-score") || "";
      tip.appendChild(sc);

      var deltaVal = hit.getAttribute("data-tip-delta") || "";
      if (deltaVal) {
        var dl = document.createElement("div");
        dl.className = deltaVal.indexOf("1.00") === 0 ? "seg-tip-delta is-clean" : "seg-tip-delta";
        dl.textContent = deltaVal;
        tip.appendChild(dl);
      }

      var reasons = hit.getAttribute("data-tip-reasons") || "";
      if (reasons) {
        var rEl = document.createElement("p");
        rEl.className = "seg-tip-reasons";
        rEl.textContent = reasons;
        tip.appendChild(rEl);
      }

      if (hit.tagName && hit.tagName.toLowerCase() === "a") {
        var hint = document.createElement("p");
        hint.className = "seg-tip-hint";
        hint.textContent = "Click for breakdown →";
        tip.appendChild(hint);
      }

      positionTip(hit);
    }

    function showLegendTruncTip(btn, text) {
      clearEl(tip);
      var p = document.createElement("div");
      p.className = "seg-tip-title";
      p.textContent = text;
      tip.appendChild(p);
      positionTip(btn);
    }

    function isLegendTruncated(btn) {
      var lbl = btn.querySelector(".seg-legend-label");
      if (!lbl) return false;
      var main = btn.querySelector(".seg-legend-main");
      var overW = lbl.scrollWidth > lbl.clientWidth + 1;
      var overH = lbl.scrollHeight > lbl.clientHeight + 1;
      var overMain = Boolean(main && lbl.getBoundingClientRect().right > main.getBoundingClientRect().right + 1);
      return overW || overH || overMain;
    }

    hits.forEach(function (hit) {
      var axisKey = hit.getAttribute("data-axis-key") || "";
      var titleEl = hit.querySelector("title");
      if (titleEl && titleEl.textContent) {
        hit.setAttribute("data-native-title", titleEl.textContent);
      }
      function enter() {
        if (titleEl) titleEl.textContent = "";
        setHoverPair(axisKey, true);
        showSegmentTip(hit);
      }
      function leave() {
        var orig = hit.getAttribute("data-native-title");
        if (titleEl && orig) titleEl.textContent = orig;
        setHoverPair(axisKey, false);
        hideTip();
      }
      hit.addEventListener("mouseenter", enter);
      hit.addEventListener("focus", enter);
      hit.addEventListener("mouseleave", leave);
      hit.addEventListener("blur", leave);
    });

    btns.forEach(function (btn) {
      var axisKey = btn.getAttribute("data-axis-key") || "";
      var fullLabel = btn.getAttribute("data-full-label") || "";
      function enter() {
        setHoverPair(axisKey, true);
        if (fullLabel && isLegendTruncated(btn)) {
          btn.title = fullLabel;
          showLegendTruncTip(btn, fullLabel);
        } else {
          btn.removeAttribute("title");
          hideTip();
        }
      }
      function leave() {
        setHoverPair(axisKey, false);
        hideTip();
      }
      btn.addEventListener("mouseenter", enter);
      btn.addEventListener("focus", enter);
      btn.addEventListener("mouseleave", leave);
      btn.addEventListener("blur", leave);
    });
  });

  // Retry button for Gemini scoring explanations when upstream temporarily failed.
  var explainCard = document.querySelector("[data-explain-card]");
  var retryBtn = explainCard ? explainCard.querySelector("[data-explain-retry]") : null;
  if (explainCard && retryBtn) {
    retryBtn.addEventListener("click", function () {
      var baseUrl = explainCard.getAttribute("data-explain-url") || "";
      var statusEl = explainCard.querySelector("[data-explain-status]");
      if (!baseUrl) return;
      retryBtn.disabled = true;
      if (statusEl) statusEl.textContent = "Generating explanation…";
      fetch(baseUrl + "?refresh=1")
        .then(function (r) { return r.json(); })
        .then(function (data) {
          var ex = data && data.explanation;
          if (!ex || ex.source === "fallback") {
            if (statusEl) statusEl.textContent = "Still unavailable. Please try again shortly.";
            retryBtn.disabled = false;
            return;
          }
          var badge = explainCard.querySelector("[data-explain-badge]");
          if (badge) {
            badge.textContent = "Gemini AI · " + (ex.model || "gemini-3.5-flash-lite") + (ex.source === "gemini-cached" ? " (cached)" : "");
            badge.classList.add("is-ai");
          }
          var sum = explainCard.querySelector("[data-explain-summary]");
          if (sum) sum.textContent = ex.summary || "";
          var rec = explainCard.querySelector("[data-explain-rec]");
          if (rec) rec.textContent = ex.recommendation || "";
          function fillList(sel, items) {
            var ul = explainCard.querySelector(sel);
            if (!ul || !Array.isArray(items)) return;
            while (ul.firstChild) ul.removeChild(ul.firstChild);
            items.forEach(function (txt) {
              var li = document.createElement("li");
              li.textContent = String(txt);
              ul.appendChild(li);
            });
          }
          fillList("[data-explain-strengths]", ex.strengths);
          fillList("[data-explain-gaps]", ex.gaps);
          if (Array.isArray(ex.criterionNotes)) {
            ex.criterionNotes.forEach(function (cn) {
              if (!cn || !cn.criterionId || !cn.note) return;
              var el = document.querySelector('[data-criterion-note="' + cn.criterionId + '"]');
              if (el) {
                el.textContent = String(cn.note);
                el.hidden = false;
              }
            });
          }
          if (statusEl) statusEl.textContent = "Updated from Gemini.";
          retryBtn.hidden = true;
        })
        .catch(function () {
          if (statusEl) statusEl.textContent = "Request failed. Please try again shortly.";
          retryBtn.disabled = false;
        });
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
          sort: { type: "string", description: "featured, rating, architecture, rising, solid, recent or name" },
          scope: { type: "string", description: "Rating scope: global (host-envelope factored) or local (intrinsic craft)" }
        } },
        execute: function (input) {
          var p = new URLSearchParams();
          ["q", "ecosystem", "tag", "publisher", "sort", "scope"].forEach(function (k) { if (input && input[k]) p.set(k, input[k]); });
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
        name: "get_library_axis_analysis",
        description: "Read a library's per-axis architectural analysis breakdown, breakout criteria, weight modifiers, and Gemini explanation (when configured).",
        inputSchema: { type: "object", properties: {
          id: { type: "string" },
          axis: { type: "string", description: "architecture, capabilities, integration, coverage or maintenance" }
        }, required: ["id", "axis"] },
        execute: function (input) {
          return fetch(api + "/libraries/" + encodeURIComponent(input.id) + "/analytics/" + encodeURIComponent(input.axis)).then(function (r) { return r.json(); }).then(text);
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
