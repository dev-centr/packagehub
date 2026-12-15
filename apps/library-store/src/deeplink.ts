/**
 * Deep links into the DevCentr desktop apps.
 *
 *   libtoolbox://library/<ecosystem>/<id>   Library Toolbox opens that library's page
 *   packagehub://library/<ecosystem>/<id>   reserved for the PackageHub desktop app
 *
 * <id> is the catalog id (lowercase letters, digits, "-", "_" and "."), so it needs no escaping.
 */
export const ID_PATTERN = /^[a-z0-9][a-z0-9._-]{0,79}$/;

export function libtoolboxLink(ecosystem: string, id: string): string {
  return `libtoolbox://library/${encodeURIComponent(ecosystem)}/${encodeURIComponent(id)}`;
}

export function packagehubLink(ecosystem: string, id: string): string {
  return `packagehub://library/${encodeURIComponent(ecosystem)}/${encodeURIComponent(id)}`;
}
