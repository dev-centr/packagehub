#!/usr/bin/env node
// Generate a deterministic 192x192 mineral granite noise patch (with smooth
// cosine edge feathering so overlapping offset segments blend seamlessly)
// and pre-bake all 8 dihedral (D4) flips/rotations directly from the raw RGBA
// buffer into public/textures/granite-*.webp.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "..", "public", "textures");
const SIZE = 192;
const FEATHER = 26;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeGrid(n, rng) {
  const g = new Float32Array(n * n);
  for (let i = 0; i < g.length; i++) g[i] = rng();
  return g;
}

function sampleBilinear(grid, n, u, v) {
  const fx = u * (n - 1);
  const fy = v * (n - 1);
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(n - 1, x0 + 1);
  const y1 = Math.min(n - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const a = grid[y0 * n + x0];
  const b = grid[y0 * n + x1];
  const c = grid[y1 * n + x0];
  const d = grid[y1 * n + x1];
  const top = a + (b - a) * sx;
  const bot = c + (d - c) * sx;
  return top + (bot - top) * sy;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function edgeFeatherAlpha(x, y) {
  const dx = Math.min(x, SIZE - 1 - x);
  const dy = Math.min(y, SIZE - 1 - y);
  const ax = dx >= FEATHER ? 1 : 0.5 - 0.5 * Math.cos((Math.PI * dx) / FEATHER);
  const ay = dy >= FEATHER ? 1 : 0.5 - 0.5 * Math.cos((Math.PI * dy) / FEATHER);
  return ax * ay;
}

function synthesizeGranitePatch() {
  const rng = mulberry32(0x6772616e);
  const coarse = makeGrid(24, rng);
  const med = makeGrid(64, rng);
  const rgba = Buffer.alloc(SIZE * SIZE * 4);

  // Palette: quartz (#f4f5f7), cool slate mid-grey (#7c838e), dark biotite (#181c24)
  for (let y = 0; y < SIZE; y++) {
    const v = y / (SIZE - 1);
    for (let x = 0; x < SIZE; x++) {
      const u = x / (SIZE - 1);
      const nCoarse = sampleBilinear(coarse, 24, u, v);
      const nMed = sampleBilinear(med, 64, u, v);
      const nFine = rng();
      const fleck = rng();

      // Base crystalline grey field.
      const baseMix = nCoarse * 0.42 + nMed * 0.36 + nFine * 0.22;
      let r;
      let g;
      let b;

      if (fleck < 0.085) {
        // Dark biotite mica specks
        const t = fleck / 0.085;
        r = lerp(24, 52, t);
        g = lerp(28, 56, t);
        b = lerp(36, 66, t);
      } else if (fleck > 0.89) {
        // Bright quartz highlights
        const t = (fleck - 0.89) / 0.11;
        r = lerp(218, 244, t);
        g = lerp(221, 245, t);
        b = lerp(226, 247, t);
      } else if (baseMix < 0.5) {
        const t = baseMix / 0.5;
        r = lerp(64, 124, t);
        g = lerp(69, 131, t);
        b = lerp(78, 142, t);
      } else {
        const t = (baseMix - 0.5) / 0.5;
        r = lerp(124, 212, t);
        g = lerp(131, 216, t);
        b = lerp(142, 222, t);
      }

      const alpha = edgeFeatherAlpha(x, y);
      const idx = (y * SIZE + x) * 4;
      rgba[idx] = clampByte(r);
      rgba[idx + 1] = clampByte(g);
      rgba[idx + 2] = clampByte(b);
      rgba[idx + 3] = clampByte(alpha * 255);
    }
  }
  return rgba;
}

function transformPatch(src, flipX, rotSteps) {
  const dst = Buffer.alloc(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let sx = flipX ? SIZE - 1 - x : x;
      let sy = y;
      let dx = sx;
      let dy = sy;
      if (rotSteps === 1) {
        // 90 deg CW
        dx = SIZE - 1 - sy;
        dy = sx;
      } else if (rotSteps === 2) {
        // 180 deg
        dx = SIZE - 1 - sx;
        dy = SIZE - 1 - sy;
      } else if (rotSteps === 3) {
        // 270 deg CW
        dx = sy;
        dy = SIZE - 1 - sx;
      }
      const sIdx = (y * SIZE + x) * 4;
      const dIdx = (dy * SIZE + dx) * 4;
      dst[dIdx] = src[sIdx];
      dst[dIdx + 1] = src[sIdx + 1];
      dst[dIdx + 2] = src[sIdx + 2];
      dst[dIdx + 3] = src[sIdx + 3];
    }
  }
  return dst;
}

const ORIENTATIONS = [
  { name: "granite-r0.webp", flipX: false, rot: 0 },
  { name: "granite-r90.webp", flipX: false, rot: 1 },
  { name: "granite-r180.webp", flipX: false, rot: 2 },
  { name: "granite-r270.webp", flipX: false, rot: 3 },
  { name: "granite-fx.webp", flipX: true, rot: 0 },
  { name: "granite-fx-r90.webp", flipX: true, rot: 1 },
  { name: "granite-fx-r180.webp", flipX: true, rot: 2 },
  { name: "granite-fx-r270.webp", flipX: true, rot: 3 },
];

mkdirSync(outDir, { recursive: true });
const base = synthesizeGranitePatch();
const hash = createHash("sha256");
const files = [];

for (const o of ORIENTATIONS) {
  const buf = o.flipX || o.rot ? transformPatch(base, o.flipX, o.rot) : base;
  const outPath = join(outDir, o.name);
  execFileSync(
    "magick",
    [
      "-size", `${SIZE}x${SIZE}`,
      "-depth", "8",
      "rgba:-",
      "-strip",
      "-quality", "84",
      "-define", "webp:method=6",
      outPath,
    ],
    { input: buf, windowsHide: true },
  );
  const webp = readFileSync(outPath);
  hash.update(o.name);
  hash.update(webp);
  files.push({ name: o.name, bytes: webp.length });
  console.log(`ok  ${o.name.padEnd(22)} ${webp.length} B`);
}

const version = hash.digest("hex").slice(0, 8);
const manifest = { version, size: SIZE, files };
writeFileSync(join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");
console.log(`\nGranite D4 set complete: version=${version} total=${files.reduce((s, f) => s + f.bytes, 0)} B`);
