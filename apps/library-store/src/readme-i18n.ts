/**
 * README internationalization standard (`README.<locale>.<ext>`):
 * BCP 47 parsing/validation, discovery precedence, deterministic locale matching,
 * RTL & endonym lookup, and re-exports of the GitHub-grade README renderer.
 *
 * Specification: https://docs.devcentr.org/general-knowledge/reference/readme-internationalization/
 */
export {
  detectForge,
  extractReadmeImageUrls,
  forgeDisplayName,
  renderReadmeDocument,
  renderReadmeHtml,
  resolveRepoAssetUrl,
  rewriteForgeBlobToRaw,
  stripManualLangBar,
  type ForgeKind,
  type ReadmeHeading,
  type RenderReadmeOptions,
  type RenderedReadme,
} from "./readme-render";

export type ReadmeFormat = "md" | "adoc" | "cmk" | "rst" | "txt";

export interface ReadmeVariantMeta {
  /** Canonical BCP 47 locale from filename ("" for root default README.<ext>). */
  locale: string;
  /** Optional BCP 47 locale declared inside the default README header. */
  declaredLocale: string;
  /** True for root unlocalized README.<ext>. */
  isDefault: boolean;
  /** Repository-relative path using `/` separators (e.g. "readme/README.en.md"). */
  path: string;
  /** Canonical format family. */
  format: ReadmeFormat;
  /** Native endonym (or "Default", or "<Endonym> (Default)"). */
  displayName: string;
  /** True when the effective locale uses a right-to-left script. */
  rtl: boolean;
  /** Direct link to the source file on GitHub (or empty). */
  sourceUrl: string;
}

export interface ReadmeVariantContent extends ReadmeVariantMeta {
  content: string;
  updatedAt: string;
}

export interface ParsedReadmePath {
  isDefault: boolean;
  locale: string;
  ext: string;
  format: ReadmeFormat;
  fromRoot: boolean;
  priority: number;
  path: string;
}

export const README_EXTENSIONS = ["md", "markdown", "adoc", "asciidoc", "cmk", "rst", "txt"] as const;

const EXT_TO_FORMAT: Record<string, ReadmeFormat> = {
  md: "md",
  markdown: "md",
  adoc: "adoc",
  asciidoc: "adoc",
  cmk: "cmk",
  rst: "rst",
  txt: "txt",
};

/** Closed ISO 639-1 2-letter registry (excluding `kr`, commonly misused for Korean `ko`). */
const ISO_639_1 = new Set([
  "aa", "ab", "ae", "af", "ak", "am", "an", "ar", "as", "av", "ay", "az",
  "ba", "be", "bg", "bh", "bi", "bm", "bn", "bo", "br", "bs",
  "ca", "ce", "ch", "co", "cr", "cs", "cu", "cv", "cy",
  "da", "de", "dv", "dz",
  "ee", "el", "en", "eo", "es", "et", "eu",
  "fa", "ff", "fi", "fj", "fo", "fr", "fy",
  "ga", "gd", "gl", "gn", "gu", "gv",
  "ha", "he", "hi", "ho", "hr", "ht", "hu", "hy", "hz",
  "ia", "id", "ie", "ig", "ii", "ik", "io", "is", "it", "iu",
  "ja", "jv",
  "ka", "kg", "ki", "kj", "kk", "kl", "km", "kn", "ko", "ks", "ku", "kv", "kw", "ky",
  "la", "lb", "lg", "li", "ln", "lo", "lt", "lu", "lv",
  "mg", "mh", "mi", "mk", "ml", "mn", "mr", "ms", "mt", "my",
  "na", "nb", "nd", "ne", "ng", "nl", "nn", "no", "nr", "nv", "ny",
  "oc", "oj", "om", "or", "os",
  "pa", "pi", "pl", "ps", "pt",
  "qu",
  "rm", "rn", "ro", "ru", "rw",
  "sa", "sc", "sd", "se", "sg", "si", "sk", "sl", "sm", "sn", "so", "sq", "sr", "ss", "st", "su", "sv", "sw",
  "ta", "te", "tg", "th", "ti", "tk", "tl", "tn", "to", "tr", "ts", "tt", "tw", "ty",
  "ug", "uk", "ur", "uz",
  "ve", "vi", "vo",
  "wa", "wo",
  "xh",
  "yi", "yo",
  "za", "zh", "zu",
]);

/** Curated ISO 639-2/3 allowlist for widely translated languages without a 2-letter tag. */
const ISO_639_3_ALLOWLIST = new Set([
  "ast", "ceb", "ckb", "fil", "haw", "jbo", "kab", "kok",
  "mai", "mni", "nds", "pap", "scn", "tok", "wuu", "yue",
]);

const RTL_PRIMARY = new Set(["ar", "ckb", "dv", "fa", "he", "iw", "ps", "sd", "ug", "ur", "yi"]);
const RTL_SCRIPTS = new Set(["Arab", "Hebr", "Syrc", "Thaa"]);

const ENDONYMS: Record<string, string> = {
  af: "Afrikaans",
  ar: "العربية",
  ast: "Asturianu",
  bg: "Български",
  bn: "বাংলা",
  ca: "Català",
  ceb: "Cebuano",
  ckb: "کوردیی ناوەندی",
  cs: "Čeština",
  cy: "Cymraeg",
  da: "Dansk",
  de: "Deutsch",
  el: "Ελληνικά",
  en: "English",
  "en-GB": "English (UK)",
  "en-US": "English (US)",
  es: "Español",
  "es-419": "Español (Latinoamérica)",
  et: "Eesti",
  eu: "Euskara",
  fa: "فارسی",
  fi: "Suomi",
  fil: "Filipino",
  fr: "Français",
  ga: "Gaeilge",
  gl: "Galego",
  he: "עברית",
  hi: "हिन्दी",
  hr: "Hrvatski",
  hu: "Magyar",
  id: "Bahasa Indonesia",
  is: "Íslenska",
  it: "Italiano",
  ja: "日本語",
  ko: "한국어",
  lt: "Lietuvių",
  lv: "Latviešu",
  ms: "Bahasa Melayu",
  nb: "Norsk bokmål",
  nds: "Plattdüütsch",
  nl: "Nederlands",
  no: "Norsk",
  pl: "Polski",
  pt: "Português",
  "pt-BR": "Português (Brasil)",
  "pt-PT": "Português (Portugal)",
  ro: "Română",
  ru: "Русский",
  sk: "Slovenčina",
  sl: "Slovenščina",
  sr: "Српски",
  sv: "Svenska",
  sw: "Kiswahili",
  ta: "தமிழ்",
  te: "తెలుగు",
  th: "ไทย",
  tr: "Türkçe",
  uk: "Українська",
  ur: "اردو",
  vi: "Tiếng Việt",
  wuu: "吴语",
  yue: "粵語",
  zh: "中文",
  "zh-CN": "简体中文",
  "zh-HK": "繁體中文 (香港)",
  "zh-Hans": "简体中文",
  "zh-Hans-CN": "简体中文",
  "zh-Hant": "繁體中文",
  "zh-Hant-TW": "繁體中文",
  "zh-TW": "繁體中文",
};

const BCP47_RE = /^([a-zA-Z]{2,3})(?:-([a-zA-Z]{4}))?(?:-([a-zA-Z]{2}|[0-9]{3}))?$/;

/** Validate and canonicalize a BCP 47 tag, or return null if invalid/non-ISO. */
export function normalizeLocale(raw: string): string | null {
  const s = raw.trim().split(".")[0].split("@")[0].trim();
  if (!s) return null;
  const low = s.toLowerCase();
  if (low === "c" || low === "posix") return null;
  // Convert POSIX underscore only for env-style inputs; strict filename check passes raw without underscores.
  const m = BCP47_RE.exec(s);
  if (!m) return null;
  const lang = m[1].toLowerCase();
  if (lang.length === 2 ? !ISO_639_1.has(lang) : !ISO_639_3_ALLOWLIST.has(lang)) return null;
  const script = m[2] ? m[2][0].toUpperCase() + m[2].slice(1).toLowerCase() : "";
  const region = m[3] ? (/^[0-9]+$/.test(m[3]) ? m[3] : m[3].toUpperCase()) : "";
  return [lang, script, region].filter(Boolean).join("-");
}

/** Normalize an Accept-Language / POSIX locale tag (accepts `_` -> `-`). */
function normalizePreference(raw: string): string | null {
  return normalizeLocale(raw.trim().split(".")[0].split("@")[0].replace(/_/g, "-"));
}

/** Native endonym for display in language switchers. */
export function nativeLocaleName(locale: string): string {
  const norm = normalizeLocale(locale);
  if (!norm) return locale;
  return ENDONYMS[norm] ?? norm;
}

/** True when the effective locale uses a right-to-left script. */
export function isRtlLocale(locale: string): boolean {
  if (!locale) return false;
  const parts = locale.split("-");
  if (RTL_PRIMARY.has(parts[0].toLowerCase())) return true;
  for (let i = 1; i < parts.length; i++) {
    if (parts[i].length === 4) {
      const title = parts[i][0].toUpperCase() + parts[i].slice(1).toLowerCase();
      if (RTL_SCRIPTS.has(title)) return true;
    }
  }
  return false;
}

/** Return the effective locale used for matching and `lang` attribute. */
export function effectiveLocale(v: Pick<ReadmeVariantMeta, "locale" | "declaredLocale">): string {
  return v.locale || v.declaredLocale || "";
}

/** Format display name for a README variant. */
export function formatVariantDisplayName(isDefault: boolean, locale: string, declaredLocale: string): string {
  if (isDefault) {
    return declaredLocale ? `${nativeLocaleName(declaredLocale)} (Default)` : "Default";
  }
  return nativeLocaleName(locale);
}

/** Parse a repo-relative README path (root `README.<ext>`, root `README.<locale>.<ext>`, or `readme/README.<locale>.<ext>`). */
export function parseReadmeFilename(relPath: string): ParsedReadmePath | null {
  const clean = relPath.replace(/\\/g, "/").replace(/^\/+/, "");
  const slashIdx = clean.indexOf("/");
  let fromRoot = true;
  let fileName = clean;
  if (slashIdx >= 0) {
    const rest = clean.slice(slashIdx + 1);
    if (rest.includes("/")) return null; // Only root or single readme/ subdir
    const dir = clean.slice(0, slashIdx);
    if (dir.toLowerCase() !== "readme") return null;
    fromRoot = false;
    fileName = rest;
  }

  const lastDot = fileName.lastIndexOf(".");
  if (lastDot <= 0 || lastDot + 1 >= fileName.length) return null;
  const rawExt = fileName.slice(lastDot + 1).toLowerCase();
  const priority = (README_EXTENSIONS as readonly string[]).indexOf(rawExt);
  if (priority < 0) return null;

  const stem = fileName.slice(0, lastDot);
  if (stem.toLowerCase() === "readme") {
    if (!fromRoot) return null; // Only root README.<ext> is the unlocalized default
    return { isDefault: true, locale: "", ext: rawExt, format: EXT_TO_FORMAT[rawExt], fromRoot: true, priority, path: clean };
  }

  const firstDot = stem.indexOf(".");
  if (firstDot <= 0 || firstDot + 1 >= stem.length) return null;
  if (stem.slice(0, firstDot).toLowerCase() !== "readme") return null;
  const rawLocale = stem.slice(firstDot + 1);
  if (rawLocale.includes(".")) return null;
  const locale = normalizeLocale(rawLocale);
  if (!locale) return null;

  return { isDefault: false, locale, ext: rawExt, format: EXT_TO_FORMAT[rawExt], fromRoot, priority, path: clean };
}

/** Detect an optional declared locale in the first 25 lines of a default README. */
export function detectDeclaredLocale(content: string, format: ReadmeFormat): string {
  const lines = content.split(/\r?\n/).slice(0, 25);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const htmlMatch = /^<!--\s*readme-locale\s*:\s*([a-zA-Z0-9-]+)\s*-->$/i.exec(line);
    if (htmlMatch) {
      const norm = normalizeLocale(htmlMatch[1]);
      if (norm) return norm;
    }
    if (format === "adoc") {
      const attrMatch = /^:lang:\s*(\S+)\s*$/i.exec(line);
      if (attrMatch) {
        const norm = normalizeLocale(attrMatch[1]);
        if (norm) return norm;
      }
      const cmtMatch = /^\/\/\s*readme-locale\s*:\s*(\S+)\s*$/i.exec(line);
      if (cmtMatch) {
        const norm = normalizeLocale(cmtMatch[1]);
        if (norm) return norm;
      }
    }
  }
  return "";
}

/** Parse an HTTP `Accept-Language` header into canonical BCP 47 tags sorted by descending `q=`. */
export function parseAcceptLanguage(header: string | null): string[] {
  if (!header) return [];
  const entries: { tag: string; q: number; order: number }[] = [];
  const parts = header.split(",");
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i].trim();
    if (!seg) continue;
    const [rawTag, ...params] = seg.split(";");
    const tag = rawTag.trim();
    if (!tag || tag === "*") continue;
    let q = 1;
    for (const p of params) {
      const m = /^q\s*=\s*([0-9]*\.?[0-9]+)$/i.exec(p.trim());
      if (m) {
        q = Number(m[1]);
        break;
      }
    }
    if (!Number.isFinite(q) || q <= 0) continue;
    const norm = normalizePreference(tag);
    if (norm) entries.push({ tag: norm, q, order: i });
  }
  entries.sort((a, b) => b.q - a.q || a.order - b.order);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const e of entries) {
    const k = e.tag.toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      out.push(e.tag);
    }
  }
  return out;
}

const isZhHans = (low: string) => ["zh-hans", "zh-hans-cn", "zh-cn", "zh-sg", "zh-hans-sg"].includes(low);
const isZhHant = (low: string) => ["zh-hant", "zh-hant-tw", "zh-tw", "zh-hk", "zh-mo", "zh-hant-hk"].includes(low);

function defaultFallbackVariant<T extends ReadmeVariantMeta>(variants: T[]): T {
  const def = variants.find((v) => v.isDefault);
  if (def) return def;
  const en = variants.find((v) => v.locale.toLowerCase() === "en");
  if (en) return en;
  const enSub = variants.find((v) => v.locale.toLowerCase().startsWith("en-"));
  if (enSub) return enSub;
  return variants[0];
}

/** Deterministic 5-step locale resolution matching the README i18n specification. */
export function resolveReadmeVariant<T extends ReadmeVariantMeta>(
  variants: T[],
  preferredLocales: string[],
): { variant: T; matchedRequested: boolean } | null {
  if (!variants.length) return null;

  const findExact = (low: string): T | undefined => variants.find((v) => effectiveLocale(v).toLowerCase() === low);

  for (const rawPref of preferredLocales) {
    const trimmed = rawPref.trim().toLowerCase();
    if (!trimmed) continue;
    if (trimmed === "default") {
      return { variant: defaultFallbackVariant(variants), matchedRequested: true };
    }
    const norm = normalizePreference(rawPref);
    if (!norm) continue;
    const low = norm.toLowerCase();

    // 1. Exact match
    const exact = findExact(low);
    if (exact) return { variant: exact, matchedRequested: true };

    // 2. Chinese script/region equivalence
    if (isZhHans(low)) {
      for (const cand of ["zh-cn", "zh-hans", "zh-hans-cn"]) {
        const hit = findExact(cand);
        if (hit) return { variant: hit, matchedRequested: true };
      }
    } else if (isZhHant(low)) {
      for (const cand of ["zh-tw", "zh-hant", "zh-hant-tw", "zh-hk"]) {
        const hit = findExact(cand);
        if (hit) return { variant: hit, matchedRequested: true };
      }
    }

    // 3. Prefix stripping
    let prefix = low;
    while (prefix.includes("-")) {
      prefix = prefix.slice(0, prefix.lastIndexOf("-"));
      const hit = findExact(prefix);
      if (hit) return { variant: hit, matchedRequested: true };
    }

    // 4. Primary-language sibling (never cross Simplified <-> Traditional when explicit unless only one zh-* exists)
    const primary = low.split("-")[0];
    if (isZhHans(low) || isZhHant(low)) {
      const zhAll = variants.filter((v) => effectiveLocale(v).toLowerCase().split("-")[0] === "zh");
      if (zhAll.length === 1) return { variant: zhAll[0], matchedRequested: true };
    } else {
      const sibling = variants.find((v) => effectiveLocale(v).toLowerCase().split("-")[0] === primary);
      if (sibling) return { variant: sibling, matchedRequested: true };
    }
  }

  // 5. Default fallback
  return { variant: defaultFallbackVariant(variants), matchedRequested: false };
}
