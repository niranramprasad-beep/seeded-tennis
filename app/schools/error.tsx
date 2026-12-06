"use client";

import { RouteError } from "@/components/shared/route-error";

export default function SchoolsError({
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
      title="Couldn't load schools."
      description="Try again to browse the catalog."
      // /schools is public: the default "Back to Today" sent a signed-out
      // visitor to the sign-in page (2026-12-05).
      backHref="/"
      backLabel="Back home"
    />
  );
}
