#!/usr/bin/env node
// Generate top-edge-prioritized, Lanczos-resampled WebP card thumbnails
// for PackageHub Library Store cards using shared scripts/thumb-lib.mjs.
//
// Usage:
//   node scripts/generate-card-thumbs.mjs [--only <id>] [--force]
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ensureCardThumb } from "./thumb-lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const appDir = join(here, "..");
const shotsRoot = join(appDir, "public", "screenshots");

const argv = process.argv.slice(2);
const force = argv.includes("--force");
const onlyIdx = argv.indexOf("--only");
const onlyId = onlyIdx >= 0 ? argv[onlyIdx + 1] : undefined;

function main() {
  if (!existsSync(shotsRoot)) {
    throw new Error(`Screenshots root not found: ${shotsRoot}`);
  }
  const ids = readdirSync(shotsRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory() && (!onlyId || d.name === onlyId))
    .map((d) => d.name)
    .sort();

  if (onlyId && ids.length === 0) {
    throw new Error(`No screenshots directory for --only ${onlyId}`);
  }

  let built = 0;
  let skipped = 0;
  let totalBytes = 0;

  for (const id of ids) {
    const manifestPath = join(shotsRoot, id, "manifest.json");
    if (!existsSync(manifestPath)) continue;
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    if (!Array.isArray(manifest) || manifest.length === 0) continue;

    const lightIdx = (() => {
      const iLight = manifest.findIndex((s) => s?.mode === "light");
      if (iLight >= 0) return iLight;
      const iNonDark = manifest.findIndex((s) => s?.mode !== "dark");
      return iNonDark >= 0 ? iNonDark : 0;
    })();
    const primaryShot = manifest[lightIdx];
    const info = ensureCardThumb(id, primaryShot, { appDir, force, prefix: "card-thumb", manifestIndex: lightIdx });
    if (!info) {
      console.warn(`miss  ${id.padEnd(26)} missing source ${primaryShot?.url ?? "(none)"}`);
      continue;
    }
    totalBytes += info.bytes;
    const range = info.variants?.length
      ? `${info.variants.length} tiers ${info.variants[0].width}..${info.variants.at(-1).width}w`
      : `${info.width}x${info.height}`;
    if (info.generated) {
      built++;
      console.log(`ok    ${id.padEnd(26)} ${range.padEnd(20)} ${Math.round(info.bytes / 1024)} KB v=${info.hash}`);
    } else {
      skipped++;
      console.log(`kept  ${id.padEnd(26)} ${range.padEnd(20)} v=${info.hash}`);
    }

    const darkIdx = (() => {
      if (primaryShot?.theme) {
        const sameTheme = manifest.findIndex((s, i) => i !== lightIdx && s?.mode === "dark" && s?.theme === primaryShot.theme);
        if (sameTheme >= 0) return sameTheme;
      }
      return manifest.findIndex((s, i) => i !== lightIdx && s?.mode === "dark");
    })();
    if (darkIdx >= 0) {
      const darkInfo = ensureCardThumb(id, manifest[darkIdx], { appDir, force, prefix: "card-thumb-dark", manifestIndex: darkIdx });
      if (darkInfo) {
        totalBytes += darkInfo.bytes;
        const dRange = darkInfo.variants?.length
          ? `${darkInfo.variants.length} tiers ${darkInfo.variants[0].width}..${darkInfo.variants.at(-1).width}w`
          : `${darkInfo.width}x${darkInfo.height}`;
        if (darkInfo.generated) {
          built++;
          console.log(`ok    ${(id + " (dark)").padEnd(26)} ${dRange.padEnd(20)} ${Math.round(darkInfo.bytes / 1024)} KB v=${darkInfo.hash}`);
        } else {
          skipped++;
          console.log(`kept  ${(id + " (dark)").padEnd(26)} ${dRange.padEnd(20)} v=${darkInfo.hash}`);
        }
      }
    }
  }

  console.log(`\nThumbs: ${built} generated, ${skipped} kept, total ${Math.round(totalBytes / 1024)} KB`);
}

main();
