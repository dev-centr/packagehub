import { createMemo, Loading, Show } from "solid-js";
import type { Component } from "solid-js";

import { api } from "~/api";
import { go } from "~/store";
import { PageTitle } from "./Common";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";

export const Help: Component = () => (
  <div class="flex max-w-2xl flex-col gap-4">
    <PageTitle title="How PackageHub works" />
    <p class="text-base">
      PackageHub is the desktop front for packagehub.dev. It finds libraries in the Library Store, and it follows releases through the
      release broker. It reads public data and changes nothing on those services.
    </p>
    <ul class="flex list-disc flex-col gap-2 pl-5">
      <li>
        <strong>Library Store</strong>: browse and search the catalog on packagehub.dev by ecosystem and shelf. Offline it shows the last saved
        copy and says so. A library's page opens it in Library Toolbox, and a packagehub://library/ecosystem/id link opens it here.
      </li>
      <li>
        <strong>Releases</strong>: the broker's recent releases. Follow a publisher to be notified of its next release.
      </li>
      <li>
        <strong>My subscriptions</strong>: name your GitHub owners, and see what their repositories subscribe to, who subscribes to them, and
        whether the last delivery worked.
      </li>
      <li>
        <strong>Notifications</strong>: new releases of what you follow, and failed deliveries to your repositories. The engine collects them
        in the background, so closing this window does not stop it.
      </li>
      <li>
        <strong>Library Toolbox</strong>: the offline app for libraries you have downloaded, with demos that run in the app. A library page
        here opens it.
      </li>
    </ul>
    <p class="text-sm text-muted-foreground">
      The same data is available from a terminal: <code class="font-mono">pkghub -help</code>.
    </p>
    <div>
      <Button variant="outline" size="sm" onClick={() => go({ kind: "settings" })}>
        Open Settings
      </Button>
    </div>
  </div>
);

export const About: Component = () => {
  const info = createMemo(() => api.appInfo());
  const engine = createMemo(() => api.engine());
  return (
    <div class="flex max-w-2xl flex-col gap-4">
      <PageTitle title="About PackageHub" />
      <Loading fallback={<p class="text-muted-foreground">Loading...</p>}>
        <Card>
          <CardHeader>
            <CardTitle>PackageHub {info().version}</CardTitle>
            <CardDescription>Build {info().buildId}. Copyright (c) 2026 DevCentr. MIT license.</CardDescription>
          </CardHeader>
          <CardContent class="flex flex-col gap-3">
            <dl class="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 text-sm">
              <dt class="text-muted-foreground">Engine</dt>
              <dd>
                {engine().name} {engine().version}, pid {engine().pid}, port {engine().port}
              </dd>
              <dt class="text-muted-foreground">State folder</dt>
              <dd class="font-mono break-all">{engine().stateDir}</dd>
              <dt class="text-muted-foreground">Catalog</dt>
              <dd>{engine().catalogSource === "packagehub" ? "Library Store" : engine().catalogSource === "cache" ? "saved copy" : "sample data"}</dd>
            </dl>
            <Show when={engine().version !== info().version}>
              <p class="text-sm text-destructive">The app and the engine report different versions. Reinstall PackageHub.</p>
            </Show>
            <div class="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => api.openUrl("https://packagehub.dev")}>
                packagehub.dev
              </Button>
              <Button variant="outline" size="sm" onClick={() => api.openUrl("https://github.com/dev-centr/packagehub")}>
                Source
              </Button>
              <Button variant="outline" size="sm" onClick={() => api.openUrl("https://github.com/dev-centr/packagehub/issues")}>
                Report a problem
              </Button>
              <Button variant="outline" size="sm" onClick={() => go({ kind: "settings" })}>
                Updates &amp; Diagnostics
              </Button>
            </div>
          </CardContent>
        </Card>
      </Loading>
    </div>
  );
};

