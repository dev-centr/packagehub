/** Publisher keys: "owner/repo" (GitHub, lowercased), "npm:<name>", "dub:<name>". New registries add a prefix here and an adapter in poller.ts. */
export const REGISTRY_SOURCES = ["npm", "dub"] as const;
export type RegistrySource = (typeof REGISTRY_SOURCES)[number];
export type PublisherSource = "github" | RegistrySource;

export interface PublisherRef {
  key: string;
  source: PublisherSource;
  /** Display name with original case, e.g. "dev-centr/Vibrato" or "@scope/pkg". */
  name: string;
}

const GITHUB_RE = /^([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100})$/;
const NPM_RE = /^(@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/i;
const DUB_RE = /^[a-z0-9][a-z0-9_-]*(:[a-z0-9_-]+)?$/i;

export function normalizePublisher(raw: string): PublisherRef | { error: string } {
  const s = raw.trim();
  const m = /^([a-z][a-z0-9-]*):(.+)$/i.exec(s);
  if (m) {
    const source = m[1].toLowerCase();
    const name = m[2].trim();
    if (source === "github") return normalizeGithub(name);
    if (source === "npm") {
      if (!NPM_RE.test(name)) return { error: `npm package name "${name}" is not valid` };
      return { key: `npm:${name.toLowerCase()}`, source: "npm", name };
    }
    if (source === "dub") {
      if (!DUB_RE.test(name)) return { error: `DUB package name "${name}" is not valid` };
      return { key: `dub:${name.toLowerCase()}`, source: "dub", name };
    }
    return { error: `registry "${source}" is not supported yet (supported: github, ${REGISTRY_SOURCES.join(", ")})` };
  }
  return normalizeGithub(s);
}

function normalizeGithub(s: string): PublisherRef | { error: string } {
  const m = GITHUB_RE.exec(s);
  if (!m) return { error: `publisher "${s}" is not owner/repo or registry:name` };
  return { key: `${m[1]}/${m[2]}`.toLowerCase(), source: "github", name: `${m[1]}/${m[2]}` };
}
