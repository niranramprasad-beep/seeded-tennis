// What every successful sign-in does once Supabase holds a session: Google's
// /auth/callback, /auth/complete when the profile already exists, and email
// + password sign-in on /login. The decision is postSignInRoute
// (./post-sign-in.ts, pure and tested); this file carries it out, with its
// effects passed in so oauth-landing.test.ts can walk it.
//
// Order matters, and is the same on every path: load the player, write any
// quiz answers kept from before sign-in, hand the player to beginSession,
// THEN navigate. PlayerProvider decides "signed in" from its first hydrate()
// plus beginSession(); it deliberately ignores a SIGNED_IN event while the
// tab shows nobody (authEventAction in lib/session-identity.ts). A path that
// navigates without beginSession lands under the public header, and a
// signed-in-only page then sends the person to /login (2026-12-06).

import type { Player } from "@/lib/types";
import type { SignupRoleIntent } from "@/lib/config/auth";
import type { DiagnosticAnswers } from "@/lib/onboarding/diagnostic";
import type { SaveDiagnosticResult } from "@/lib/onboarding/save-diagnostic";
import { postSignInRoute, type PendingQuiz } from "./post-sign-in";

export interface OAuthLandingDeps {
  /** The signed-in user's Seeded player, or null when there is no profile row
   * yet (a Google SIGN-UP). A failed read is treated as null, as before this
   * change: /auth/complete checks again. */
  loadPlayer: () => Promise<Player | null>;
  /** PlayerProvider's beginSession. */
  beginSession: (player: Player) => void;
  /** Quiz answers this browser kept from before sign-in (sessionStorage). */
  readPending?: () => DiagnosticAnswers | null;
  clearPending?: () => void;
  /** Writes quiz answers to the signed-in account. */
  saveQuiz?: (answers: DiagnosticAnswers) => Promise<SaveDiagnosticResult>;
}

/**
 * Where a signed-in player goes when nothing asked for a page: a parent to
 * /family, a player who has not finished onboarding to /onboarding,
 * everyone else to /today.
 */
export function homeFor(player: Pick<Player, "role" | "onboarded">): string {
  if (player.role === "parent") return "/family";
  return player.onboarded ? "/today" : "/onboarding";
}

/** /auth/complete, carrying `next` and the sign-up page's role (both
 * optional, both already validated by the caller). */
export function completePathFor(
  completePath: string,
  next: string | null,
  role: SignupRoleIntent | null = null
): string {
  const query = new URLSearchParams();
  if (next) query.set("next", next);
  if (role) query.set("role", role);
  const qs = query.toString();
  return qs ? `${completePath}?${qs}` : completePath;
}

/** True when kept answers hold what a player's profile needs. */
export function pendingQuizOf(a: DiagnosticAnswers | null): PendingQuiz | null {
  if (!a) return null;
  return {
    role: a.role,
    complete: a.role === "player" && a.gender != null && a.gradYear != null && a.birthYear != null,
  };
}

export interface LandingResult {
  /** Where to navigate. */
  path: string;
  /** A sentence to show instead of navigating (the quiz answers did not
   * save). The session is already started; the caller offers `path`. */
  error?: string;
}

/**
 * Carries out postSignInRoute for a browser that holds a session. Starts the
 * session (beginSession) on every path that has a profile, before returning.
 */
export async function landAfterSignIn(
  deps: OAuthLandingDeps,
  next: string | null,
  completePath: string,
  role: SignupRoleIntent | null = null
): Promise<LandingResult> {
  const player = await deps.loadPlayer().catch(() => null);
  const pendingAnswers = deps.readPending?.() ?? null;
  const route = postSignInRoute({
    session: true,
    profile: player ? { role: player.role === "parent" ? "parent" : "player", onboarded: player.onboarded } : null,
    pending: pendingQuizOf(pendingAnswers),
    next,
    completePath,
  });

  switch (route.kind) {
    case "not-signed-in":
      // Unreachable (session: true above); kept so the switch is total.
      return { path: "/login?authError=incomplete" };
    case "finish-profile":
      // No profile: /auth/complete reads the kept answers itself.
      return { path: completePathFor(completePath, next, role) };
    case "save-quiz": {
      if (!deps.saveQuiz || !pendingAnswers) {
        deps.beginSession(player!);
        return { path: route.path };
      }
      const saved = await deps.saveQuiz(pendingAnswers);
      deps.clearPending?.();
      deps.beginSession(saved.player ?? player!);
      if (!saved.ok) return { path: route.path, error: saved.error };
      return { path: route.path };
    }
    case "go":
      if (route.dropPending) deps.clearPending?.();
      deps.beginSession(player!);
      return { path: route.path };
  }
}

/** Where to send the browser after Google. Calls beginSession first for a
 * returning user. Kept as a string-returning wrapper for the callback. */
export async function landAfterOAuth(
  deps: OAuthLandingDeps,
  next: string | null,
  completePath: string,
  /** Which sign-up page the Google button was on. Used only for a NEW user;
   * a returning user's profile decides. */
  role: SignupRoleIntent | null = null
): Promise<string> {
  return (await landAfterSignIn(deps, next, completePath, role)).path;
}
