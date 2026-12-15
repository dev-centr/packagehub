import { createMemo, createSignal, For, Loading, Show } from "solid-js";
import type { Component } from "solid-js";

import { api, type LibraryCard, type LibraryDetail } from "~/api";
import { back, collection, ecosystem, go, query, version } from "~/store";
import { CatalogBanner, Empty } from "./Common";
import { ArrowLeftIcon, CopyIcon, ExternalIcon } from "./Icons";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";

const Tile: Component<{ name: string }> = (props) => (
  <span
    aria-hidden="true"
    class="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-lg font-semibold text-accent-foreground"
  >
    {props.name.slice(0, 1).toUpperCase()}
  </span>
);

const LibraryTile: Component<{ lib: LibraryCard }> = (props) => (
  <Card class="flex flex-col transition-shadow hover:shadow-lift">
    <CardHeader class="flex-row items-start gap-3">
      <Tile name={props.lib.name} />
      <div class="min-w-0 flex-1">
        <CardTitle>
          <button
            type="button"
            class="rounded-sm text-left hover:text-link focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => go({ kind: "library", id: props.lib.id })}
          >
            {props.lib.name}
          </button>
        </CardTitle>
        <CardDescription class="mt-1 line-clamp-3">{props.lib.summary}</CardDescription>
      </div>
    </CardHeader>
    <CardContent class="mt-auto flex flex-wrap gap-1.5">
      <For each={props.lib.registries}>{(r) => <Badge variant="subtle">{r.registry}</Badge>}</For>
      <For each={props.lib.tags.slice(0, 3)}>{(t) => <Badge variant="outline">{t}</Badge>}</For>
    </CardContent>
  </Card>
);

/** The card grid for the chosen ecosystem and shelf, narrowed by the search box. */
export const Shelf: Component = () => {
  const libs = createMemo(() => {
    version();
    return api.libraries({ ecosystem: ecosystem(), collection: collection(), q: query() });
  });
  return (
    <Loading fallback={<p class="text-muted-foreground">Loading libraries...</p>}>
      <CatalogBanner meta={libs()} />
      <Show
        when={libs().libraries.length > 0}
        fallback={<Empty>No libraries match. Clear the search or pick another shelf.</Empty>}
      >
        <ul class="grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-4">
          <For each={libs().libraries}>
            {(lib) => (
              <li class="flex flex-col">
                <LibraryTile lib={lib} />
              </li>
            )}
          </For>
        </ul>
      </Show>
    </Loading>
  );
};

const ExternalLink: Component<{ url: string; label: string }> = (props) => (
  <Button variant="outline" size="sm" onClick={() => api.openUrl(props.url)}>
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

/** Library Toolbox owns downloaded libraries and demos. This card opens it and shows the command that finds the library there. */
const HandOff: Component<{ id: string; name: string }> = (props) => {
  const toolbox = createMemo(() => api.toolboxStatus());
  const hand = createMemo(() => api.handoff(props.id));
  const [error, setError] = createSignal("");
  const open = async () => {
    setError("");
    try {
      await api.openToolbox();
    } catch (e) {
      setError(String(e));
    }
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>Open in Library Toolbox</CardTitle>
        <CardDescription>
          Library Toolbox is the offline browser for libraries you have downloaded: details, screenshots, and demos that run inside the
          app. PackageHub finds libraries; Library Toolbox is where you look at one closely.
        </CardDescription>
      </CardHeader>
      <CardContent class="flex flex-col gap-3">
        <Loading fallback={<p class="text-muted-foreground">Looking for Library Toolbox...</p>}>
          <Show
            when={toolbox().installed}
            fallback={<p class="text-muted-foreground">Library Toolbox is not installed on this computer.</p>}
          >
            <div class="flex flex-wrap items-center gap-2">
              <Button onClick={open}>Open Library Toolbox</Button>
              <span class="text-sm text-muted-foreground">It opens to its own shelf; use the command below to find {props.name}.</span>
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

const Body: Component<{ lib: LibraryDetail }> = (props) => (
  <div class="flex max-w-4xl flex-col gap-6">
    <CatalogBanner meta={props.lib.catalog} />
    <div class="min-w-0">
      <h1 class="text-2xl font-semibold tracking-tight">{props.lib.name}</h1>
      <p class="mt-1 text-base text-muted-foreground">{props.lib.summary}</p>
      <div class="mt-3 flex flex-wrap gap-1.5">
        <For each={props.lib.tags}>{(t) => <Badge variant="outline">{t}</Badge>}</For>
        <Show when={props.lib.license}>
          <Badge variant="subtle">{props.lib.license}</Badge>
        </Show>
      </div>
    </div>

    <div class="flex flex-wrap gap-2">
      <Show when={props.lib.repo}>
        <ExternalLink url={props.lib.repo} label="Repository" />
      </Show>
      <Show when={props.lib.homepage}>
        <ExternalLink url={props.lib.homepage} label="Home page" />
      </Show>
      <Show when={props.lib.packagehubUrl}>
        <ExternalLink url={props.lib.packagehubUrl} label="On packagehub.dev" />
      </Show>
    </div>

    <Show when={props.lib.description}>
      <p class="text-base leading-relaxed">{props.lib.description}</p>
    </Show>

    <Card>
      <CardHeader>
        <CardTitle>Registries</CardTitle>
        <CardDescription>Where the library is published. Install commands are in Library Toolbox and on the library's own page.</CardDescription>
      </CardHeader>
      <CardContent class="flex flex-wrap gap-2">
        <Show when={props.lib.registries.length > 0} fallback={<Empty>No registry is listed for this library.</Empty>}>
          <For each={props.lib.registries}>
            {(r) => (
              <Badge variant="subtle">
                {r.registry}: <code class="ml-1 font-mono">{r.name}</code>
              </Badge>
            )}
          </For>
        </Show>
      </CardContent>
    </Card>

    <HandOff id={props.lib.id} name={props.lib.name} />

    <Show when={props.lib.demos.length + props.lib.examples.length > 0}>
      <Card>
        <CardHeader>
          <CardTitle>Hosted demos and example sites</CardTitle>
          <CardDescription>These open in your browser. To run a demo inside an app, use Library Toolbox.</CardDescription>
        </CardHeader>
        <CardContent class="flex flex-wrap gap-2">
          <For each={props.lib.demos}>{(l) => <ExternalLink url={l.url} label={l.label || "Demo"} />}</For>
          <For each={props.lib.examples}>{(l) => <ExternalLink url={l.url} label={l.label || "Example"} />}</For>
        </CardContent>
      </Card>
    </Show>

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
                  <span>
                    <Badge variant="subtle" class="mr-2">{r.relation}</Badge>
                    <Show when={r.known} fallback={<span>{r.name}</span>}>
                      <Button variant="link" onClick={() => go({ kind: "library", id: r.id })}>{r.name}</Button>
                    </Show>
                  </span>
                  <Show when={r.note}>
                    <span class="text-sm text-muted-foreground">{r.note}</span>
                  </Show>
                </li>
              )}
            </For>
          </ul>
        </CardContent>
      </Card>
    </Show>
  </div>
);

export const LibraryDetails: Component<{ id: string }> = (props) => {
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
        <Body lib={lib()} />
      </Loading>
    </div>
  );
};
