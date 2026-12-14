#!/usr/bin/env node
// A tiny stand-in for the GitHub API, npm and DUB, for "wrangler dev" runs.
// GET /__mock/state shows recorded dispatches; POST /__mock/npm/<name>?version=x and
// POST /__mock/dub/<name>?version=x move registry versions.
import { createServer } from "node:http";

const port = Number(process.env.MOCK_PORT ?? 8788);
const kdl = (s) => s.trim() + "\n";
const state = {
  installations: { 1: { login: "dev-centr", type: "Organization" }, 2: { login: "dlang-supplemental", type: "Organization" } },
  repos: {
    "dev-centr/facto-lib": { installation: 1, private: false, topics: [], files: {} },
    "dev-centr/docs": {
      installation: 1,
      private: false,
      topics: [],
      files: {
        ".github/subscriptions.kdl": kdl(`
subscriptions version=1 {
    subscribe publisher="dev-centr/facto-lib" {
        line "1"
        pin rolling=#true
        poll schedule="17 */6 * * *" source="rolling-tag"
        dispatch internal=#true
    }
    subscribe publisher="npm:left-pad" { dispatch broker=#true; }
    subscribe publisher="dub:tgc" { dispatch; }
}`),
      },
    },
    "dev-centr/site": { installation: 1, private: false, topics: ["subscribes-facto-lib"], files: {}, flaky: 1 },
    "dlang-supplemental/docs": {
      installation: 2,
      private: false,
      topics: [],
      files: {
        ".github/subscriptions.kdl": kdl(`
subscriptions version=1 {
    subscribe publisher="dev-centr/facto-lib" {
        events "extension-updated"
        dispatch internal=#true
    }
}`),
      },
    },
  },
  npm: { "left-pad": "1.3.0" },
  dub: { tgc: "0.2.0" },
  dispatches: [],
};

const send = (res, status, body, type = "application/json") => {
  res.writeHead(status, { "content-type": type });
  res.end(body === undefined ? "" : typeof body === "string" ? body : JSON.stringify(body));
};
const repoJson = (name, r) => ({ full_name: name, private: r.private, default_branch: "main", topics: r.topics });
const tokenInstallation = (req) => {
  const m = /^token ghs_mock_(\d+)$/.exec(req.headers.authorization ?? "");
  return m ? Number(m[1]) : null;
};

createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  let body = "";
  for await (const chunk of req) body += chunk;
  const p = url.pathname;
  let m;
  if (p === "/" && req.method === "GET") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    return res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Mock GitHub for the release broker</title>
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:44rem;margin:2rem auto;padding:0 1rem}code{font-size:13px}</style></head><body>
<h1>Mock GitHub (local development only)</h1>
<p>This server stands in for api.github.com and the npm and DUB registries so the broker on
<a href="http://127.0.0.1:8787/">127.0.0.1:8787</a> can run without a real GitHub App. It is not meant to be browsed:
its API routes expect the broker's App JWT or installation token, so opening them directly returns "Bad credentials", the same answer real GitHub gives.</p>
<ul>
<li><a href="/__mock/state"><code>/__mock/state</code></a> shows the fake registry versions and every repository_dispatch the broker sent.</li>
<li><code>node scripts/simulate.mjs</code> sends signed webhooks to the broker and bumps fake npm/DUB versions.</li>
<li>The broker's status pages: <a href="http://127.0.0.1:8787/">separate tables</a> and <a href="http://127.0.0.1:8787/v2">combined view</a>.</li>
</ul>
<p>Stop it with Ctrl+C in its terminal; nothing else depends on it.</p></body></html>`);
  }
  if (p === "/__mock/state") return send(res, 200, { npm: state.npm, dub: state.dub, dispatches: state.dispatches });
  if ((m = /^\/__mock\/(npm|dub)\/(.+)$/.exec(p)) && req.method === "POST") {
    state[m[1]][decodeURIComponent(m[2])] = url.searchParams.get("version");
    console.log(`[mock] ${m[1]} ${decodeURIComponent(m[2])} -> ${url.searchParams.get("version")}`);
    return send(res, 200, { ok: true });
  }
  if ((m = /^\/npm\/(.+)\/latest$/.exec(p))) {
    const name = decodeURIComponent(m[1]);
    return state.npm[name] ? send(res, 200, { name, version: state.npm[name] }) : send(res, 404, { error: "Not found" });
  }
  if ((m = /^\/dub\/api\/packages\/([^/]+)\/latest$/.exec(p))) {
    const v = state.dub[decodeURIComponent(m[1])];
    return v ? send(res, 200, JSON.stringify(v)) : send(res, 404, { statusMessage: "Package not found" });
  }
  if ((m = /^\/app\/installations\/(\d+)\/access_tokens$/.exec(p)) && req.method === "POST") {
    const jwt = (req.headers.authorization ?? "").replace(/^Bearer /, "");
    if (jwt.split(".").length !== 3) return send(res, 401, { message: "A JSON web token could not be decoded" });
    if (!state.installations[m[1]]) return send(res, 404, { message: "Not Found" });
    console.log(`[mock] installation token minted for ${m[1]} (App JWT accepted)`);
    return send(res, 201, { token: `ghs_mock_${m[1]}`, expires_at: new Date(Date.now() + 3600_000).toISOString() });
  }
  const inst = tokenInstallation(req);
  if (inst === null) return send(res, 401, { message: "Bad credentials" });
  if (p === "/installation/repositories") {
    const page = Number(url.searchParams.get("page") ?? 1);
    const repos = page > 1 ? [] : Object.entries(state.repos).filter(([, r]) => r.installation === inst).map(([n, r]) => repoJson(n, r));
    return send(res, 200, { total_count: repos.length, repositories: repos });
  }
  if (!(m = /^\/repos\/([^/]+\/[^/]+)(\/.*)?$/.exec(p))) return send(res, 404, { message: "Not Found" });
  const name = m[1].toLowerCase();
  const repo = state.repos[name];
  if (!repo) return send(res, 404, { message: "Not Found" });
  const rest = m[2] ?? "";
  if (rest === "") return send(res, 200, repoJson(name, repo));
  if (rest.startsWith("/contents/")) {
    const f = repo.files[decodeURIComponent(rest.slice(10))];
    return f === undefined ? send(res, 404, { message: "Not Found" }) : send(res, 200, f, "text/plain");
  }
  if (rest === "/dispatches" && req.method === "POST") {
    if (repo.installation !== inst) return send(res, 404, { message: "Not Found" });
    if (repo.flaky > 0) {
      repo.flaky--;
      console.log(`[mock] dispatch to ${name}: simulated 502`);
      return send(res, 502, { message: "Server Error (simulated)" });
    }
    const d = JSON.parse(body);
    state.dispatches.push({ repo: name, ...d, at: new Date().toISOString() });
    console.log(`[mock] dispatch to ${name}: ${d.event_type} ${JSON.stringify(d.client_payload)}`);
    return send(res, 204);
  }
  return send(res, 404, { message: "Not Found" });
}).listen(port, "127.0.0.1", () => console.log(`[mock] GitHub/npm/DUB mock on http://127.0.0.1:${port}`));
