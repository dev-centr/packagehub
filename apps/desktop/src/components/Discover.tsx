import { createMemo, createSignal, For, Loading, Show } from "solid-js";
import type { Component } from "solid-js";

import { api, type LibraryCard, type LibraryDetail } from "~/api";
import {
  formatEcosystemName,
  isVisualKind,
  resolveCatalogUrl,
  SORT_OPTIONS,
} from "~/lib/catalog-helpers";
import { cn } from "~/lib/utils";
import {
  back,
  clearCatalogFilters,
  collection,
  ecosystem,
  go,
  publisherFilter,
  query,
  setCollection,
  setEcosystem,
  setPublisherFilter,
  setSortMode,
  setTagFilter,
  sortMode,
  tagFilter,
  version,
} from "~/store";
import { LibraryIcon, PublisherBadge, RatingPanel, RatingRow, ScreenshotGallery } from "./CatalogVisuals";
import { CatalogBanner, Empty } from "./Common";
import { ArrowLeftIcon, CopyIcon, ExternalIcon } from "./Icons";
import { ReadmeViewer } from "./ReadmeViewer";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";

const LibraryTile: Component<{ lib: LibraryCard; ecoLabel: string }> = (props) => {
  const showPreview = () => isVisualKind(props.lib.kind) && Boolean(props.lib.preview?.url);
  const previewSrc = () => resolveCatalogUrl(props.lib.preview?.url);
  const previewSrcset = () => {
    const vars = props.lib.preview?.variants;
    if (!vars?.length) return undefined;
    return vars.map((v) => `${resolveCatalogUrl(v.url)} ${v.width}w`).join(", ");
  };

  return (
    <article
      class={cn(
        "flex flex-col gap-2.5 rounded-lg border bg-card p-3.5 transition-shadow hover:shadow-lift",
        props.lib.featured && "border-primary/40",
      )}
    >
      <div class="flex items-start gap-2.5">
        <LibraryIcon icon={props.lib.icon} size="card" />
        <div class="min-w-0 flex-1">
          <div class="flex items-start justify-between gap-2">
            <h3 class="min-w-0 flex-1 text-sm font-semibold leading-snug">
              <button
                type="button"
                class="rounded-sm text-left hover:text-link focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => go({ kind: "library", id: props.lib.id })}
              >
                {props.lib.name}
              </button>
            </h3>
            <PublisherBadge
              publisher={props.lib.publisher}
              onSelect={(pid) => {
                setPublisherFilter(pid);
                setEcosystem("");
                setCollection("");
              }}
            />
          </div>
          <div class="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
            <span>{props.ecoLabel}</span>
            <Show when={props.lib.latestVersion}>
              <span class="font-mono">v{props.lib.latestVersion}</span>
            </Show>
            <Show when={props.lib.license}>
              <span class="max-w-[10rem] truncate" title={props.lib.license}>
                {props.lib.license}
              </span>
            </Show>
          </div>
        </div>
      </div>

      <RatingRow rating={props.lib.rating} uid={props.lib.id} />

      <Show
        when={showPreview()}
        fallback={<p class="line-clamp-3 text-sm leading-snug text-muted-foreground">{props.lib.summary}</p>}
      >
        <button
          type="button"
          class="group block aspect-[16/10] w-full overflow-hidden rounded-md border bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={`${props.lib.name} screenshot preview`}
          onClick={() => go({ kind: "library", id: props.lib.id })}
        >
          <img
            src={previewSrc()}
            srcset={previewSrcset()}
            sizes="(max-width: 900px) 100vw, 320px"
            alt={props.lib.preview?.alt || `${props.lib.name} preview`}
            width={props.lib.preview?.width}
            height={props.lib.preview?.height}
            loading="lazy"
            decoding="async"
            class="size-full object-cover object-top transition-transform group-hover:scale-[1.02]"
          />
        </button>
      </Show>

      <div class="mt-auto flex min-h-11 items-end justify-between gap-2 pt-1">
        <div class="flex min-w-0 flex-wrap gap-1">
          <For each={props.lib.tags.slice(0, 4)}>
            {(t) =>
              t === "oss" ? (
                <button
                  type="button"
                  class="tag-oss"
                  title="Open-source software"
                  onClick={() => setTagFilter(tagFilter() === t ? "" : t)}
                >
                  OSS
                </button>
              ) : (
                <button
                  type="button"
                  class={cn(
                    "rounded-full border px-2 py-0.5 text-[11px] font-medium transition hover:border-ring",
                    tagFilter() === t ? "border-primary bg-accent text-accent-foreground" : "text-muted-foreground",
                  )}
                  onClick={() => setTagFilter(tagFilter() === t ? "" : t)}
                >
                  {t}
                </button>
              )
            }
          </For>
        </div>
        <Show when={props.lib.featured}>
          <Badge variant="subtle" class="shrink-0 text-[10px]">Featured</Badge>
        </Show>
      </div>
    </article>
  );
};

/** The card grid for the chosen ecosystem, shelf, tag, publisher, sort mode, and search box. */
export const Shelf: Component = () => {
  const eco = createMemo(() => {
    version();
    return api.ecosystems();
  });
  const libs = createMemo(() => {
    version();
    const globalFilter = query().trim() !== "" || tagFilter() !== "" || publisherFilter() !== "";
    return api.libraries({
      ecosystem: globalFilter ? "" : ecosystem() || eco().ecosystems[0]?.id || "",
      collection: globalFilter ? "" : collection(),
      tag: tagFilter(),
      publisher: publisherFilter(),
      sort: sortMode(),
      q: query(),
    });
  });

  const activePublisher = createMemo(() => {
    const pid = publisherFilter();
    if (!pid) return null;
    return libs().libraries.find((l) => l.publisher?.id === pid)?.publisher ?? { id: pid, name: pid, url: "", iconUrl: "", identityVerified: false };
  });

  const hasFilters = () =>
    Boolean(query().trim() || tagFilter() || publisherFilter() || sortMode() !== "featured");

  return (
    <Loading fallback={<p class="text-muted-foreground">Loading libraries...</p>}>
      <CatalogBanner meta={libs()} />

      <Show when={activePublisher()}>
        {(pub) => (
          <div class="mb-3 flex flex-wrap items-center gap-3 rounded-lg border bg-card px-3.5 py-2.5">
            <Show when={pub().iconUrl}>
              <img
                src={resolveCatalogUrl(pub().iconUrl)}
                alt=""
                width={32}
                height={32}
                class="size-8 rounded-md border object-cover"
              />
            </Show>
            <div class="min-w-0 flex-1">
              <p class="flex items-center gap-2 text-sm font-semibold">
                <span>{pub().name}</span>
                <Show when={pub().identityVerified}>
                  <Badge variant="subtle" class="text-[10px]">Identity verified</Badge>
                </Show>
              </p>
              <Show when={pub().url}>
                <button
                  type="button"
                  class="text-xs text-link hover:underline"
                  onClick={() => api.openUrl(pub().url)}
                >
                  {pub().url.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                </button>
              </Show>
            </div>
            <Button variant="outline" size="xs" onClick={() => setPublisherFilter("")}>
              All publishers
            </Button>
          </div>
        )}
      </Show>

      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span class="font-medium text-foreground">
            {libs().libraries.length} {libs().libraries.length === 1 ? "library" : "libraries"}
          </span>
          <Show when={tagFilter()}>
            <button
              type="button"
              class="inline-flex items-center gap-1 rounded-full border border-primary bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground"
              onClick={() => setTagFilter("")}
            >
              tag: {tagFilter()} ×
            </button>
          </Show>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <For each={SORT_OPTIONS}>
            {(opt) => (
              <button
                type="button"
                aria-pressed={sortMode() === opt.id ? "true" : "false"}
                class={cn(
                  "rounded-full border px-2.5 py-1 text-xs font-medium transition",
                  sortMode() === opt.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground hover:bg-secondary",
                )}
                onClick={() => setSortMode(opt.id)}
              >
                {opt.label}
              </button>
            )}
          </For>
          <Show when={hasFilters()}>
            <Button variant="ghost" size="xs" onClick={clearCatalogFilters}>
              Clear filters
            </Button>
          </Show>
        </div>
      </div>

      <Show
        when={libs().libraries.length > 0}
        fallback={<Empty>No libraries match. Clear filters or pick another shelf.</Empty>}
      >
        <ul class="grid grid-cols-[repeat(auto-fill,minmax(18.5rem,1fr))] items-stretch gap-4">
          <For each={libs().libraries}>
            {(lib) => (
              <li class="grid">
                <LibraryTile lib={lib} ecoLabel={formatEcosystemName(lib.ecosystem, eco().ecosystems)} />
              </li>
            )}
          </For>
        </ul>
      </Show>
    </Loading>
  );
};

const ExternalLink: Component<{ url: string; label: string; variant?: "outline" | "default" }> = (props) => (
  <Button variant={props.variant ?? "outline"} size="sm" onClick={() => api.openUrl(props.url)}>
    {props.label}
    <ExternalIcon />
  </Button>
);

const CopyLine: Component<{ text: string }> = (props) => {
  const [copied, setCopied] = createSignal(false);
  const copy = async () => {
    await navigator.clipboard.writeText(props.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div class="flex items-center gap-2 rounded-md border bg-muted p-2 font-mono text-sm">
      <code class="min-w-0 flex-1 overflow-x-auto whitespace-nowrap">{props.text}</code>
      <Button variant="outline" size="xs" onClick={copy}>
        <CopyIcon />
        {copied() ? "Copied" : "Copy"}
      </Button>
    </div>
  );
};

const HandOff: Component<{ id: string; name: string }> = (props) => {
  const toolbox = createMemo(() => api.toolboxStatus());
  const hand = createMemo(() => api.handoff(props.id));
  const [error, setError] = createSignal("");
  const open = async () => {
    setError("");
    try {
      await api.openToolbox(hand().url);
    } catch (e) {
      setError(String(e));
    }
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>Open in Library Toolbox</CardTitle>
        <CardDescription>
          Library Toolbox is the offline browser for libraries you have downloaded: details, screenshots, and demos that run inside the app.
        </CardDescription>
      </CardHeader>
      <CardContent class="flex flex-col gap-3">
        <Loading fallback={<p class="text-muted-foreground">Looking for Library Toolbox...</p>}>
          <Show
            when={toolbox().installed}
            fallback={
              <div class="flex flex-wrap items-center gap-2">
                <p class="text-muted-foreground">Library Toolbox is not installed on this computer.</p>
                <ExternalLink url="https://github.com/dev-centr/library-toolbox/releases/latest" label="Get Library Toolbox" />
              </div>
            }
          >
            <div class="flex flex-wrap items-center gap-2">
              <Button onClick={open}>Open {props.name} in Library Toolbox</Button>
              <span class="text-sm text-muted-foreground">
                Follows <code class="font-mono">{hand().url}</code>.
              </span>
            </div>
          </Show>
          <CopyLine text={hand().command} />
        </Loading>
        <Show when={error()}>
          <p class="text-sm text-destructive">{error()}</p>
        </Show>
      </CardContent>
    </Card>
  );
};

const Body: Component<{ lib: LibraryDetail; ecosystems: { id: string; name: string }[] }> = (props) => {
  const ecoLabel = () => formatEcosystemName(props.lib.ecosystem, props.ecosystems);
  const toolbox = createMemo(() => api.toolboxStatus());
  const hand = createMemo(() => api.handoff(props.lib.id));

  return (
    <div class="flex max-w-6xl flex-col gap-6">
      <CatalogBanner meta={props.lib.catalog} />

      <header class="flex flex-col gap-3 rounded-lg border bg-card p-5">
        <div class="flex items-start gap-4">
          <LibraryIcon icon={props.lib.icon} size="detail" />
          <div class="min-w-0 flex-1">
            <h1 class="text-2xl font-semibold tracking-tight">{props.lib.name}</h1>
            <div class="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted-foreground">
              <span>{ecoLabel()}</span>
              <Show when={props.lib.latestVersion}>
                <span class="font-mono">v{props.lib.latestVersion}</span>
              </Show>
              <Show when={props.lib.license}>
                <span>{props.lib.license}</span>
              </Show>
            </div>
          </div>
        </div>
        <p class="text-base text-muted-foreground">{props.lib.summary}</p>
        <div class="flex flex-wrap gap-2">
          <Loading fallback={null}>
            <Show when={toolbox().installed}>
              <Button size="sm" onClick={() => api.openToolbox(hand().url)}>
                Open in Library Toolbox
              </Button>
            </Show>
          </Loading>
          <Show when={props.lib.demos.length > 0}>
            <ExternalLink url={props.lib.demos[0].url} label={props.lib.demos[0].label || "Official Demo"} />
          </Show>
          <Show when={props.lib.download?.url}>
            <ExternalLink url={props.lib.download!.url} label={props.lib.download!.label || "Download"} />
          </Show>
          <Show when={props.lib.repo}>
            <ExternalLink url={props.lib.repo} label="Repository" />
          </Show>
          <Show when={props.lib.packagehubUrl}>
            <ExternalLink url={props.lib.packagehubUrl} label="On packagehub.dev" />
          </Show>
        </div>
      </header>

      <div class="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_18.5rem]">
        <div class="flex min-w-0 flex-col gap-6">
          <Show when={props.lib.description && props.lib.description !== props.lib.summary}>
            <section class="flex flex-col gap-1.5" aria-labelledby="about-h">
              <h2 id="about-h" class="text-base font-semibold">About</h2>
              <p class="text-sm leading-relaxed text-muted-foreground">{props.lib.description}</p>
            </section>
          </Show>

          <ScreenshotGallery
            screenshots={props.lib.screenshots ?? []}
            libraryName={props.lib.name}
            onOpenExternal={(u) => api.openUrl(u)}
          />

          <Show when={(props.lib.install ?? []).length > 0}>
            <Card>
              <CardHeader>
                <CardTitle>Install</CardTitle>
                <CardDescription>
                  Commands for the latest version{props.lib.latestVersion ? ` (${props.lib.latestVersion})` : ""}. PackageHub does not run them.
                </CardDescription>
              </CardHeader>
              <CardContent class="flex flex-col gap-2.5">
                <For each={props.lib.install}>
                  {(i) => (
                    <div class="flex flex-col gap-1">
                      <span class="text-xs font-medium text-muted-foreground">{i.manager}</span>
                      <CopyLine text={i.command} />
                    </div>
                  )}
                </For>
              </CardContent>
            </Card>
          </Show>

          <ReadmeViewer
            libraryId={props.lib.id}
            repoUrl={props.lib.repo}
            defaultBranch={typeof props.lib.facts?.defaultBranch === "string" ? props.lib.facts.defaultBranch : "main"}
            readmes={props.lib.readmes}
            fetchReadme={(id, lang) => api.libraryReadme(id, lang)}
            onOpenExternal={(u) => api.openUrl(u)}
          />

          <Show when={(props.lib.versions ?? []).length > 0}>
            <Card>
              <CardHeader>
                <CardTitle>Versions</CardTitle>
                <CardDescription>Recent releases from the library's own registry.</CardDescription>
              </CardHeader>
              <CardContent>
                <table class="w-full text-left text-sm">
                  <thead>
                    <tr class="border-b text-xs text-muted-foreground">
                      <th scope="col" class="py-2 pr-4 font-medium">Version</th>
                      <th scope="col" class="py-2 pr-4 font-medium">Published</th>
                      <th scope="col" class="py-2 font-medium">File</th>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={props.lib.versions}>
                      {(v) => (
                        <tr class="border-b last:border-0">
                          <td class="py-2 pr-4 font-mono">{v.version}</td>
                          <td class="py-2 pr-4 text-muted-foreground">
                            {v.publishedAt ? v.publishedAt.slice(0, 10) : "—"}
                          </td>
                          <td class="py-2">
                            <Show when={v.download} fallback={"—"}>
                              <Button variant="link" size="xs" onClick={() => api.openUrl(v.download!)}>
                                Download
                              </Button>
                            </Show>
                          </td>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </Show>

          <HandOff id={props.lib.id} name={props.lib.name} />

          <Show when={props.lib.related.length > 0}>
            <Card>
              <CardHeader>
                <CardTitle>Related libraries</CardTitle>
              </CardHeader>
              <CardContent>
                <ul class="flex flex-col gap-3">
                  <For each={props.lib.related}>
                    {(r) => (
                      <li class="flex flex-col gap-0.5">
                        <span class="flex flex-wrap items-center gap-1.5">
                          <Badge variant="subtle">{r.relation}</Badge>
                          <Show when={r.known} fallback={<span class="text-sm">{r.name}</span>}>
                            <Button variant="link" size="xs" onClick={() => go({ kind: "library", id: r.id })}>
                              {r.name}
                            </Button>
                          </Show>
                        </span>
                        <Show when={r.note}>
                          <span class="text-xs text-muted-foreground">{r.note}</span>
                        </Show>
                      </li>
                    )}
                  </For>
                </ul>
              </CardContent>
            </Card>
          </Show>
        </div>

        <aside class="flex flex-col gap-4" aria-label="Facts">
          <RatingPanel rating={props.lib.rating} uid={props.lib.id} />

          <section class="rounded-lg border bg-card p-4">
            <h2 class="mb-2 text-sm font-semibold">Facts</h2>
            <dl class="flex flex-col divide-y text-xs">
              <div class="flex flex-col gap-0.5 py-2 first:pt-0">
                <dt class="text-muted-foreground">Ecosystem</dt>
                <dd>
                  <button
                    type="button"
                    class="font-medium text-link hover:underline"
                    onClick={() => {
                      clearCatalogFilters();
                      setEcosystem(props.lib.ecosystem);
                      go({ kind: "discover" });
                    }}
                  >
                    {ecoLabel()}
                  </button>
                </dd>
              </div>
              <Show when={props.lib.publisher}>
                {(p) => (
                  <div class="flex flex-col gap-1 py-2">
                    <dt class="text-muted-foreground">Publisher</dt>
                    <dd class="flex items-center gap-2">
                      <PublisherBadge
                        publisher={p()}
                        onSelect={(pid) => {
                          clearCatalogFilters();
                          setPublisherFilter(pid);
                          go({ kind: "discover" });
                        }}
                      />
                      <button
                        type="button"
                        class="font-medium text-link hover:underline"
                        onClick={() => {
                          clearCatalogFilters();
                          setPublisherFilter(p().id);
                          go({ kind: "discover" });
                        }}
                      >
                        {p().name}
                      </button>
                      <Show when={p().identityVerified}>
                        <Badge variant="subtle" class="text-[10px]">Identity</Badge>
                      </Show>
                    </dd>
                  </div>
                )}
              </Show>
              <div class="flex flex-col gap-0.5 py-2">
                <dt class="text-muted-foreground">License</dt>
                <dd>{props.lib.license || "Not stated by the registry"}</dd>
              </div>
              <div class="flex flex-col gap-0.5 py-2">
                <dt class="text-muted-foreground">Latest version</dt>
                <dd class="font-mono">{props.lib.latestVersion || "No tagged release"}</dd>
              </div>
              <Show when={props.lib.latestPublishedAt}>
                <div class="flex flex-col gap-0.5 py-2">
                  <dt class="text-muted-foreground">Published</dt>
                  <dd>{props.lib.latestPublishedAt!.slice(0, 10)}</dd>
                </div>
              </Show>
              <For each={props.lib.registries}>
                {(r) => (
                  <div class="flex flex-col gap-0.5 py-2">
                    <dt class="text-muted-foreground">Registry: {r.registry}</dt>
                    <dd>
                      <Show when={r.url} fallback={<code class="font-mono">{r.name}</code>}>
                        <button
                          type="button"
                          class="font-mono text-link hover:underline"
                          onClick={() => api.openUrl(r.url!)}
                        >
                          {r.name}
                        </button>
                      </Show>
                    </dd>
                  </div>
                )}
              </For>
              <Show when={props.lib.repo}>
                <div class="flex flex-col gap-0.5 py-2">
                  <dt class="text-muted-foreground">Repository</dt>
                  <dd>
                    <button
                      type="button"
                      class="break-all text-left text-link hover:underline"
                      onClick={() => api.openUrl(props.lib.repo)}
                    >
                      {props.lib.repo.replace(/^https?:\/\//, "")}
                    </button>
                  </dd>
                </div>
              </Show>
              <Show when={props.lib.homepage && props.lib.homepage !== props.lib.repo}>
                <div class="flex flex-col gap-0.5 py-2">
                  <dt class="text-muted-foreground">Homepage</dt>
                  <dd>
                    <button
                      type="button"
                      class="break-all text-left text-link hover:underline"
                      onClick={() => api.openUrl(props.lib.homepage)}
                    >
                      {props.lib.homepage.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                    </button>
                  </dd>
                </div>
              </Show>
              <Show when={props.lib.demos.length > 0}>
                <div class="flex flex-col gap-1 py-2">
                  <dt class="text-muted-foreground">{props.lib.demos.length === 1 ? "Official demo" : "Official demos"}</dt>
                  <dd class="flex flex-wrap gap-2">
                    <For each={props.lib.demos}>
                      {(d) => (
                        <button
                          type="button"
                          class="text-link hover:underline"
                          onClick={() => api.openUrl(d.url)}
                        >
                          {d.label}
                        </button>
                      )}
                    </For>
                  </dd>
                </div>
              </Show>
              <Show when={props.lib.examples.length > 0}>
                <div class="flex flex-col gap-1 py-2">
                  <dt class="text-muted-foreground">Examples</dt>
                  <dd class="flex flex-wrap gap-2">
                    <For each={props.lib.examples}>
                      {(d) => (
                        <button
                          type="button"
                          class="text-link hover:underline"
                          onClick={() => api.openUrl(d.url)}
                        >
                          {d.label}
                        </button>
                      )}
                    </For>
                  </dd>
                </div>
              </Show>
              <Show when={props.lib.tags.length > 0}>
                <div class="flex flex-col gap-1 py-2">
                  <dt class="text-muted-foreground">Tags</dt>
                  <dd class="flex flex-wrap gap-1">
                    <For each={props.lib.tags}>
                      {(t) => (
                        <button
                          type="button"
                          class="rounded-full border px-1.5 py-0.5 text-[11px] hover:border-ring hover:text-link"
                          onClick={() => {
                            clearCatalogFilters();
                            setTagFilter(t);
                            go({ kind: "discover" });
                          }}
                        >
                          {t}
                        </button>
                      )}
                    </For>
                  </dd>
                </div>
              </Show>
              <Show when={props.lib.facts?.fetchedAt}>
                <div class="flex flex-col gap-0.5 py-2 last:pb-0">
                  <dt class="text-muted-foreground">Facts read</dt>
                  <dd class="text-muted-foreground">
                    {String(props.lib.facts!.fetchedAt).slice(0, 10)}
                    <Show when={Array.isArray(props.lib.facts?.sources) && (props.lib.facts!.sources as string[]).length > 0}>
                      {" "}from {(props.lib.facts!.sources as string[]).join(", ")}
                    </Show>
                  </dd>
                </div>
              </Show>
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
};

export const LibraryDetails: Component<{ id: string }> = (props) => {
  const eco = createMemo(() => {
    version();
    return api.ecosystems();
  });
  const lib = createMemo(() => {
    version();
    return api.library(props.id);
  });
  return (
    <div class="flex flex-col gap-4">
      <div>
        <Button variant="ghost" size="sm" onClick={back}>
          <ArrowLeftIcon />
          Back
        </Button>
      </div>
      <Loading fallback={<p class="text-muted-foreground">Loading...</p>}>
        <Body lib={lib()} ecosystems={eco().ecosystems} />
      </Loading>
    </div>
  );
};
