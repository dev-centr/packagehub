import { createMemo, createSignal, For, Loading, Show } from "solid-js";
import type { Component } from "solid-js";

import { api } from "~/api";
import { PageTitle } from "./Common";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";

/** A stub that documents the DevCentr login flow. The button calls the engine's real sign-in route, which answers 501. */
export const SignIn: Component = () => {
  const account = createMemo(() => api.account());
  const [message, setMessage] = createSignal("");
  const trySignIn = async () => {
    try {
      await api.signIn();
      setMessage("Signed in.");
    } catch (e) {
      setMessage(String(e));
    }
  };
  return (
    <div class="flex max-w-3xl flex-col gap-4">
      <PageTitle title="Sign in" />
      <Loading fallback={<p class="text-muted-foreground">Loading...</p>}>
        <Card>
          <CardHeader>
            <CardTitle>Sign in with DevCentr</CardTitle>
            <CardDescription>
              PackageHub has no accounts of its own. It reuses your DevCentr account. {account().summary}
            </CardDescription>
          </CardHeader>
          <CardContent class="flex flex-col gap-3">
            <div class="flex flex-wrap items-center gap-3">
              <Button onClick={trySignIn}>Sign in with DevCentr</Button>
              <Show when={message()}>
                <span role="status" class="text-sm text-muted-foreground">{message()}</span>
              </Show>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>How it will work</CardTitle>
            <CardDescription>From the catalog API specification.</CardDescription>
          </CardHeader>
          <CardContent>
            <ol class="flex list-decimal flex-col gap-2 pl-5">
              <For each={account().flow}>{(s) => <li>{s}</li>}</For>
            </ol>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Not settled yet</CardTitle>
          </CardHeader>
          <CardContent>
            <ul class="flex list-disc flex-col gap-2 pl-5">
              <For each={account().unsettled}>{(s) => <li>{s}</li>}</For>
            </ul>
            <p class="mt-3 text-sm text-muted-foreground">
              Until then, everything in PackageHub reads public data, so nothing here needs an account.
            </p>
          </CardContent>
        </Card>
      </Loading>
    </div>
  );
};
