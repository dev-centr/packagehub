import { createSignal, Show } from "solid-js";

type SourceMode = "identity" | "direct";

const IDENTITY_TEMPLATE = `{
  "spec": "1",
  "name": "Your Organization",
  "url": "https://your-org.example",
  "use": { "default": "mark" },
  "resources": [
    {
      "id": "mark",
      "role": "mark",
      "colorway": "full",
      "variants": [
        {
          "id": "mark",
          "tag": "1",
          "mediaType": "image/svg+xml",
          "url": "https://your-org.example/.well-known/identity/mark/1.svg",
          "sha256": "<lowercase 64-char sha256>",
          "default": true
        }
      ]
    }
  ]
}`;

export default function OrgIconSettings() {
  const [mode, setMode] = createSignal<SourceMode>("identity");
  const [orgName, setOrgName] = createSignal("dlang-supplemental");
  const [manifestUrl, setManifestUrl] = createSignal("https://dlang-supplemental.github.io/.well-known/identity.json");
  const [directUrl, setDirectUrl] = createSignal("https://raw.githubusercontent.com/dlang-supplemental/.github/main/profile/logo.svg");
  const [copied, setCopied] = createSignal(false);

  const previewUrl = () => {
    if (mode() === "direct") {
      const u = directUrl().trim();
      return /^https:\/\//i.test(u) ? u : "";
    }
    return "https://dlang-supplemental.github.io/.well-known/identity/mark/1.svg";
  };

  const copyTemplate = async () => {
    try {
      await navigator.clipboard.writeText(IDENTITY_TEMPLATE);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {}
  };

  return (
    <section
      style="max-width: 780px; padding: 1.25rem 1.5rem; border: 1px solid #d5dae3; border-radius: 12px; background: #fff;"
      aria-labelledby="org-icon-settings-heading"
    >
      <header style="margin-bottom: 1rem;">
        <h2 id="org-icon-settings-heading" style="margin: 0 0 0.25rem;">
          Organization icon source
        </h2>
        <p style="margin: 0; color: #545c6b;">
          PackageHub never asks you to upload an icon file. Point your organization at an official HTTPS resource you control, and we verify and passively edge-cache it.
        </p>
      </header>

      <div
        role="tablist"
        aria-label="Icon source method"
        style="display: inline-flex; gap: 0.4rem; padding: 0.25rem; border-radius: 8px; background: #eef1f6; margin-bottom: 1.25rem;"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode() === "identity"}
          onClick={() => setMode("identity")}
          style={`padding: 0.45rem 0.9rem; border-radius: 6px; border: 0; cursor: pointer; font-weight: 600; ${
            mode() === "identity" ? "background: #fff; color: #16191f; box-shadow: 0 1px 2px rgba(0,0,0,0.08);" : "background: transparent; color: #545c6b;"
          }`}
        >
          Identity manifest (Recommended)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode() === "direct"}
          onClick={() => setMode("direct")}
          style={`padding: 0.45rem 0.9rem; border-radius: 6px; border: 0; cursor: pointer; font-weight: 600; ${
            mode() === "direct" ? "background: #fff; color: #16191f; box-shadow: 0 1px 2px rgba(0,0,0,0.08);" : "background: transparent; color: #545c6b;"
          }`}
        >
          Direct URL (GitHub / HTTPS)
        </button>
      </div>

      {/* Hold outer min-height steady across option switches to prevent layout shift */}
      <div style="display: grid; grid-template-columns: 1fr 220px; gap: 1.25rem; align-items: start; min-height: 360px;">
        <div>
          <label style="display: block; font-weight: 600; margin-bottom: 0.35rem;" for="org-name">
            Organization display name
          </label>
          <input
            id="org-name"
            type="text"
            value={orgName()}
            onInput={(e) => setOrgName(e.currentTarget.value)}
            style="width: 100%; padding: 0.55rem 0.75rem; border: 1px solid #d5dae3; border-radius: 8px; margin-bottom: 1rem; box-sizing: border-box;"
          />

          <Show
            when={mode() === "identity"}
            fallback={
              <div>
                <label style="display: block; font-weight: 600; margin-bottom: 0.35rem;" for="direct-icon-url">
                  Official image URL
                </label>
                <input
                  id="direct-icon-url"
                  type="url"
                  value={directUrl()}
                  onInput={(e) => setDirectUrl(e.currentTarget.value)}
                  placeholder="https://raw.githubusercontent.com/<org>/.github/main/profile/logo.svg"
                  style="width: 100%; padding: 0.55rem 0.75rem; border: 1px solid #d5dae3; border-radius: 8px; margin-bottom: 0.75rem; box-sizing: border-box;"
                />
                <p style="margin: 0 0 0.75rem; font-size: 0.9rem; color: #545c6b;">
                  Works with raw files in your GitHub repository or your GitHub org avatar (<code>https://github.com/&lt;org&gt;.png?size=128</code>). PackageHub caches it passively with SVG sandboxing.
                </p>
                <p style="margin: 0; font-size: 0.88rem; color: #545c6b;">
                  Prefer SHA-256 verification and automatic role discovery? Switch to the{" "}
                  <a href="https://docs.devcentr.org/identity/" target="_blank" rel="noopener noreferrer">
                    Identity manifest standard
                  </a>
                  .
                </p>
              </div>
            }
          >
            <div>
              <label style="display: block; font-weight: 600; margin-bottom: 0.35rem;" for="identity-manifest-url">
                Identity manifest URL (<code>/.well-known/identity.json</code>)
              </label>
              <input
                id="identity-manifest-url"
                type="url"
                value={manifestUrl()}
                onInput={(e) => setManifestUrl(e.currentTarget.value)}
                placeholder="https://your-org.example/.well-known/identity.json"
                style="width: 100%; padding: 0.55rem 0.75rem; border: 1px solid #d5dae3; border-radius: 8px; margin-bottom: 0.65rem; box-sizing: border-box;"
              />
              <p style="margin: 0 0 0.65rem; font-size: 0.9rem; color: #545c6b;">
                Preferred standard (<a href="https://docs.devcentr.org/identity/" target="_blank" rel="noopener noreferrer">DevCentr Identity spec v1</a>). PackageHub resolves the <code>mark</code> slot, checks the lowercase hex <code>sha256</code> digest, and passively caches the verified icon.
              </p>
              <div style="position: relative;">
                <pre style="margin: 0; padding: 0.75rem; background: #f0f2f6; border: 1px solid #d5dae3; border-radius: 8px; font-size: 0.78rem; overflow-x: auto; max-height: 170px;">
                  <code>{IDENTITY_TEMPLATE}</code>
                </pre>
                <button
                  type="button"
                  onClick={copyTemplate}
                  style="position: absolute; top: 8px; right: 8px; padding: 0.25rem 0.6rem; font-size: 0.78rem; border: 1px solid #d5dae3; border-radius: 6px; background: #fff; cursor: pointer;"
                >
                  {copied() ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          </Show>
        </div>

        <aside style="padding: 0.9rem; border: 1px solid #d5dae3; border-radius: 10px; background: #f7f8fa;">
          <p style="margin: 0 0 0.6rem; font-size: 0.82rem; font-weight: 600; color: #545c6b;">
            Card badge preview
          </p>
          <div style="padding: 0.7rem; background: #fff; border: 1px solid #d5dae3; border-radius: 8px; display: flex; align-items: flex-start; gap: 0.6rem;">
            <div style="width: 30px; height: 30px; border-radius: 7px; border: 1.5px solid #c4cad4; flex-shrink: 0;" />
            <div style="flex: 1; min-width: 0;">
              <div style="font-weight: 650; font-size: 0.92rem; line-height: 1.2;">dew</div>
              <div style="font-size: 0.76rem; color: #545c6b;">D · BSL-1.0</div>
            </div>
            <span
              title={mode() === "identity" ? `Published by ${orgName()} (Identity verified)` : `Published by ${orgName()}`}
              style={`width: 26px; height: 26px; border-radius: 6px; padding: 2px; box-sizing: border-box; display: grid; place-items: center; background: #fff; border: 1px solid ${
                mode() === "identity" ? "#0f766e" : "#d5dae3"
              }; flex-shrink: 0;`}
            >
              <Show when={previewUrl()} fallback={<span style="font-size: 0.65rem; color: #545c6b;">—</span>}>
                <img src={previewUrl()} alt={orgName()} width="20" height="20" style="width: 100%; height: 100%; object-fit: contain; display: block;" />
              </Show>
            </span>
          </div>
          <p style="margin: 0.65rem 0 0; font-size: 0.78rem; color: #545c6b;">
            {mode() === "identity" ? "Verified via /.well-known/identity.json (SHA-256 checked)" : "Passively cached from official HTTPS URL"}
          </p>
        </aside>
      </div>
    </section>
  );
}
