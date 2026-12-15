import { createMemo, For, Loading, Show } from "solid-js";
import type { Component } from "solid-js";

import { api } from "~/api";
import { syncNow, syncing, version } from "~/store";
import { BrokerBanner, PageTitle, when } from "./Common";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";

const labels: [string, string][] = [
  ["publishers", "Publishers"],
  ["subscribers", "Subscriber repositories"],
  ["subscriptions", "Subscriptions"],
  ["edges", "Update signals"],
  ["deliveries", "Recent deliveries"],
  ["failedDeliveries", "Failed deliveries"],
];

export const BrokerStatus: Component = () => {
  const b = createMemo(() => {
    version();
    return api.broker();
  });
  const failedDeliveries = createMemo(() => {
    version();
    return api.deliveries("failed");
  });
  return (
    <div class="flex max-w-4xl flex-col gap-4">
      <PageTitle title="Broker status">
        <Button variant="outline" size="sm" disabled={syncing()} onClick={() => syncNow()}>
          {syncing() ? "Reading..." : "Read now"}
        </Button>
      </PageTitle>
      <Loading fallback={<p class="text-muted-foreground">Loading...</p>}>
        <BrokerBanner meta={b().broker} />
        <Card>
          <CardHeader>
            <CardTitle>Release broker</CardTitle>
            <CardDescription>
              PackageHub's release broker passes a publisher's release to the repositories that subscribe to it. This app only reads from it.
            </CardDescription>
          </CardHeader>
          <CardContent class="flex flex-col gap-3">
            <dl class="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 text-sm">
              <dt class="text-muted-foreground">Address</dt>
              <dd class="font-mono">{b().broker.url}</dd>
              <dt class="text-muted-foreground">Health</dt>
              <dd>
                <Show when={b().health.ok} fallback="no answer yet">
                  {b().health.name} {b().health.version}
                </Show>
              </dd>
              <dt class="text-muted-foreground">Last read</dt>
              <dd>{when(b().broker.fetchedAt)}</dd>
              <dt class="text-muted-foreground">Last attempt</dt>
              <dd>{when(b().refreshedAt)}</dd>
            </dl>
            <ul class="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">
              <For each={labels}>
                {([k, label]) => (
                  <li class="rounded-md border p-3">
                    <p class="text-2xl font-semibold">{b().counts[k] ?? 0}</p>
                    <p class="text-sm text-muted-foreground">{label}</p>
                  </li>
                )}
              </For>
            </ul>
          </CardContent>
        </Card>
        <Show when={failedDeliveries().deliveries.length > 0}>
          <Card>
            <CardHeader>
              <CardTitle>Failed deliveries</CardTitle>
              <CardDescription>The broker could not tell these repositories about a release.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul class="flex flex-col gap-3">
                <For each={failedDeliveries().deliveries}>
                  {(d) => (
                    <li class="text-sm">
                      <p class="font-medium">
                        {d.publisher} {d.tag} to {d.subscriber}
                      </p>
                      <p class="text-muted-foreground">
                        {d.attempts} attempts, {when(d.updated_at)}
                      </p>
                      <Show when={d.last_error}>
                        <p class="text-destructive">{d.last_error}</p>
                      </Show>
                    </li>
                  )}
                </For>
              </ul>
            </CardContent>
          </Card>
        </Show>
      </Loading>
    </div>
  );
};
