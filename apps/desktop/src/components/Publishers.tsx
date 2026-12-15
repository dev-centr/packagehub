import { createMemo, For, Loading, Show } from "solid-js";
import type { Component } from "solid-js";

import { api } from "~/api";
import { version } from "~/store";
import { BrokerBanner, Empty, FollowButton, PageTitle, RepoLink, when } from "./Common";
import { Badge } from "./ui/badge";

export const Publishers: Component = () => {
  const data = createMemo(() => {
    version();
    return api.publishers();
  });
  return (
    <div class="flex max-w-5xl flex-col">
      <PageTitle title="Publishers" />
      <p class="mb-4 max-w-3xl text-muted-foreground">
        A publisher is a repository or package that other repositories subscribe to. The broker learns about a release from a webhook when
        the publisher has installed its GitHub App, and by polling when it has not.
      </p>
      <Loading fallback={<p class="text-muted-foreground">Loading publishers...</p>}>
        <BrokerBanner meta={data().broker} />
        <Show when={data().publishers.length > 0} fallback={<Empty>The broker lists no publishers yet.</Empty>}>
          <div class="overflow-x-auto rounded-md border">
            <table class="w-full text-left text-sm">
              <thead class="bg-muted text-muted-foreground">
                <tr>
                  <th class="px-3 py-2 font-medium">Publisher</th>
                  <th class="px-3 py-2 font-medium">Signal</th>
                  <th class="px-3 py-2 font-medium">Latest release</th>
                  <th class="px-3 py-2 font-medium">Subscribers</th>
                  <th class="px-3 py-2 font-medium"><span class="sr-only">Follow</span></th>
                </tr>
              </thead>
              <tbody>
                <For each={data().publishers}>
                  {(p) => (
                    <tr class="border-t">
                      <td class="px-3 py-2">
                        <RepoLink keyName={p.key} source={p.source} />
                        <Show when={p.mine}> <Badge variant="subtle" class="ml-1">yours</Badge></Show>
                      </td>
                      <td class="px-3 py-2">
                        <Badge variant="outline">{p.signal === "webhook" ? "webhook" : "poll"}</Badge>
                      </td>
                      <td class="px-3 py-2">
                        <Show when={p.lastTag} fallback={<span class="text-muted-foreground">none seen</span>}>
                          <span class="font-mono">{p.lastTag}</span>
                          <span class="ml-2 text-muted-foreground">{when(p.lastReleaseAt)}</span>
                        </Show>
                        <Show when={p.pollError}>
                          <span class="ml-2 text-destructive">poll error: {p.pollError}</span>
                        </Show>
                      </td>
                      <td class="px-3 py-2">{p.subscribers}</td>
                      <td class="px-3 py-2 text-right">
                        <FollowButton publisher={p.key} followed={p.followed} />
                      </td>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
          </div>
        </Show>
      </Loading>
    </div>
  );
};
