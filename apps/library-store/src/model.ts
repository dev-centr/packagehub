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
export interface LibraryCard {
  id: string;
  name: string;
  summary: string;
  ecosystem: string;
  collections: string[];
  tags: string[];
  icon: string;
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
  screenshots: { label: string; url: string; width?: number; height?: number; alt: string }[];
  demos: { label: string; url: string }[];
  examples: { label: string; url: string }[];
  related: { id: string; relation: string; note: string }[];
  demoRun: unknown;
  kind: string;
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
