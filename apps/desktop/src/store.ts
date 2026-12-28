// View state for the single window. Client-only app: module scope is fine here.
import { createSignal } from "solid-js";

import { api } from "./api";

export type View =
  | { kind: "discover" }
  | { kind: "library"; id: string }
  | { kind: "releases" }
  | { kind: "publishers" }
  | { kind: "mine" }
  | { kind: "inbox" }
  | { kind: "broker" }
  | { kind: "signin" }
  | { kind: "settings" }
  | { kind: "help" }
  | { kind: "about" };

const [view, setViewSignal] = createSignal<View>({ kind: "discover" });
const [previous, setPrevious] = createSignal<View>({ kind: "discover" });
export { view };

export function go(next: View) {
  setPrevious(view());
  setViewSignal(next);
}

export function back() {
  const p = previous();
  setViewSignal(p.kind === "library" ? { kind: "discover" } : p);
}

const [ecosystem, setEcosystem] = createSignal("");
const [collection, setCollection] = createSignal("");
const [tagFilter, setTagFilter] = createSignal("");
const [publisherFilter, setPublisherFilter] = createSignal("");
const [sortMode, setSortMode] = createSignal<"featured" | "rating" | "rising" | "solid" | "recent">("featured");
const [query, setQuery] = createSignal("");
export {
  ecosystem,
  setEcosystem,
  collection,
  setCollection,
  tagFilter,
  setTagFilter,
  publisherFilter,
  setPublisherFilter,
  sortMode,
  setSortMode,
  query,
  setQuery,
};

export function clearCatalogFilters() {
  setEcosystem("");
  setCollection("");
  setTagFilter("");
  setPublisherFilter("");
  setSortMode("featured");
  setQuery("");
}

/** Bumped after a write or a sync so lists and details read again. */
const [version, setVersion] = createSignal(0);
export { version };
export const refreshViews = () => setVersion((v) => v + 1);

const [syncing, setSyncing] = createSignal(false);
export { syncing };

/** Ask the engine to read the broker and the catalog now. */
export async function syncNow() {
  if (syncing()) return;
  setSyncing(true);
  try {
    await api.sync();
  } finally {
    setSyncing(false);
    refreshViews();
  }
}

export async function toggleFollow(key: string, followed: boolean) {
  await (followed ? api.unfollow(key) : api.follow(key));
  refreshViews();
}
