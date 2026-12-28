// Thin wrappers over the Rust commands. The Rust side talks to the engine's loopback HTTP API
// (http://127.0.0.1:17390/v1/) with the X-PackageHub-Client header, so the webview needs neither
// CORS nor an allow-listed Origin. The contract is apps/docs/content/docs/desktop-app-engine.mdx.
import { invoke } from "@tauri-apps/api/core";

export interface BrokerMeta {
  url: string;
  loaded: boolean;
  fetchedAt: string;
  stale: boolean;
  error: string;
}

export interface Publisher {
  key: string;
  source: string;
  name: string;
  signal: string;
  lastTag: string | null;
  lastVersion: string | null;
  lastReleaseAt: string | null;
  lastPolledAt: string | null;
  pollStatus: string | null;
  pollError: string | null;
  subscribers: number;
  followed: boolean;
  mine: boolean;
}

export interface FeedItem {
  id: string;
  publisher: string;
  name: string;
  source: string;
  signal: string;
  tag: string;
  version: string;
  at: string;
  followed: boolean;
  mine: boolean;
}

export interface LastDelivery {
  id: number;
  status: string;
  tag: string;
  at: string;
  error: string | null;
}

export interface Edge {
  id: string;
  from: string;
  to: string;
  eventType: string | null;
  trigger: string;
  tokenStatus: string;
  state: string;
  subscription: { origin: string; line: string | null; events: string[]; dispatch: boolean; pollSchedule: string | null };
  lastDelivery: LastDelivery | null;
}

export interface Delivery {
  id: number;
  publisher: string;
  tag: string;
  version: string | null;
  subscriber: string;
  status: string;
  attempts: number;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface Mine {
  broker: BrokerMeta;
  owners: string[];
  subscribesTo: Edge[];
  subscribedBy: Edge[];
  publishes: Publisher[];
  deliveries: Delivery[];
}

export interface Notice {
  id: string;
  kind: string;
  title: string;
  detail: string;
  at: string;
  read: boolean;
}

export interface BrokerOverview {
  broker: BrokerMeta;
  health: { ok?: boolean; name?: string; version?: string };
  counts: Record<string, number>;
  refreshedAt: string;
}

export interface CatalogMeta {
  source: "mock" | "cache" | "packagehub";
  revision: string;
  note: string;
  url: string;
  fetchedAt: string;
}

export interface RegistryCard {
  registry: string;
  name: string;
  url?: string;
}

export interface CardPreviewVariant {
  url: string;
  width: number;
  height: number;
}

export interface CardPreview {
  url: string;
  width: number;
  height: number;
  alt: string;
  variants?: CardPreviewVariant[];
}

export type RatingTier = "rising" | "solid";

export interface RatingAxis {
  key: string;
  label: string;
  score: number;
}

export interface LibraryRating {
  overall: number;
  tier: RatingTier | null;
  axes: RatingAxis[];
  scores?: { completeness: number; modernity: number; maintenance: number };
}

export interface PublisherSummary {
  id: string;
  name: string;
  url: string;
  iconUrl: string;
  iconSourceKind?: string;
  iconSourceUrl?: string;
  identityVerified: boolean;
}

export interface ReadmeVariantMeta {
  path: string;
  format: "markdown" | "asciidoc" | "text" | string;
  displayName: string;
  locale: string;
  isDefault: boolean;
  rtl: boolean;
  sourceUrl: string;
}

export interface ReadmeResponse {
  libraryId: string;
  requested: string | null;
  resolved: ReadmeVariantMeta;
  matchedRequested: boolean;
  content: string;
  available: ReadmeVariantMeta[];
}

export type CatalogSortMode = "featured" | "rating" | "rising" | "solid" | "recent";

export interface LibraryCard {
  id: string;
  name: string;
  summary: string;
  ecosystem: string;
  kind?: string;
  icon: string;
  preview?: CardPreview | null;
  rating?: LibraryRating | null;
  publisher?: PublisherSummary | null;
  collections: string[];
  tags: string[];
  registries: RegistryCard[];
  latestVersion?: string;
  latestPublishedAt?: string;
  license?: string;
  featured?: boolean;
}

export interface InstallCommand {
  manager: string;
  command: string;
}

export interface LibraryVersion {
  version: string;
  publishedAt?: string;
  download?: string;
}

export interface Download {
  url: string;
  kind: string;
  label: string;
}

export interface Link {
  label: string;
  url: string;
}

export interface RelatedLibrary {
  id: string;
  name: string;
  relation: string;
  note: string;
  known: boolean;
}

export interface ScreenshotItem {
  label: string;
  url: string;
  width?: number;
  height?: number;
  alt?: string;
  thumbUrl?: string;
}

export interface LibraryDetail extends LibraryCard {
  description: string;
  repo: string;
  homepage: string;
  license: string;
  packagehubUrl: string;
  demos: Link[];
  screenshots: ScreenshotItem[];
  examples: Link[];
  related: RelatedLibrary[];
  install?: InstallCommand[];
  versions?: LibraryVersion[];
  download?: Download | null;
  latestPublishedAt?: string;
  readmes?: ReadmeVariantMeta[];
  facts?: { sources?: string[]; fetchedAt?: string; defaultBranch?: string; [key: string]: unknown };
  catalog: CatalogMeta;
}

export interface CollectionInfo {
  id: string;
  ecosystem: string;
  name: string;
  summary: string;
  libraries: number;
}

export interface EcosystemInfo {
  id: string;
  name: string;
  summary: string;
  libraries: number;
  collections: CollectionInfo[];
}

export interface EngineInfo {
  schema: string;
  name: string;
  version: string;
  pid: number;
  port: number;
  stateDir: string;
  brokerUrl: string;
  catalogUrl: string;
  catalogSource: string;
  brokerFetchedAt: string;
  brokerStale: boolean;
  brokerError: string;
  refreshedAt: string;
  unread: number;
  owners: string[];
}

export interface EngineStatus {
  running: boolean;
  started: boolean;
  path: string | null;
  info: EngineInfo | null;
  error: string | null;
}

export interface Settings {
  owners: string[];
  pollMinutes: number;
  pollMinutesOverride: number;
  brokerUrl: string;
  catalogUrl: string;
}

export interface Account {
  signedIn: boolean;
  stub: boolean;
  provider: string;
  summary: string;
  flow: string[];
  unsettled: string[];
}

export interface Handoff {
  id: string;
  name: string;
  target: string;
  command: string;
  /** The libtoolbox://library/<ecosystem>/<id> link that opens the library in Library Toolbox. */
  url: string;
  note: string;
}

export interface ToolboxStatus {
  installed: boolean;
  registered: boolean;
  path: string | null;
}

export interface UpdateStatus {
  currentVersion: string;
  latestVersion: string | null;
  updateAvailable: boolean;
  notesUrl: string | null;
  installChannel: string;
  message: string;
}

export interface AppInfo {
  version: string;
  buildId: string;
}

function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  return invoke<T>("api", { method, path, body: body ?? null });
}

const q = encodeURIComponent;

export const api = {
  ensureEngine: () => invoke<EngineStatus>("engine_ensure"),
  engine: () => call<EngineInfo>("GET", "/v1/engine"),
  sync: () => call<EngineInfo>("POST", "/v1/sync", {}),
  broker: () => call<BrokerOverview>("GET", "/v1/broker"),
  publishers: () => call<{ broker: BrokerMeta; publishers: Publisher[] }>("GET", "/v1/broker/publishers"),
  deliveries: (status = "") => call<{ broker: BrokerMeta; deliveries: Delivery[] }>("GET", `/v1/broker/deliveries?status=${q(status)}`),
  feed: () => call<{ broker: BrokerMeta; items: FeedItem[] }>("GET", "/v1/feed"),
  mine: () => call<Mine>("GET", "/v1/mine"),
  follow: (key: string) => call<{ followed: boolean }>("POST", "/v1/follows/add", { key }),
  unfollow: (key: string) => call<{ followed: boolean }>("POST", "/v1/follows/remove", { key }),
  inbox: () => call<{ unread: number; items: Notice[] }>("GET", "/v1/inbox"),
  markRead: (id?: string) => call<{ unread: number }>("POST", "/v1/inbox/read", id ? { id } : {}),
  settings: () => call<Settings>("GET", "/v1/settings"),
  saveSettings: (s: { owners?: string[]; pollMinutes?: number }) => call<Settings>("POST", "/v1/settings", s),
  account: () => call<Account>("GET", "/v1/account"),
  signIn: () => call<unknown>("POST", "/v1/account/sign-in", {}),
  ecosystems: () => call<CatalogMeta & { ecosystems: EcosystemInfo[] }>("GET", "/v1/catalog/ecosystems"),
  libraries: (p: { ecosystem?: string; collection?: string; tag?: string; publisher?: string; sort?: string; q?: string }) =>
    call<CatalogMeta & { libraries: LibraryCard[] }>(
      "GET",
      `/v1/catalog/libraries?ecosystem=${q(p.ecosystem ?? "")}&collection=${q(p.collection ?? "")}&tag=${q(p.tag ?? "")}&publisher=${q(p.publisher ?? "")}&sort=${q(p.sort ?? "featured")}&q=${q(p.q ?? "")}`,
    ),
  library: (id: string) => call<LibraryDetail>("GET", `/v1/catalog/libraries/${q(id)}`),
  libraryReadme: (id: string, lang = "") =>
    call<ReadmeResponse>("GET", `/v1/catalog/libraries/${q(id)}/readme${lang ? `?lang=${q(lang)}` : ""}`),
  handoff: (id: string) => call<Handoff>("GET", `/v1/handoff/${q(id)}`),
  toolboxStatus: () => invoke<ToolboxStatus>("library_toolbox_status"),
  openToolbox: (url: string) => invoke<void>("open_library_toolbox", { url }),
  takePendingLibrary: () => invoke<string | null>("take_pending_library"),
  openUrl: (url: string) => invoke<void>("open_url", { url }),
  appInfo: () => invoke<AppInfo>("app_info"),
  checkUpdate: () => invoke<UpdateStatus>("update_check"),
};


