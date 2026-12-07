import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Player } from "@/lib/types";
import { emptyPlayer } from "@/lib/data/user";
import { EMPTY_ANSWERS, type DiagnosticAnswers } from "@/lib/onboarding/diagnostic";
import { postSignInRoute, type PostSignInState } from "./post-sign-in";
import { landAfterSignIn } from "./oauth-landing";

// The one decision every successful sign-in makes (Niran, 2026-12-06):
// quiz done -> Today; quiz not done -> the quiz, or the kept answers saved;
// no profile -> finish it; and never back to a sign-in or sign-up form.

const base: PostSignInState = {
  session: true,
  profile: null,
  pending: null,
  next: null,
  completePath: "/auth/complete",
};
const player = (onboarded: boolean) => ({ role: "player" as const, onboarded });
const finishedQuiz = { role: "player" as const, complete: true };

describe("postSignInRoute", () => {
  it("no session: nothing to route (the caller shows a message)", () => {
    expect(postSignInRoute({ ...base, session: false })).toEqual({ kind: "not-signed-in" });
  });

  it("(a) new user, quiz, then Google: no profile yet -> finish it, carrying ?next=", () => {
    expect(postSignInRoute({ ...base, pending: finishedQuiz })).toEqual({
      kind: "finish-profile",
      path: "/auth/complete",
    });
    expect(postSignInRoute({ ...base, next: "/today" })).toEqual({
      kind: "finish-profile",
      path: "/auth/complete?next=%2Ftoday",
    });
  });

  it("(b) returning Google user who finished the quiz -> Today (or ?next=)", () => {
    expect(postSignInRoute({ ...base, profile: player(true) })).toEqual({ kind: "go", path: "/today", dropPending: false });
    expect(postSignInRoute({ ...base, profile: player(true), next: "/schools" })).toEqual({
      kind: "go",
      path: "/schools",
      dropPending: false,
    });
  });

  it("(c) an account whose quiz is not done, with answers given before sign-in -> save them, then Today", () => {
    expect(postSignInRoute({ ...base, profile: player(false), pending: finishedQuiz })).toEqual({
      kind: "save-quiz",
      path: "/today",
    });
  });

  it("quiz not done and nothing kept -> the quiz itself", () => {
    expect(postSignInRoute({ ...base, profile: player(false) })).toEqual({ kind: "go", path: "/onboarding", dropPending: false });
    // ?next=/today is not "done": AuthGate would only bounce it to the quiz.
    expect(postSignInRoute({ ...base, profile: player(false), next: "/today" })).toEqual({
      kind: "go",
      path: "/onboarding",
      dropPending: false,
    });
    // Half-answered quiz: back to it (it is filled in from what was kept).
    expect(
      postSignInRoute({ ...base, profile: player(false), pending: { role: "player", complete: false } })
    ).toEqual({ kind: "go", path: "/onboarding", dropPending: false });
  });

  it("a plan picked before sign-in still goes on to its checkout", () => {
    const next = "/pricing?checkout=family&interval=yearly";
    expect(postSignInRoute({ ...base, profile: player(false), next })).toEqual({ kind: "go", path: next, dropPending: false });
    expect(postSignInRoute({ ...base, profile: player(true), next })).toEqual({ kind: "go", path: next, dropPending: false });
  });

  it("an onboarded account keeps its saved profile: answers typed again are dropped, not written over it", () => {
    expect(postSignInRoute({ ...base, profile: player(true), pending: finishedQuiz })).toEqual({
      kind: "go",
      path: "/today",
      dropPending: true,
    });
  });

  it("a parent goes to Family; their answers about a player are never written to their own profile", () => {
    expect(postSignInRoute({ ...base, profile: { role: "parent", onboarded: true }, pending: { role: "parent", complete: false } })).toEqual({
      kind: "go",
      path: "/family",
      dropPending: true,
    });
  });

  it("never sends a signed-in browser to a sign-in or sign-up page", () => {
    const profiles = [null, player(false), player(true), { role: "parent" as const, onboarded: true }];
    const pendings = [null, finishedQuiz, { role: "player" as const, complete: false }];
    const nexts = [null, "/today", "/schools", "/pricing?checkout=player&interval=monthly"];
    for (const profile of profiles)
      for (const pending of pendings)
        for (const next of nexts) {
          const r = postSignInRoute({ ...base, profile, pending, next });
          expect(r.kind).not.toBe("not-signed-in");
          if ("path" in r) expect(r.path).not.toMatch(/^\/(login|signup|parent-signup)/);
        }
  });
});

const answers: DiagnosticAnswers = {
  ...EMPTY_ANSWERS,
  role: "player",
  gender: "female",
  gradYear: 2029,
  birthYear: 2011,
  utrTodayText: "6.0",
};

describe("landAfterSignIn carries the route out in the right order", () => {
  it("saves kept quiz answers BEFORE starting the session and navigating", async () => {
    const order: string[] = [];
    const notDone: Player = { ...emptyPlayer, name: "Fake Player", onboarded: false };
    const done: Player = { ...notDone, onboarded: true };
    const landing = await landAfterSignIn(
      {
        loadPlayer: async () => (order.push("load"), notDone),
        beginSession: (p) => order.push(`begin:${p.onboarded}`),
        readPending: () => answers,
        clearPending: () => order.push("clear"),
        saveQuiz: async () => (order.push("save"), { ok: true, player: done }),
      },
      null,
      "/auth/complete"
    );
    expect(landing).toEqual({ path: "/today" });
    expect(order).toEqual(["load", "save", "clear", "begin:true"]);
  });

  it("a failed save still starts the session and returns the message, never a silent bounce", async () => {
    const beginSession = vi.fn();
    const notDone: Player = { ...emptyPlayer, onboarded: false };
    const landing = await landAfterSignIn(
      {
        loadPlayer: async () => notDone,
        beginSession,
        readPending: () => answers,
        clearPending: () => {},
        saveQuiz: async () => ({ ok: false, player: notDone, error: "Your answers didn't save. Try again." }),
      },
      null,
      "/auth/complete"
    );
    expect(landing.error).toBe("Your answers didn't save. Try again.");
    expect(beginSession).toHaveBeenCalledWith(notDone);
  });

  it("no profile: /auth/complete, and no session is started here (that page starts it)", async () => {
    const beginSession = vi.fn();
    const landing = await landAfterSignIn({ loadPlayer: async () => null, beginSession }, "/today", "/auth/complete", "parent");
    expect(landing.path).toBe("/auth/complete?next=%2Ftoday&role=parent");
    expect(beginSession).not.toHaveBeenCalled();
  });
});

describe("every sign-in path starts the session before it navigates", () => {
  const read = (...p: string[]) => readFileSync(join(__dirname, "..", "..", ...p), "utf8");

  it("/auth/complete starts the session as soon as the profile exists (the 2026-12-06 bug)", () => {
    const src = read("components", "auth", "complete-oauth-signup.tsx");
    const afterCreate = src.slice(src.indexOf("const result = await completeOAuthProfile("));
    const begin = afterCreate.indexOf("beginSession(created)");
    expect(begin).toBeGreaterThan(-1);
    // Before any navigation that follows the profile write.
    expect(begin).toBeLessThan(afterCreate.indexOf("router.replace("));
  });

  it("the callback, /auth/complete and /login all land through landAfterSignIn", () => {
    for (const f of ["oauth-callback.tsx", "complete-oauth-signup.tsx", "login-form.tsx"]) {
      expect(read("components", "auth", f), f).toMatch(/landAfterSignIn\(/);
    }
  });

  it("signUp() refuses to run with a live session", () => {
    const src = read("lib", "auth.ts");
    const body = src.slice(src.indexOf("export async function signUp("), src.indexOf("const res = await supa.auth.signUp("));
    expect(body).toMatch(/auth\.getSession\(\)/);
    expect(body).toMatch(/alreadySignedIn: true/);
  });

  it("AuthGate sends a session with no profile to finish it, not to /login", () => {
    const src = read("components", "shared", "auth-gate.tsx");
    expect(src).toMatch(/if \(!isAuthed && userId\) \{\s*\/\/[^]*?OAUTH_COMPLETE_PATH/);
  });
});
