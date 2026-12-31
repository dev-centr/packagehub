import { describe, expect, it } from "vitest";
import catalog from "../seed/catalog.json";
import { AXIS_KEYS, buildAxisBreakdown } from "../src/analysis";
import { SITE_JS } from "../src/assets";
import { SITE_CSS } from "../src/css";
import type { LibraryDetails } from "../src/model";
import {
  computeRating,
  renderHostEnvelopeSvg,
  renderSegmentedRatingBarSvg,
  renderSpiderChartSvg,
} from "../src/ratings";

describe("architectural analytics rating engine", () => {
  it("heavily down-scales legacy raster GUI engines and grades them legacy", () => {
    const dlangui = computeRating({
      kind: "gui-engine",
      rawScores: {
        architecture: 3.0,
        capabilities: 2.8,
        integration: 3.0,
        coverage: 4.4,
        maintenance: 3.5,
      },
      capabilities: {
        vectors: "raster-legacy",
        chrome: "os-only",
        webview: "none",
        hidpi: "basic",
        theming: "xml-static",
        a11y: "partial",
      },
    });
    expect(dlangui.tier).toBe("legacy");
    expect(dlangui.overall).toBeLessThan(3.0);
    expect(dlangui.areaPct).toBeLessThan(35);
    expect(dlangui.rawAreaPct).toBeGreaterThan(dlangui.areaPct);
    expect(dlangui.modifiers.length).toBeGreaterThanOrEqual(5);
    expect(dlangui.scores.capabilities).toBeLessThan(2.0);
    expect(dlangui.scores.integration).toBeLessThan(2.0);

    const barSvg = renderSegmentedRatingBarSvg(dlangui, "dlangui");
    const spiderSvg = renderSpiderChartSvg(dlangui, "dlangui");
    expect(barSvg).toContain('class="seg-bar-svg"');
    expect(barSvg).toContain("seg-lost-");
    expect(barSvg).not.toMatch(/\sstyle="/i);
    expect(spiderSvg).toContain('class="radar-svg"');
    expect(spiderSvg).toContain('class="radar-raw"');
    expect(spiderSvg).not.toMatch(/\sstyle="/i);
  });

  it("factors host engine envelope into a theme's global composite rating", () => {
    const theme = computeRating({
      kind: "theme",
      rawScores: {
        architecture: 4.6,
        capabilities: 4.6,
        integration: 4.6,
        coverage: 4.6,
        maintenance: 4.6,
      },
      capabilities: {
        tokens: "semantic",
        modes: "light+dark+hc",
        contrast: "wcag-aa",
      },
      host: {
        id: "legacy-engine",
        name: "Legacy Engine",
        overall: 2.0,
        tier: "legacy",
        inCatalog: true,
      },
    });
    expect(theme.intrinsic).toBe(4.6);
    expect(theme.host?.overall).toBe(2.0);
    expect(theme.overall).toBeCloseTo(2.3, 1);
    expect(theme.tier).toBe("legacy");

    const envSvg = renderHostEnvelopeSvg(theme, "theme-in-legacy");
    const barSvg = renderSegmentedRatingBarSvg(theme, "theme-in-legacy");
    const spiderSvg = renderSpiderChartSvg(theme, "theme-in-legacy");
    expect(envSvg).toContain('class="envelope-svg"');
    expect(envSvg).toContain('class="env-ceil-line"');
    expect(envSvg).not.toMatch(/\sstyle="/i);
    expect(barSvg).toContain('class="seg-env-line"');
    expect(spiderSvg).toContain('class="radar-host-env"');
  });

  it("gives modern GPU-vector engines full vector weights and high fitness area", () => {
    const modern = computeRating({
      kind: "gui-engine",
      rawScores: {
        architecture: 4.9,
        capabilities: 4.9,
        integration: 4.4,
        coverage: 3.9,
        maintenance: 4.9,
      },
      capabilities: {
        vectors: "gpu-vector",
        chrome: "native-csd",
        webview: "none",
        hidpi: "per-monitor",
        theming: "tokens",
        a11y: "partial",
      },
    });
    const archAxis = modern.axes.find((a) => a.key === "architecture");
    const capAxis = modern.axes.find((a) => a.key === "capabilities");
    expect(archAxis?.multiplier).toBe(1);
    expect(capAxis?.multiplier).toBe(1);
    expect(modern.areaPct).toBeGreaterThanOrEqual(75);
    expect(modern.tier).toBe("rising");
  });

  it("enforces evidence gates against manual tier inflation", () => {
    const spoofed = computeRating({
      kind: "gui-engine",
      rawScores: {
        architecture: 2.5,
        capabilities: 2.5,
        integration: 2.5,
        coverage: 5.0,
        maintenance: 4.5,
      },
      capabilities: { vectors: "raster-legacy" },
      tier: "solid",
    });
    expect(spoofed.tier).toBe("legacy");
  });

  it("validates generated seed/catalog.json analytics integrity", () => {
    const libs = (catalog as { libraries: any[] }).libraries;
    const byId = new Map(libs.map((l) => [l.id, l]));

    const dlangui = byId.get("dlangui");
    expect(dlangui).toBeTruthy();
    expect(dlangui.rating.tier).toBe("legacy");
    expect(dlangui.ratingOverall).toBeLessThan(3.0);
    expect(dlangui.rating.areaPct).toBeLessThan(35);

    const shoelace = byId.get("shoelace");
    expect(shoelace).toBeTruthy();
    expect(shoelace.rating.tier).toBe("legacy");

    const duiMaterial = byId.get("dui-material");
    expect(duiMaterial).toBeTruthy();
    expect(duiMaterial.kind).toBe("theme");
    expect(duiMaterial.rating.host?.id).toBe("dui");
    expect(duiMaterial.rating.intrinsic).toBeGreaterThan(duiMaterial.rating.overall);

    const dui = byId.get("dui");
    expect(dui).toBeTruthy();
    expect(dui.rating.host?.id).toBe("dew");

    for (const l of libs) {
      expect(l.rating).toBeTruthy();
      expect(l.rating.axes).toHaveLength(5);
      expect(l.rating.areaPct).toBeGreaterThanOrEqual(0);
      expect(l.rating.areaPct).toBeLessThanOrEqual(100);
    }
  });

  it("wraps architectural analytics legend labels without truncation", () => {
    const legendMatch = SITE_CSS.match(/\.seg-legend\s*\{([^}]*)\}/);
    expect(legendMatch?.[1]).toContain("flex-wrap: wrap");

    const labelMatch = SITE_CSS.match(/\.seg-legend-label\s*\{([^}]*)\}/);
    expect(labelMatch).toBeTruthy();
    expect(labelMatch?.[1]).not.toContain("text-overflow: ellipsis");
    expect(labelMatch?.[1]).not.toContain("overflow: hidden");
    expect(labelMatch?.[1]).not.toContain("white-space: nowrap");

    expect(SITE_JS).toContain("lbl.scrollWidth > lbl.clientWidth");
    expect(SITE_JS).toContain("seg-tooltip");
    expect(SITE_JS).toContain("get_library_axis_analysis");
  });

  it("renders unclipped fitness bar labels, native tooltips, and clickable axis links", () => {
    const dlangui = computeRating({
      kind: "gui-engine",
      rawScores: {
        architecture: 3.0,
        capabilities: 2.8,
        integration: 3.0,
        coverage: 4.4,
        maintenance: 3.5,
      },
      capabilities: {
        vectors: "raster-legacy",
        chrome: "os-only",
        webview: "none",
      },
    });
    const svg = renderSegmentedRatingBarSvg(dlangui, "dlangui", "dlangui");
    expect(svg).toContain('class="seg-hit"');
    expect(svg).toContain('href="/libraries/dlangui/analytics/capabilities"');
    expect(svg).toContain('data-tip-title="Graphics &amp; Rendering"');
    expect(svg).toContain('data-tip-score=');
    expect(svg).toContain('data-tip-reasons=');
    expect(svg).toContain("<title>");
    expect(svg).not.toMatch(/\sstyle="/i);

    const clipEnd = svg.indexOf("</g>");
    const scoreLblPos = svg.indexOf('class="seg-score-lbl"');
    const axisLblPos = svg.indexOf('class="seg-axis-lbl"');
    expect(clipEnd).toBeGreaterThan(-1);
    expect(scoreLblPos).toBeGreaterThan(clipEnd);
    expect(axisLblPos).toBeGreaterThan(clipEnd);
  });

  it("builds breakout criteria breakdowns across all package kinds and axes", () => {
    for (const kind of ["gui-engine", "component", "theme", "utility"]) {
      const rating = computeRating({
        kind,
        rawScores: {
          architecture: 4.2,
          capabilities: 3.4,
          integration: 3.8,
          coverage: 4.0,
          maintenance: 4.5,
        },
        capabilities:
          kind === "gui-engine"
            ? { vectors: "raster-legacy", chrome: "os-only" }
            : kind === "component"
              ? { styling: "css-in-js", a11y: "partial" }
              : kind === "theme"
                ? { tokens: "semantic", modes: "light+dark" }
                : {},
      });
      const fakeLib = {
        id: `test-${kind}`,
        name: `Test ${kind}`,
        summary: "Test library",
        ecosystem: "web",
        kind,
        collections: [],
        tags: [],
        icon: "",
        preview: null,
        rating,
        publisher: null,
        registries: [],
        latestVersion: "1.0.0",
        license: "MIT",
        featured: false,
        description: "",
        repo: "",
        homepage: "",
        packagehubUrl: `https://packagehub.dev/libraries/test-${kind}`,
        screenshots: [],
        demos: [],
        examples: [],
        related: [],
        demoRun: null,
        latestPublishedAt: "",
        download: null,
        versions: [],
        install: [],
        deepLinks: { libtoolbox: "", packagehub: "" },
        readmes: [],
        facts: {},
        revision: "1",
        updatedAt: "",
      } as LibraryDetails;

      let contribSum = 0;
      let linearSum = 0;
      for (const axisKey of AXIS_KEYS) {
        const bd = buildAxisBreakdown(fakeLib, axisKey);
        expect(bd).toBeTruthy();
        expect(bd!.criteria).toHaveLength(4);
        contribSum += bd!.weightedContribution;
        linearSum += bd!.axis.score * bd!.axis.weight;
        if (kind === "gui-engine" && axisKey === "capabilities") {
          const vecCrit = bd!.criteria.find((c) => c.id === "gui-cap-vectors");
          expect(vecCrit?.matchedCapabilities.length).toBeGreaterThan(0);
          expect(vecCrit?.matchedModifiers.length).toBeGreaterThan(0);
        }
      }
      expect(contribSum).toBeCloseTo(linearSum, 1);
      expect(contribSum).toBeGreaterThan(0);
      expect(contribSum).toBeLessThanOrEqual(5);
    }
  });
});
