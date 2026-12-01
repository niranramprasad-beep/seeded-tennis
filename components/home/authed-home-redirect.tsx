"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { usePlayer } from "@/lib/context/player-context";

// The marketing homepage is public (no AuthGate), so a signed-in visitor
// could otherwise land on it and see signup CTAs for an account they
// already have. Bounce them to their real workspace instead — same
// player/parent split used everywhere else (login-form, AuthGate). Renders
// nothing; if the destination page itself needs an onboarding redirect,
// its own AuthGate already handles that, so this doesn't duplicate that
// check. Players land on /today, parents on /family.
//
// A player who has NOT finished onboarding stays on the homepage (Herdy,
// 2026-12-01). Bouncing them to /today only made /today's AuthGate bounce
// them on to /onboarding, so a half-signed-up account could never see the
// homepage at all. The diagnostic is one click away in the header.
export function homeRedirectFor(player: { role?: string | null; onboarded?: boolean }): string | null {
  if (player.role === "parent") return "/family";
  return player.onboarded ? "/today" : null;
}

export function AuthedHomeRedirect() {
  const { isAuthed, hydrated, player } = usePlayer();
  const router = useRouter();

  useEffect(() => {
    if (!hydrated || !isAuthed) return;
    const to = homeRedirectFor({ role: player.role, onboarded: player.onboarded });
    if (to) router.replace(to);
  }, [hydrated, isAuthed, player.role, player.onboarded, router]);

  return null;
}
