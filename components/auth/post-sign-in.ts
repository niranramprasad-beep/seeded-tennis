// Where a browser goes once Supabase says "signed in" — by Google or by
// email and password, new account or old. ONE decision, made from real
// state, never from which page the button was on.
//
// Why this exists (Niran, 2026-12-06, PR "Google sign-in after the quiz"):
// /auth/complete created a Google user's profile and then navigated WITHOUT
// starting the session. PlayerProvider still said "signed out", so /today's
// AuthGate sent a person who had just signed in back to /login, and the
// email sign-up form they tried next answered "already registered". The
// rule now: every success path decides here, and every success path starts
// the session before it navigates.
//
// Pure: no Supabase, no storage, no router. post-sign-in.test.ts walks it.

import { isResumeCheckoutPath } from "@/lib/plan-intent";

export interface PostSignInProfile {
  role: "player" | "parent";
  onboarded: boolean;
}

/** Quiz answers this browser kept from before sign-in. */
export interface PendingQuiz {
  role: "player" | "parent" | null;
  /** All the answers a profile needs (team, class year, birth year). */
  complete: boolean;
}

export interface PostSignInState {
  /** Supabase holds a session for this browser. */
  session: boolean;
  /** The Seeded profile row, or null when there is none yet. */
  profile: PostSignInProfile | null;
  /** Quiz answers given before sign-in, or null. */
  pending: PendingQuiz | null;
  /** A same-origin path the sign-in asked for, already made safe. */
  next: string | null;
  /** The page that finishes a profile (OAUTH_COMPLETE_PATH). */
  completePath: string;
}

export type PostSignInRoute =
  /** No session: nothing was signed in. The caller shows a message. */
  | { kind: "not-signed-in" }
  /** Signed in, no profile yet: finish it (birth year, team, family). */
  | { kind: "finish-profile"; path: string }
  /** Signed in, profile not onboarded, quiz answers waiting: write them to
   * the account, THEN go to `path`. */
  | { kind: "save-quiz"; path: string }
  /** Signed in and nothing to write: start the session and go. */
  | { kind: "go"; path: string; dropPending: boolean };

/** The finish-profile page, carrying `next` when there is one. */
export function finishProfilePath(completePath: string, next: string | null): string {
  return next ? `${completePath}?next=${encodeURIComponent(next)}` : completePath;
}

export function postSignInRoute(s: PostSignInState): PostSignInRoute {
  if (!s.session) return { kind: "not-signed-in" };
  if (!s.profile) return { kind: "finish-profile", path: finishProfilePath(s.completePath, s.next) };

  // A parent's quiz answers were about their player; a parent's own profile
  // never holds them (docs/DECISIONS.md, 2026-11-18).
  if (s.profile.role === "parent") {
    return { kind: "go", path: s.next ?? "/family", dropPending: s.pending !== null };
  }

  // Quiz done (already onboarded): their saved profile stands. Answers typed
  // again before signing in are not written over it.
  if (s.profile.onboarded) {
    return { kind: "go", path: s.next ?? "/today", dropPending: s.pending !== null };
  }

  // Quiz not done on the account, but finished in this browser: save it.
  if (s.pending?.role === "player" && s.pending.complete) {
    return { kind: "save-quiz", path: s.next ?? "/today" };
  }

  // Quiz not done anywhere: the quiz, with what the account already holds
  // filled in. A plan picked before sign-in still goes on to its checkout.
  if (s.next && isResumeCheckoutPath(s.next)) return { kind: "go", path: s.next, dropPending: false };
  return { kind: "go", path: "/onboarding", dropPending: false };
}
