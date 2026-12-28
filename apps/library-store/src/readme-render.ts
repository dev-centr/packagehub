/**
 * GitHub-grade README renderer, multi-forge URL resolver, and safe HTML sanitizer.
 *
 * Uses `unified` + `remark-parse` + `remark-gfm` + `remark-rehype` + `rehype-raw`
 * + `rehype-sanitize` + `rehype-stringify` (modeled on GitHub's html-pipeline).
 */
import type { Element, ElementContent, Root, Text } from "hast";
import { toString as hastToString } from "hast-util-to-string";
import rehypeParse from "rehype-parse";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema, type Options as SanitizeSchema } from "rehype-sanitize";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { esc } from "./html";
import type { ReadmeFormat } from "./readme-i18n";

export type ForgeKind = "github" | "gitlab" | "codeberg" | "bitbucket" | "generic";

export interface ReadmeHeading {
  level: number;
  id: string;
  text: string;
}

export interface RenderedReadme {
  html: string;
  headings: ReadmeHeading[];
  forge: ForgeKind;
  imageUrls: string[];
}

export interface RenderReadmeOptions {
  repoUrl?: string;
  sourceUrl?: string;
  readmePath?: string;
  defaultBranch?: string;
  stripLangBar?: boolean;
  /** Optional mapper rewriting resolved external image URLs to a local proxy URL (e.g. `/media/img/<hash>`). */
  proxyImageUrl?: (resolvedUrl: string) => string | null;
}

const ALERT_META: Record<string, { title: string; svgPath: string }> = {
  note: {
    title: "Note",
    svgPath:
      "M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8Zm8-6.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM6.5 7.75A.75.75 0 0 1 7.25 7h1a.75.75 0 0 1 .75.75v2.75h.25a.75.75 0 0 1 0 1.5h-2a.75.75 0 0 1 0-1.5h.25v-2h-.25a.75.75 0 0 1-.75-.75ZM8 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z",
  },
  tip: {
    title: "Tip",
    svgPath:
      "M8 1.5c-2.363 0-4 1.69-4 3.75 0 .984.424 1.625.984 2.304l.214.253c.223.264.47.556.673.848.284.411.537.896.621 1.49a.75.75 0 0 1-1.484.211c-.04-.282-.163-.547-.37-.847a8.456 8.456 0 0 0-.542-.68c-.084-.1-.173-.205-.268-.32C3.201 7.75 2.5 6.766 2.5 5.25 2.5 2.31 4.863 0 8 0s5.5 2.31 5.5 5.25c0 1.516-.701 2.5-1.328 3.259-.095.115-.184.22-.268.319-.207.245-.383.453-.541.681-.208.3-.33.565-.37.847a.751.751 0 0 1-1.485-.212c.084-.593.337-1.078.621-1.489.203-.292.45-.584.673-.848.075-.088.147-.173.213-.253.561-.679.985-1.32.985-2.304 0-2.06-1.637-3.75-4-3.75ZM5.75 12h4.5a.75.75 0 0 1 0 1.5h-4.5a.75.75 0 0 1 0-1.5ZM6 15.25a.75.75 0 0 1 .75-.75h2.5a.75.75 0 0 1 0 1.5h-2.5a.75.75 0 0 1-.75-.75Z",
  },
  important: {
    title: "Important",
    svgPath:
      "M0 1.75C0 .784.784 0 1.75 0h12.5C15.216 0 16 .784 16 1.75v9.5A1.75 1.75 0 0 1 14.25 13H8.06l-2.573 2.573A1.458 1.458 0 0 1 3 14.543V13H1.75A1.75 1.75 0 0 1 0 11.25Zm1.75-.25a.25.25 0 0 0-.25.25v9.5c0 .138.112.25.25.25h2a.75.75 0 0 1 .75.75v2.19l2.72-2.72a.749.749 0 0 1 .53-.22h6.5a.25.25 0 0 0 .25-.25v-9.5a.25.25 0 0 0-.25-.25Zm7 2.25v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 9a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z",
  },
  warning: {
    title: "Warning",
    svgPath:
      "M6.457 1.047c.659-1.234 2.427-1.234 3.086 0l6.082 11.378A1.75 1.75 0 0 1 14.082 15H1.918a1.75 1.75 0 0 1-1.543-2.575Zm1.763.707a.25.25 0 0 0-.44 0L1.698 13.132a.25.25 0 0 0 .22.368h12.164a.25.25 0 0 0 .22-.368Zm.53 3.996v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 11a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z",
  },
  caution: {
    title: "Caution",
    svgPath:
      "M4.47.22A.749.749 0 0 1 5 0h6c.199 0 .389.079.53.22l4.25 4.25c.141.14.22.331.22.53v6a.749.749 0 0 1-.22.53l-4.25 4.25A.749.749 0 0 1 11 16H5a.749.749 0 0 1-.53-.22L.22 11.53A.749.749 0 0 1 0 11V5c0-.199.079-.389.22-.53Zm.84 1.28L1.5 5.31v5.38l3.81 3.81h5.38l3.81-3.81V5.31L10.69 1.5ZM8 4a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 8 4Zm0 8a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z",
  },
};

export function forgeDisplayName(forge: ForgeKind): string {
  switch (forge) {
    case "github":
      return "GitHub";
    case "gitlab":
      return "GitLab";
    case "codeberg":
      return "Codeberg";
    case "bitbucket":
      return "Bitbucket";
    default:
      return "README";
  }
}

export function detectForge(repoUrl?: string, sourceUrl?: string): ForgeKind {
  const candidates = [sourceUrl, repoUrl].filter((s): s is string => Boolean(s && s.trim()));
  for (const raw of candidates) {
    let parsed: URL;
    try {
      parsed = new URL(raw.trim());
    } catch {
      continue;
    }
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname;
    if (host === "github.com" || host === "www.github.com" || host === "raw.githubusercontent.com") return "github";
    if (
      host === "gitlab.com" ||
      host === "invent.kde.org" ||
      /^gitlab\./i.test(host) ||
      path.includes("/-/blob/") ||
      path.includes("/-/raw/")
    ) {
      return "gitlab";
    }
    if (
      host === "codeberg.org" ||
      host === "git.samerion.com" ||
      path.includes("/src/branch/") ||
      path.includes("/raw/branch/")
    ) {
      return "codeberg";
    }
    if (host === "bitbucket.org" || host === "www.bitbucket.org") return "bitbucket";
  }
  return "generic";
}

function parseRepoBase(repoUrl: string, forge: ForgeKind): { origin: string; repoPath: string } | null {
  let parsed: URL;
  try {
    parsed = new URL(repoUrl.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  const cleanPath = parsed.pathname
    .replace(/\.git$/i, "")
    .replace(/\/+$/, "")
    .replace(/^\/+/, "");
  if (!cleanPath) return null;

  if (forge === "github") {
    const parts = cleanPath.split("/");
    if (parts.length < 2) return null;
    return { origin: "https://github.com", repoPath: `${parts[0]}/${parts[1]}` };
  }
  if (forge === "gitlab") {
    const idx = cleanPath.indexOf("/-/");
    const repoPath = idx >= 0 ? cleanPath.slice(0, idx) : cleanPath;
    if (!repoPath.includes("/")) return null;
    return { origin: parsed.origin, repoPath };
  }
  if (forge === "codeberg") {
    const idx = cleanPath.search(/\/(src|raw)\/branch\//);
    const repoPath = idx >= 0 ? cleanPath.slice(0, idx) : cleanPath;
    const parts = repoPath.split("/");
    if (parts.length < 2) return null;
    return { origin: parsed.origin, repoPath: `${parts[0]}/${parts[1]}` };
  }
  if (forge === "bitbucket") {
    const parts = cleanPath.split("/");
    if (parts.length < 2) return null;
    return { origin: "https://bitbucket.org", repoPath: `${parts[0]}/${parts[1]}` };
  }
  return null;
}

/**
 * Rewrite forge HTML blob URLs (used inside `<img>` / `<source>`) into direct raw asset URLs.
 */
export function rewriteForgeBlobToRaw(rawUrl: string): string {
  const u = rawUrl.trim();
  if (!u || !/^https?:\/\//i.test(u)) return u;
  let parsed: URL;
  try {
    parsed = new URL(u);
  } catch {
    return u;
  }
  const host = parsed.hostname.toLowerCase();

  // GitHub: https://github.com/{owner}/{repo}/blob/{ref}/{path}[?raw=true]
  if (host === "github.com" || host === "www.github.com") {
    const m = /^\/([^/]+)\/([^/]+)\/blob\/(.+)$/.exec(parsed.pathname);
    if (m) {
      const out = new URL(`https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}`);
      if (parsed.hash) out.hash = parsed.hash;
      return out.toString();
    }
    const rawM = /^\/([^/]+)\/([^/]+)\/raw\/(.+)$/.exec(parsed.pathname);
    if (rawM) {
      const out = new URL(`https://raw.githubusercontent.com/${rawM[1]}/${rawM[2]}/${rawM[3]}`);
      if (parsed.hash) out.hash = parsed.hash;
      return out.toString();
    }
  }

  // GitLab: https://{host}/{group...}/{repo}/-/blob/{ref}/{path} -> /-/raw/...
  if (parsed.pathname.includes("/-/blob/")) {
    parsed.pathname = parsed.pathname.replace("/-/blob/", "/-/raw/");
    return parsed.toString();
  }

  // Codeberg / Forgejo / Gitea: /src/branch/... -> /raw/branch/...
  if (parsed.pathname.includes("/src/branch/")) {
    parsed.pathname = parsed.pathname.replace("/src/branch/", "/raw/branch/");
    return parsed.toString();
  }

  // Bitbucket: /{owner}/{repo}/src/{ref}/{path} -> /raw/...
  if (host === "bitbucket.org" || host === "www.bitbucket.org") {
    const m = /^\/([^/]+)\/([^/]+)\/src\/(.+)$/.exec(parsed.pathname);
    if (m) {
      parsed.pathname = `/${m[1]}/${m[2]}/raw/${m[3]}`;
      return parsed.toString();
    }
  }

  return u;
}

/**
 * Resolve a link or image URL inside a README safely across all supported forges.
 * Rejects `javascript:`, `vbscript:`, `data:`, `file:`, and protocol-relative `//` URLs.
 */
export function resolveRepoAssetUrl(
  rawUrl: string,
  readmePath: string,
  repoUrl: string,
  defaultBranch: string,
  mode: "raw" | "blob",
): string | null {
  const u = rawUrl.trim();
  if (!u) return null;
  if (mode === "blob" && u.startsWith("#")) return u;
  if (/^https?:\/\//i.test(u)) {
    try {
      const parsed = new URL(u);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
      return mode === "raw" ? rewriteForgeBlobToRaw(parsed.toString()) : parsed.toString();
    } catch {
      return null;
    }
  }
  // Reject any explicit URI scheme (javascript:, data:, vbscript:, mailto:, file:, etc.) and protocol-relative URLs.
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(u) || u.startsWith("//")) return null;

  const forge = detectForge(repoUrl);
  const baseInfo = parseRepoBase(repoUrl, forge);
  if (!baseInfo) return null;

  const branch = encodeURIComponent(defaultBranch || "main");
  const cleanReadme = readmePath.replace(/\\/g, "/").replace(/^\/+/, "");
  const slash = cleanReadme.lastIndexOf("/");
  const baseDir = slash >= 0 ? cleanReadme.slice(0, slash + 1) : "";

  let origin: string;
  let prefix: string;
  if (forge === "github") {
    origin = mode === "raw" ? "https://raw.githubusercontent.com" : "https://github.com";
    prefix = mode === "raw" ? `/${baseInfo.repoPath}/${branch}/` : `/${baseInfo.repoPath}/blob/${branch}/`;
  } else if (forge === "gitlab") {
    origin = baseInfo.origin;
    prefix = `/${baseInfo.repoPath}/-/${mode}/${branch}/`;
  } else if (forge === "codeberg") {
    origin = baseInfo.origin;
    prefix = `/${baseInfo.repoPath}/${mode === "raw" ? "raw" : "src"}/branch/${branch}/`;
  } else if (forge === "bitbucket") {
    origin = "https://bitbucket.org";
    prefix = `/${baseInfo.repoPath}/${mode === "raw" ? "raw" : "src"}/${branch}/`;
  } else {
    return null;
  }

  const base = u.startsWith("/") ? `${origin}${prefix}` : `${origin}${prefix}${baseDir}`;
  try {
    const resolved = new URL(u.replace(/^\/+/, ""), base);
    if (resolved.origin !== origin) return null;
    return resolved.toString();
  } catch {
    return null;
  }
}

/**
 * Strip bounded manual forge language-switcher comment blocks:
 *   <!-- readme-i18n:start ... --> ... <!-- readme-i18n:end -->
 *   <!-- languages:start ... --> ... <!-- languages:end -->
 */
export function stripManualLangBar(content: string): string {
  let out = content;
  out = out.replace(/<!--\s*readme-i18n:start\b[^>]*-->[\s\S]*?<!--\s*readme-i18n:end\s*-->[ \t]*(?:\r?\n)*/gi, "");
  out = out.replace(/<!--\s*languages:start\b[^>]*-->[\s\S]*?<!--\s*languages:end\s*-->[ \t]*(?:\r?\n)*/gi, "");
  return out;
}

const SANITIZE_SCHEMA: SanitizeSchema = {
  ...defaultSchema,
  tagNames: [
    ...(defaultSchema.tagNames ?? []),
    "picture",
    "source",
    "details",
    "summary",
    "kbd",
    "sub",
    "sup",
    "del",
    "s",
    "ins",
    "mark",
    "abbr",
    "samp",
    "var",
    "figure",
    "figcaption",
    "dl",
    "dt",
    "dd",
    "section",
    "article",
    "header",
    "footer",
    "main",
    "nav",
    "table",
    "thead",
    "tbody",
    "tfoot",
    "tr",
    "th",
    "td",
    "caption",
    "colgroup",
    "col",
    "input",
  ],
  attributes: {
    ...defaultSchema.attributes,
    "*": [...(defaultSchema.attributes?.["*"] ?? []), "dir", "lang", "title"],
    a: [...(defaultSchema.attributes?.a ?? []), "href", "title", "name", "id", "rel", "target", "ariaLabel"],
    img: ["src", "alt", "title", "width", "height", "align", "loading", "decoding", "ariaLabel", "className"],
    picture: ["className"],
    source: ["media", "srcSet", "type"],
    details: ["open"],
    summary: [],
    p: ["align", "dir", "lang"],
    div: ["align", "dir", "lang", "className"],
    span: ["dir", "lang", "className"],
    h1: ["align", "id"],
    h2: ["align", "id"],
    h3: ["align", "id"],
    h4: ["align", "id"],
    h5: ["align", "id"],
    h6: ["align", "id"],
    table: ["align", "className"],
    thead: ["align"],
    tbody: ["align"],
    tfoot: ["align"],
    tr: ["align"],
    th: ["align", "colSpan", "rowSpan", "scope", "width"],
    td: ["align", "colSpan", "rowSpan", "width"],
    code: ["className"],
    pre: ["className"],
    ul: ["className"],
    ol: ["className", "start", "type"],
    li: ["className"],
    input: [["type", "checkbox"], "checked", "disabled"],
  },
  protocols: {
    ...defaultSchema.protocols,
    href: ["http", "https", "mailto"],
    src: ["http", "https"],
    srcSet: ["http", "https"],
  },
  strip: ["script", "style", "iframe", "object", "embed", "form", "textarea", "select", "button", "link", "meta"],
};

function classList(node: Element): string[] {
  const c: unknown = node.properties?.className;
  if (Array.isArray(c)) return c.map(String);
  if (typeof c === "string") return c.split(/\s+/).filter(Boolean);
  return [];
}

function addClass(node: Element, cls: string): void {
  const list = classList(node);
  if (!list.includes(cls)) list.push(cls);
  node.properties = node.properties ?? {};
  node.properties.className = list;
}

function slugifyHeading(text: string): string {
  const base = text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s_-]+/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return base || "section";
}

function parseSrcsetEntries(raw: string): { url: string; descriptor: string }[] {
  const entries: { url: string; descriptor: string }[] = [];
  // Split on commas followed by whitespace or end (avoids breaking URLs with commas like Cloudinary/img transforms).
  const parts = raw.split(/,(?=\s|$)/);
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const spaceIdx = trimmed.search(/\s/);
    if (spaceIdx < 0) entries.push({ url: trimmed, descriptor: "" });
    else entries.push({ url: trimmed.slice(0, spaceIdx), descriptor: trimmed.slice(spaceIdx + 1).trim() });
  }
  return entries;
}

function isExternalHttp(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

function stripGhModeHash(rawUrl: string): { cleanUrl: string; mode: "dark" | "light" | null } {
  const m = /#gh-(dark|light)-mode-only$/i.exec(rawUrl);
  if (!m) return { cleanUrl: rawUrl, mode: null };
  return { cleanUrl: rawUrl.slice(0, m.index), mode: m[1].toLowerCase() as "dark" | "light" };
}

function buildPostSanitizePlugin(
  opts: RenderReadmeOptions,
  headings: ReadmeHeading[],
  imageUrlSet: Set<string>,
  collectHeadings: boolean,
) {
  const repoUrl = opts.repoUrl ?? "";
  const readmePath = opts.readmePath ?? "README.md";
  const branch = opts.defaultBranch ?? "main";
  const usedIds = new Map<string, number>();

  const uniqueSlug = (text: string): string => {
    const base = `readme-${slugifyHeading(text)}`;
    const count = usedIds.get(base) ?? 0;
    usedIds.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  };

  return () => (tree: Root) => {
    // 1. Rewrite safe class allowlist & transform GitHub Alerts in blockquotes.
    visit(tree, "element", (node: Element, index, parent) => {
      // Transform GitHub Alerts: > [!NOTE], [!TIP], [!IMPORTANT], [!WARNING], [!CAUTION]
      if (node.tagName === "blockquote" && parent && typeof index === "number") {
        const firstEl = node.children.find((c): c is Element => c.type === "element");
        if (firstEl && firstEl.tagName === "p" && firstEl.children.length > 0) {
          const firstChild = firstEl.children[0];
          if (firstChild.type === "text") {
            const m = /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:[ \t]*\r?\n|[ \t]*$)/i.exec(firstChild.value);
            if (m) {
              const kind = m[1].toLowerCase();
              const meta = ALERT_META[kind];
              const remainder = firstChild.value.slice(m[0].length);
              if (remainder) {
                firstChild.value = remainder;
              } else {
                firstEl.children.shift();
                if (firstEl.children[0]?.type === "element" && firstEl.children[0].tagName === "br") {
                  firstEl.children.shift();
                }
              }
              const titleEl: Element = {
                type: "element",
                tagName: "p",
                properties: { className: ["markdown-alert-title"] },
                children: [
                  {
                    type: "element",
                    tagName: "svg",
                    properties: {
                      className: ["octicon", `octicon-${kind}`],
                      viewBox: "0 0 16 16",
                      width: "16",
                      height: "16",
                      ariaHidden: "true",
                    },
                    children: [
                      {
                        type: "element",
                        tagName: "path",
                        properties: { d: meta.svgPath },
                        children: [],
                      },
                    ],
                  },
                  { type: "text", value: ` ${meta.title}` },
                ],
              };
              const remainingChildren: ElementContent[] = node.children.filter((c) => {
                if (c === firstEl && firstEl.children.length === 0) return false;
                return true;
              });
              node.tagName = "div";
              node.properties = { className: ["markdown-alert", `markdown-alert-${kind}`] };
              node.children = [titleEl, ...remainingChildren];
            }
          }
        }
      }

      // 2. Links
      if (node.tagName === "a") {
        const href = node.properties?.href;
        if (typeof href === "string") {
          const resolved = resolveRepoAssetUrl(href, readmePath, repoUrl, branch, "blob");
          if (resolved) {
            node.properties.href = resolved;
            if (isExternalHttp(resolved)) {
              node.properties.rel = ["noopener", "noreferrer"];
            }
          } else {
            delete node.properties.href;
          }
        }
      }

      // 3. Images
      if (node.tagName === "img") {
        const rawSrc = typeof node.properties?.src === "string" ? node.properties.src : "";
        const { cleanUrl, mode } = stripGhModeHash(rawSrc);
        const resolved = resolveRepoAssetUrl(cleanUrl, readmePath, repoUrl, branch, "raw");
        if (resolved) {
          imageUrlSet.add(resolved);
          const proxied = opts.proxyImageUrl?.(resolved);
          node.properties = node.properties ?? {};
          node.properties.src = proxied || resolved;
          node.properties.loading = "lazy";
          node.properties.decoding = "async";
          if (mode === "dark") addClass(node, "gh-dark-only");
          if (mode === "light") addClass(node, "gh-light-only");
        } else {
          delete node.properties?.src;
        }
      }

      // 4. <picture><source>
      if (node.tagName === "source") {
        const media = typeof node.properties?.media === "string" ? node.properties.media : "";
        if (/prefers-color-scheme\s*:\s*dark/i.test(media)) {
          node.properties = node.properties ?? {};
          node.properties["data-theme-media"] = "dark";
        } else if (/prefers-color-scheme\s*:\s*light/i.test(media)) {
          node.properties = node.properties ?? {};
          node.properties["data-theme-media"] = "light";
        }
        const rawSrcset = node.properties?.srcSet ?? node.properties?.srcset;
        const srcsetStr = Array.isArray(rawSrcset) ? rawSrcset.join(", ") : typeof rawSrcset === "string" ? rawSrcset : "";
        if (srcsetStr) {
          const rewritten: string[] = [];
          for (const entry of parseSrcsetEntries(srcsetStr)) {
            const { cleanUrl } = stripGhModeHash(entry.url);
            const resolved = resolveRepoAssetUrl(cleanUrl, readmePath, repoUrl, branch, "raw");
            if (!resolved) continue;
            imageUrlSet.add(resolved);
            const finalUrl = opts.proxyImageUrl?.(resolved) || resolved;
            rewritten.push(entry.descriptor ? `${finalUrl} ${entry.descriptor}` : finalUrl);
          }
          if (rewritten.length) {
            node.properties = node.properties ?? {};
            node.properties.srcSet = rewritten.join(", ");
          } else {
            delete node.properties?.srcSet;
            delete node.properties?.srcset;
          }
        }
      }

      // 5. Ensure GFM task list inputs are disabled checkboxes
      if (node.tagName === "input") {
        node.properties = node.properties ?? {};
        node.properties.type = "checkbox";
        node.properties.disabled = true;
      }

      // 6. Heading normalization & outline collection
      if (collectHeadings && /^h[1-6]$/.test(node.tagName)) {
        const origLevel = Number(node.tagName[1]);
        const text = hastToString(node).trim();
        const id = uniqueSlug(text);
        if (text) headings.push({ level: origLevel, id, text });
        node.tagName = origLevel === 1 ? "h3" : origLevel === 2 ? "h4" : origLevel === 3 ? "h5" : "h6";
        node.properties = {
          ...(node.properties ?? {}),
          id,
          "data-md-level": String(origLevel),
        };
        const anchor: Element = {
          type: "element",
          tagName: "a",
          properties: {
            className: ["heading-anchor"],
            href: `#${id}`,
            ariaHidden: "true",
          },
          children: [{ type: "text", value: "#" } as Text],
        };
        node.children.push(anchor);
      }

      // 7. Filter class names strictly on arbitrary elements
      if (node.properties?.className && node.tagName !== "svg" && node.tagName !== "path") {
        const allowed = classList(node).filter((c) =>
          /^(language-[a-zA-Z0-9_+-]+|lang-[a-zA-Z0-9_+-]+|markdown-alert(?:-[a-z]+)?|contains-task-list|task-list-item|gh-dark-only|gh-light-only|heading-anchor|readme-table-wrap)$/.test(
            c,
          ),
        );
        if (allowed.length) node.properties.className = allowed;
        else delete node.properties.className;
      }
    });

    // 8. Wrap top-level/nested <table> in <div class="table-wrap"> (separate pass to avoid re-visiting loops).
    visit(tree, "element", (node: Element, index, parent) => {
      if (node.tagName !== "table" || !parent || typeof index !== "number") return;
      if (parent.type === "element" && parent.tagName === "div" && classList(parent).includes("table-wrap")) return;
      const wrapper: Element = {
        type: "element",
        tagName: "div",
        properties: { className: ["table-wrap"] },
        children: [node],
      };
      (parent.children as ElementContent[])[index] = wrapper;
    });
  };
}

function renderMarkdownDocument(content: string, opts: RenderReadmeOptions): RenderedReadme {
  const headings: ReadmeHeading[] = [];
  const imageUrlSet = new Set<string>();
  const forge = detectForge(opts.repoUrl, opts.sourceUrl);

  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)
    .use(rehypeSanitize, SANITIZE_SCHEMA)
    .use(buildPostSanitizePlugin(opts, headings, imageUrlSet, true))
    .use(rehypeStringify);

  const html = String(processor.processSync(content));
  return { html, headings, forge, imageUrls: [...imageUrlSet] };
}

function sanitizeHtmlFragment(rawHtml: string, opts: RenderReadmeOptions, imageUrlSet: Set<string>): string {
  const dummyHeadings: ReadmeHeading[] = [];
  const processor = unified()
    .use(rehypeParse, { fragment: true })
    .use(rehypeSanitize, SANITIZE_SCHEMA)
    .use(buildPostSanitizePlugin(opts, dummyHeadings, imageUrlSet, false))
    .use(rehypeStringify);
  return String(processor.processSync(rawHtml));
}

function renderInlineAdoc(text: string, opts: RenderReadmeOptions, imageUrlSet: Set<string>): string {
  const repoUrl = opts.repoUrl ?? "";
  const readmePath = opts.readmePath ?? "README.adoc";
  const branch = opts.defaultBranch ?? "main";

  const tokens: string[] = [];
  const stash = (html: string) => {
    const idx = tokens.length;
    tokens.push(html);
    return `\u0000A${idx}\u0000`;
  };

  let s = text.replace(/`([^`]+)`/g, (_m, code: string) => stash(`<code>${esc(code)}</code>`));
  // Inline images: image:path[alt]
  s = s.replace(/image:([^:\[\s][^\[\s]*)\[([^\]]*)\]/g, (_m, rawUrl: string, attrStr: string) => {
    const resolved = resolveRepoAssetUrl(rawUrl, readmePath, repoUrl, branch, "raw");
    const alt = attrStr.split(",")[0]?.replace(/^"|"$/g, "").trim() ?? "";
    if (!resolved) return esc(alt);
    imageUrlSet.add(resolved);
    const finalUrl = opts.proxyImageUrl?.(resolved) || resolved;
    return stash(`<img src="${esc(finalUrl)}" alt="${esc(alt)}" loading="lazy" decoding="async">`);
  });
  // Explicit link:url[label]
  s = s.replace(/link:([^\[\s]+)\[([^\]]*)\]/g, (_m, url: string, label: string) => {
    const resolved = resolveRepoAssetUrl(url, readmePath, repoUrl, branch, "blob");
    const display = esc(label || url);
    if (!resolved) return display;
    const rel = isExternalHttp(resolved) ? ' rel="noopener noreferrer"' : "";
    return stash(`<a href="${esc(resolved)}"${rel}>${display}</a>`);
  });
  // Bare URL macro: https://...[label]
  s = s.replace(/(https?:\/\/[^\s\[]+)\[([^\]]+)\]/g, (_m, url: string, label: string) => {
    const resolved = resolveRepoAssetUrl(url, readmePath, repoUrl, branch, "blob");
    if (!resolved) return esc(label);
    return stash(`<a href="${esc(resolved)}" rel="noopener noreferrer">${esc(label)}</a>`);
  });

  s = esc(s)
    .replace(/\*([^*]+)\*/g, "<strong>$1</strong>")
    .replace(/(?<!\w)_([^_]+)_(?!\w)/g, "<em>$1</em>");

  return s.replace(/\u0000A(\d+)\u0000/g, (_m, idx: string) => tokens[Number(idx)] ?? "");
}

function renderAdocDocument(content: string, opts: RenderReadmeOptions): RenderedReadme {
  const repoUrl = opts.repoUrl ?? "";
  const readmePath = opts.readmePath ?? "README.adoc";
  const branch = opts.defaultBranch ?? "main";
  const forge = detectForge(opts.repoUrl, opts.sourceUrl);
  const headings: ReadmeHeading[] = [];
  const imageUrlSet = new Set<string>();
  const usedIds = new Map<string, number>();
  const uniqueSlug = (text: string): string => {
    const base = `readme-${slugifyHeading(text)}`;
    const count = usedIds.get(base) ?? 0;
    usedIds.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  };

  const lines = content.split(/\r?\n/);
  const out: string[] = [];
  let i = 0;
  let pendingLang = "";
  const ifdefStack: boolean[] = [];
  const skipping = () => ifdefStack.some((s) => s);

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (trimmed.startsWith("ifdef::")) {
      const target = trimmed.slice("ifdef::".length).replace(/\[\]$/, "").toLowerCase();
      // Treat env-github as active only on GitHub; skip other conditional blocks safely.
      ifdefStack.push(!(target === "env-github" && forge === "github"));
      i++;
      continue;
    }
    if (trimmed.startsWith("ifndef::")) {
      const target = trimmed.slice("ifndef::".length).replace(/\[\]$/, "").toLowerCase();
      ifdefStack.push(target === "env-github" && forge === "github");
      i++;
      continue;
    }
    if (trimmed === "endif::[]") {
      ifdefStack.pop();
      i++;
      continue;
    }
    if (skipping()) {
      i++;
      continue;
    }

    // Passthrough HTML block: sanitize through unified pipeline instead of discarding.
    if (trimmed === "++++") {
      const passLines: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== "++++") {
        passLines.push(lines[i]);
        i++;
      }
      i++;
      const safe = sanitizeHtmlFragment(passLines.join("\n"), opts, imageUrlSet).trim();
      if (safe) out.push(safe);
      continue;
    }

    const srcAttr = /^\[source(?:,([^\]\s,]+))?/.exec(trimmed);
    if (srcAttr) {
      pendingLang = srcAttr[1] ?? "";
      i++;
      continue;
    }

    if (!trimmed || trimmed.startsWith(":") || trimmed.startsWith("//") || trimmed.startsWith("toc::") || trimmed.startsWith("[cols=")) {
      i++;
      continue;
    }

    // Block image: image::path[alt]
    const blockImg = /^image::([^\[\s]+)\[([^\]]*)\]$/.exec(trimmed);
    if (blockImg) {
      const resolved = resolveRepoAssetUrl(blockImg[1], readmePath, repoUrl, branch, "raw");
      const alt = blockImg[2].split(",")[0]?.replace(/^"|"$/g, "").trim() ?? "";
      if (resolved) {
        imageUrlSet.add(resolved);
        const finalUrl = opts.proxyImageUrl?.(resolved) || resolved;
        out.push(`<p><img src="${esc(finalUrl)}" alt="${esc(alt)}" loading="lazy" decoding="async"></p>`);
      }
      i++;
      continue;
    }

    // Code block
    if (trimmed === "----" || trimmed === "....") {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== trimmed) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      const cls = pendingLang && /^[a-zA-Z0-9_+-]+$/.test(pendingLang) ? ` class="language-${esc(pendingLang)}"` : "";
      pendingLang = "";
      out.push(`<pre><code${cls}>${esc(codeLines.join("\n"))}</code></pre>`);
      continue;
    }

    // Admonition paragraph: NOTE: ..., TIP: ..., WARNING: ..., IMPORTANT: ..., CAUTION: ...
    const adm = /^(NOTE|TIP|IMPORTANT|WARNING|CAUTION):\s+(.+)$/.exec(trimmed);
    if (adm) {
      const kind = adm[1].toLowerCase();
      const meta = ALERT_META[kind];
      out.push(
        `<div class="markdown-alert markdown-alert-${kind}"><p class="markdown-alert-title"><svg class="octicon octicon-${kind}" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="${meta.svgPath}"></path></svg> ${meta.title}</p><p>${renderInlineAdoc(adm[2], opts, imageUrlSet)}</p></div>`,
      );
      i++;
      continue;
    }

    // Table: |===
    if (trimmed === "|===") {
      const rows: string[][] = [];
      let curRow: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== "|===") {
        const line = lines[i].trim();
        if (!line) {
          if (curRow.length) {
            rows.push(curRow);
            curRow = [];
          }
          i++;
          continue;
        }
        if (line.startsWith("|")) {
          const cells = line.split("|").slice(1).map((c) => c.trim());
          curRow.push(...cells);
        }
        i++;
      }
      if (curRow.length) rows.push(curRow);
      i++;
      if (rows.length) {
        const [head, ...body] = rows;
        const thead = `<thead><tr>${head.map((c) => `<th>${renderInlineAdoc(c, opts, imageUrlSet)}</th>`).join("")}</tr></thead>`;
        const tbody = body.length
          ? `<tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${renderInlineAdoc(c, opts, imageUrlSet)}</td>`).join("")}</tr>`).join("")}</tbody>`
          : "";
        out.push(`<div class="table-wrap"><table>${thead}${tbody}</table></div>`);
      }
      continue;
    }

    // Headings
    const h = /^(={1,5})\s+(.+)$/.exec(trimmed);
    if (h) {
      const origLevel = h[1].length;
      const text = h[2].trim();
      const id = uniqueSlug(text);
      headings.push({ level: origLevel, id, text });
      const tag = origLevel === 1 ? "h3" : origLevel === 2 ? "h4" : origLevel === 3 ? "h5" : "h6";
      out.push(
        `<${tag} id="${esc(id)}" data-md-level="${origLevel}">${renderInlineAdoc(text, opts, imageUrlSet)}<a class="heading-anchor" href="#${esc(id)}" aria-hidden="true">#</a></${tag}>`,
      );
      i++;
      continue;
    }

    // Unordered list
    if (/^(\*+|-)\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^(\*+|-)\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInlineAdoc(lines[i].trim().replace(/^(\*+|-)\s+/, ""), opts, imageUrlSet)}</li>`);
        i++;
      }
      out.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\.+\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\.+\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInlineAdoc(lines[i].trim().replace(/^\.+\s+/, ""), opts, imageUrlSet)}</li>`);
        i++;
      }
      out.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    // Paragraph
    const para: string[] = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (
        !cur ||
        cur === "----" ||
        cur === "...." ||
        cur === "++++" ||
        cur === "|===" ||
        /^(=+\s|\*+\s|-\s|\.+\s|:|\/\/|ifdef::|ifndef::|endif::|\[source|\[cols=|toc::|image::|(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION):\s)/.test(
          cur,
        )
      ) {
        break;
      }
      para.push(cur);
      i++;
    }
    if (para.length) {
      out.push(`<p>${renderInlineAdoc(para.join(" "), opts, imageUrlSet)}</p>`);
    }
  }

  return { html: out.join("\n"), headings, forge, imageUrls: [...imageUrlSet] };
}

/**
 * Render README source into structured, strictly XSS-safe HTML with headings,
 * forge kind, and resolved image URLs.
 */
export function renderReadmeDocument(content: string, format: ReadmeFormat, opts: RenderReadmeOptions = {}): RenderedReadme {
  const cleaned = opts.stripLangBar ? stripManualLangBar(content) : content;
  if (format === "md" || format === "cmk") return renderMarkdownDocument(cleaned, opts);
  if (format === "adoc") return renderAdocDocument(cleaned, opts);
  return {
    html: `<pre class="readme-plain">${esc(cleaned)}</pre>`,
    headings: [],
    forge: detectForge(opts.repoUrl, opts.sourceUrl),
    imageUrls: [],
  };
}

/** Backwards-compatible wrapper returning only the rendered HTML string. */
export function renderReadmeHtml(content: string, format: ReadmeFormat, opts: RenderReadmeOptions = {}): string {
  return renderReadmeDocument(content, format, opts).html;
}

/** Extract all resolved external image URLs referenced inside a README document. */
export function extractReadmeImageUrls(content: string, format: ReadmeFormat, opts: RenderReadmeOptions = {}): string[] {
  return renderReadmeDocument(content, format, opts).imageUrls;
}
