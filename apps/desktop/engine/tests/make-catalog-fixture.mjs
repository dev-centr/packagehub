// Rebuilds tests/fixtures/catalog/snapshot.json: a few libraries from the live catalog API's /snapshot, in the real shape.
// Usage: node tests/make-catalog-fixture.mjs   (reads https://packagehub.dev/api/catalog/v1/snapshot)
import { writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const res = await fetch("https://packagehub.dev/api/catalog/v1/snapshot");
if (!res.ok) throw new Error("snapshot answered " + res.status);
const snap = await res.json();
// dew and dui (the D GUI libraries), plus the first two Web libraries.
const web = snap.libraries.filter((l) => l.ecosystem === "web").slice(0, 2).map((l) => l.id);
const keep = new Set(["dew", "dui", ...web]);
const libraries = snap.libraries.filter((l) => keep.has(l.id));
const ecosystems = snap.ecosystems.filter((e) => libraries.some((l) => l.ecosystem === e.id));
const collections = snap.collections.filter((c) => libraries.some((l) => l.collections.includes(c.id)));
const out = { revision: snap.revision, ecosystems, collections, libraries };
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", "catalog");
await mkdir(dir, { recursive: true });
await writeFile(path.join(dir, "snapshot.json"), JSON.stringify(out, null, 2) + "\n");
console.log("wrote " + libraries.map((l) => l.id).join(", "));

