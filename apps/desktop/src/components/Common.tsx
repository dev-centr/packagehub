import { Show } from "solid-js";
import type { Component } from "solid-js";

import { api, type BrokerMeta, type CatalogMeta } from "~/api";
import { StarIcon } from "./Icons";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { cn } from "~/lib/utils";
import { syncNow, syncing, toggleFollow } from "~/store";

/** A time in the reader's own zone, short. */
export function when(iso?: string | null): string {
  if (!iso) return "never";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

/** The GitHub page of an `owner/repo` key, or "" for anything else. */
export function repoUrl(key: string, source = "github"): string {
  return source === "github" && /^[^/]+\/[^/]+$/.test(key) ? `https://github.com/${key}` : "";
}

export const PageTitle: Component<{ title: string; children?: any }> = (props) => (
  <div class="mb-4 flex flex-wrap items-start justify-between gap-3">
    <div class="min-w-0">
      <h1 class="text-2xl font-semibold tracking-tight">{props.title}</h1>
    </div>
    {props.children}
  </div>
);

/** What the broker data is and how fresh it is. Says so plainly when nothing has been read. */
export const BrokerBanner: Component<{ meta: BrokerMeta }> = (props) => (
  <div
    class={cn(
      "mb-4 flex flex-wrap items-center gap-3 rounded-md border px-3 py-2 text-sm",
      !props.meta.loaded || props.meta.stale ? "border-destructive/60" : "bg-muted",
    )}
    role="status"
  >
    <Show
      when={props.meta.loaded}
      fallback={
        <span>
          The release broker has not been read yet. {props.meta.error ? `Last error: ${props.meta.error}. ` : ""}
          Use Read now to try again.
        </span>
      }
    >
      <span>
        Broker data read {when(props.meta.fetchedAt)}.
        <Show when={props.meta.stale}> The last read failed ({props.meta.error}), so this is an older copy.</Show>
      </span>
    </Show>
    <Button variant="outline" size="xs" class="ml-auto" disabled={syncing()} onClick={() => syncNow()}>
      {syncing() ? "Reading..." : "Read now"}
    </Button>
  </div>
);

/** Silent for live data. Says so when the catalog is a saved copy or the bundled sample instead of the live Library Store. */
export const CatalogBanner: Component<{ meta: CatalogMeta }> = (props) => (
  <Show when={props.meta.source !== "packagehub"}>
    <div class="mb-4 rounded-md border bg-muted px-3 py-2 text-sm" role="status">
      <strong>{props.meta.source === "mock" ? "Sample catalog." : "Saved copy of the catalog."}</strong>{" "}
      {props.meta.source === "mock"
        ? "packagehub.dev did not answer and there is no saved copy yet, so these are sample libraries bundled with the app. Connect to the internet and choose Read now."
        : "packagehub.dev did not answer, so this is the last copy it returned."}
    </div>
  </Show>
);

const stateStyle: Record<string, string> = {
  ok: "border-transparent bg-primary text-primary-foreground",
  broken: "border-destructive text-destructive",
  inert: "border-destructive text-destructive",
  unverified: "border-border bg-muted text-muted-foreground",
  "poll-only": "border-border bg-muted text-muted-foreground",
};

const stateText: Record<string, string> = {
  ok: "Delivering",
  broken: "Last delivery failed",
  inert: "Token missing",
  unverified: "No delivery yet",
  "poll-only": "Polling only",
};

export const StateBadge: Component<{ state: string }> = (props) => (
  <Badge variant="outline" class={stateStyle[props.state] ?? ""}>
    {stateText[props.state] ?? props.state}
  </Badge>
);

export const FollowButton: Component<{ publisher: string; followed: boolean }> = (props) => (
  <Button
    variant={props.followed ? "default" : "outline"}
    size="xs"
    aria-pressed={props.followed ? "true" : "false"}
    aria-label={props.followed ? `Stop following ${props.publisher}` : `Follow ${props.publisher}`}
    onClick={() => toggleFollow(props.publisher, props.followed)}
  >
    <StarIcon filled={props.followed} />
    {props.followed ? "Following" : "Follow"}
  </Button>
);

export const RepoLink: Component<{ keyName: string; source?: string; label?: string }> = (props) => (
  <Show when={repoUrl(props.keyName, props.source)} fallback={<span>{props.label ?? props.keyName}</span>}>
    <button
      type="button"
      class="rounded-sm text-left text-link hover:text-link-hover hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onClick={() => api.openUrl(repoUrl(props.keyName, props.source))}
    >
      {props.label ?? props.keyName}
    </button>
  </Show>
);

export const Empty: Component<{ children: any }> = (props) => (
  <p class="max-w-2xl text-muted-foreground">{props.children}</p>
);

