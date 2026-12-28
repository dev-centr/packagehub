// Shared helper for generating top-edge-prioritized, Lanczos-resampled WebP
// card preview thumbnails during screenshot capture, seeding, and batch runs.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";

export const THUMB_MAX_WIDTH = 640;
export const THUMB_MAX_HEIGHT = 440;
export const THUMB_QUALITY = 82;

function sha256Hex(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function identifyDims(filePath) {
  const out = execFileSync("magick", ["identify", "-format", "%w %h", filePath], {
    encoding: "utf8",
    windowsHide: true,
  }).trim();
  const [w, h] = out.split(/\s+/).map(Number);
  return { width: w || 0, height: h || 0 };
}

/**
 * Ensure `public/screenshots/<libId>/card-thumb.webp` exists and is up to date
 * with `primaryShot`. Updates `manifest.json` (`manifest[0]`) when present.
 * Returns null if no local source file exists.
 */
export function ensureCardThumb(libId, primaryShot, { appDir, force = false }) {
  if (!primaryShot?.url || !String(primaryShot.url).startsWith("/")) return null;
  const publicDir = join(appDir, "public");
  const shotsDir = join(publicDir, "screenshots", libId);
  const srcPath = join(publicDir, String(primaryShot.url).replace(/^\/+/, ""));
  if (!existsSync(srcPath)) return null;

  const outPath = join(shotsDir, "card-thumb.webp");
  const staticPath = `/screenshots/${libId}/card-thumb.webp`;
  const srcStat = statSync(srcPath);
  const manifestPath = join(shotsDir, "manifest.json");

  let manifest = null;
  if (existsSync(manifestPath)) {
    try {
      const parsed = JSON.parse(readFileSync(manifestPath, "utf8"));
      if (Array.isArray(parsed) && parsed.length > 0) manifest = parsed;
    } catch {}
  }

  const existing = manifest?.[0];
  if (
    !force &&
    existsSync(outPath) &&
    statSync(outPath).mtimeMs >= srcStat.mtimeMs &&
    existing?.thumbUrl === staticPath &&
    existing?.thumbWidth &&
    existing?.thumbHeight &&
    existing?.thumbHash
  ) {
    const srcHash = sha256Hex(readFileSync(srcPath)).slice(0, 24);
    return {
      url: `${staticPath}?v=${existing.thumbHash}`,
      staticPath,
      width: Number(existing.thumbWidth),
      height: Number(existing.thumbHeight),
      alt: String(existing.alt ?? existing.label ?? `${libId} screenshot preview`),
      hash: String(existing.thumbHash),
      sourceUrl: String(existing.sourceUrl ?? existing.url),
      sourceHash: srcHash,
      bytes: statSync(outPath).size,
      generated: false,
    };
  }

  const ext = extname(srcPath).toLowerCase();
  const inputSpec = ext === ".gif" ? `${srcPath}[0]` : srcPath;

  execFileSync(
    "magick",
    [
      inputSpec,
      "-filter", "Lanczos",
      "-resize", `${THUMB_MAX_WIDTH}x>`,
      "-gravity", "North",
      "-crop", `${THUMB_MAX_WIDTH}x${THUMB_MAX_HEIGHT}+0+0`,
      "+repage",
      "-strip",
      "-quality", String(THUMB_QUALITY),
      outPath,
    ],
    { windowsHide: true },
  );

  const dims = identifyDims(outPath);
  const outBuf = readFileSync(outPath);
  const hash = sha256Hex(outBuf).slice(0, 8);
  const sourceHash = sha256Hex(readFileSync(srcPath)).slice(0, 24);
  const alt = String(primaryShot.alt ?? primaryShot.label ?? `${libId} screenshot preview`);

  if (manifest) {
    manifest[0] = {
      ...manifest[0],
      thumbUrl: staticPath,
      thumbWidth: dims.width,
      thumbHeight: dims.height,
      thumbHash: hash,
    };
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  }

  return {
    url: `${staticPath}?v=${hash}`,
    staticPath,
    width: dims.width,
    height: dims.height,
    alt,
    hash,
    sourceUrl: String(primaryShot.sourceUrl ?? primaryShot.url),
    sourceHash,
    bytes: outBuf.length,
    generated: true,
  };
}
