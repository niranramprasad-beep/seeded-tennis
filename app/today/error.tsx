"use client";

import { RouteError } from "@/components/shared/route-error";

export default function TodayError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <RouteError
      error={error}
      reset={reset}
      title="Couldn't load Today."
      description="That's on us — try again, or check back in a moment."
      // Not "/": a signed-in player there is sent straight back to /today,
      // the page that just failed (2026-12-05).
      backHref="/plan"
      backLabel="Go to Plan"
    />
  );
}
