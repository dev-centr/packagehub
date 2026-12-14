#!/usr/bin/env node
// Sends signed GitHub webhooks (and cron triggers) to a local "wrangler dev".
// Reads GITHUB_WEBHOOK_SECRET from .dev.vars and never prints it.
//   node scripts/simulate.mjs install            installation.created for the mock installations 1 and 2
//   node scripts/simulate.mjs release [tag]      release.published for dev-centr/facto-lib (default v1.4.0)
//   node scripts/simulate.mjs push               push to dev-centr/docs touching .github/subscriptions.kdl
//   node scripts/simulate.mjs cron               run the cron with polling (send due deliveries, index, poll registries)
//   node scripts/simulate.mjs all                install, release, cron
import { createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const base = process.env.BROKER_URL ?? "http://127.0.0.1:8787";
const vars = readFileSync(fileURLToPath(new URL("../.dev.vars", import.meta.url)), "utf8");
const secret = /^GITHUB_WEBHOOK_SECRET=(.*)$/m.exec(vars)?.[1]?.trim().replace(/^"|"$/g, "");
if (!secret) throw new Error("GITHUB_WEBHOOK_SECRET missing from .dev.vars (run npm run dev:setup)");

async function hook(event, payload) {
  const body = JSON.stringify(payload);
  const sig = "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
  const res = await fetch(`${base}/webhooks/github`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-github-event": event, "x-github-delivery": randomUUID(), "x-hub-signature-256": sig },
    body,
  });
  console.log(`${event} -> ${res.status} ${await res.text()}`.trim());
}

const installation = (id, login) => ({ id, account: { login, type: "Organization" } });
const steps = {
  install: async () => {
    await hook("installation", { action: "created", installation: installation(1, "dev-centr") });
    await hook("installation", { action: "created", installation: installation(2, "dlang-supplemental") });
  },
  release: async (tag = "v1.4.0") =>
    hook("release", {
      action: "published",
      installation: { id: 1 },
      repository: { full_name: "dev-centr/facto-lib", private: false, default_branch: "main" },
      release: { tag_name: tag, html_url: `https://github.com/dev-centr/facto-lib/releases/tag/${tag}`, published_at: new Date().toISOString(), prerelease: false, draft: false },
    }),
  push: async () =>
    hook("push", {
      ref: "refs/heads/main",
      after: "0000000000000000000000000000000000000000",
      installation: { id: 1 },
      repository: { full_name: "dev-centr/docs", default_branch: "main", topics: [] },
      commits: [{ added: [], modified: [".github/subscriptions.kdl"], removed: [] }],
    }),
  cron: async () => {
    const res = await fetch(`${base}/cdn-cgi/handler/scheduled?cron=${encodeURIComponent("*/15 * * * *")}`);
    console.log(`cron */15 -> ${res.status}`);
  },
};
steps.all = async () => {
  await steps.install();
  await new Promise((r) => setTimeout(r, 1500));
  await steps.release();
  await new Promise((r) => setTimeout(r, 1500));
  await steps.cron();
};

const [cmd = "all", ...args] = process.argv.slice(2);
if (!steps[cmd]) throw new Error(`unknown step "${cmd}"; use one of ${Object.keys(steps).join(", ")}`);
await steps[cmd](...args);
