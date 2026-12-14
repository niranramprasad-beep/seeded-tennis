"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import type { SchoolLite } from "@/lib/types";
import { prefillFromSearchParams, readPendingAnswers, signedInDiagnosticStart, type DiagnosticAnswers } from "@/lib/onboarding/diagnostic";
import { readFitInputs } from "@/lib/fit-inputs";
import { usePlayer } from "@/lib/context/player-context";
import { loadMyBirthYear } from "@/lib/db/account";
import { SETTINGS_FROM_ONBOARDING_HREF } from "@/lib/settings-sections";
import { AuthGate } from "@/components/shared/auth-gate";
import { SeededDiagnosticOnboarding } from "@/components/seeded/onboarding/diagnostic/diagnostic-flow";
import type { ProjectionCaps } from "@/lib/projection-rule";

// /onboarding, for every visitor (PR D, D2).
//
//   signed out (and before the session check lands)
//                 the public diagnostic (board 20): ten questions (049 added the last), a result,
//                 a fit report and an inline sign-up that keeps every answer.
//                 Rendered BEFORE the session check too: the server has no
//                 session, and a crawler that does not run JavaScript must
//                 see the first question, not a spinner (sitemap 0.9).
//   signed in, already onboarded (every parent; any finished player)
//                 → /settings/profile, which says "Update your profile here".
//                 The questions set a profile up once; Settings changes it.
//   signed in, not onboarded (a new Google sign-up, typically)
//                 the SAME diagnostic in signed-in mode: the account's own
//                 answers (team, class year, birth year) are filled in, and
//                 the result saves to their own profile through the normal
//                 write helpers instead of creating an account.
//
// The legacy four-step flow (UTR slider with "Developing"/"College-ready"
// labels, grade chips, school picker, focus areas) is deleted, not hidden —
// lib/onboarding-legacy-removed.test.ts fails the build if it returns.
export function OnboardingPageSwitch({
  schools,
  initialAnswers,
  prefilled,
  projectionCaps,
}: {
  schools: SchoolLite[];
  initialAnswers?: DiagnosticAnswers;
  prefilled?: number[];
  projectionCaps: ProjectionCaps;
}) {
  const { isAuthed, hydrated, player } = usePlayer();
  const router = useRouter();

  // The UTR, team type and grad year typed on the home page or the Schools
  // page are not in this page's address (Niran, 2026-12-13): they are read
  // here, in the browser, from the visit's memory (lib/fit-inputs.ts), so no
  // rating is ever part of a page view. The server renders the first
  // question; when the visit has answers the quiz restarts once with them
  // filled in, exactly as the old ?utr= link filled them. An old link still
  // works (the server reads it), and its query is taken out of the address.
  const [kept, setKept] = useState<{ answers: DiagnosticAnswers; prefilled: number[] } | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const linked = ["utr", "gradYear", "gender", "gpa"].some((k) => params.has(k));
    if (linked) {
      for (const k of ["utr", "gradYear", "gender", "gpa"]) params.delete(k);
      const rest = params.toString();
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${rest ? `?${rest}` : ""}`);
      return;
    }
    const inputs = readFitInputs();
    if (!inputs) return;
    const filled = prefillFromSearchParams({
      utr: inputs.utr,
      gradYear: inputs.gradYear === null ? "" : String(inputs.gradYear),
      gender: inputs.gender ?? "",
    });
    if (filled.prefilled.length > 0) setKept(filled);
  }, []);
  const startAnswers = kept?.answers ?? initialAnswers;
  const startPrefilled = kept?.prefilled ?? prefilled;

  // Decided ONCE, from the session as the page found it. Both saves on this
  // page start a session that is already onboarded and then navigate on
  // their own (sign-up → /today, signed-in save → /today); re-deciding on
  // every render would see "signed in and onboarded" a moment before that
  // navigation and race it to /settings/profile.
  const [arrival, setArrival] = useState<"signed-out" | "onboarded" | "needs-onboarding" | null>(null);
  useEffect(() => {
    if (!hydrated || arrival !== null) return;
    setArrival(!isAuthed ? "signed-out" : player.onboarded || player.role === "parent" ? "onboarded" : "needs-onboarding");
  }, [hydrated, isAuthed, player.onboarded, player.role, arrival]);

  useEffect(() => {
    if (arrival === "onboarded") router.replace(SETTINGS_FROM_ONBOARDING_HREF);
  }, [arrival, router]);

  if (arrival === null || arrival === "signed-out") {
    return (
      <SeededDiagnosticOnboarding
        key={kept ? "kept" : "server"}
        schools={schools}
        initialAnswers={startAnswers}
        prefilled={startPrefilled}
        projectionCaps={projectionCaps}
      />
    );
  }
  if (arrival === "onboarded") return <Waiting />;

  // AuthGate still decides the rest: an under-13 account waiting for a
  // parent's consent gets ConsentPendingScreen (it could save nothing).
  return (
    <AuthGate>
      <SignedInDiagnostic
        schools={schools}
        initialAnswers={startAnswers}
        prefilled={startPrefilled}
        projectionCaps={projectionCaps}
      />
    </AuthGate>
  );
}

function SignedInDiagnostic({
  schools,
  initialAnswers,
  prefilled,
  projectionCaps,
}: {
  schools: SchoolLite[];
  initialAnswers?: DiagnosticAnswers;
  prefilled?: number[];
  projectionCaps: ProjectionCaps;
}) {
  const { player } = usePlayer();
  // undefined = still loading; null = no birth year on file.
  const { data: birthYear } = useSWR<number | null>("my-birth-year", () => loadMyBirthYear(), {
    revalidateOnFocus: false,
  });

  const start = useMemo(
    () => {
      if (birthYear === undefined) return null;
      // Answers typed before signing in (kept across Google, or a sign-in
      // after "already registered") fill the quiz, so nothing is asked twice.
      const carried = initialAnswers
        ? { answers: initialAnswers, prefilled: prefilled ?? [] }
        : (() => {
            const kept = readPendingAnswers();
            return kept?.role === "player" ? { answers: kept, prefilled: [] } : undefined;
          })();
      return signedInDiagnosticStart(player, birthYear, carried);
    },
    // The account's answers are read once, when the birth year lands; the
    // diagnostic owns the answers after that.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seeded once when the birth year lands; the diagnostic owns answers after
    [birthYear]
  );

  if (!start) return <Waiting />;
  return (
    <SeededDiagnosticOnboarding
      schools={schools}
      initialAnswers={start.answers}
      prefilled={start.prefilled}
      projectionCaps={projectionCaps}
      signedIn
    />
  );
}

function Waiting() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center" aria-busy="true">
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-grass motion-reduce:animate-none" />
    </div>
  );
}
