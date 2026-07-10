/**
 * Parses a Shopify-style Link response header into named URL strings.
 *
 * Shopify's format (quotes are required — a common gotcha):
 *   <https://…?page_info=TOKEN>; rel="next", <https://…?page_info=TOKEN2>; rel="previous"
 *
 * Returns { next: string|null, previous: string|null }.
 * Works in both Node (for tests) and Google Apps Script (no DOM required).
 */
export function parseLinkHeader(headerValue) {
  const result = { next: null, previous: null };
  if (!headerValue) return result;

  // Split on commas that precede a '<', so we don't split on commas inside URLs.
  const parts = headerValue.split(/,\s*(?=<)/);

  for (const part of parts) {
    // Must match rel="next" or rel="previous" with double-quotes — Shopify always uses them.
    const urlMatch = part.match(/<([^>]+)>/);
    const relMatch = part.match(/rel="([^"]+)"/);
    if (!urlMatch || !relMatch) continue;

    const url = urlMatch[1];
    const rel = relMatch[1];
    if (rel === 'next') result.next = url;
    else if (rel === 'previous') result.previous = url;
  }

  return result;
}
