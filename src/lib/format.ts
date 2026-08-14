/** Hostname match for a tracked domain (www-insensitive). */
export function urlMatchesDomain(url: string, domain: string): boolean {
  const target = domain.replace(/^www\./i, "").toLowerCase();
  try {
    const host = new URL(url).hostname.replace(/^www\./i, "").toLowerCase();
    return host === target || host.endsWith(`.${target}`);
  } catch {
    return url.toLowerCase().includes(target);
  }
}

/** Path-only display for ranking URLs, e.g. /our-services/ */
export function urlToPath(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.pathname || "/";
  } catch {
    return url;
  }
}

export function formatOrganicPosition(
  position: number | null,
  checkedDepth: number,
): string {
  if (position != null) return String(position);
  const depth = checkedDepth > 0 ? checkedDepth : 0;
  if (depth === 0) return "Not found";
  return `Not in top ${depth}`;
}
