import { describe, expect, it } from "vitest";
import {
  detectDeclaredLocale,
  isRtlLocale,
  nativeLocaleName,
  normalizeLocale,
  parseAcceptLanguage,
  parseReadmeFilename,
  renderReadmeHtml,
  resolveReadmeVariant,
  resolveRepoAssetUrl,
  stripManualLangBar,
  type ReadmeVariantMeta,
} from "../src/readme-i18n";

const variant = (over: Partial<ReadmeVariantMeta> & { path: string }): ReadmeVariantMeta => ({
  locale: "",
  declaredLocale: "",
  isDefault: false,
  format: "md",
  displayName: "",
  rtl: false,
  sourceUrl: "",
  ...over,
});

describe("README i18n standard", () => {
  it("normalizes valid BCP 47 tags and rejects non-locale words", () => {
    expect(normalizeLocale("en")).toBe("en");
    expect(normalizeLocale("pt-br")).toBe("pt-BR");
    expect(normalizeLocale("zh-hans-cn")).toBe("zh-Hans-CN");
    expect(normalizeLocale("es-419")).toBe("es-419");
    expect(normalizeLocale("yue")).toBe("yue");

    for (const bad of ["dev", "old", "bak", "tmp", "api", "cli", "win", "mac", "v2", "jp", "kr", "en_US", "en-US-extra", "c", "POSIX"]) {
      expect(normalizeLocale(bad), `expected reject for ${bad}`).toBeNull();
    }
  });

  it("parses root and readme/ filenames while enforcing extension priority", () => {
    expect(parseReadmeFilename("README.md")).toMatchObject({ isDefault: true, locale: "", format: "md", fromRoot: true, priority: 0 });
    expect(parseReadmeFilename("README.adoc")).toMatchObject({ isDefault: true, format: "adoc", fromRoot: true, priority: 2 });
    expect(parseReadmeFilename("readme/README.pt-BR.md")).toMatchObject({ isDefault: false, locale: "pt-BR", format: "md", fromRoot: false });
    expect(parseReadmeFilename("README.zh-tw.MD")).toMatchObject({ isDefault: false, locale: "zh-TW", fromRoot: true });

    expect(parseReadmeFilename("README.dev.md")).toBeNull();
    expect(parseReadmeFilename("README.old.md")).toBeNull();
    expect(parseReadmeFilename("README.jp.md")).toBeNull();
    expect(parseReadmeFilename("README.kr.md")).toBeNull();
    expect(parseReadmeFilename("readme/README.md")).toBeNull();
    expect(parseReadmeFilename("docs/README.en.md")).toBeNull();
    expect(parseReadmeFilename("readme/sub/README.en.md")).toBeNull();
  });

  it("detects declared locale, RTL, and native endonyms", () => {
    expect(detectDeclaredLocale("<!-- readme-locale: zh-CN -->\n# Argus\n", "md")).toBe("zh-CN");
    expect(detectDeclaredLocale(":lang: ja\n= Title\n", "adoc")).toBe("ja");
    expect(detectDeclaredLocale("// readme-locale: fr\n= Title\n", "adoc")).toBe("fr");
    expect(detectDeclaredLocale("# Plain\n", "md")).toBe("");

    expect(isRtlLocale("ar")).toBe(true);
    expect(isRtlLocale("he-IL")).toBe(true);
    expect(isRtlLocale("zh-Arab")).toBe(true);
    expect(isRtlLocale("en")).toBe(false);
    expect(isRtlLocale("zh-CN")).toBe(false);

    expect(nativeLocaleName("zh-CN")).toBe("简体中文");
    expect(nativeLocaleName("pt-BR")).toBe("Português (Brasil)");
    expect(nativeLocaleName("ar")).toBe("العربية");
  });

  it("parses Accept-Language by descending q weight", () => {
    expect(parseAcceptLanguage("en-US;q=0.7, ja-JP, *;q=0.1, pt_BR;q=0.9, de;q=0")).toEqual(["ja-JP", "pt-BR", "en-US"]);
    expect(parseAcceptLanguage(null)).toEqual([]);
  });

  it("resolves locales across an Argus-shaped 13-language set", () => {
    const argus: ReadmeVariantMeta[] = [
      variant({ isDefault: true, declaredLocale: "zh-CN", path: "README.md", displayName: "简体中文 (Default)" }),
      variant({ locale: "ar", path: "readme/README.ar.md", displayName: "العربية", rtl: true }),
      variant({ locale: "de", path: "readme/README.de.md", displayName: "Deutsch" }),
      variant({ locale: "en", path: "readme/README.en.md", displayName: "English" }),
      variant({ locale: "es", path: "readme/README.es.md", displayName: "Español" }),
      variant({ locale: "fr", path: "readme/README.fr.md", displayName: "Français" }),
      variant({ locale: "ja", path: "readme/README.ja.md", displayName: "日本語" }),
      variant({ locale: "ko", path: "readme/README.ko.md", displayName: "한국어" }),
      variant({ locale: "pt-BR", path: "readme/README.pt-BR.md", displayName: "Português (Brasil)" }),
      variant({ locale: "ru", path: "readme/README.ru.md", displayName: "Русский" }),
      variant({ locale: "tr", path: "readme/README.tr.md", displayName: "Türkçe" }),
      variant({ locale: "uk", path: "readme/README.uk.md", displayName: "Українська" }),
      variant({ locale: "zh-TW", path: "readme/README.zh-TW.md", displayName: "繁體中文" }),
    ];

    expect(resolveReadmeVariant(argus, ["en-US"])).toMatchObject({ variant: { path: "readme/README.en.md" }, matchedRequested: true });
    expect(resolveReadmeVariant(argus, ["zh-Hans-SG"])).toMatchObject({ variant: { path: "README.md" }, matchedRequested: true });
    expect(resolveReadmeVariant(argus, ["zh-HK"])).toMatchObject({ variant: { path: "readme/README.zh-TW.md" }, matchedRequested: true });
    expect(resolveReadmeVariant(argus, ["pt"])).toMatchObject({ variant: { path: "readme/README.pt-BR.md" }, matchedRequested: true });
    expect(resolveReadmeVariant(argus, ["default"])).toMatchObject({ variant: { path: "README.md" }, matchedRequested: true });
    expect(resolveReadmeVariant(argus, ["fi-FI"])).toMatchObject({ variant: { path: "README.md" }, matchedRequested: false });
  });

  it("strips both standard and Argus manual language bars", () => {
    const argus = "# Argus\n<!-- languages:start · node scripts/lang-bar.mjs -->\n<p>links</p>\n<!-- languages:end -->\n\nBody\n";
    expect(stripManualLangBar(argus)).not.toContain("languages:start");
    expect(stripManualLangBar(argus)).toContain("Body");

    const standard = "# App\n<!-- readme-i18n:start -->\n<p>links</p>\n<!-- readme-i18n:end -->\nHello\n";
    expect(stripManualLangBar(standard)).not.toContain("readme-i18n:start");
    expect(stripManualLangBar(standard)).toContain("Hello");
  });

  it("resolves relative paths from readme/ and blocks dangerous URL schemes", () => {
    expect(
      resolveRepoAssetUrl("../resources/logo.svg", "readme/README.en.md", "https://github.com/Ray-lea/Argus", "main", "raw"),
    ).toBe("https://raw.githubusercontent.com/Ray-lea/Argus/main/resources/logo.svg");
    expect(
      resolveRepoAssetUrl("../LICENSE", "readme/README.en.md", "https://github.com/Ray-lea/Argus", "main", "blob"),
    ).toBe("https://github.com/Ray-lea/Argus/blob/main/LICENSE");
    expect(resolveRepoAssetUrl("#install", "readme/README.en.md", "https://github.com/Ray-lea/Argus", "main", "blob")).toBe("#install");
    expect(resolveRepoAssetUrl("javascript:alert(1)", "README.md", "https://github.com/a/b", "main", "blob")).toBeNull();
    expect(resolveRepoAssetUrl("data:image/svg+xml,<svg/>", "README.md", "https://github.com/a/b", "main", "raw")).toBeNull();
  });

  it("renders Markdown and AsciiDoc safely without allowing raw HTML injection", () => {
    const md = [
      "# Argus",
      "<!-- languages:start -->",
      "<p>bar</p>",
      "<!-- languages:end -->",
      "",
      "![Logo](../resources/logo.svg)",
      "",
      "Read [license](../LICENSE) or [bad](javascript:alert(1)) <script>alert(1)</script>.",
      "",
      "```sh",
      "echo hi",
      "```",
    ].join("\n");
    const html = renderReadmeHtml(md, "md", {
      repoUrl: "https://github.com/Ray-lea/Argus",
      readmePath: "readme/README.en.md",
      defaultBranch: "main",
      stripLangBar: true,
    });
    expect(html).not.toContain("languages:start");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("https://raw.githubusercontent.com/Ray-lea/Argus/main/resources/logo.svg");
    expect(html).toContain("https://github.com/Ray-lea/Argus/blob/main/LICENSE");
    expect(html).toContain('<code class="lang-sh">echo hi</code>');

    const adoc = ":toc: macro\n= Title\n\n++++\n<script>bad()</script>\n++++\n\nSee link:https://example.com[Docs] and `code`.\n";
    const adocHtml = renderReadmeHtml(adoc, "adoc");
    expect(adocHtml).not.toContain("<script>");
    expect(adocHtml).toContain("<h3>Title</h3>");
    expect(adocHtml).toContain('<a href="https://example.com/" rel="noopener noreferrer">Docs</a>');
    expect(adocHtml).toContain("<code>code</code>");
  });
});
