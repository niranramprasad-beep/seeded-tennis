"use client";

import { Suspense } from "react";
import type { CatalogCounts } from "@/lib/db/schools";
import { SeededPricingView } from "./seeded-pricing-view";

// /pricing is Board 19 (docs/DESIGN_MOCKUP_SPEC_V2.md). The checkout wiring
// lives in use-plan-checkout.ts.
export function PricingView({ counts }: { counts: CatalogCounts }) {
  // Suspense: the view reads ?checkout= (useSearchParams) to resume a plan
  // picked before sign-up (lib/plan-intent.ts).
  return (
    <Suspense fallback={null}>
      <SeededPricingView counts={counts} />
    </Suspense>
  );
}
