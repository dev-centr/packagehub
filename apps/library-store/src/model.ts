import type { ReadmeVariantMeta } from "./readme-i18n";

export type { ReadmeFormat, ReadmeVariantContent, ReadmeVariantMeta } from "./readme-i18n";

export interface Registry {
  registry: string;
  name: string;
  url?: string;
}
export interface Download {
  url: string;
  kind: "registry-tarball" | "registry-archive" | "source-archive";
  label: string;
}
export interface Version {
  version: string;
  publishedAt?: string;
  download?: string;
}
export interface InstallSnippet {
  manager: string;
  command: string;
}
export interface CardPreviewVariant {
  url: string;
  width: number;
  height: number;
}
export interface CardPreviewMode {
  url: string;
  width: number;
  height: number;
  alt: string;
  variants?: CardPreviewVariant[];
}
export interface CardPreview extends CardPreviewMode {
  dark?: CardPreviewMode;
}
export type ScreenshotMode = "light" | "dark";
export interface Screenshot {
  label: string;
  url: string;
  width?: number;
  height?: number;
  alt: string;
  mode?: ScreenshotMode;
  theme?: string;
  themeName?: string;
  swatches?: string[];
  thumbUrl?: string;
  thumbWidth?: number;
  thumbHeight?: number;
}
export type RatingTier = "solid" | "rising" | "niche" | "legacy" | "caution";
export type MetricColorKey = "arch" | "cap" | "int" | "cov" | "mnt";
export type CapabilityStatus = "good" | "mid" | "warn" | "bad";
export type ReviewConfidence = "hands-on" | "code-audit" | "registry-review" | "";
export type RatingScope = "global" | "local";

export interface RatingAxis {
  key: string;
  label: string;
  score: number;
  raw: number;
  multiplier: number;
  weight: number;
  colorKey: MetricColorKey;
}
export interface RatingModifier {
  trait: string;
  value: string;
  axis: string;
  factor: number;
  reason: string;
}
export interface CapabilityFact {
  key: string;
  label: string;
  value: string;
  display: string;
  status: CapabilityStatus;
}
export interface HostEnvelope {
  id: string;
  name: string;
  overall: number;
  architecture?: number;
  areaPct?: number;
  tier: RatingTier | null;
  factor: number;
  inCatalog: boolean;
}
export interface LibraryRating {
  overall: number;
  intrinsic: number;
  areaPct: number;
  rawAreaPct: number;
  tier: RatingTier | null;
  kind: string;
  axes: RatingAxis[];
  scores: {
    completeness: number;
    modernity: number;
    maintenance: number;
    architecture?: number;
    capabilities?: number;
    integration?: number;
    coverage?: number;
  };
  capabilities: CapabilityFact[];
  modifiers: RatingModifier[];
  host: HostEnvelope | null;
  takeaway: string;
  caveats: string[];
  confidence: ReviewConfidence;
  reviewed: string;
}
export type PublisherIconKind = "identity" | "url" | "github-avatar" | "";
export interface PublisherSummary {
  id: string;
  name: string;
  url: string;
  iconUrl: string;
  iconSourceKind: PublisherIconKind;
  iconSourceUrl: string;
  identityVerified: boolean;
}
export interface PublisherRecord extends PublisherSummary {
  iconResolvedUrl: string;
  libraries: number;
}
export interface LibraryCard {
  id: string;
  name: string;
  summary: string;
  ecosystem: string;
  kind: string;
  collections: string[];
  tags: string[];
  icon: string;
  preview: CardPreview | null;
  rating: LibraryRating | null;
  publisher: PublisherSummary | null;
  registries: Registry[];
  latestVersion: string;
  license: string;
  featured: boolean;
}
export interface LibraryDetails extends LibraryCard {
  description: string;
  repo: string;
  homepage: string;
  packagehubUrl: string;
  screenshots: Screenshot[];
  demos: { label: string; url: string }[];
  examples: { label: string; url: string }[];
  related: { id: string; relation: string; note: string }[];
  demoRun: unknown;
  latestPublishedAt: string;
  download: Download | null;
  versions: Version[];
  install: InstallSnippet[];
  deepLinks: { libtoolbox: string; packagehub: string };
  readmes: ReadmeVariantMeta[];
  facts: Record<string, unknown>;
  revision: string;
  updatedAt: string;
}
export interface ReadmeResponse {
  libraryId: string;
  requested: string | null;
  resolved: ReadmeVariantMeta;
  matchedRequested: boolean;
  content: string;
  available: ReadmeVariantMeta[];
}
export interface Ecosystem {
  id: string;
  name: string;
  summary: string;
  libraries: number;
}
export interface Collection {
  id: string;
  ecosystem: string;
  name: string;
  summary: string;
  libraries: number;
}
