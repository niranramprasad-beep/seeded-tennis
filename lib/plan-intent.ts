// A signed-out visitor who picks a paid plan on /pricing keeps that plan
// through sign-up to checkout (Niran's run list, fix 7, 2026-11-29). Before
// this, "Choose Family" sent them to a bare /signup and the choice was gone:
// after sign-up everyone landed on /onboarding or /family.
//
// The choice travels in the URL only — /signup?plan=family&interval=yearly,
// then /pricing?checkout=family&interval=yearly once there is a session (or
// through /login?next= when the address must be confirmed first). Nothing
// is stored and nothing is charged here: /pricing shows a "Continue to
// checkout" button and the visitor presses it, which runs the same checkout
// as the plan card's own button (components/pricing/use-plan-checkout.ts).

import { formatTierPrice, type BillingInterval, type SubscriptionTier } from "@/lib/types";

export type PaidTier = Exclude<SubscriptionTier, "free">;

export interface PlanIntent {
  tier: PaidTier;
  interval: BillingInterval;
}

const PAID: readonly PaidTier[] = ["player", "family"];
const INTERVALS: readonly BillingInterval[] = ["monthly", "yearly"];

/** Reads a plan and interval from query values. Anything else is null. */
export function parsePlanIntent(
  plan: string | null | undefined,
  interval: string | null | undefined
): PlanIntent | null {
  if (!plan || !PAID.includes(plan as PaidTier)) return null;
  const i = INTERVALS.includes(interval as BillingInterval) ? (interval as BillingInterval) : "yearly";
  return { tier: plan as PaidTier, interval: i };
}

/** Where /pricing sends a signed-out visitor who chose a paid plan. */
export function signupHrefFor(intent: PlanIntent): string {
  return `/signup?plan=${intent.tier}&interval=${intent.interval}`;
}

/** Where sign-up (or sign-in) sends them once there is a session. */
export function resumeCheckoutPath(intent: PlanIntent): string {
  return `/pricing?checkout=${intent.tier}&interval=${intent.interval}`;
}

/** The sign-in link for someone who must confirm their address first. */
export function loginHrefForIntent(intent: PlanIntent | null): string {
  return intent ? `/login?next=${encodeURIComponent(resumeCheckoutPath(intent))}` : "/login";
}

/** "Family plan" / "Player plan" — what sign-up says was picked. */
export function planIntentName(intent: PlanIntent): string {
  return intent.tier === "family" ? "Family plan" : "Player plan";
}

/** The price as a phrase, "<price> a month" or "<price> a year", built from
 *  TIER_PRICE_USD. No figure is typed in this file. */
export function planIntentPrice(intent: PlanIntent): string {
  return `${formatTierPrice(intent.tier, intent.interval)} ${intent.interval === "monthly" ? "a month" : "a year"}`;
}

/** True for the path resumeCheckoutPath() builds. /auth/complete uses it to
 *  keep an under-13 sign-up (inert until a parent consents) away from
 *  checkout, the same rule as the email sign-up's afterSignupPath. */
export function isResumeCheckoutPath(path: string | null | undefined): boolean {
  return typeof path === "string" && path.startsWith("/pricing?checkout=");
}
