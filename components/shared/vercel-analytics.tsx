"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { withoutQuery } from "@/lib/analytics-url";

/**
 * Vercel Web Analytics and Speed Insights, told the page's path and nothing
 * after it: every page view and event passes through `withoutQuery`
 * (lib/analytics-url.ts) before it is sent. A client component because
 * `beforeSend` is a function, which a server layout cannot hand down.
 */
export function VercelAnalytics() {
  return (
    <>
      <Analytics beforeSend={withoutQuery} />
      <SpeedInsights beforeSend={withoutQuery} />
    </>
  );
}
