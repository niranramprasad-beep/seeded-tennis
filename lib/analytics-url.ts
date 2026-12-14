// What Vercel Web Analytics and Speed Insights are allowed to learn about a
// page: its origin and path. Never the query string, never the fragment
// (Niran, 2026-12-13).
//
// A visitor's UTR, team type and grad year used to travel in the address
// (/schools?utr=9.4&…). They no longer do (lib/fit-inputs.ts), but an old
// bookmark still can for the instant before the page cleans its address,
// and other query strings are no analytics tool's business either
// (?compare=…, ?next=…, a sign-in code). Google Analytics has had the same
// rule since PR #110 (lib/ga-privacy.ts); this is the same rule for the two
// Vercel scripts, applied in their `beforeSend`.

/** A URL cut down to origin + path. A relative or unparseable one loses
 *  everything from its first "?" or "#". */
export function analyticsUrl(url: string): string {
  try {
    const u = new URL(url);
    return `${u.origin}${u.pathname}`;
  } catch {
    return url.split(/[?#]/)[0];
  }
}

/** The `beforeSend` both Vercel scripts get: the same event with its URL
 *  cut down. Every other field is left as the script made it. */
export function withoutQuery<E extends { url: string }>(event: E): E {
  return { ...event, url: analyticsUrl(event.url) };
}
