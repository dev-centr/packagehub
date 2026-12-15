import { createMemo, createSignal, For, Loading, Show } from "solid-js";
import type { Component } from "solid-js";

import { api } from "~/api";
import { version } from "~/store";
import { BrokerBanner, Empty, FollowButton, PageTitle, RepoLink, when } from "./Common";
import { Badge } from "./ui/badge";
import { Card } from "./ui/card";

export const Releases: Component = () => {
  const [onlyMine, setOnlyMine] = createSignal(false);
  const feed = createMemo(() => {
    version();
    return api.feed();
  });
  return (
    <div class="flex max-w-4xl flex-col">
      <PageTitle title="Releases">
        <label class="flex items-center gap-2 text-sm">
          <input type="checkbox" class="size-4" checked={onlyMine()} onChange={(e: any) => setOnlyMine(e.currentTarget.checked)} />
          Only publishers I follow or own
        </label>
      </PageTitle>
      <Loading fallback={<p class="text-muted-foreground">Loading releases...</p>}>
        <BrokerBanner meta={feed().broker} />
        <Show
          when={feed().items.filter((i) => !onlyMine() || i.followed || i.mine).length > 0}
          fallback={
            <Empty>
              {onlyMine()
                ? "No releases from publishers you follow or own. Follow a publisher, or set your owners in My subscriptions."
                : "The broker has not seen a release yet. It records a release when a repository with its GitHub App publishes one, or when its poll finds a new version."}
            </Empty>
          }
        >
          <ul class="flex flex-col gap-2">
            <For each={feed().items.filter((i) => !onlyMine() || i.followed || i.mine)}>
              {(item) => (
                <li>
                  <Card class="flex flex-wrap items-center gap-3 px-4 py-3">
                    <div class="min-w-0 flex-1">
                      <p class="font-medium">
                        <RepoLink keyName={item.publisher} source={item.source || "github"} />{" "}
                        <Badge variant="default" class="ml-1">{item.tag}</Badge>
                      </p>
                      <p class="mt-1 text-sm text-muted-foreground">
                        {when(item.at)}
                        <Show when={item.signal}> · {item.signal === "webhook" ? "release webhook" : "broker poll"}</Show>
                        <Show when={item.mine}> · yours</Show>
                      </p>
                    </div>
                    <FollowButton publisher={item.publisher} followed={item.followed} />
                  </Card>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </Loading>
    </div>
  );
};
