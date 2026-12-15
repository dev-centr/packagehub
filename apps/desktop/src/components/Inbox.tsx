import { createMemo, For, Loading, Show } from "solid-js";
import type { Component } from "solid-js";

import { api } from "~/api";
import { refreshViews, version } from "~/store";
import { Empty, PageTitle, when } from "./Common";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card } from "./ui/card";

export const Inbox: Component = () => {
  const inbox = createMemo(() => {
    version();
    return api.inbox();
  });
  const readAll = async () => {
    await api.markRead();
    refreshViews();
  };
  const readOne = async (id: string) => {
    await api.markRead(id);
    refreshViews();
  };
  return (
    <div class="flex max-w-3xl flex-col">
      <PageTitle title="Notifications">
        <Button variant="outline" size="sm" onClick={readAll}>
          Mark all read
        </Button>
      </PageTitle>
      <p class="mb-4 text-muted-foreground">
        A notification is a new release of a publisher you follow or one of your repositories subscribes to, or a failed delivery to one of
        your repositories. They appear while the engine runs; closing this window does not stop it.
      </p>
      <Loading fallback={<p class="text-muted-foreground">Loading...</p>}>
        <Show when={inbox().items.length > 0} fallback={<Empty>Nothing yet. Follow a publisher, or set your owners in My subscriptions.</Empty>}>
          <ul class="flex flex-col gap-2">
            <For each={inbox().items}>
              {(n) => (
                <li>
                  <Card class="flex flex-wrap items-start gap-3 px-4 py-3">
                    <div class="min-w-0 flex-1">
                      <p class={n.read ? "text-muted-foreground" : "font-medium"}>
                        {!n.read ? <span class="mr-2 inline-block size-2 rounded-full bg-primary align-middle" aria-label="Unread" /> : null}
                        {n.title}
                      </p>
                      <p class="mt-1 text-sm text-muted-foreground">{n.detail}</p>
                      <p class="mt-1 text-xs text-muted-foreground">
                        {when(n.at)} <Badge variant="subtle" class="ml-1">{n.kind === "release" ? "release" : "delivery"}</Badge>
                      </p>
                    </div>
                    <Show when={!n.read}>
                      <Button variant="quiet" size="xs" onClick={() => readOne(n.id)}>
                        Mark read
                      </Button>
                    </Show>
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
