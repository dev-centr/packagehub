// Serves tests/fixtures/broker/<name>.json at /api/<name> for the smoke test and screenshots.
// Usage: node tests/fake-broker.mjs [port]   (default 17399). Read-only, loopback only.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", "broker");
const port = Number(process.argv[2] || 17399);
const names = new Set(["health", "publishers", "subscribers", "subscriptions", "deliveries", "graph", "installations"]);

createServer(async (req, res) => {
  const name = new URL(req.url, "http://x").pathname.replace(/^\/api\//, "");
  if (req.method !== "GET" || !names.has(name)) {
    res.writeHead(404, { "content-type": "application/json" }).end(JSON.stringify({ error: "not found" }));
    return;
  }
  try {
    res.writeHead(200, { "content-type": "application/json" }).end(await readFile(path.join(dir, name + ".json")));
  } catch {
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ [name]: [] }));
  }
}).listen(port, "127.0.0.1", () => console.log("fake broker on 127.0.0.1:" + port));
