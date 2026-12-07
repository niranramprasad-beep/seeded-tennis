"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { getCurrentPlayer } from "@/lib/auth";
import { usePlayer } from "@/lib/context/player-context";
import { OAUTH_COMPLETE_PATH, parseSignupRoleIntent, safeRedirectPath } from "@/lib/config/auth";
import {
  oauthExchangeErrorCode,
  oauthProviderErrorCode,
  type OAuthErrorCode,
} from "./oauth-errors";
import { landAfterSignIn } from "./oauth-landing";
import { clearPendingAnswers, readPendingAnswers } from "@/lib/onboarding/diagnostic";
import { saveDiagnosticToAccount } from "@/lib/onboarding/save-diagnostic";

// Where Google sends the browser back to. The only place in the app that
// exchanges an OAuth code, and the only place that decides where a user goes
// after one.
//
// Three outcomes, and the middle one is the one that matters:
//
//   Google (or Supabase Auth)
//   returned an error         -> /login with an error CODE that /login turns
//                                into a sentence it owns. Never a
//                                blank page, and never the raw provider
//                                string, which says things like
//                                "invalid_grant" at a 15-year-old.
//   No Seeded profile yet     -> /auth/complete. Google gives us an email and
//                                a name and nothing else — no birth year, no
//                                role, no family. An account with no birth
//                                year has not passed the under-13 check
//                                (P0-8), so it is NOT a finished signup and
//                                does not get to skip the rest.
//   Profile exists            -> straight in (postSignInRoute decides:
//                                quiz done -> Today or ?next=; quiz not done
//                                -> the quiz answers kept from before
//                                Google are saved, or the quiz itself).
//
// It renders a spinner and nothing else. On the error path it redirects
// rather than rendering the error here, so there is one place that shows
// sign-in problems.

export function OAuthCallback() {
  const params = useSearchParams();
  const router = useRouter();
  const { beginSession } = usePlayer();
  const [stuck, setStuck] = useState(false);
  // Signed in, but the quiz answers did not save: say so, and offer the way
  // on, rather than navigating as if nothing happened.
  const [saveProblem, setSaveProblem] = useState<{ error: string; path: string } | null>(null);
  // React double-mounts effects in development; exchanging a code twice
  // fails the second time, and the failure would look like a real error.
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    // A code, never a sentence: /login renders only text it owns
    // (components/auth/oauth-errors.ts).
    const fail = (code: OAuthErrorCode) => router.replace(`/login?authError=${code}`);

    (async () => {
      // Google — or Supabase Auth itself — reports a refusal in the query
      // string, not as a failed exchange: the user cancelled, sign-ups are
      // off, creating the user failed. oauthProviderErrorCode says which.
      const providerError = oauthProviderErrorCode(params);
      if (providerError) return fail(providerError);

      const supabase = getSupabase();
      if (!supabase) return fail("unavailable");

      const code = params.get("code");
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        // A session that already exists means `detectSessionInUrl` got there
        // first — the exchange "failing" is then the expected outcome, not a
        // problem, so check before reporting one.
        if (error) {
          const { data } = await supabase.auth.getSession();
          if (!data.session) {
            // A missing code verifier means this browser, on this address,
            // never started the sign-in: say so, rather than "expired".
            return fail(oauthExchangeErrorCode(error));
          }
        }
      }

      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        return fail("incomplete");
      }

      // A returning user is handed to PlayerProvider BEFORE navigating, so
      // the signed-in header and sidebar show without a refresh
      // (./oauth-landing.ts says why this was not guaranteed before).
      const landing = await landAfterSignIn(
        {
          loadPlayer: getCurrentPlayer,
          beginSession,
          readPending: readPendingAnswers,
          clearPending: clearPendingAnswers,
          saveQuiz: (answers) => saveDiagnosticToAccount(answers, new Date(), "existing-account"),
        },
        safeRedirectPath(params.get("next")),
        OAUTH_COMPLETE_PATH,
        // Which sign-up page the button was on; only a NEW user's
        // /auth/complete uses it, as the preselected chip.
        parseSignupRoleIntent(params.get("role"))
      );
      if (landing.error) return setSaveProblem({ error: landing.error, path: landing.path });
      router.replace(landing.path);
    })().catch(() => fail("unknown"));
  }, [params, router, beginSession]);

  // If a redirect somehow does not happen, say so rather than spinning
  // forever at someone who has just handed over their Google account.
  useEffect(() => {
    const t = setTimeout(() => setStuck(true), 12000);
    return () => clearTimeout(t);
  }, []);

  if (saveProblem) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="m-0 text-base font-semibold text-ink">You&rsquo;re signed in.</p>
        <p role="alert" className="m-0 max-w-sm text-[15px] text-error-strong">
          {saveProblem.error}
        </p>
        <a
          href={saveProblem.path}
          className="inline-flex min-h-11 items-center text-[15px] font-medium text-grass underline underline-offset-2 sm:min-h-6"
        >
          Continue
        </a>
      </div>
    );
  }

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <Loader2 className="h-6 w-6 animate-spin text-grass motion-reduce:animate-none" aria-hidden />
      <p className="text-sm text-stone" role="status">
        {stuck ? "Still working…" : "Signing you in…"}
      </p>
      {stuck && (
        <a
          href="/login"
          className="inline-flex min-h-11 items-center text-sm font-medium text-grass underline underline-offset-2 sm:min-h-6"
        >
          Go to sign in
        </a>
      )}
    </div>
  );
}
