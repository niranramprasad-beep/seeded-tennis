"use client";

import Link from "next/link";
import { usePlayer } from "@/lib/context/player-context";
import { seededLinkButtonClass } from "@/components/seeded/ui/button";

// The sample report's header CTA. A signed-in visitor already has an account
// (22 Nov consult: the header offered them a sign-up), so they get a way
// back to their own screen instead. Before the session check resolves it
// renders the signed-out CTA, same as the server HTML — no layout shift:
// both are one 44px link with the same minimum width, so the swap never
// moves the header around it.
export function SampleReportCta() {
  const { isAuthed, hydrated, player } = usePlayer();
  if (hydrated && isAuthed) {
    const href = player.role === "parent" ? "/family" : "/today";
    return (
      <Link
        href={href}
        className={seededLinkButtonClass("secondary", "min-w-[212px]")}
      >
        {player.role === "parent" ? "Back to Family" : "Back to Today"}
      </Link>
    );
  }
  return (
    <Link
      href="/onboarding"
      className={seededLinkButtonClass("primary", "min-w-[212px]")}
    >
      Get my free fit report
    </Link>
  );
}
