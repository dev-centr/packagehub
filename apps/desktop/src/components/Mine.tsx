import { createMemo, createSignal, For, Loading, Show } from "solid-js";
import type { Component } from "solid-js";

import { api, type Edge } from "~/api";
import { go, refreshViews, version } from "~/store";
import { BrokerBanner, Empty, PageTitle, RepoLink, StateBadge, when } from "./Common";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { TextField, TextFieldInput, TextFieldLabel } from "./ui/text-field";

const EdgeRow: Component<{ edge: Edge; side: "to" | "from" }> = (props) => (
  <li class="flex flex-col gap-1 border-t py-3 first:border-t-0 first:pt-0">
    <div class="flex flex-wrap items-center gap-2">
      <span class="font-medium">
        <RepoLink keyName={props.side === "to" ? props.edge.to : props.edge.from} />
      </span>
      <span class="text-muted-foreground">{props.side === "to" ? "follows releases of" : "is followed by"}</span>
      <span class="font-medium">
        <RepoLink keyName={props.side === "to" ? props.edge.from : props.edge.to} />
      </span>
      <StateBadge state={props.edge.state} />
    </div>
    <p class="text-sm text-muted-foreground">
      <Show when={props.edge.subscription.line} fallback="All releases">
        {`Line ${props.edge.subscription.line}.x only`}
      </Show>
      {" · "}
      {props.edge.subscription.origin === "kdl" ? "from subscriptions.kdl" : "from a repository topic"}
      {" · "}
      {props.edge.trigger}
      <Show when={props.edge.lastDelivery}>
        {" · last delivery "}
        {props.edge.lastDelivery!.status} ({props.edge.lastDelivery!.tag}, {when(props.edge.lastDelivery!.at)})
      </Show>
    </p>
    <Show when={props.edge.lastDelivery?.error}>
      <p class="text-sm text-destructive">{props.edge.lastDelivery!.error}</p>
    </Show>
  </li>
);

const OwnersForm: Component<{ owners: string[] }> = (props) => {
  const [text, setText] = createSignal(props.owners.join(", "));
  const [saved, setSaved] = createSignal(false);
  const save = async () => {
    await api.saveSettings({ owners: text().split(/[\s,]+/).filter(Boolean) });
    setSaved(true);
    refreshViews();
    setTimeout(() => setSaved(false), 1800);
  };
  return (
    <form
      class="flex flex-wrap items-end gap-2"
      onSubmit={(e: Event) => {
        e.preventDefault();
        save();
      }}
    >
      <TextField class="min-w-64 flex-1" value={text()} onChange={(v: string) => setText(v)}>
        <TextFieldLabel>GitHub owners whose repositories are yours</TextFieldLabel>
        <TextFieldInput placeholder="dev-centr, AMDphreak" />
      </TextField>
      <Button type="submit">{saved() ? "Saved" : "Save owners"}</Button>
    </form>
  );
};

export const MineView: Component = () => {
  const mine = createMemo(() => {
    version();
    return api.mine();
  });
  return (
    <div class="flex max-w-4xl flex-col gap-4">
      <PageTitle title="My subscriptions" />
      <Loading fallback={<p class="text-muted-foreground">Loading...</p>}>
        <BrokerBanner meta={mine().broker} />
        <Card>
          <CardHeader>
            <CardTitle>Whose repositories are yours</CardTitle>
            <CardDescription>
              Signing in is not built yet, so PackageHub cannot ask GitHub who you are. Name your owners and this page shows what the broker
              knows about their repositories. <button type="button" class="text-link underline" onClick={() => go({ kind: "signin" })}>How sign-in will work</button>.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <OwnersForm owners={mine().owners} />
          </CardContent>
        </Card>

        <Show when={mine().owners.length > 0} fallback={<Empty>No owners are set yet, so nothing here is yours.</Empty>}>
          <Card>
            <CardHeader>
              <CardTitle>Your repositories subscribe to ({mine().subscribesTo.length})</CardTitle>
              <CardDescription>Releases the broker passes to your repositories, and whether the last delivery worked.</CardDescription>
            </CardHeader>
            <CardContent>
              <Show when={mine().subscribesTo.length > 0} fallback={<Empty>None of your repositories has a subscription the broker knows about.</Empty>}>
                <ul>
                  <For each={mine().subscribesTo}>{(e) => <EdgeRow edge={e} side="to" />}</For>
                </ul>
              </Show>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Subscribed to your repositories ({mine().subscribedBy.length})</CardTitle>
              <CardDescription>Repositories that follow releases of yours.</CardDescription>
            </CardHeader>
            <CardContent>
              <Show when={mine().subscribedBy.length > 0} fallback={<Empty>Nothing subscribes to your repositories yet.</Empty>}>
                <ul>
                  <For each={mine().subscribedBy}>{(e) => <EdgeRow edge={e} side="from" />}</For>
                </ul>
              </Show>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Your publishers ({mine().publishes.length})</CardTitle>
              <CardDescription>Your repositories the broker has seen release.</CardDescription>
            </CardHeader>
            <CardContent>
              <Show when={mine().publishes.length > 0} fallback={<Empty>The broker has not seen a release from your repositories.</Empty>}>
                <ul class="flex flex-col gap-2">
                  <For each={mine().publishes}>
                    {(p) => (
                      <li class="flex flex-wrap items-center gap-2">
                        <RepoLink keyName={p.key} />
                        <Badge variant="default">{p.lastTag}</Badge>
                        <span class="text-sm text-muted-foreground">{when(p.lastReleaseAt)}</span>
                        <Badge variant="outline">{p.signal === "webhook" ? "webhook" : "poll"}</Badge>
                        <span class="text-sm text-muted-foreground">{p.subscribers} subscribers</span>
                      </li>
                    )}
                  </For>
                </ul>
              </Show>
            </CardContent>
          </Card>
        </Show>
      </Loading>
    </div>
  );
};
