"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { PARENT_ROW_GENDER, PARENT_ROW_GRADE, familyFullMessage, type FamilyRole, type Player, type PlayerGender } from "@/lib/types";
import { completeOAuthProfile, getCurrentPlayer } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase/client";
import { OAUTH_COMPLETE_PATH, parseSignupRoleIntent, safeRedirectPath } from "@/lib/config/auth";
import {
  birthYearOptions,
  isPlausibleBirthYear,
  parentConsentRequired,
} from "@/lib/config/consent";
import { AuthCard, AuthField, authInputClass, describedBy } from "./auth-card";
import { BirthYearField } from "./birth-year-field";
import { ordinalGrade } from "@/lib/time";
import { COUNTRY_OPTIONS } from "@/lib/countries";
import {
  birthYearChoices,
  birthYearRangeForGrade,
  isInBirthYearRange,
  reconcileBirthYear,
  type BirthYearRange,
} from "@/lib/grade-birth-year";
import { VerifyEmailToJoin } from "./verify-email-prompt";
import { FamilyFullNotice } from "./family-full-notice";
import { VERIFY_COPY } from "@/lib/email-verify-flow";
import { rememberMyPendingJoinCode } from "@/lib/db/email-verification";
import { ChipRadioGroup } from "./chip-radio-group";
import { SeededButton } from "@/components/seeded/ui/button";
import { cn } from "@/lib/utils";
import { usePlayer } from "@/lib/context/player-context";
import { landAfterSignIn } from "./oauth-landing";
import { emptyPlayer } from "@/lib/data/user";
import {
  clearPendingAnswers,
  readPendingAnswers,
  signupGradeFor,
  type DiagnosticAnswers,
} from "@/lib/onboarding/diagnostic";
import { saveDiagnosticToAccount } from "@/lib/onboarding/save-diagnostic";
import { isResumeCheckoutPath } from "@/lib/plan-intent";

// The second half of a Google signup.
//
// Google hands over an authenticated user, an email and usually a name. It
// does not hand over a birth year, a role, or a family — and the birth year
// is what decides whether the account is allowed to be active at all
// (P0-8, migration 030). So a Google user with no profile row is not a
// finished signup, and this is where they finish.
//
// **There is no bypass here, and that is the point.** It calls
// completeOAuthProfile, which calls the same ensureSupabaseProfile the email
// path calls, with the same arguments: the consent trigger derives
// consent_status from the birth year, join_family() handles the family link,
// and 022 blocks the privileged columns. Identical code, identical rules.
//
// Field order (web developer's review, 2026-11-22): role, then name,
// country, team, grade, year born — the grade filters the years offered
// (lib/grade-birth-year.ts), the same as /signup.

const ERROR_ID = "oauth-complete-error";

export function CompleteOAuthSignup() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeRedirectPath(params.get("next"));
  // The sign-up page the Google button was on (/parent-signup, or the Parent
  // chip on /signup). A preselection only — the chip below is still theirs
  // to change, and the profile goes through the same path either way.
  const roleIntent = parseSignupRoleIntent(params.get("role"));

  const [checking, setChecking] = useState(true);
  const [name, setName] = useState("");
  const [role, setRole] = useState<FamilyRole>(roleIntent ?? "player");
  const [birthYear, setBirthYear] = useState<number | null>(null);
  const [country, setCountry] = useState("United States");
  // Team and grade start unanswered for a player (they used to start on
  // "Women's" and 10th grade — answers Seeded picked). A parent is never
  // shown them; their own row gets PARENT_ROW_GRADE, which no screen shows.
  const [gender, setGender] = useState<PlayerGender | null>(null);
  const [grade, setGrade] = useState<number | null>(null);
  // The grade filters the birth-year list; "Show all years" lifts it, and a
  // year a grade change clears is reported, never swapped silently.
  const [showAllBirthYears, setShowAllBirthYears] = useState(false);
  const [birthYearNotice, setBirthYearNotice] = useState<string | null>(null);
  // Same defaults as the email sign-up (signup-flow.tsx): most parents are
  // joining a family their player already started.
  const [familyMode, setFamilyMode] = useState<"create" | "join">(
    roleIntent === "parent" ? "join" : "create"
  );
  const [joinCode, setJoinCode] = useState("");
  const [verifyJoinCode, setVerifyJoinCode] = useState<string | null>(null);
  // 045: the family already holds 4 players / 2 parents.
  const [familyFull, setFamilyFull] = useState<{ message: string; next: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<DiagnosticAnswers | null>(null);
  // Signed in, but something after it failed (the quiz answers did not
  // save): the message shows, with the way on. Never a silent bounce.
  const [continueTo, setContinueTo] = useState<string | null>(null);
  const { beginSession } = usePlayer();

  // Prefill the name Google gave us, and bounce anyone who does not belong
  // here: no session → /login, profile already there → straight in.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supabase = getSupabase();
      if (!supabase) return router.replace("/login");
      const { data } = await supabase.auth.getUser();
      if (cancelled) return;
      if (!data.user) return router.replace("/login");
      // Already has a profile: the same landing as every other sign-in
      // (./oauth-landing.ts) — kept quiz answers saved when the account has
      // none, the session started, THEN the navigation.
      const existing = await getCurrentPlayer().catch(() => null);
      if (cancelled) return;
      if (existing) {
        const landing = await landAfterSignIn(
          {
            loadPlayer: async () => existing,
            beginSession,
            readPending: readPendingAnswers,
            clearPending: clearPendingAnswers,
            saveQuiz: (a) => saveDiagnosticToAccount(a, new Date(), "existing-account"),
          },
          next,
          OAUTH_COMPLETE_PATH,
          roleIntent
        );
        if (cancelled) return;
        if (landing.error) {
          setError(landing.error);
          setContinueTo(landing.path);
          setChecking(false);
          return;
        }
        return router.replace(landing.path);
      }
      const meta = data.user.user_metadata as { full_name?: string; name?: string } | null;
      if (!cancelled) {
        setName((meta?.full_name ?? meta?.name ?? "").toString());
        // Arrived from the /onboarding diagnostic: everything they already
        // answered is filled in, so nothing is asked twice. A parent's
        // answers were about their player, so only the role carries over —
        // never the player's birth year onto the parent's own account.
        const carried = readPendingAnswers();
        if (carried) {
          setPending(carried);
          setRole(carried.role ?? roleIntent ?? "player");
          if (carried.role === "player") {
            if (carried.birthYear != null) setBirthYear(carried.birthYear);
            if (carried.gender) setGender(carried.gender);
            if (carried.gradYear != null) setGrade(signupGradeFor(carried.gradYear));
            // A year the diagnostic took from its full list ("Show all
            // years") is kept as answered: show the full list here too, so
            // the <select> never hides the value it holds.
            if (
              carried.birthYear != null &&
              carried.gradYear != null &&
              !isInBirthYearRange(carried.birthYear, birthYearRangeForGrade(signupGradeFor(carried.gradYear)))
            ) {
              setShowAllBirthYears(true);
            }
          }
        }
        setChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router, next, roleIntent, beginSession]);

  const isParent = role === "parent";

  // A player's grade narrows the birth years offered; a parent's own birth
  // year has no grade to narrow it.
  const birthYearRangeFor = (g: number | null, parent: boolean): BirthYearRange | null =>
    !parent && g != null ? birthYearRangeForGrade(g) : null;
  const fitBirthYearTo = (g: number | null, parent: boolean) => {
    const fitted = reconcileBirthYear(
      birthYear,
      birthYearRangeFor(g, parent),
      showAllBirthYears,
      g != null ? `${ordinalGrade(g)} grade` : "that grade"
    );
    setBirthYear(fitted.birthYear);
    setBirthYearNotice(fitted.notice);
  };
  const chooseRole = (r: FamilyRole) => {
    setRole(r);
    fitBirthYearTo(grade, r === "parent");
  };
  const chooseGrade = (g: number) => {
    setGrade(g);
    fitBirthYearTo(g, isParent);
  };
  const chooseBirthYear = (y: number | null) => {
    setBirthYear(y);
    setBirthYearNotice(null);
  };
  const birthYearRange = birthYearRangeFor(grade, isParent);
  const birthYearList = birthYearChoices(birthYearOptions(), birthYearRange, showAllBirthYears);
  // Same rule as the email signup: an under-13 player cannot start their own
  // family, because nobody in a family of one can give parental consent.
  const needsParentConsent = !isParent && parentConsentRequired(birthYear);
  const effectiveFamilyMode: "create" | "join" = needsParentConsent ? "join" : familyMode;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError("Enter your name.");
    if (!isPlausibleBirthYear(birthYear)) return setError("Choose the year you were born.");
    if (!isParent && gender == null) return setError("Choose a team.");
    if (!isParent && grade == null) return setError("Choose your grade in school.");
    if (effectiveFamilyMode === "join" && !joinCode.trim()) {
      return setError(
        needsParentConsent
          ? "Enter your parent or guardian's family code. They need a Seeded account first."
          : "Enter a family code to join."
      );
    }

    setSubmitting(true);
    const result = await completeOAuthProfile({
      name: name.trim(),
      country,
      // A player's own answers (required above); a parent is never shown
      // them and gets the shared PARENT_ROW_* values, as every sign-up path.
      gender: !isParent && gender ? gender : PARENT_ROW_GENDER,
      grade: !isParent && grade != null ? grade : PARENT_ROW_GRADE,
      birthYear,
      role,
      family:
        effectiveFamilyMode === "join" ? { mode: "join", code: joinCode } : { mode: "create" },
    });
    // Hand-written in lib/auth.ts (ensureSupabaseProfile), never raw.
    if (!result.ok) {
      setSubmitting(false);
      return setError(result.error ?? "Something went wrong. Try again.");
    }

    // The profile exists now, so this browser IS signed in: tell
    // PlayerProvider before anything navigates. Navigating without it left
    // the app showing "signed out", and /today's AuthGate sent the person
    // straight back to /login (2026-12-06, PR "Google sign-in after the
    // quiz"). Every branch below starts from a started session.
    const created: Player =
      (await getCurrentPlayer().catch(() => null)) ?? {
        ...emptyPlayer,
        name: name.trim(),
        role,
        gender: !isParent && gender ? gender : emptyPlayer.gender,
        familyCode: result.familyCode ?? emptyPlayer.familyCode,
        onboarded: isParent,
      };
    beginSession(created);

    // 043. A Google identity whose verified email is the account's counts as
    // confirmed, so this is rare — but if join_family() still asks, it is a
    // step, not a failure: the profile exists, and the code is kept.
    if (effectiveFamilyMode === "join" && result.joinStatus === "verify_email_required") {
      setSubmitting(false);
      void rememberMyPendingJoinCode(joinCode);
      return setVerifyJoinCode(joinCode.trim().toUpperCase());
    }

    // 045: the family is at its cap. The profile exists; the diagnostic
    // answers below are still saved for a player (the account is theirs
    // whether or not the family has room), then the notice says why before
    // they go on.
    const familyFullText =
      effectiveFamilyMode === "join" && result.joinStatus === "family_full"
        ? familyFullMessage(isParent ? "parent" : "player")
        : null;

    // The diagnostic's answers, written to the account just created — only
    // for a player who is still a player here and is not waiting on a
    // parent's consent (an under-13 account can write nothing until then).
    const carried = pending;
    clearPendingAnswers();
    if (carried && carried.role === "player" && !isParent && !needsParentConsent) {
      const saved = await saveDiagnosticToAccount({
        ...carried,
        birthYear,
        gender,
      });
      setSubmitting(false);
      if (saved.player) beginSession(saved.player);
      if (!saved.ok) {
        setContinueTo(next ?? "/today");
        return setError(saved.error);
      }
      if (familyFullText) return setFamilyFull({ message: familyFullText, next: next ?? "/today" });
      return router.replace(next ?? "/today");
    }
    setSubmitting(false);
    // A plan picked before sign-up arrives as `next` (lib/plan-intent.ts).
    // An under-13 account is inert until a parent consents, so it is never
    // sent on to checkout: it gets the usual first screen instead.
    const allowedNext = needsParentConsent && isResumeCheckoutPath(next) ? null : next;
    const destination = allowedNext ?? (isParent ? "/family" : "/onboarding");
    if (familyFullText) return setFamilyFull({ message: familyFullText, next: destination });
    router.replace(destination);
  };

  if (familyFull) {
    return (
      <AuthCard title="This family is full">
        <FamilyFullNotice
          message={familyFull.message}
          waitingForConsent={needsParentConsent}
          onContinue={() => router.replace(familyFull.next)}
        />
      </AuthCard>
    );
  }

  if (verifyJoinCode) {
    return (
      <AuthCard title={VERIFY_COPY.joinTitle("your family")}>
        <VerifyEmailToJoin
          bare
          code={verifyJoinCode}
          onJoined={() => router.replace("/family")}
        />
      </AuthCard>
    );
  }

  if (continueTo) {
    return (
      <AuthCard title="You're signed in" error={error} errorId={ERROR_ID}>
        <SeededButton type="button" className="w-full" onClick={() => router.replace(continueTo)}>
          Continue
        </SeededButton>
      </AuthCard>
    );
  }

  if (checking) {
    return (
      <AuthCard title="Finish setting up" busy>
        <div className="flex min-h-[12rem] items-center justify-center">
          <Loader2
            className="h-6 w-6 animate-spin text-grass motion-reduce:animate-none"
            aria-label="Loading"
          />
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Finish setting up"
      subtitle={
        pending?.role === "player"
          ? "We kept your answers from the questions. Check them, then finish."
          : "Google told us who you are. Seeded needs a little more before your account works."
      }
      error={error}
      errorId={ERROR_ID}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <ChipRadioGroup<FamilyRole>
          label="I'm the"
          name="oauth-role"
          options={[
            { value: "player", label: "Player" },
            { value: "parent", label: "Parent" },
          ]}
          value={role}
          onChange={chooseRole}
        />

        <AuthField label="Full name" htmlFor="oauth-name">
          <input
            id="oauth-name"
            name="name"
            className={authInputClass}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            aria-describedby={describedBy("oauth-name", { extra: [error && ERROR_ID] })}
          />
        </AuthField>

        <AuthField label="Country" htmlFor="oauth-country">
          <select
            id="oauth-country"
            name="country"
            className={authInputClass}
            autoComplete="country-name"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
          >
            {COUNTRY_OPTIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </AuthField>

        {/* Team and grade are a PLAYER's answers; a parent is never asked. */}
        {!isParent && (
          <>
            <ChipRadioGroup<PlayerGender>
              label="Team"
              name="oauth-gender"
              options={[
                { value: "female", label: "Women's" },
                { value: "male", label: "Men's" },
              ]}
              value={gender}
              onChange={setGender}
            />

            <ChipRadioGroup<number>
              label="Grade in school"
              name="oauth-grade"
              columns={5}
              options={[8, 9, 10, 11, 12].map((g) => ({ value: g, label: `${g}th` }))}
              value={grade}
              onChange={chooseGrade}
            />
          </>
        )}

        <BirthYearField
          id="oauth-birth-year"
          label="Year you were born"
          help={
            needsParentConsent
              ? "Under 13, so a parent or guardian has to set Seeded up and say yes before your account works. You'll need their family code below."
              : "Under 13? A parent creates the account and invites you."
          }
          value={birthYear}
          onChange={chooseBirthYear}
          years={birthYearList}
          filtered={birthYearRange != null && !showAllBirthYears}
          onShowAll={() => setShowAllBirthYears(true)}
          notice={birthYearNotice}
          extraDescribedBy={[error && ERROR_ID]}
        />

        {!needsParentConsent && (
          <ChipRadioGroup<"create" | "join">
            label="Family"
            name="oauth-family"
            options={[
              { value: "create", label: "Start a family" },
              { value: "join", label: "Join with a code" },
            ]}
            value={familyMode}
            onChange={setFamilyMode}
          />
        )}
        {effectiveFamilyMode === "join" && (
          <AuthField
            label={needsParentConsent ? "Your parent's family code" : "Family code"}
            htmlFor="oauth-family-code"
          >
            <input
              id="oauth-family-code"
              name="family-code"
              className={cn(authInputClass, "font-mono uppercase tracking-wider")}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              aria-describedby={describedBy("oauth-family-code", { extra: [error && ERROR_ID] })}
            />
          </AuthField>
        )}

        <SeededButton type="submit" variant="primary" loading={submitting} className="w-full">
          {submitting ? "Saving…" : "Finish setting up"}
        </SeededButton>
        <p className="text-center text-[13px] text-stone">No card. We never sell player data.</p>
      </form>
    </AuthCard>
  );
}
