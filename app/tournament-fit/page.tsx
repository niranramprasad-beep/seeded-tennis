import type { Metadata } from "next";
import { Suspense } from "react";
import { SeededTournamentFitView } from "@/components/seeded/tournament-fit/seeded-tournament-fit-view";

export const metadata: Metadata = {
  // The name the nav, ⌘K and /methodology use; the tab had an older name
  // (Niran, 2026-11-29).
  title: "Tournament checker — Seeded",
  description:
    "Decide if a tournament is worth entering. Seeded weighs the draw strength against your UTR, the cost per match, and the travel — then gives a clear verdict.",
};

export default function TournamentFitPage() {
  return (
    <>
      {/* The calculator reads a shared link's query params via
          useSearchParams (lib/tournament-fit-share.ts) — same Suspense
          requirement /events' page.tsx already has for its own tab
          deep-linking. */}
      <Suspense fallback={null}>
        <SeededTournamentFitView />
      </Suspense>
    </>
  );
}
