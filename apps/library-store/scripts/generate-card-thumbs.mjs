#!/usr/bin/env node
// Generate top-edge-prioritized, Lanczos-resampled WebP card thumbnails
// for PackageHub Library Store cards.
//
// Reads each public/screenshots/<id>/manifest.json, resizes the primary
// screenshot down to fit 640px width (no upscaling), crops from the top edge
// (North gravity) to at most 440px tall, strips metadata, and saves
// public/screenshots/<id>/card-thumb.webp.
//
// Updates manifest[0] with thumbUrl, thumbWidth, and thumbHeight.
//
// Usage:
//   node scripts/generate-card-thumbs.mjs [--only <id>] [--force]
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const appDir = join(here, "..");
const publicDir = join(appDir, "public");
const shotsRoot = join(publicDir, "screenshots");

const MAX_WIDTH = 640;
const MAX_HEIGHT = 440;
const QUALITY = 82;

const argv = process.argv.slice(2);
const force = argv.includes("--force");
const onlyIdx = argv.indexOf("--only");
const onlyId = onlyIdx >= 0 ? argv[onlyIdx + 1] : undefined;

function identifyDims(filePath) {
  const out = execFileSync("magick", ["identify", "-format", "%w %h", filePath], {
    encoding: "utf8",
    windowsHide: true,
  }).trim();
  const [w, h] = out.split(/\s+/).map(Number);
  return { width: w || 0, height: h || 0 };
}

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

    const first = manifest[0];
    if (!first?.url || !first.url.startsWith("/")) continue;
    const srcPath = join(publicDir, first.url.replace(/^\/+/, ""));
    if (!existsSync(srcPath)) {
      console.warn(`miss  ${id.padEnd(26)} missing source ${first.url}`);
      continue;
    }

    const outPath = join(shotsRoot, id, "card-thumb.webp");
    const thumbUrl = `/screenshots/${id}/card-thumb.webp`;

    if (!force && existsSync(outPath) && first.thumbUrl === thumbUrl && first.thumbWidth && first.thumbHeight) {
      totalBytes += statSync(outPath).size;
      skipped++;
      console.log(`kept  ${id.padEnd(26)} ${first.thumbWidth}x${first.thumbHeight}`);
      continue;
    }

    const ext = extname(srcPath).toLowerCase();
    const inputSpec = ext === ".gif" ? `${srcPath}[0]` : srcPath;

    execFileSync(
      "magick",
      [
        inputSpec,
        "-filter", "Lanczos",
        "-resize", `${MAX_WIDTH}x>`,
        "-gravity", "North",
        "-crop", `${MAX_WIDTH}x${MAX_HEIGHT}+0+0`,
        "+repage",
        "-strip",
        "-quality", String(QUALITY),
        outPath,
      ],
      { windowsHide: true },
    );

    const dims = identifyDims(outPath);
    const bytes = statSync(outPath).size;
    totalBytes += bytes;

    manifest[0] = {
      ...first,
      thumbUrl,
      thumbWidth: dims.width,
      thumbHeight: dims.height,
    };
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
    built++;
    console.log(`ok    ${id.padEnd(26)} ${String(dims.width + "x" + dims.height).padEnd(10)} ${Math.round(bytes / 1024)} KB`);
  }

  console.log(`\nThumbs: ${built} generated, ${skipped} kept, total ${Math.round(totalBytes / 1024)} KB`);
}

main();
