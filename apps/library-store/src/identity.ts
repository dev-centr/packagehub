/**
 * Web-standard resolver for DevCentr Identity spec "1" (`/.well-known/identity.json`).
 * Mirrors `dev-centr/identity/reference/resolve.mjs` using Web Crypto (`crypto.subtle`)
 * so it runs natively inside Cloudflare Workers with zero Node dependencies.
 */

export const IDENTITY_SPEC = "1";
export const FIXED_ROLES = ["mark", "wordmark", "lockup", "app-icon"] as const;
export const COLORWAYS = ["full", "mono", "on-light", "on-dark"] as const;
export const DEFAULT_COLORWAY = "full";

const SHA256_RE = /^[0-9a-f]{64}$/;

export type IdentityRole = (typeof FIXED_ROLES)[number];
export type IdentityColorway = (typeof COLORWAYS)[number];

export interface IdentityVariant {
  id: string;
  tag: string;
  mediaType: string;
  url: string;
  sha256: string;
  default?: boolean;
}

export interface IdentitySlot {
  id: string;
  role: string;
  colorway?: IdentityColorway;
  variants: IdentityVariant[];
}

export interface IdentityDocument {
  spec: string;
  name: string;
  url: string;
  use: { default: string; note?: Record<string, string> };
  resources: IdentitySlot[];
  includes?: { id: string; name: string; relation: string; url: string }[];
}

export interface ResolvedIdentity {
  ok: true;
  slot: IdentitySlot;
  variant: IdentityVariant;
}

export interface IdentityFailure {
  ok: false;
  error: string;
}

function isHttps(value: unknown): value is string {
  return typeof value === "string" && value.startsWith("https://");
}

function colorwayOf(slot: IdentitySlot): string {
  return slot.colorway ? slot.colorway : DEFAULT_COLORWAY;
}

function findSlot(list: IdentitySlot[], role: string, colorway: string): IdentitySlot | null {
  return list.find((s) => s && s.role === role && colorwayOf(s) === colorway) ?? null;
}

export async function sha256Hex(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const copy = new Uint8Array(buf.byteLength);
  copy.set(buf);
  const digest = await crypto.subtle.digest("SHA-256", copy);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function validateIdentityDoc(doc: unknown): { ok: true; doc: IdentityDocument } | IdentityFailure {
  const errors: string[] = [];
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) {
    return { ok: false, error: "document must be an object" };
  }
  const d = doc as Record<string, unknown>;
  if (d.spec !== IDENTITY_SPEC) errors.push("spec");
  if (typeof d.name !== "string" || d.name === "") errors.push("name");
  if (!isHttps(d.url)) errors.push("url");
  const use = d.use as Record<string, unknown> | undefined;
  if (!use || typeof use !== "object" || typeof use.default !== "string" || use.default === "") {
    errors.push("use.default");
  }
  if (!Array.isArray(d.resources)) {
    errors.push("resources");
  } else {
    d.resources.forEach((rawSlot, index) => {
      if (!rawSlot || typeof rawSlot !== "object") {
        errors.push(`resources[${index}]`);
        return;
      }
      const slot = rawSlot as Record<string, unknown>;
      if (typeof slot.id !== "string" || slot.id === "") errors.push(`resources[${index}].id`);
      if (typeof slot.role !== "string" || slot.role === "") errors.push(`resources[${index}].role`);
      if (slot.colorway !== undefined && !(COLORWAYS as readonly string[]).includes(String(slot.colorway))) {
        errors.push(`resources[${index}].colorway`);
      }
      if (!Array.isArray(slot.variants) || slot.variants.length === 0) {
        errors.push(`resources[${index}].variants`);
        return;
      }
      let defaults = 0;
      slot.variants.forEach((rawV, vIdx) => {
        const at = `resources[${index}].variants[${vIdx}]`;
        if (!rawV || typeof rawV !== "object") {
          errors.push(at);
          return;
        }
        const v = rawV as Record<string, unknown>;
        if (typeof v.id !== "string" || v.id === "") errors.push(`${at}.id`);
        if (typeof v.tag !== "string" || v.tag === "") errors.push(`${at}.tag`);
        if (typeof v.mediaType !== "string" || v.mediaType === "") errors.push(`${at}.mediaType`);
        if (!isHttps(v.url)) errors.push(`${at}.url`);
        if (typeof v.sha256 !== "string" || !SHA256_RE.test(v.sha256)) errors.push(`${at}.sha256`);
        if (v.default === true) defaults += 1;
        else if (v.default !== undefined && v.default !== false) errors.push(`${at}.default`);
      });
      if (defaults > 1) errors.push(`resources[${index}].default`);
    });
  }
  if (errors.length) return { ok: false, error: errors.join(", ") };
  return { ok: true, doc: d as unknown as IdentityDocument };
}

/**
 * Resolve a slot & default variant per Identity spec "1":
 * 1. Requested fixed role + colorway.
 * 2. Same role + colorway `full`.
 * 3. `use.default` (if fixed role), preferring colorway `full`.
 * Within the slot: `default: true`, otherwise `variants[0]`.
 */
export function resolveIdentitySlot(
  doc: IdentityDocument,
  opts: { role?: string; colorway?: string; variantId?: string; tag?: string } = {},
): ResolvedIdentity | IdentityFailure {
  const role = opts.role || "mark";
  if (!(FIXED_ROLES as readonly string[]).includes(role)) {
    return { ok: false, error: "unknown role" };
  }
  const colorway = opts.colorway || DEFAULT_COLORWAY;
  const known = (doc.resources ?? []).filter(
    (s) => s && (FIXED_ROLES as readonly string[]).includes(s.role),
  );
  let slot = findSlot(known, role, colorway);
  if (!slot && colorway !== DEFAULT_COLORWAY) slot = findSlot(known, role, DEFAULT_COLORWAY);
  if (!slot) {
    const fallback = doc.use?.default;
    if (typeof fallback === "string" && (FIXED_ROLES as readonly string[]).includes(fallback)) {
      slot = findSlot(known, fallback, DEFAULT_COLORWAY) || known.find((s) => s.role === fallback) || null;
    }
  }
  if (!slot) return { ok: false, error: "no matching slot" };
  const variants = Array.isArray(slot.variants) ? slot.variants.filter(Boolean) : [];
  if (!variants.length) return { ok: false, error: "empty variants" };

  let variant: IdentityVariant | undefined;
  if (opts.variantId || opts.tag) {
    variant = variants.find(
      (v) => (!opts.variantId || v.id === opts.variantId) && (!opts.tag || v.tag === opts.tag),
    );
    if (!variant) return { ok: false, error: "variant not found" };
  } else {
    variant = variants.find((v) => v.default === true) ?? variants[0];
  }
  return { ok: true, slot, variant };
}
