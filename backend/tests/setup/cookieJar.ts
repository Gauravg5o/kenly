export function extractCookieValue(
  setCookieHeaders: string[] | string | undefined,
  cookieName: string,
): string | null {
  if (!setCookieHeaders) {
    return null;
  }
  const headers = Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders];
  const prefix = `${cookieName}=`;

  for (const header of headers) {
    const firstSegment = header.split(';')[0]?.trim() ?? '';
    if (firstSegment.startsWith(prefix)) {
      return decodeURIComponent(firstSegment.slice(prefix.length));
    }
  }
  return null;
}

export function buildCookieHeader(cookies: Record<string, string | null>): string {
  return Object.entries(cookies)
    .filter((entry): entry is [string, string] => entry[1] !== null && entry[1].length > 0)
    .map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
    .join('; ');
}
