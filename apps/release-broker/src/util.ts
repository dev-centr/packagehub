export const nowIso = (d: Date = new Date()): string => d.toISOString();

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data, null, 2) + "\n", {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });
}

/** "v1.2.3" -> "1.2.3", "pkg@1.2.3" -> "1.2.3", "release-2.0" -> "2.0". Null when the tag has no version. */
export function versionFromTag(tag: string): string | null {
  let t = tag.trim();
  const at = t.lastIndexOf("@");
  if (at > 0) t = t.slice(at + 1);
  t = t.replace(/^release-/i, "").replace(/^v(?=\d)/i, "");
  return /^\d+(\.\d+)*([-+][0-9A-Za-z.+-]*)?$/.test(t) ? t : null;
}

/** A subscription's rolling line ("0.5", "4") matches the version "0.5.13" or "4.3.9". No line matches all. */
export function lineMatches(line: string | null | undefined, version: string | null): boolean {
  if (!line) return true;
  if (!version) return false;
  const l = line.trim().replace(/^v/i, "");
  const core = version.split(/[-+]/)[0];
  return core === l || core.startsWith(l + ".");
}

export function isPrereleaseVersion(version: string | null): boolean {
  return !!version && version.split("+")[0].includes("-");
}

export function parseOwners(value: string | undefined): Set<string> {
  return new Set(
    (value ?? "")
      .split(/[\s,]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function ownerOf(fullName: string): string {
  return fullName.split("/")[0].toLowerCase();
}

export function errorText(e: unknown): string {
  return (e instanceof Error ? e.message : String(e)).slice(0, 500);
}

export function escapeHtml(s: unknown): string {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
