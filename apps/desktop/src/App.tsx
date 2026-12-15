import { createMemo, createSignal, Errored, For, Loading, Match, onSettled, Show, Switch } from "solid-js";
import type { Component } from "solid-js";

import { listen } from "@tauri-apps/api/event";

import { api, type EngineStatus } from "./api";
import { BrokerStatus } from "./components/BrokerStatus";
import { Inbox } from "./components/Inbox";
import { MoonIcon, SunIcon } from "./components/Icons";
import { LibraryDetails, Shelf } from "./components/Discover";
import { MineView } from "./components/Mine";
import { About, Help } from "./components/Pages";
import { Publishers } from "./components/Publishers";
import { Releases } from "./components/Releases";
import { Settings } from "./components/Settings";
import { SignIn } from "./components/SignIn";
import { Button } from "./components/ui/button";
import { TextField, TextFieldInput, TextFieldLabel } from "./components/ui/text-field";
import { theme, toggleTheme } from "./lib/theme";
import { cn } from "./lib/utils";
import { collection, ecosystem, go, query, setCollection, setEcosystem, setQuery, syncNow, syncing, version, view } from "./store";
import type { View } from "./store";

const NavButton: Component<{ active: boolean; onClick: () => void; children: string; count?: number; badge?: boolean }> = (props) => (
  <button
    type="button"
    aria-current={props.active ? "page" : undefined}
    class={cn(
      "flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      props.active && "bg-accent font-medium text-accent-foreground",
    )}
    onClick={props.onClick}
  >
    <span>{props.children}</span>
    <Show when={props.count !== undefined && props.count > 0}>
      <span
        class={cn(
          "text-xs",
          props.badge ? "rounded-full bg-primary px-1.5 py-0.5 font-semibold text-primary-foreground" : "text-muted-foreground",
        )}
      >
        {props.count}
      </span>
    </Show>
  </button>
);

const Group: Component<{ title: string; children: any }> = (props) => (
  <div class="flex flex-col gap-1">
    <p class="px-3 pb-1 text-xs font-medium text-muted-foreground">{props.title}</p>
    {props.children}
  </div>
);

const Sidebar: Component = () => {
  const eco = createMemo(() => {
    version();
    return api.ecosystems();
  });
  const inbox = createMemo(() => {
    version();
    return api.inbox();
  });
  const activeEco = () => ecosystem() || eco().ecosystems[0]?.id || "";
  const is = (k: View["kind"]) => view().kind === k;
  return (
    <nav aria-label="PackageHub" class="flex w-60 shrink-0 flex-col gap-4 overflow-y-auto border-r p-3">
      <Group title="Library Store">
        <Loading fallback={<p class="p-2 text-muted-foreground">Loading...</p>}>
          <For each={eco().ecosystems}>
            {(e) => (
              <div class="flex flex-col gap-0.5">
                <NavButton
                  active={is("discover") && activeEco() === e.id && !collection()}
                  count={e.libraries}
                  onClick={() => {
                    setEcosystem(e.id);
                    setCollection("");
                    go({ kind: "discover" });
                  }}
                >
                  {e.name}
                </NavButton>
                <Show when={activeEco() === e.id}>
                  <div class="ml-3 flex flex-col gap-0.5 border-l pl-2">
                    <For each={e.collections}>
                      {(c) => (
                        <NavButton
                          active={is("discover") && collection() === c.id}
                          count={c.libraries}
                          onClick={() => {
                            setEcosystem(e.id);
                            setCollection(c.id);
                            go({ kind: "discover" });
                          }}
                        >
                          {c.name}
                        </NavButton>
                      )}
                    </For>
                  </div>
                </Show>
              </div>
            )}
          </For>
        </Loading>
      </Group>
      <Group title="Releases">
        <NavButton active={is("releases")} onClick={() => go({ kind: "releases" })}>Release feed</NavButton>
        <NavButton active={is("publishers")} onClick={() => go({ kind: "publishers" })}>Publishers</NavButton>
        <NavButton active={is("mine")} onClick={() => go({ kind: "mine" })}>My subscriptions</NavButton>
        <Loading fallback={<NavButton active={is("inbox")} onClick={() => go({ kind: "inbox" })}>Notifications</NavButton>}>
          <NavButton active={is("inbox")} count={inbox().unread} badge onClick={() => go({ kind: "inbox" })}>
            Notifications
          </NavButton>
        </Loading>
        <NavButton active={is("broker")} onClick={() => go({ kind: "broker" })}>Broker status</NavButton>
      </Group>
    </nav>
  );
};

const Header: Component = () => (
  <header class="flex items-center gap-4 border-b px-4 py-2">
    <button
      type="button"
      class="rounded-sm text-lg font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onClick={() => {
        setCollection("");
        setQuery("");
        go({ kind: "discover" });
      }}
    >
      PackageHub
    </button>
    <TextField
      class="max-w-md flex-1"
      value={query()}
      onChange={(v: string) => {
        setQuery(v);
        go({ kind: "discover" });
      }}
    >
      <TextFieldLabel class="sr-only">Search the Library Store</TextFieldLabel>
      <TextFieldInput type="search" placeholder="Search libraries by name, word, or tag" />
    </TextField>
    <div class="ml-auto flex items-center gap-1">
      <Button variant="ghost" size="sm" disabled={syncing()} onClick={() => syncNow()}>
        {syncing() ? "Reading..." : "Read now"}
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={theme() === "dark" ? "Switch to light theme" : "Switch to dark theme"}
        onClick={toggleTheme}
      >
        <Show when={theme() === "dark"} fallback={<MoonIcon />}>
          <SunIcon />
        </Show>
      </Button>
    </div>
  </header>
);

const ShelfTitle: Component = () => {
  const eco = createMemo(() => {
    version();
    return api.ecosystems();
  });
  const current = () => {
    const e = eco().ecosystems.find((x) => x.id === (ecosystem() || eco().ecosystems[0]?.id));
    const c = e?.collections.find((x) => x.id === collection());
    return { e, c };
  };
  return (
    <Loading fallback={null}>
      <div class="mb-4">
        <h1 class="text-2xl font-semibold tracking-tight">
          {query() ? "Search results" : (current().c?.name ?? current().e?.name)}
        </h1>
        <p class="mt-1 text-base text-muted-foreground">
          {query() ? `Libraries matching "${query()}".` : (current().c?.summary ?? current().e?.summary)}
        </p>
      </div>
    </Loading>
  );
};

const FooterLink: Component<{ to: View; children: string }> = (props) => (
  <button
    type="button"
    class="rounded-sm text-foreground hover:text-link hover:underline focus-visible:underline focus-visible:outline-none"
    onClick={() => go(props.to)}
  >
    {props.children}
  </button>
);

const Footer: Component = () => (
  <footer class="flex items-center gap-6 border-t px-4 py-2 text-sm text-muted-foreground">
    <span>Reads public data only. Nothing here changes packagehub.dev or the broker.</span>
    <nav aria-label="Footer" class="ml-auto flex items-center gap-4 text-base">
      <FooterLink to={{ kind: "signin" }}>Sign in</FooterLink>
      <FooterLink to={{ kind: "settings" }}>Settings</FooterLink>
      <FooterLink to={{ kind: "help" }}>Help</FooterLink>
      <FooterLink to={{ kind: "about" }}>About</FooterLink>
    </nav>
  </footer>
);

const Main: Component = () => (
  <div class="flex min-h-0 flex-1">
    <Sidebar />
    <main class="min-w-0 flex-1 overflow-y-auto p-6">
      <Switch>
        <Match when={view().kind === "discover"}>
          <ShelfTitle />
          <Shelf />
        </Match>
        <Match when={view().kind === "library"}>
          <LibraryDetails id={(view() as { kind: "library"; id: string }).id} />
        </Match>
        <Match when={view().kind === "releases"}>
          <Releases />
        </Match>
        <Match when={view().kind === "publishers"}>
          <Publishers />
        </Match>
        <Match when={view().kind === "mine"}>
          <MineView />
        </Match>
        <Match when={view().kind === "inbox"}>
          <Inbox />
        </Match>
        <Match when={view().kind === "broker"}>
          <BrokerStatus />
        </Match>
        <Match when={view().kind === "signin"}>
          <SignIn />
        </Match>
        <Match when={view().kind === "settings"}>
          <Settings />
        </Match>
        <Match when={view().kind === "help"}>
          <Help />
        </Match>
        <Match when={view().kind === "about"}>
          <About />
        </Match>
      </Switch>
    </main>
  </div>
);

const App: Component = () => {
  const [engine, setEngine] = createSignal<EngineStatus | null>(null);
  onSettled(() => {
    // A packagehub://library/<ecosystem>/<id> link opens that library: live while the window runs, and as a pending link
    // when the link is what started the app.
    void listen<string>("open-library", (e) => go({ kind: "library", id: e.payload }));
    void api.takePendingLibrary().then((id) => {
      if (id) go({ kind: "library", id });
    });
    api.ensureEngine().then(
      (s) => {
        setEngine(s);
        // Show what the engine already holds, then read the broker and catalog in the background.
        if (s.running) void syncNow();
      },
      (e) => setEngine({ running: false, started: false, path: null, info: null, error: String(e) }),
    );
  });
  return (
    <div class="flex h-full flex-col">
      <Header />
      <Show
        when={engine()?.running}
        fallback={
          <div class="flex flex-1 items-center justify-center p-6">
            <Show when={engine()?.error} fallback={<p class="text-muted-foreground">Starting the engine...</p>}>
              <div class="max-w-md text-center">
                <p class="text-base font-medium">The engine did not start.</p>
                <p class="mt-2 text-muted-foreground">{engine()?.error}</p>
                <p class="mt-2 text-muted-foreground">
                  Run <code class="font-mono">pkghub engine run</code> in a terminal to see why, then reopen this window.
                </p>
              </div>
            </Show>
          </div>
        }
      >
        <Errored fallback={(err) => <p class="p-6 text-destructive">Something went wrong: {String(err())}</p>}>
          <Main />
        </Errored>
      </Show>
      <Footer />
    </div>
  );
};

export default App;

