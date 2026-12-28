import { describe, expect, it } from "vitest";
import {
  detectDeclaredLocale,
  detectForge,
  isRtlLocale,
  nativeLocaleName,
  normalizeLocale,
  parseAcceptLanguage,
  parseReadmeFilename,
  renderReadmeDocument,
  renderReadmeHtml,
  resolveReadmeVariant,
  resolveRepoAssetUrl,
  rewriteForgeBlobToRaw,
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

  it("detects forges and resolves relative/blob URLs across GitHub, GitLab, Codeberg, and Bitbucket", () => {
    expect(detectForge("https://github.com/mui/material-ui")).toBe("github");
    expect(detectForge("https://gitlab.com/group/project")).toBe("gitlab");
    expect(detectForge("https://invent.kde.org/frameworks/kirigami")).toBe("gitlab");
    expect(detectForge("https://codeberg.org/alice/app")).toBe("codeberg");
    expect(detectForge("https://git.samerion.com/Samerion/Fluid")).toBe("codeberg");
    expect(detectForge("https://bitbucket.org/team/repo")).toBe("bitbucket");
    expect(detectForge("https://example.org/repo")).toBe("generic");

    expect(
      resolveRepoAssetUrl("../resources/logo.svg", "readme/README.en.md", "https://github.com/Ray-lea/Argus", "main", "raw"),
    ).toBe("https://raw.githubusercontent.com/Ray-lea/Argus/main/resources/logo.svg");
    expect(
      resolveRepoAssetUrl("../LICENSE", "readme/README.en.md", "https://github.com/Ray-lea/Argus", "main", "blob"),
    ).toBe("https://github.com/Ray-lea/Argus/blob/main/LICENSE");
    expect(
      resolveRepoAssetUrl("docs/demo.png", "README.md", "https://invent.kde.org/frameworks/kirigami", "master", "raw"),
    ).toBe("https://invent.kde.org/frameworks/kirigami/-/raw/master/docs/demo.png");
    expect(
      resolveRepoAssetUrl("img/hero.png", "README.md", "https://git.samerion.com/Samerion/Fluid", "main", "raw"),
    ).toBe("https://git.samerion.com/Samerion/Fluid/raw/branch/main/img/hero.png");
    expect(
      resolveRepoAssetUrl("img/shot.png", "README.md", "https://bitbucket.org/team/repo", "main", "raw"),
    ).toBe("https://bitbucket.org/team/repo/raw/main/img/shot.png");

    expect(rewriteForgeBlobToRaw("https://github.com/ionic-team/ionic-framework/blob/main/.github/assets/logo.png?raw=true")).toBe(
      "https://raw.githubusercontent.com/ionic-team/ionic-framework/main/.github/assets/logo.png",
    );
    expect(rewriteForgeBlobToRaw("https://gitlab.com/org/app/-/blob/main/pic.png")).toBe(
      "https://gitlab.com/org/app/-/raw/main/pic.png",
    );
    expect(rewriteForgeBlobToRaw("https://codeberg.org/org/app/src/branch/main/pic.png")).toBe(
      "https://codeberg.org/org/app/raw/branch/main/pic.png",
    );

    expect(resolveRepoAssetUrl("#install", "README.md", "https://github.com/a/b", "main", "blob")).toBe("#install");
    expect(resolveRepoAssetUrl("javascript:alert(1)", "README.md", "https://github.com/a/b", "main", "blob")).toBeNull();
    expect(resolveRepoAssetUrl("data:image/svg+xml,<svg/>", "README.md", "https://github.com/a/b", "main", "raw")).toBeNull();
    expect(resolveRepoAssetUrl("//evil.example/a.png", "README.md", "https://github.com/a/b", "main", "raw")).toBeNull();
  });

  it("renders GitHub-grade HTML, picture theme sources, dark/light fragments, alerts, tables, task lists, and strictly strips XSS", () => {
    const md = [
      "<!-- languages:start -->",
      "<p>bar</p>",
      "<!-- languages:end -->",
      "",
      '<p align="center">',
      '  <picture>',
      '    <source media="(prefers-color-scheme: dark)" srcset="./logo-dark.png 1x, ./logo-dark@2x.png 2x">',
      '    <source media="(prefers-color-scheme: light)" srcset="./logo-light.png">',
      '    <img src="./logo-light.png" width="240" alt="Logo" onerror="alert(1)" style="color:red">',
      "  </picture>",
      "</p>",
      "",
      "![Dark badge](https://example.com/badge-dark.svg#gh-dark-mode-only)",
      "![Light badge](https://example.com/badge-light.svg#gh-light-mode-only)",
      "",
      "# Argus",
      "",
      "> [!NOTE]",
      "> Useful information for readers.",
      "",
      "> [!WARNING]",
      "> Watch out for sharp edges.",
      "",
      "<details><summary>Expand me</summary>",
      "",
      "Inside details with <kbd>Ctrl</kbd>+<kbd>C</kbd>.",
      "",
      "</details>",
      "",
      "- [x] Done item",
      "- [ ] Open item",
      "",
      "| Col A | Col B |",
      "| :--- | ---: |",
      "| One | 2 |",
      "",
      "Read [license](../LICENSE) or [bad](javascript:alert(1)) <script>alert(1)</script><iframe src='https://evil.test'></iframe>.",
      "",
      "```sh",
      "echo hi",
      "```",
    ].join("\n");

    const rendered = renderReadmeDocument(md, "md", {
      repoUrl: "https://github.com/Ray-lea/Argus",
      readmePath: "readme/README.en.md",
      defaultBranch: "main",
      stripLangBar: true,
    });

    expect(rendered.forge).toBe("github");
    expect(rendered.headings).toEqual([{ level: 1, id: "readme-argus", text: "Argus" }]);
    expect(rendered.imageUrls).toContain("https://raw.githubusercontent.com/Ray-lea/Argus/main/readme/logo-dark.png");
    expect(rendered.imageUrls).toContain("https://raw.githubusercontent.com/Ray-lea/Argus/main/readme/logo-light.png");
    expect(rendered.imageUrls).toContain("https://example.com/badge-dark.svg");

    const html = rendered.html;
    expect(html).not.toContain("languages:start");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("alert(1)");
    expect(html).not.toContain("<iframe");
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("style=");
    expect(html).not.toContain("javascript:");

    expect(html).toContain('<p align="center">');
    expect(html).toContain("<picture>");
    expect(html).toContain('data-theme-media="dark"');
    expect(html).toContain('data-theme-media="light"');
    expect(html).toContain('class="gh-dark-only"');
    expect(html).toContain('class="gh-light-only"');
    expect(html).toContain('class="markdown-alert markdown-alert-note"');
    expect(html).toContain('class="markdown-alert markdown-alert-warning"');
    expect(html).toContain("<details><summary>Expand me</summary>");
    expect(html).toContain("<kbd>Ctrl</kbd>");
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('<div class="table-wrap"><table>');
    expect(html).toContain('data-md-level="1"');
    expect(html).toContain("https://github.com/Ray-lea/Argus/blob/main/LICENSE");
    expect(html).toContain('<code class="language-sh">echo hi\n</code>');
  });

  it("supports proxyImageUrl rewriting in both Markdown and AsciiDoc", () => {
    const md = "![Pic](https://example.com/pic.png)";
    const mdHtml = renderReadmeHtml(md, "md", {
      proxyImageUrl: (u) => (u === "https://example.com/pic.png" ? "/media/img/0123456789abcdef01234567" : null),
    });
    expect(mdHtml).toContain('src="/media/img/0123456789abcdef01234567"');

    const adoc = [
      ":toc: macro",
      "= Title",
      "",
      "++++",
      '<div align="center"><img src="https://example.com/logo.png" alt="Logo"><script>bad()</script></div>',
      "++++",
      "",
      "image::docs/shot.png[Shot]",
      "",
      "NOTE: Read the docs carefully.",
      "",
      "See link:https://example.com[Docs] and `code`.",
    ].join("\n");
    const adocDoc = renderReadmeDocument(adoc, "adoc", {
      repoUrl: "https://github.com/a/b",
      defaultBranch: "main",
      proxyImageUrl: () => "/media/img/aaaaaaaaaaaaaaaaaaaaaaaa",
    });
    expect(adocDoc.html).not.toContain("<script");
    expect(adocDoc.html).not.toContain("bad()");
    expect(adocDoc.html).toContain('<div align="center">');
    expect(adocDoc.html).toContain('src="/media/img/aaaaaaaaaaaaaaaaaaaaaaaa"');
    expect(adocDoc.html).toContain('class="markdown-alert markdown-alert-note"');
    expect(adocDoc.html).toContain('data-md-level="1"');
    expect(adocDoc.html).toContain('<a href="https://example.com/" rel="noopener noreferrer">Docs</a>');
    expect(adocDoc.html).toContain("<code>code</code>");
  });
});
