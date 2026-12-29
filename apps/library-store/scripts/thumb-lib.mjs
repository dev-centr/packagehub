// Shared helper for generating resting-lanczos multi-tier, top-edge-prioritized,
// linear-light Lanczos3 WebP card preview thumbnails during screenshot capture,
// seeding, and batch runs.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";

export const THUMB_TIERS = [264, 320, 400, 520, 640, 960];
export const THUMB_FALLBACK_WIDTH = 640;
export const THUMB_MAX_HEIGHT = 440;
export const THUMB_QUALITY = 88;
export const THUMB_PIPELINE_VERSION = 2;

function sha256Hex(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function identifyDims(inputSpec) {
  const out = execFileSync("magick", ["identify", "-format", "%w %h", inputSpec], {
    encoding: "utf8",
    windowsHide: true,
  }).trim();
  const [w, h] = out.split(/\s+/).map(Number);
  return { width: w || 0, height: h || 0 };
}

function tierFilename(width, fallbackW, prefix = "card-thumb") {
  return width === fallbackW ? `${prefix}.webp` : `${prefix}-${width}.webp`;
}

/**
 * Ensure `public/screenshots/<libId>/<prefix>*.webp` resting-lanczos tiers exist
 * and are up to date with `primaryShot`. Always resamples directly from the master
 * screenshot in linear RGB with 3-lobe Lanczos and Sharp YUV WebP encoding.
 * Updates `manifest.json` (`manifest[manifestIndex]`) when present.
 * Returns null if no local source file exists.
 */
export function ensureCardThumb(libId, primaryShot, { appDir, force = false, prefix = "card-thumb", manifestIndex = 0 }) {
  if (!primaryShot?.url || !String(primaryShot.url).startsWith("/")) return null;
  const publicDir = join(appDir, "public");
  const shotsDir = join(publicDir, "screenshots", libId);
  const srcPath = join(publicDir, String(primaryShot.url).replace(/^\/+/, ""));
  if (!existsSync(srcPath)) return null;

  const srcStat = statSync(srcPath);
  const manifestPath = join(shotsDir, "manifest.json");
  const ext = extname(srcPath).toLowerCase();
  const inputSpec = ext === ".gif" ? `${srcPath}[0]` : srcPath;

  let manifest = null;
  if (existsSync(manifestPath)) {
    try {
      const parsed = JSON.parse(readFileSync(manifestPath, "utf8"));
      if (Array.isArray(parsed) && parsed.length > 0) manifest = parsed;
    } catch {}
  }

  const fallbackStaticPath = `/screenshots/${libId}/${prefix}.webp`;
  const existing = manifest?.[manifestIndex];
  if (
    !force &&
    existing?.thumbPipelineVersion === THUMB_PIPELINE_VERSION &&
    existing?.thumbUrl === fallbackStaticPath &&
    Array.isArray(existing?.thumbVariants) &&
    existing.thumbVariants.length > 0 &&
    existing?.thumbWidth &&
    existing?.thumbHeight &&
    existing?.thumbHash
  ) {
    const allFresh = existing.thumbVariants.every((v) => {
      if (!v?.staticPath) return false;
      const p = join(publicDir, String(v.staticPath).replace(/^\/+/, ""));
      return existsSync(p) && statSync(p).mtimeMs >= srcStat.mtimeMs;
    });
    if (allFresh) {
      const totalBytes = existing.thumbVariants.reduce((sum, v) => {
        const p = join(publicDir, String(v.staticPath).replace(/^\/+/, ""));
        return sum + statSync(p).size;
      }, 0);
      const srcHash = sha256Hex(readFileSync(srcPath)).slice(0, 24);
      const variants = [...existing.thumbVariants]
        .map((v) => ({
          url: `${v.staticPath}?v=${v.hash}`,
          staticPath: String(v.staticPath),
          width: Number(v.width),
          height: Number(v.height),
          hash: String(v.hash),
        }))
        .sort((a, b) => a.width - b.width);
      return {
        url: `${existing.thumbUrl}?v=${existing.thumbHash}`,
        staticPath: String(existing.thumbUrl),
        width: Number(existing.thumbWidth),
        height: Number(existing.thumbHeight),
        alt: String(existing.alt ?? existing.label ?? `${libId} screenshot preview`),
        hash: String(existing.thumbHash),
        sourceUrl: String(existing.sourceUrl ?? existing.url),
        sourceHash: srcHash,
        bytes: totalBytes,
        generated: false,
        variants,
      };
    }
  }

  const srcDims = identifyDims(inputSpec);
  if (!srcDims.width || !srcDims.height) return null;

  const fallbackW = Math.min(THUMB_FALLBACK_WIDTH, srcDims.width);
  const targetWidths = [
    ...new Set([
      ...THUMB_TIERS.filter((w) => w <= srcDims.width),
      fallbackW,
    ]),
  ].sort((a, b) => a - b);

  const variants = [];
  let totalBytes = 0;

  for (const w of targetWidths) {
    const file = tierFilename(w, fallbackW, prefix);
    const outPath = join(shotsDir, file);
    const staticPath = `/screenshots/${libId}/${file}`;
    const maxH = Math.max(1, Math.round((w * THUMB_MAX_HEIGHT) / THUMB_FALLBACK_WIDTH));

    execFileSync(
      "magick",
      [
        inputSpec,
        "-colorspace", "sRGB",
        "-colorspace", "RGB",
        "-filter", "Lanczos",
        "-define", "filter:lobes=3",
        "-resize", `${w}x>`,
        "-colorspace", "sRGB",
        "-gravity", "North",
        "-crop", `${w}x${maxH}+0+0`,
        "+repage",
        "-strip",
        "-quality", String(THUMB_QUALITY),
        "-define", "webp:method=6",
        "-define", "webp:use-sharp-yuv=true",
        outPath,
      ],
      { windowsHide: true },
    );

    const dims = identifyDims(outPath);
    const outBuf = readFileSync(outPath);
    const hash = sha256Hex(outBuf).slice(0, 8);
    totalBytes += outBuf.length;

    variants.push({
      url: `${staticPath}?v=${hash}`,
      staticPath,
      width: dims.width,
      height: dims.height,
      hash,
    });
  }

  variants.sort((a, b) => a.width - b.width);
  const fallbackEntry = variants.find((v) => v.staticPath === fallbackStaticPath) ?? variants[variants.length - 1];
  const sourceHash = sha256Hex(readFileSync(srcPath)).slice(0, 24);
  const alt = String(primaryShot.alt ?? primaryShot.label ?? `${libId} screenshot preview`);

  if (manifest && manifestIndex >= 0 && manifestIndex < manifest.length) {
    manifest[manifestIndex] = {
      ...manifest[manifestIndex],
      thumbPipelineVersion: THUMB_PIPELINE_VERSION,
      thumbUrl: fallbackEntry.staticPath,
      thumbWidth: fallbackEntry.width,
      thumbHeight: fallbackEntry.height,
      thumbHash: fallbackEntry.hash,
      thumbVariants: variants.map(({ staticPath, width, height, hash }) => ({
        staticPath,
        width,
        height,
        hash,
      })),
    };
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  }

  return {
    url: fallbackEntry.url,
    staticPath: fallbackEntry.staticPath,
    width: fallbackEntry.width,
    height: fallbackEntry.height,
    alt,
    hash: fallbackEntry.hash,
    sourceUrl: String(primaryShot.sourceUrl ?? primaryShot.url),
    sourceHash,
    bytes: totalBytes,
    generated: true,
    variants,
  };
}
