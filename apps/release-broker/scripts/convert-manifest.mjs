#!/usr/bin/env node
// Finishes the GitHub App manifest flow: exchanges the one-time ?code= for the App's credentials and
// stores them straight into Cloudflare secrets with "wrangler secret put" (piped on stdin).
// It prints only the App id, slug and URL; the private key and webhook secret are never shown or written to disk.
//   node scripts/convert-manifest.mjs <code> [--env <wrangler-env>]
import { spawnSync } from "node:child_process";

const [code, ...rest] = process.argv.slice(2);
if (!code) {
  console.error("usage: node scripts/convert-manifest.mjs <code> [--env <wrangler-env>]");
  process.exit(2);
}
const envArgs = rest[0] === "--env" && rest[1] ? ["--env", rest[1]] : [];
const res = await fetch(`https://api.github.com/app-manifests/${encodeURIComponent(code)}/conversions`, {
  method: "POST",
  headers: { accept: "application/vnd.github+json", "user-agent": "packagehub-release-broker-setup", "x-github-api-version": "2022-11-28" },
});
const app = await res.json();
if (!res.ok) {
  console.error(`conversion failed: ${res.status} ${app.message ?? ""}`);
  process.exit(1);
}
for (const [name, value] of [
  ["GITHUB_APP_ID", String(app.id)],
  ["GITHUB_APP_PRIVATE_KEY", app.pem],
  ["GITHUB_WEBHOOK_SECRET", app.webhook_secret],
]) {
  const r = spawnSync("npx", ["wrangler", "secret", "put", name, ...envArgs], {
    input: value,
    stdio: ["pipe", "inherit", "inherit"],
    shell: process.platform === "win32",
  });
  if (r.status !== 0) {
    console.error(`wrangler secret put ${name} failed; rerun the manifest flow or set it by hand.`);
    process.exit(1);
  }
}
console.log(`App created: ${app.slug} (id ${app.id}) ${app.html_url}`);
console.log("Stored GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY and GITHUB_WEBHOOK_SECRET as Worker secrets.");
