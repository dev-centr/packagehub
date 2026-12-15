import { createMemo, createSignal, Loading } from "solid-js";
import type { Component } from "solid-js";

import { api } from "~/api";
import { refreshViews, version } from "~/store";
import { PageTitle } from "./Common";
import { UpdatesDiagnosticsBox } from "./UpdatesDiagnosticsBox";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { TextField, TextFieldInput, TextFieldLabel } from "./ui/text-field";

const Background: Component = () => {
  const s = createMemo(() => {
    version();
    return api.settings();
  });
  const [minutes, setMinutes] = createSignal("");
  const [message, setMessage] = createSignal("");
  const save = async () => {
    const n = Number(minutes() || s().pollMinutes);
    if (!Number.isInteger(n) || n < 1 || n > 1440) {
      setMessage("Enter a whole number of minutes from 1 to 1440.");
      return;
    }
    await api.saveSettings({ pollMinutes: n });
    setMessage("Saved.");
    refreshViews();
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>Background reads</CardTitle>
        <CardDescription>
          The engine reads the broker and the catalog on this schedule while it runs, and files a notification when something you follow
          releases.
        </CardDescription>
      </CardHeader>
      <CardContent class="flex flex-col gap-3">
        <Loading fallback={<p class="text-muted-foreground">Loading...</p>}>
          <form
            class="flex flex-wrap items-end gap-2"
            onSubmit={(e: Event) => {
              e.preventDefault();
              save();
            }}
          >
            <TextField class="w-48" value={minutes() || String(s().pollMinutes)} onChange={(v: string) => setMinutes(v)}>
              <TextFieldLabel>Minutes between reads</TextFieldLabel>
              <TextFieldInput type="number" min="1" max="1440" />
            </TextField>
            <Button type="submit">Save</Button>
            <span role="status" class="text-sm text-muted-foreground">{message()}</span>
          </form>
          <dl class="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 text-sm">
            <dt class="text-muted-foreground">Release broker</dt>
            <dd class="font-mono">{s().brokerUrl}</dd>
            <dt class="text-muted-foreground">Catalog API</dt>
            <dd class="font-mono">{s().catalogUrl}</dd>
          </dl>
        </Loading>
      </CardContent>
    </Card>
  );
};

export const Settings: Component = () => (
  <div class="flex max-w-3xl flex-col gap-4">
    <PageTitle title="Settings" />
    <Background />
    <h2 class="mt-2 text-lg font-semibold tracking-tight">Updates &amp; Diagnostics</h2>
    <UpdatesDiagnosticsBox />
  </div>
);
