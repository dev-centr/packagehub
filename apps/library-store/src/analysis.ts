/**
 * Per-axis breakout criteria rubrics and deterministic scoring breakdowns
 * for PackageHub's 5-axis Architectural Analytics explanation pages.
 */
import type { CapabilityFact, LibraryDetails, RatingAxis, RatingModifier } from "./model";

export const AXIS_KEYS = ["architecture", "capabilities", "integration", "coverage", "maintenance"] as const;
export type AxisKey = (typeof AXIS_KEYS)[number];

export function isAxisKey(v: string): v is AxisKey {
  return (AXIS_KEYS as readonly string[]).includes(v);
}

export interface BreakoutCriterion {
  id: string;
  title: string;
  emphasis: string;
  whatItMeasures: string;
  highBar: string;
  penaltySignal: string;
  linkedTraits: string[];
}

export interface ScoreBand {
  id: string;
  range: string;
  label: string;
  min: number;
  description: string;
}

export interface AxisRubric {
  axis: AxisKey;
  summary: string;
  scoringBands: ScoreBand[];
  criteria: BreakoutCriterion[];
}

export interface EvaluatedCriterion extends BreakoutCriterion {
  matchedCapabilities: CapabilityFact[];
  matchedModifiers: RatingModifier[];
}

export interface AxisBreakdown {
  axis: RatingAxis;
  rubric: AxisRubric;
  weightPct: number;
  weightedContribution: number;
  maxContribution: number;
  band: ScoreBand;
  axisModifiers: RatingModifier[];
  criteria: EvaluatedCriterion[];
  deterministicSummary: string;
  deterministicStrengths: string[];
  deterministicGaps: string[];
  deterministicRecommendation: string;
}

const DEFAULT_SCORE_BANDS: ScoreBand[] = [
  {
    id: "exemplary",
    range: "4.5 – 5.0",
    label: "Exemplary",
    min: 4.5,
    description: "Sets the architectural standard with zero structural penalties on this axis.",
  },
  {
    id: "strong",
    range: "3.8 – 4.4",
    label: "Strong",
    min: 3.8,
    description: "Production-grade across core criteria with only minor trade-offs or optional gaps.",
  },
  {
    id: "mixed",
    range: "2.8 – 3.7",
    label: "Mixed",
    min: 2.8,
    description: "Usable for targeted workloads, but architectural limitations or down-scaling modifiers apply.",
  },
  {
    id: "constrained",
    range: "1.8 – 2.7",
    label: "Constrained",
    min: 1.8,
    description: "Significant missing capabilities or legacy coupling heavily reduces effective fitness.",
  },
  {
    id: "legacy",
    range: "0.0 – 1.7",
    label: "Critical / Legacy",
    min: 0,
    description: "Foundational blockers or superseded architecture make this axis unsuitable for new work.",
  },
];

function bandForScore(score: number): ScoreBand {
  for (const b of DEFAULT_SCORE_BANDS) {
    if (score >= b.min) return b;
  }
  return DEFAULT_SCORE_BANDS[DEFAULT_SCORE_BANDS.length - 1];
}

function makeRubric(axis: AxisKey, summary: string, criteria: BreakoutCriterion[]): AxisRubric {
  return { axis, summary, scoringBands: DEFAULT_SCORE_BANDS, criteria };
}

export const AXIS_RUBRICS: Record<string, Record<AxisKey, AxisRubric>> = {
  "gui-engine": {
    architecture: makeRubric(
      "architecture",
      "Evaluates the rendering scene graph, retained/declarative state model, theming foundation, and long-term modularity of the desktop or cross-platform GUI engine.",
      [
        {
          id: "gui-arch-pipeline",
          title: "Rendering pipeline decoupling",
          emphasis: "Core design",
          whatItMeasures: "Whether widget layout and paint commands target a modern GPU-friendly vector scene graph instead of legacy raster or immediate software buffers.",
          highBar: "Clean retained display list or GPU vector scene backend with pluggable hardware renderers.",
          penaltySignal: "Tightly coupled GDI/software DrawBuf or fixed-function OpenGL pipeline.",
          linkedTraits: ["vectors"],
        },
        {
          id: "gui-arch-theming",
          title: "Token-driven styling architecture",
          emphasis: "Modularity",
          whatItMeasures: "How cleanly visual roles, surfaces, density, and dark/light palettes are separated from widget logic.",
          highBar: "Semantic design-token system supporting runtime theme switching without widget subclasses.",
          penaltySignal: "Static XML theme files or hardcoded pixel/color constants inside widgets.",
          linkedTraits: ["theming"],
        },
        {
          id: "gui-arch-layout",
          title: "Layout engine determinism",
          emphasis: "Performance",
          whatItMeasures: "Predictability and performance of constraint/flex/grid layout passes under deep nesting and live window resize.",
          highBar: "Linear or incremental layout pass with crisp intrinsic sizing and baseline alignment.",
          penaltySignal: "Recursive re-measure jitter, clipped content on resize, or manual coordinate positioning.",
          linkedTraits: [],
        },
        {
          id: "gui-arch-concurrency",
          title: "Thread safety & host lifecycle",
          emphasis: "Reliability",
          whatItMeasures: "Clear separation between UI event loop, async workers, GPU resource teardown, and long-lived session stability.",
          highBar: "Explicit dispatcher/message-passing model with deterministic resource cleanup across window recreate.",
          penaltySignal: "Global mutable UI state, leaked GPU contexts, or crash-prone shutdown paths.",
          linkedTraits: [],
        },
      ],
    ),
    capabilities: makeRubric(
      "capabilities",
      "Measures visual fidelity: vector path rendering, crisp subpixel typography, multi-monitor HiDPI scaling, animation smoothness, and hardware acceleration.",
      [
        {
          id: "gui-cap-vectors",
          title: "GPU vector graphics & antialiasing",
          emphasis: "Visual fidelity",
          whatItMeasures: "Native support for anti-aliased paths, rounded clip rects, shadows, gradients, SVG assets, and layered compositing.",
          highBar: "First-class GPU vector engine (Skia/Vello/Metal/D2D/WGPU) with smooth curves at any zoom.",
          penaltySignal: "Aliased bitmap blits, jagged curves, or missing vector path primitives.",
          linkedTraits: ["vectors"],
        },
        {
          id: "gui-cap-hidpi",
          title: "Per-monitor HiDPI & fractional scaling",
          emphasis: "Display quality",
          whatItMeasures: "Sharpness and layout integrity when moving windows across monitors with 100%, 125%, 150%, and 200% scale factors.",
          highBar: "Dynamic per-monitor DPI transitions with crisp vector glyphs and integer-snapped hairlines.",
          penaltySignal: "Single global scale factor, blurry bitmap upscaling, or clipped controls at 150%.",
          linkedTraits: ["hidpi"],
        },
        {
          id: "gui-cap-text",
          title: "Typography & international text shaping",
          emphasis: "Global UX",
          whatItMeasures: "Complex script shaping (HarfBuzz/DirectWrite), font fallback chains, variable fonts, bidi/RTL layout, and IME composition.",
          highBar: "Full shaping, color emoji, optical sizing, and seamless OS IME placement.",
          penaltySignal: "ASCII/Latin-only assumptions, missing glyph fallback, or broken RTL/IME input.",
          linkedTraits: [],
        },
        {
          id: "gui-cap-motion",
          title: "Frame pacing & compositor motion",
          emphasis: "Responsiveness",
          whatItMeasures: "Ability to sustain display-refresh transitions, smooth scroll physics, and GPU-composited opacity/transform animations.",
          highBar: "Vsync-locked animations with minimal CPU overhead and graceful reduced-motion handling.",
          penaltySignal: "Tearing, software repaint stalls, or inability to animate layout transitions smoothly.",
          linkedTraits: [],
        },
      ],
    ),
    integration: makeRubric(
      "integration",
      "Assesses how well the engine integrates into real desktop operating systems: custom window chrome, native WebView embedding, OS accessibility trees, and system dialogs.",
      [
        {
          id: "gui-int-chrome",
          title: "Custom window chrome & CSD/DWM",
          emphasis: "OS polish",
          whatItMeasures: "Support for borderless caption drag regions, snap layouts, rounded corners, backdrop materials, and native traffic lights/window controls.",
          highBar: "First-class native CSD/DWM hit-testing with OS snap/resize behavior preserved.",
          penaltySignal: "Forced OS titlebar only with no path for unified headerbars or tabbed chrome.",
          linkedTraits: ["chrome"],
        },
        {
          id: "gui-int-webview",
          title: "Native WebView & child surface hosting",
          emphasis: "Extensibility",
          whatItMeasures: "Ability to embed WebView2/WKWebView/WebKitGTK, OpenGL/Vulkan viewports, or native OS child windows cleanly inside layout bounds.",
          highBar: "Synchronized bounds, input routing, z-order, and focus handoff for embedded native hosts.",
          penaltySignal: "No WebView or foreign HWND/NSView hosting mechanism.",
          linkedTraits: ["webview"],
        },
        {
          id: "gui-int-a11y",
          title: "OS accessibility tree bridge",
          emphasis: "Accessibility",
          whatItMeasures: "Integration with UI Automation (Windows), NSAccessibility (macOS), and AT-SPI (Linux) for screen readers and keyboard automation.",
          highBar: "Complete live semantic tree exposing roles, labels, states, focus, and actions.",
          penaltySignal: "Partial or missing accessibility bridge blocking assistive tech and UI probes.",
          linkedTraits: ["a11y"],
        },
        {
          id: "gui-int-platform",
          title: "Clipboard, drag-drop & OS dialogs",
          emphasis: "Desktop ergonomics",
          whatItMeasures: "Native file open/save dialogs, multi-format clipboard, drag-and-drop, tray integration, and dark/accent OS preference syncing.",
          highBar: "Idiomatic platform APIs with async non-blocking dialogs and live OS theme events.",
          penaltySignal: "Minimal fake dialogs, text-only clipboard, or stale OS appearance detection.",
          linkedTraits: [],
        },
      ],
    ),
    coverage: makeRubric(
      "coverage",
      "Tracks the breadth and completeness of built-in controls, containers, data visualization primitives, and complex application widgets.",
      [
        {
          id: "gui-cov-core",
          title: "Core form & input controls",
          emphasis: "Essentials",
          whatItMeasures: "Availability and polish of buttons, text fields, multiline editors, selects, checkboxes, sliders, date/time pickers, and validation states.",
          highBar: "Complete accessible input suite with keyboard shortcuts, undo/redo, and clear error affordances.",
          penaltySignal: "Missing basic form widgets forcing every app to hand-roll primitives.",
          linkedTraits: [],
        },
        {
          id: "gui-cov-data",
          title: "Virtualized lists, trees & data grids",
          emphasis: "Scale",
          whatItMeasures: "Built-in support for virtual scrolling over tens of thousands of rows, multi-column sorting/resizing, and expandable tree views.",
          highBar: "Smooth virtualized list, tree, and table primitives out of the box.",
          penaltySignal: "O(N) eager rendering that stalls on large collections or no table/tree widgets.",
          linkedTraits: [],
        },
        {
          id: "gui-cov-chrome",
          title: "Application chrome & navigation widgets",
          emphasis: "Shell UX",
          whatItMeasures: "Tabs, split panes, sidebars, menus, context menus, toolbars, modals, popovers, and toast notifications.",
          highBar: "Composable desktop shell primitives with keyboard navigation and focus trapping.",
          penaltySignal: "No docking/split panes, fragile popups, or missing command/menu bars.",
          linkedTraits: [],
        },
        {
          id: "gui-cov-docs",
          title: "Examples, gallery & widget API breadth",
          emphasis: "Discoverability",
          whatItMeasures: "Coverage of real-world sample apps, interactive showcase demos, and clear API documentation for custom widget authoring.",
          highBar: "Runnable showcase covering all controls with clean custom-draw extension points.",
          penaltySignal: "Sparse samples or undocumented internals required for routine UIs.",
          linkedTraits: [],
        },
      ],
    ),
    maintenance: makeRubric(
      "maintenance",
      "Evaluates project health: release cadence, cross-platform CI stability, issue responsiveness, documentation freshness, and ecosystem momentum.",
      [
        {
          id: "gui-mnt-cadence",
          title: "Release cadence & upgrade predictability",
          emphasis: "Stability",
          whatItMeasures: "Frequency of maintained releases, clear changelogs, and semantic versioning or migration notes across breaking changes.",
          highBar: "Regular tagged releases with documented upgrade paths and working CI.",
          penaltySignal: "Multi-year release gaps or undocumented breaking changes on trunk.",
          linkedTraits: [],
        },
        {
          id: "gui-mnt-platform-ci",
          title: "Cross-platform build health",
          emphasis: "Portability",
          whatItMeasures: "Whether Windows, macOS, and Linux builds stay green with current toolchains and modern OS SDKs.",
          highBar: "Automated multi-OS builds catching compiler, linker, and windowing regressions.",
          penaltySignal: "Bit-rotted platform backends or broken builds on recent compiler releases.",
          linkedTraits: [],
        },
        {
          id: "gui-mnt-responsiveness",
          title: "Issue triage & contributor bus factor",
          emphasis: "Longevity",
          whatItMeasures: "Active maintainer engagement, review throughput for fixes, and resilience beyond a single inactive author.",
          highBar: "Responsive triage and healthy commit activity across core subsystems.",
          penaltySignal: "Unanswered critical bug reports or stalled repository stewardship.",
          linkedTraits: [],
        },
        {
          id: "gui-mnt-packaging",
          title: "Registry packaging & dependency hygiene",
          emphasis: "Adoption",
          whatItMeasures: "Ease of adding via native package managers (DUB, Cargo, Pub, CMake) without fragile manual native library setup.",
          highBar: "Zero-friction package install with clean license and minimal native dependencies.",
          penaltySignal: "Unbundled legacy C libs or manual compile scripts that fail on clean machines.",
          linkedTraits: [],
        },
      ],
    ),
  },
  component: {
    architecture: makeRubric(
      "architecture",
      "Examines component composition, styling runtime overhead, SSR/hydration compatibility, and bundle discipline for web and framework UI kits.",
      [
        {
          id: "comp-arch-styling",
          title: "Styling model & runtime overhead",
          emphasis: "Performance",
          whatItMeasures: "Whether styles rely on zero-runtime CSS tokens/headless primitives or heavier JS runtime CSS-in-JS injection.",
          highBar: "Headless primitives or static CSS custom properties with minimal runtime cost.",
          penaltySignal: "Runtime CSS-in-JS injecting styles per render and bloating hydration.",
          linkedTraits: ["styling"],
        },
        {
          id: "comp-arch-ssr",
          title: "SSR, islands & streaming readiness",
          emphasis: "Modern web",
          whatItMeasures: "Clean server-side rendering without layout shift, hydration mismatches, or mandatory browser globals at import time.",
          highBar: "First-class SSR/streaming support across modern meta-frameworks.",
          penaltySignal: "Client-only rendering or broken server imports crashing SSR routes.",
          linkedTraits: ["ssr"],
        },
        {
          id: "comp-arch-composition",
          title: "Composable API & Slot patterns",
          emphasis: "Flexibility",
          whatItMeasures: "Whether complex controls expose granular subcomponents instead of monolithic prop-soup APIs.",
          highBar: "Small composable primitives with typed controlled/uncontrolled state.",
          penaltySignal: "Rigid black-box components requiring hacks to rearrange internal structure.",
          linkedTraits: [],
        },
        {
          id: "comp-arch-bundle",
          title: "Tree-shaking & dependency footprint",
          emphasis: "Efficiency",
          whatItMeasures: "Incremental bundle cost when importing a single component plus peer dependency cleanliness.",
          highBar: "Strict per-component exports with zero unnecessary transitive dependencies.",
          penaltySignal: "Barrel imports pulling the entire kit or heavy runtime helpers.",
          linkedTraits: [],
        },
      ],
    ),
    capabilities: makeRubric(
      "capabilities",
      "Measures interactive quality: ARIA semantics, keyboard navigation, focus management, touch/pointer ergonomics, and RTL support.",
      [
        {
          id: "comp-cap-a11y",
          title: "WAI-ARIA semantics & screen reader fidelity",
          emphasis: "Accessibility",
          whatItMeasures: "Conformance to APG roles, states, aria-describedby wiring, and live-region announcements across interactive widgets.",
          highBar: "Full ARIA compliance tested against real screen readers out of the box.",
          penaltySignal: "Missing roles/labels or broken announcements requiring manual fixes.",
          linkedTraits: ["a11y"],
        },
        {
          id: "comp-cap-keyboard",
          title: "Keyboard navigation & focus trapping",
          emphasis: "Usability",
          whatItMeasures: "Roving tabindex, arrow-key traversal, Escape dismissal, typeahead, and clean focus restoration on dialog/popover close.",
          highBar: "Complete keyboard parity mirroring native OS controls.",
          penaltySignal: "Mouse-only interactions, trapped tab order, or lost focus on close.",
          linkedTraits: [],
        },
        {
          id: "comp-cap-overlays",
          title: "Positioning, portals & scroll locking",
          emphasis: "Polish",
          whatItMeasures: "Collision-aware popovers/tooltips/menus, z-index layering, top-layer dialogs, and non-janky scroll lock.",
          highBar: "Viewport-aware positioning (e.g., Floating UI / Anchor) with clean dismissal.",
          penaltySignal: "Clipped dropdowns inside overflow containers or shifted page scrollbars.",
          linkedTraits: [],
        },
        {
          id: "comp-cap-i18n",
          title: "Localization, RTL & touch targets",
          emphasis: "Reach",
          whatItMeasures: "Logical CSS properties, right-to-left mirroring, locale-aware date/number formatting, and accessible hit targets.",
          highBar: "Native RTL mirroring and locale hooks without forked stylesheets.",
          penaltySignal: "Hardcoded left/right offsets or cramped mobile hit targets.",
          linkedTraits: [],
        },
      ],
    ),
    integration: makeRubric(
      "integration",
      "Checks how smoothly the kit adapts to your design system, form libraries, custom markup, and styling escape hatches.",
      [
        {
          id: "comp-int-escape",
          title: "Theming & styling escape hatches",
          emphasis: "Customization",
          whatItMeasures: "Ease of overriding styles via CSS variables, slots/parts, utility classes, or unstyled headless mode without `!important` battles.",
          highBar: "Clean CSS token overrides and full class/style/render-prop escape hatches.",
          penaltySignal: "Locked Shadow DOM or rigid closed themes resisting brand customization.",
          linkedTraits: ["styling"],
        },
        {
          id: "comp-int-forms",
          title: "Native form & validation integration",
          emphasis: "Workflow",
          whatItMeasures: "Support for HTML `name`/FormData submission, error states, required indicators, and standard form libraries.",
          highBar: "Works naturally with native `<form>` actions and schema validators.",
          penaltySignal: "Broken form submission or missing accessible invalid/help-text linking.",
          linkedTraits: [],
        },
        {
          id: "comp-int-interop",
          title: "Framework & TypeScript ergonomics",
          emphasis: "DX",
          whatItMeasures: "Strict typing, ref forwarding, event normalization, and clean compatibility with current framework major versions.",
          highBar: "Zero-cast TypeScript DX aligned with current stable framework releases.",
          penaltySignal: "Loose `any` types, deprecated peer versions, or awkward wrapper boilerplate.",
          linkedTraits: [],
        },
        {
          id: "comp-int-adopt",
          title: "Incremental adoption & isolation",
          emphasis: "Migration",
          whatItMeasures: "Ability to adopt individual components in an existing app without global CSS resets or mandatory root providers.",
          highBar: "Drop-in scoped styles with optional lightweight provider configuration.",
          penaltySignal: "Aggressive global resets clobbering existing app styles.",
          linkedTraits: [],
        },
      ],
    ),
    coverage: makeRubric(
      "coverage",
      "Tracks the breadth of ready-to-use UI components from basic form inputs through complex overlays, data displays, and navigation.",
      [
        {
          id: "comp-cov-inputs",
          title: "Form & selection controls",
          emphasis: "Essentials",
          whatItMeasures: "Breadth of text inputs, comboboxes, multi-selects, switches, sliders, radio groups, and date/time pickers.",
          highBar: "Complete accessible input surface covering both simple and complex fields.",
          penaltySignal: "Missing combobox, date picker, or accessible select primitives.",
          linkedTraits: [],
        },
        {
          id: "comp-cov-overlays",
          title: "Dialogs, menus, popovers & feedback",
          emphasis: "Interactions",
          whatItMeasures: "Modals, drawers, alert dialogs, dropdown/context menus, tooltips, toasts, and progress/skeleton indicators.",
          highBar: "Consistent overlay family sharing unified focus and layering primitives.",
          penaltySignal: "Fragmented overlay behavior or missing feedback primitives.",
          linkedTraits: [],
        },
        {
          id: "comp-cov-data",
          title: "Data display & layout helpers",
          emphasis: "App UI",
          whatItMeasures: "Tables/data grids, tabs, accordions, breadcrumbs, pagination, cards, avatars, and badges.",
          highBar: "Rich application building blocks with responsive behavior out of the box.",
          penaltySignal: "Narrow marketing-only component catalog lacking data-heavy controls.",
          linkedTraits: [],
        },
        {
          id: "comp-cov-docs",
          title: "Interactive docs & live examples",
          emphasis: "Onboarding",
          whatItMeasures: "Clarity of live demos, copy-paste recipes, props tables, and accessibility guidance.",
          highBar: "Interactive playgrounds with dark/light previews and real-world templates.",
          penaltySignal: "Sparse API lists without working examples or edge-case recipes.",
          linkedTraits: [],
        },
      ],
    ),
    maintenance: makeRubric(
      "maintenance",
      "Evaluates lifecycle status, successor packages, release momentum, security patching, and community health.",
      [
        {
          id: "comp-mnt-lifecycle",
          title: "Active lifecycle vs superseded line",
          emphasis: "Risk",
          whatItMeasures: "Whether this package is the active maintained line or has been replaced by an official successor.",
          highBar: "Current flagship package receiving active feature and bug-fix investment.",
          penaltySignal: "Superseded, maintenance-only, or archived in favor of a successor.",
          linkedTraits: ["superseded"],
        },
        {
          id: "comp-mnt-cadence",
          title: "Release frequency & semver discipline",
          emphasis: "Stability",
          whatItMeasures: "Regular patch/minor releases, clear migration guides, and predictable deprecation windows.",
          highBar: "Steady releases with automated codemods or explicit upgrade docs.",
          penaltySignal: "Long release droughts or silent breaking changes in minor bumps.",
          linkedTraits: [],
        },
        {
          id: "comp-mnt-deps",
          title: "Dependency & security freshness",
          emphasis: "Hygiene",
          whatItMeasures: "Up-to-date peer dependency ranges and prompt fixes for accessibility, browser, or security regressions.",
          highBar: "Supports current framework/bundler majors with clean audit output.",
          penaltySignal: "Pinned stale peers blocking upgrades to current framework releases.",
          linkedTraits: [],
        },
        {
          id: "comp-mnt-community",
          title: "Ecosystem adoption & triage",
          emphasis: "Longevity",
          whatItMeasures: "Issue response times, contributor diversity, and long-term backing from an active org or maintainers.",
          highBar: "Healthy community triage and sustained maintenance track record.",
          penaltySignal: "Stale PR queues and single-maintainer burnout risk.",
          linkedTraits: [],
        },
      ],
    ),
  },
  theme: {
    architecture: makeRubric(
      "architecture",
      "Evaluates how well the theme structures semantic design tokens, surface layering, state scales, and host-engine independence.",
      [
        {
          id: "theme-arch-tokens",
          title: "Semantic token hierarchy",
          emphasis: "Core design",
          whatItMeasures: "Separation between primitive palette ramps, semantic role tokens (surface, border, accent, danger), and component slots.",
          highBar: "Layered semantic tokens enabling effortless rebranding and host parity.",
          penaltySignal: "Flat color palette forcing fragile raw-hex overrides across widgets.",
          linkedTraits: ["tokens"],
        },
        {
          id: "theme-arch-surfaces",
          title: "Elevation & surface hierarchy",
          emphasis: "Depth",
          whatItMeasures: "Distinct contrast steps for background, cards, raised panels, popovers, inputs, and disabled controls.",
          highBar: "Crisp tonal layering that reads clearly in both light and dark polarity.",
          penaltySignal: "Flat muddy layers where borders and surfaces collapse together.",
          linkedTraits: [],
        },
        {
          id: "theme-arch-scale",
          title: "Typography, spacing & radius rhythm",
          emphasis: "Consistency",
          whatItMeasures: "Coherent scale tokens across headings, body text, tabular numerals, padding, and corner radii.",
          highBar: "Harmonic modular scale tuned for both dense desktop tools and spacious docs.",
          penaltySignal: "Arbitrary per-widget paddings or mismatched corner radii.",
          linkedTraits: [],
        },
        {
          id: "theme-arch-states",
          title: "Interactive state systematization",
          emphasis: "Clarity",
          whatItMeasures: "Consistent hover, active, selected, focus-visible, disabled, and error state derivation.",
          highBar: "Predictable visual feedback across every interactive component role.",
          penaltySignal: "Missing focus rings or indistinguishable hover/selected states.",
          linkedTraits: [],
        },
      ],
    ),
    capabilities: makeRubric(
      "capabilities",
      "Assesses visual craft, measured WCAG contrast compliance, typographic legibility, and attention to subtle UI polish.",
      [
        {
          id: "theme-cap-contrast",
          title: "Measured WCAG contrast compliance",
          emphasis: "Accessibility",
          whatItMeasures: "Text, icon, border, and focus-ring contrast ratios verified across primary, muted, and semantic states.",
          highBar: "Systematically verified WCAG AA (or AAA) contrast across every mode.",
          penaltySignal: "Unverified contrast leaving muted labels or buttons hard to read.",
          linkedTraits: ["contrast"],
        },
        {
          id: "theme-cap-craft",
          title: "Color harmony & visual restraint",
          emphasis: "Aesthetics",
          whatItMeasures: "Balanced chroma, tasteful accent usage, and crisp surface differentiation without visual noise.",
          highBar: "Refined, cohesive aesthetic that scales from marketing pages to dense dashboards.",
          penaltySignal: "Over-saturated accents or clashing semantic status colors.",
          linkedTraits: [],
        },
        {
          id: "theme-cap-focus",
          title: "Focus & status readability",
          emphasis: "Usability",
          whatItMeasures: "Clear non-color cues and high-contrast outlines for keyboard focus, warnings, errors, and success badges.",
          highBar: "Unmistakable focus-visible rings and accessible status pills in every polarity.",
          penaltySignal: "Subtle low-contrast outlines or status conveyed by color alone.",
          linkedTraits: [],
        },
        {
          id: "theme-cap-motion",
          title: "Motion & elevation feel",
          emphasis: "Polish",
          whatItMeasures: "Restrained transition curves, crisp shadows/hairlines, and subtle state feedback matched to the theme's identity.",
          highBar: "Fast, intentional easing tokens with reduced-motion defaults.",
          penaltySignal: "Sluggish animations or jarring heavy shadows in dark mode.",
          linkedTraits: [],
        },
      ],
    ),
    integration: makeRubric(
      "integration",
      "Measures how completely the theme covers the host toolkit's widgets and respects host-engine constraints (see Host Envelope for composite cap).",
      [
        {
          id: "theme-int-coverage",
          title: "Host widget surface coverage",
          emphasis: "Completeness",
          whatItMeasures: "Whether every standard host control (inputs, menus, tables, dialogs, tabs) receives styled tokens without visual orphans.",
          highBar: "100% styled parity across the host toolkit's control catalog.",
          penaltySignal: "Unthemed fallback widgets sticking out against the rest of the app.",
          linkedTraits: [],
        },
        {
          id: "theme-int-custom",
          title: "Accent & brand customization",
          emphasis: "Adaptability",
          whatItMeasures: "Ease of swapping primary/accent hues, fonts, or corner styles without rebuilding the theme package.",
          highBar: "Seed-color or token-override entry point preserving contrast automatically.",
          penaltySignal: "Hardcoded single brand palette requiring manual edits to dozens of values.",
          linkedTraits: [],
        },
        {
          id: "theme-int-host",
          title: "Host engine alignment",
          emphasis: "Fit",
          whatItMeasures: "How cleanly the theme uses the host engine's rendering strengths (vector primitives, shadows, native controls).",
          highBar: "Feels native to the host engine while carrying its design language faithfully.",
          penaltySignal: "Visual specs that fight the host engine's rendering or chrome limits.",
          linkedTraits: [],
        },
        {
          id: "theme-int-export",
          title: "Packaging & drop-in setup",
          emphasis: "DX",
          whatItMeasures: "Minimal boilerplate required to install, register, and toggle the theme at runtime.",
          highBar: "One-line registration with hot-reload or instant runtime switching.",
          penaltySignal: "Complex manual asset copying or build-plugin wiring.",
          linkedTraits: [],
        },
      ],
    ),
    coverage: makeRubric(
      "coverage",
      "Evaluates polarity pairs (light/dark/high-contrast), density options, and responsive/platform variants.",
      [
        {
          id: "theme-cov-modes",
          title: "Light, dark & high-contrast modes",
          emphasis: "Modes",
          whatItMeasures: "Completeness of paired light and dark palettes plus dedicated high-contrast support for accessibility.",
          highBar: "Tuned Light, Dark, and High-Contrast variants sharing semantic keys.",
          penaltySignal: "Single mode only or auto-inverted dark mode with poor readability.",
          linkedTraits: ["modes"],
        },
        {
          id: "theme-cov-density",
          title: "Density & sizing tiers",
          emphasis: "Ergonomics",
          whatItMeasures: "Support for compact desktop toolbars, default balanced views, and comfortable touch sizing.",
          highBar: "Explicit compact/default/comfortable density scales.",
          penaltySignal: "One rigid spacing profile forcing cramped desktop or oversized mobile layouts.",
          linkedTraits: [],
        },
        {
          id: "theme-cov-semantic",
          title: "Semantic status palette",
          emphasis: "Signals",
          whatItMeasures: "Dedicated success, info, caution, danger, and neutral role pairs across text, icon, border, and soft fills.",
          highBar: "Cohesive status tokens with accessible foreground/background pairings.",
          penaltySignal: "Missing warning/info tokens leaving apps to invent ad-hoc colors.",
          linkedTraits: [],
        },
        {
          id: "theme-cov-docs",
          title: "Preview galleries & token docs",
          emphasis: "Discoverability",
          whatItMeasures: "Visual swatches, light/dark screenshots, and clear reference docs mapping roles to components.",
          highBar: "Side-by-side light/dark previews and searchable token reference.",
          penaltySignal: "No screenshots or undocumented internal token names.",
          linkedTraits: [],
        },
      ],
    ),
    maintenance: makeRubric(
      "maintenance",
      "Measures how reliably the theme tracks upstream host toolkit updates and upstream design specification revisions.",
      [
        {
          id: "theme-mnt-sync",
          title: "Upstream spec & host sync",
          emphasis: "Currency",
          whatItMeasures: "Alignment with new widget states and API changes shipped in recent host engine releases.",
          highBar: "Tracks current host minor/major releases promptly with zero missing tokens.",
          penaltySignal: "Lags behind host releases causing missing style keys or visual breakage.",
          linkedTraits: [],
        },
        {
          id: "theme-mnt-cadence",
          title: "Release hygiene & changelogs",
          emphasis: "Stability",
          whatItMeasures: "Clear documentation when semantic token names or visual defaults change.",
          highBar: "Semantic versioning with visual diff notes for major updates.",
          penaltySignal: "Silent color/token renames breaking consumer overrides.",
          linkedTraits: [],
        },
        {
          id: "theme-mnt-testing",
          title: "Visual & contrast verification",
          emphasis: "Quality",
          whatItMeasures: "Automated contrast checks, snapshot previews, or systematic audits preventing regressions.",
          highBar: "Repeatable checks covering both light and dark modes.",
          penaltySignal: "Manual eyeball updates introducing dark-mode contrast regressions.",
          linkedTraits: [],
        },
        {
          id: "theme-mnt-stewardship",
          title: "Maintainer continuity",
          emphasis: "Longevity",
          whatItMeasures: "Active issue handling and clear roadmap aligned with the host toolkit.",
          highBar: "Consistent maintenance and prompt bug fixes.",
          penaltySignal: "Abandoned theme incompatible with current ecosystem tools.",
          linkedTraits: [],
        },
      ],
    ),
  },
  default: {
    architecture: makeRubric(
      "architecture",
      "Evaluates structural design, modularity, public API clarity, and runtime efficiency.",
      [
        {
          id: "def-arch-modularity",
          title: "Modular boundaries",
          emphasis: "Core design",
          whatItMeasures: "Clean separation of responsibilities with narrow, predictable interfaces.",
          highBar: "Focused modules with minimal coupling and clear invariants.",
          penaltySignal: "Monolithic internals leaking across public boundaries.",
          linkedTraits: [],
        },
        {
          id: "def-arch-api",
          title: "API coherence & typing",
          emphasis: "Ergonomics",
          whatItMeasures: "Consistency of naming, return types, and error handling across entry points.",
          highBar: "Strongly typed, idiomatic API surface with minimal surprises.",
          penaltySignal: "Inconsistent signatures or weakly typed catch-all bags.",
          linkedTraits: [],
        },
        {
          id: "def-arch-perf",
          title: "Runtime & memory efficiency",
          emphasis: "Efficiency",
          whatItMeasures: "Overhead on startup, hot paths, and resource footprint.",
          highBar: "Lean footprint with predictable scaling under load.",
          penaltySignal: "Unnecessary allocations, blocking I/O, or bloated dependencies.",
          linkedTraits: [],
        },
        {
          id: "def-arch-extensibility",
          title: "Extensibility & escape hatches",
          emphasis: "Flexibility",
          whatItMeasures: "Ability to extend or customize behavior without forking.",
          highBar: "Well-scoped hooks and clean composition points.",
          penaltySignal: "Closed internals forcing fragile workarounds.",
          linkedTraits: [],
        },
      ],
    ),
    capabilities: makeRubric(
      "capabilities",
      "Assesses the strength and reliability of the package's core feature set.",
      [
        {
          id: "def-cap-core",
          title: "Core capability depth",
          emphasis: "Functionality",
          whatItMeasures: "How completely the package solves its stated problem domain.",
          highBar: "Handles common and edge-case workflows accurately.",
          penaltySignal: "Missing essential capabilities expected for this category.",
          linkedTraits: [],
        },
        {
          id: "def-cap-correctness",
          title: "Correctness & edge cases",
          emphasis: "Reliability",
          whatItMeasures: "Resilience on malformed input, boundary values, and cross-platform quirks.",
          highBar: "Predictable failure modes backed by thorough tests.",
          penaltySignal: "Silent corruption or unhandled edge-case crashes.",
          linkedTraits: [],
        },
        {
          id: "def-cap-standards",
          title: "Standards alignment",
          emphasis: "Interop",
          whatItMeasures: "Adherence to ecosystem and industry specifications.",
          highBar: "Faithful spec conformance with documented deviations.",
          penaltySignal: "Ad-hoc non-standard formats hindering interoperability.",
          linkedTraits: [],
        },
        {
          id: "def-cap-dx",
          title: "Diagnostics & error messages",
          emphasis: "Debuggability",
          whatItMeasures: "Actionability of error messages, warnings, and validation feedback.",
          highBar: "Clear, pinpointed diagnostics guiding fast fixes.",
          penaltySignal: "Opaque errors or swallowed failures.",
          linkedTraits: [],
        },
      ],
    ),
    integration: makeRubric(
      "integration",
      "Measures how cleanly the package integrates with surrounding frameworks, build tools, and runtime environments.",
      [
        {
          id: "def-int-setup",
          title: "Installation & zero-config defaults",
          emphasis: "Onboarding",
          whatItMeasures: "Effort required to install, configure, and run a minimal working example.",
          highBar: "Works out of the box with sensible defaults.",
          penaltySignal: "Fragile multi-step setup or undocumented config flags.",
          linkedTraits: [],
        },
        {
          id: "def-int-tooling",
          title: "Build & bundler compatibility",
          emphasis: "Tooling",
          whatItMeasures: "Compatibility with standard ecosystem compilers, bundlers, and test runners.",
          highBar: "Clean ESM/native package metadata with zero build hacks.",
          penaltySignal: "Custom compiler plugins or broken modern toolchain support.",
          linkedTraits: [],
        },
        {
          id: "def-int-platforms",
          title: "Cross-platform support",
          emphasis: "Portability",
          whatItMeasures: "Consistent behavior across target OSes and runtime hosts.",
          highBar: "Verified parity across primary desktop/server/browser targets.",
          penaltySignal: "Undocumented OS-specific breakages.",
          linkedTraits: [],
        },
        {
          id: "def-int-interop",
          title: "Ecosystem interoperability",
          emphasis: "Ecosystem",
          whatItMeasures: "Smooth data/event exchange with peer libraries.",
          highBar: "Standard interfaces and minimal global side effects.",
          penaltySignal: "Global patches or conflicting singleton state.",
          linkedTraits: [],
        },
      ],
    ),
    coverage: makeRubric(
      "coverage",
      "Tracks completeness of features, documentation, guides, and runnable examples.",
      [
        {
          id: "def-cov-surface",
          title: "Feature surface completeness",
          emphasis: "Breadth",
          whatItMeasures: "Whether everyday tasks are covered without stitching together extra shims.",
          highBar: "Cohesive end-to-end coverage of core workflows.",
          penaltySignal: "Notable gaps requiring custom glue code.",
          linkedTraits: [],
        },
        {
          id: "def-cov-docs",
          title: "Reference & conceptual docs",
          emphasis: "Documentation",
          whatItMeasures: "Quality of guides, API references, and migration instructions.",
          highBar: "Clear quickstart plus complete API reference.",
          penaltySignal: "Outdated README or undocumented public APIs.",
          linkedTraits: [],
        },
        {
          id: "def-cov-examples",
          title: "Runnable examples",
          emphasis: "Learning",
          whatItMeasures: "Availability of realistic example projects showing best practices.",
          highBar: "Maintained examples that build and run cleanly.",
          penaltySignal: "Missing or broken sample snippets.",
          linkedTraits: [],
        },
        {
          id: "def-cov-tests",
          title: "Verification breadth",
          emphasis: "Confidence",
          whatItMeasures: "Presence of unit/integration coverage demonstrating expected behavior.",
          highBar: "Strong automated tests exercising key paths.",
          penaltySignal: "No automated test coverage for core contracts.",
          linkedTraits: [],
        },
      ],
    ),
    maintenance: makeRubric(
      "maintenance",
      "Evaluates release cadence, dependency hygiene, issue triage, and long-term stewardship.",
      [
        {
          id: "def-mnt-cadence",
          title: "Release cadence",
          emphasis: "Stability",
          whatItMeasures: "Regular tagged releases and transparent changelogs.",
          highBar: "Predictable releases tracking ecosystem needs.",
          penaltySignal: "Long inactivity without clear maintenance status.",
          linkedTraits: [],
        },
        {
          id: "def-mnt-deps",
          title: "Dependency hygiene",
          emphasis: "Security",
          whatItMeasures: "Fresh, minimal dependency tree free of known vulnerable pins.",
          highBar: "Lean dependencies kept current.",
          penaltySignal: "Stale pinned dependencies blocking upgrades.",
          linkedTraits: [],
        },
        {
          id: "def-mnt-triage",
          title: "Issue & PR responsiveness",
          emphasis: "Support",
          whatItMeasures: "Timely acknowledgment and resolution of bug reports.",
          highBar: "Active triage and clear contribution path.",
          penaltySignal: "Accumulating critical unresolved issues.",
          linkedTraits: [],
        },
        {
          id: "def-mnt-license",
          title: "Licensing & governance clarity",
          emphasis: "Compliance",
          whatItMeasures: "Clear OSS license and sustainable maintainer ownership.",
          highBar: "Standard permissive/OSI license with transparent governance.",
          penaltySignal: "Unclear license terms or abandoned ownership.",
          linkedTraits: [],
        },
      ],
    ),
  },
};

export function getAxisRubric(kind: string, axis: AxisKey): AxisRubric {
  const byKind = AXIS_RUBRICS[kind] ?? AXIS_RUBRICS.default;
  return byKind[axis] ?? AXIS_RUBRICS.default[axis];
}

export function buildAxisBreakdown(lib: LibraryDetails, axisKey: AxisKey): AxisBreakdown | null {
  if (!lib.rating) return null;
  const r = lib.rating;
  const axis = r.axes.find((a) => a.key === axisKey);
  if (!axis) return null;

  const rubric = getAxisRubric(r.kind || lib.kind, axisKey);
  const weightPct = Math.round(axis.weight * 100);
  const weightedContribution = Math.round(axis.score * axis.weight * 100) / 100;
  const maxContribution = Math.round(5 * axis.weight * 100) / 100;
  const band = bandForScore(axis.score);
  const axisModifiers = r.modifiers.filter((m) => m.axis === axisKey);

  const capByKey = new Map<string, CapabilityFact>();
  for (const c of r.capabilities) capByKey.set(c.key, c);

  const criteria: EvaluatedCriterion[] = rubric.criteria.map((c) => {
    const matchedCapabilities: CapabilityFact[] = [];
    const matchedLabels = new Set<string>();
    for (const traitKey of c.linkedTraits) {
      const cap = capByKey.get(traitKey);
      if (cap) {
        matchedCapabilities.push(cap);
        matchedLabels.add(cap.label.toLowerCase());
      }
    }
    const matchedModifiers = axisModifiers.filter(
      (m) => matchedLabels.has(m.trait.toLowerCase()),
    );
    return { ...c, matchedCapabilities, matchedModifiers };
  });

  // Build grounded deterministic explanation for unconfigured/offline Gemini fallback.
  const penaltyNote =
    axis.multiplier < 0.99
      ? ` Starting from a raw score of ${axis.raw.toFixed(1)}/5, ${axisModifiers.length} architectural weight modifier${axisModifiers.length === 1 ? "" : "s"} (${axis.multiplier.toFixed(2)}× combined) scaled the effective score to ${axis.score.toFixed(1)}/5.`
      : ` No architectural weight down-scaling penalties apply on this axis (1.00× multiplier), so the effective score equals the raw score of ${axis.score.toFixed(1)}/5.`;
  const hostNote = r.host
    ? ` Note that ${lib.name} runs inside ${r.host.name} (${r.host.overall.toFixed(1)}/5 host envelope), which separately caps its global composite rating at ${r.overall.toFixed(1)}/5.`
    : "";
  const deterministicSummary = `${lib.name} scores ${axis.score.toFixed(1)} / 5 (${band.label}) on ${axis.label}, contributing +${weightedContribution.toFixed(2)} out of ${maxContribution.toFixed(2)} possible weighted points (${weightPct}% axis weight).${penaltyNote}${hostNote}`;

  const deterministicStrengths: string[] = [];
  for (const cap of r.capabilities) {
    if (cap.status === "good" && criteria.some((cr) => cr.linkedTraits.includes(cap.key))) {
      deterministicStrengths.push(`${cap.label}: ${cap.display} meets the modern baseline for this axis.`);
    }
  }
  if (!axisModifiers.length) {
    deterministicStrengths.push("Carries full 1.00× weight with zero capability penalty deductions on this axis.");
  }
  if (axis.score >= 4.0 && r.takeaway) {
    deterministicStrengths.push(r.takeaway);
  }
  if (!deterministicStrengths.length) {
    deterministicStrengths.push(
      `Retains ${axis.score.toFixed(1)} / 5 (${weightedContribution.toFixed(2)} weighted points) based on the ${r.confidence || "catalog"} evaluation.`,
    );
  }

  const deterministicGaps: string[] = axisModifiers.map(
    (m) => `${m.trait} (${m.value}, ×${m.factor.toFixed(2)}): ${m.reason}`,
  );
  if (!deterministicGaps.length && axis.raw < 4.5) {
    deterministicGaps.push(
      `Raw score (${axis.raw.toFixed(1)} / 5) sits below the Exemplary (4.5+) band due to general rubric trade-offs rather than a discrete capability penalty.`,
    );
  }
  for (const cv of r.caveats) {
    if (deterministicGaps.length >= 4) break;
    if (!deterministicGaps.includes(cv)) deterministicGaps.push(cv);
  }

  const deterministicRecommendation = axisModifiers.length
    ? `Address or account for ${axisModifiers.map((m) => m.trait.toLowerCase()).join(", ")} trade-offs before adopting ${lib.name} for projects where ${axis.label.toLowerCase()} is critical.`
    : axis.score >= 4.2
      ? `${lib.name} is well-suited on ${axis.label.toLowerCase()}; use the breakout criteria below to confirm fit with your project's specific constraints.`
      : `Review the ${axis.label.toLowerCase()} breakout criteria below alongside the ${lib.related.length ? "related alternatives listed on this page" : "other axes in the deck"} to weigh fit for your target app.`;

  return {
    axis,
    rubric,
    weightPct,
    weightedContribution,
    maxContribution,
    band,
    axisModifiers,
    criteria,
    deterministicSummary,
    deterministicStrengths: deterministicStrengths.slice(0, 4),
    deterministicGaps: deterministicGaps.slice(0, 4),
    deterministicRecommendation,
  };
}
