/**
 * Inline SVG icons, brand mark, and flow diagram for the release broker status pages.
 * GitHub, npm and D (DUB) marks: Simple Icons (https://simpleicons.org), CC0-1.0. The marks remain
 * trademarks of their owners. Webhook, poll, KDL, topic, and flow glyphs are drawn for this project.
 */
const svg = (title: string, body: string) =>
  `<svg class="icon" viewBox="0 0 24 24" width="16" height="16" role="img" aria-label="${title}" fill="currentColor"><title>${title}</title>${body}</svg>`;

export const ICONS = {
  github: svg("GitHub", "<path d=\"M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12\"/>"),
  npm: svg("npm", "<path d=\"M1.763 0C.786 0 0 .786 0 1.763v20.474C0 23.214.786 24 1.763 24h20.474c.977 0 1.763-.786 1.763-1.763V1.763C24 .786 23.214 0 22.237 0zM5.13 5.323l13.837.019-.009 13.836h-3.464l.01-10.382h-3.456L12.04 19.17H5.113z\"/>"),
  dub: svg("DUB (D language)", "<path d=\"M22.635 3.883a1.364 1.25 0 0 0-1.363 1.25 1.364 1.25 0 0 0 1.363 1.25A1.364 1.25 0 0 0 24 5.133a1.364 1.25 0 0 0-1.365-1.25zm-16.004.418-6.027.008c-.026 0-.051-.003-.076 0-.296.036-.527.273-.528.558l.018 14.574c0 .22.06.676.682.676l5.58-.021c1.595-.003 2.664-.031 3.3-.112h.016a11.43 11.43 0 0 0 1.955-.469c1.22-.38 2.3-.944 3.23-1.697a7.854 7.854 0 0 0 2.114-2.562 6.716 6.716 0 0 0 .646-1.987 4.244 3.89 0 0 0 .26.028 4.244 3.89 0 0 0 4.244-3.89 4.244 3.89 0 0 0-4.244-3.89 4.244 3.89 0 0 0-2.9 1.082 8.838 8.838 0 0 0-2.25-1.355c-1.536-.65-3.536-.948-6.02-.943zm-.262 3.004c1.215-.003 2.079.034 2.569.101a7.32 7.32 0 0 1 1.617.436c.57.218 1.068.483 1.496.814 1.177.915 1.732 1.999 1.734 3.432.003 1.468-.534 2.611-1.68 3.57a5.582 5.582 0 0 1-1.177.742c-.409.19-.942.355-1.615.496-.636.128-1.6.2-2.856.202l-2.673.004-.012-9.793 2.598-.004z\"/>"),
  webhook: svg("Release webhook", '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
  poll: svg("Polled on a schedule", '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm-1 3v6l5 3 1-1.7-4-2.4V7z"/>'),
  kdl: svg("Declared in subscriptions.kdl", '<path d="M6 2h9l5 5v15H6zm8 1.5V8h4.5zM8 12h8v1.5H8zm0 3h8v1.5H8zm0 3h5v1.5H8z"/>'),
  topic: svg("Repository topic", '<path d="M3 3h8l10 10-8 8L3 11zm4 2.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"/>'),
} as const;

export type IconName = keyof typeof ICONS;

export const SUN_ICON =
  '<svg class="theme-icon icon-sun" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>';

export const MOON_ICON =
  '<svg class="theme-icon icon-moon" viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';

export const BRAND_MARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="32" height="32" aria-hidden="true"><defs><linearGradient id="phTile" x1="18" y1="2" x2="110" y2="126" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#2F5BD3"/><stop offset="0.5" stop-color="#2449BA"/><stop offset="1" stop-color="#1B378C"/></linearGradient><linearGradient id="phRim" x1="64" y1="1" x2="64" y2="127" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#7BA3FA" stop-opacity="0.72"/><stop offset="0.45" stop-color="#6D93F2" stop-opacity="0.24"/><stop offset="1" stop-color="#0F205C" stop-opacity="0.62"/></linearGradient><linearGradient id="phTop" x1="22" y1="8" x2="106" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#EEF4FF"/></linearGradient><linearGradient id="phRight" x1="68" y1="38" x2="114" y2="118" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#DCE9FF"/><stop offset="1" stop-color="#A3C1FC"/></linearGradient><linearGradient id="phLeft" x1="14" y1="42" x2="60" y2="118" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#96B7FB"/><stop offset="1" stop-color="#6D93F2"/></linearGradient><clipPath id="phCoreClip"><path d="M 62.4 46.72 A 3.2 3.2 0 0 1 65.6 46.72 L 78.16 53.98 A 3.2 3.2 0 0 1 79.76 56.75 L 79.76 71.25 A 3.2 3.2 0 0 1 78.16 74.02 L 65.6 81.28 A 3.2 3.2 0 0 1 62.4 81.28 L 49.84 74.02 A 3.2 3.2 0 0 1 48.24 71.25 L 48.24 56.75 A 3.2 3.2 0 0 1 49.84 53.98 L 62.4 46.72 Z"/></clipPath></defs><rect width="128" height="128" rx="28" fill="url(#phTile)"/><rect x="1" y="1" width="126" height="126" rx="27" fill="none" stroke="url(#phRim)" stroke-width="2"/><g transform="translate(64 64) scale(0.79) translate(-64 -64)"><path d="M 60.25 8.17 A 7.5 7.5 0 0 1 67.75 8.17 L 103.53 28.82 A 4.6 4.6 0 0 1 103.53 36.79 L 85.36 47.28 A 3.6 3.6 0 0 1 81.76 47.28 L 65.8 38.06 A 3.6 3.6 0 0 0 62.2 38.06 L 46.24 47.28 A 3.6 3.6 0 0 1 42.64 47.28 L 24.47 36.79 A 4.6 4.6 0 0 1 24.47 28.82 L 60.25 8.17 Z" fill="url(#phTop)"/><path d="M 114.23 88.67 A 7.5 7.5 0 0 1 110.48 95.17 L 74.7 115.82 A 4.6 4.6 0 0 1 67.8 111.84 L 67.8 90.86 A 3.6 3.6 0 0 1 69.6 87.74 L 85.56 78.53 A 3.6 3.6 0 0 0 87.36 75.41 L 87.36 56.98 A 3.6 3.6 0 0 1 89.16 53.86 L 107.33 43.37 A 4.6 4.6 0 0 1 114.23 47.36 L 114.23 88.67 Z" fill="url(#phRight)"/><path d="M 17.52 95.17 A 7.5 7.5 0 0 1 13.77 88.67 L 13.77 47.36 A 4.6 4.6 0 0 1 20.67 43.37 L 38.84 53.86 A 3.6 3.6 0 0 1 40.64 56.98 L 40.64 75.41 A 3.6 3.6 0 0 0 42.44 78.53 L 58.4 87.74 A 3.6 3.6 0 0 1 60.2 90.86 L 60.2 111.84 A 4.6 4.6 0 0 1 53.3 115.82 L 17.52 95.17 Z" fill="url(#phLeft)"/><g clip-path="url(#phCoreClip)"><path d="M 64 64 L 47.37 54.4 L 64 44.8 L 80.63 54.4 Z" fill="#FFFFFF"/><path d="M 64 64 L 80.63 54.4 L 80.63 73.6 L 64 83.2 Z" fill="#DCE9FF"/><path d="M 64 64 L 64 83.2 L 47.37 73.6 L 47.37 54.4 Z" fill="#9BBBFB"/></g></g></svg>`;

/**
 * Accessible, theme-aware 3-stage pipeline diagram explaining what the Release Broker does.
 * Uses CSS custom properties so it automatically matches light and dark themes with zero JS.
 */
export const FLOW_DIAGRAM_SVG = `<svg class="flow-svg" viewBox="0 0 880 184" role="img" aria-label="How PackageHub Release Broker connects upstream releases to subscriber repositories" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="flowArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M1 1.5L8.5 5L1 8.5" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    </marker>
    <marker id="flowArrowMuted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
      <path d="M1 1.5L8.5 5L1 8.5" fill="none" stroke="var(--muted)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
    </marker>
  </defs>

  <!-- Stage 1: Upstream releases -->
  <text x="128" y="20" text-anchor="middle" font-size="11" font-weight="650" letter-spacing="0.06em" fill="var(--muted)">1. UPSTREAM RELEASES</text>
  <rect x="16" y="34" width="224" height="60" rx="10" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.25"/>
  <circle cx="38" cy="64" r="10" fill="var(--surface-2)" stroke="var(--border)" stroke-width="1"/>
  <path d="M39.2 58.6 33.8 65h4.2l-.7 5.2 5.4-6.4h-4.2z" fill="var(--accent)"/>
  <text x="58" y="60" font-size="13.5" font-weight="650" fill="var(--text)">GitHub Releases</text>
  <text x="58" y="78" font-size="11.5" fill="var(--muted)">Instant release webhook</text>

  <rect x="16" y="106" width="224" height="60" rx="10" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.25"/>
  <circle cx="38" cy="136" r="10" fill="var(--surface-2)" stroke="var(--border)" stroke-width="1"/>
  <path d="M38 130.5v5.8l3.6 2.1" fill="none" stroke="var(--muted)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="58" y="132" font-size="13.5" font-weight="650" fill="var(--text)">npm &amp; DUB Packages</text>
  <text x="58" y="150" font-size="11.5" fill="var(--muted)">Checked every 15 minutes</text>

  <!-- Connectors 1 -> 2 -->
  <path d="M240 64 C272 64, 272 86, 304 86" fill="none" stroke="var(--accent)" stroke-width="2" marker-end="url(#flowArrow)"/>
  <path d="M240 136 C272 136, 272 114, 304 114" fill="none" stroke="var(--muted)" stroke-width="1.6" stroke-dasharray="5 4" marker-end="url(#flowArrowMuted)"/>

  <!-- Stage 2: Release Broker -->
  <text x="440" y="20" text-anchor="middle" font-size="11" font-weight="650" letter-spacing="0.06em" fill="var(--accent)">2. RELEASE BROKER</text>
  <rect x="308" y="42" width="264" height="116" rx="12" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="2"/>
  <text x="440" y="72" text-anchor="middle" font-size="15" font-weight="700" fill="var(--text)">PackageHub Broker</text>
  <text x="440" y="94" text-anchor="middle" font-size="12" fill="var(--muted)">Matches .github/subscriptions.kdl</text>
  <text x="440" y="112" text-anchor="middle" font-size="12" fill="var(--muted)">Filters by version line (e.g. 1.x)</text>
  <rect x="342" y="124" width="196" height="22" rx="11" fill="var(--surface)" stroke="var(--border)" stroke-width="1"/>
  <text x="440" y="139" text-anchor="middle" font-size="10.8" font-weight="600" fill="var(--link)">Short-lived App tokens · no PATs</text>

  <!-- Connectors 2 -> 3 -->
  <path d="M572 86 C604 86, 604 64, 636 64" fill="none" stroke="var(--accent)" stroke-width="2" marker-end="url(#flowArrow)"/>
  <path d="M572 114 C604 114, 604 136, 636 136" fill="none" stroke="var(--accent)" stroke-width="2" marker-end="url(#flowArrow)"/>
  <text x="604" y="48" text-anchor="middle" font-size="10" font-weight="600" fill="var(--muted)">dispatch</text>

  <!-- Stage 3: Subscriber repos -->
  <text x="752" y="20" text-anchor="middle" font-size="11" font-weight="650" letter-spacing="0.06em" fill="var(--muted)">3. YOUR SUBSCRIBER REPOS</text>
  <rect x="640" y="34" width="224" height="60" rx="10" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.25"/>
  <circle cx="662" cy="64" r="10" fill="var(--surface-2)" stroke="var(--border)" stroke-width="1"/>
  <path d="M658 64l2.8 2.8 5.2-5.4" fill="none" stroke="var(--ok)" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="682" y="60" font-size="13.5" font-weight="650" fill="var(--text)">Docs Hubs &amp; Sites</text>
  <text x="682" y="78" font-size="11.5" fill="var(--muted)">Triggers rebuild automatically</text>

  <rect x="640" y="106" width="224" height="60" rx="10" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.25"/>
  <circle cx="662" cy="136" r="10" fill="var(--surface-2)" stroke="var(--border)" stroke-width="1"/>
  <path d="M658 136l2.8 2.8 5.2-5.4" fill="none" stroke="var(--ok)" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="682" y="132" font-size="13.5" font-weight="650" fill="var(--text)">Apps, CI &amp; Taps</text>
  <text x="682" y="150" font-size="11.5" fill="var(--muted)">Runs repository_dispatch workflow</text>
</svg>`;
