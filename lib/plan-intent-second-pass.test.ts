import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "@/lib/config/auth";
import { completePathFor, landAfterOAuth } from "@/components/auth/oauth-landing";
import { isResumeCheckoutPath, parsePlanIntent, planIntentPrice, resumeCheckoutPath } from "./plan-intent";
import { TIER_PRICE_USD } from "./types";

// Second pass on Niran's run list, fix 7 (2026-11-29): what a visitor who
// picked a paid plan actually reads on sign-up, and the Google path.

const SIGNUP = "components/auth/signup-flow.tsx";
const ORIGIN = "https://seededtennis.com";

describe("a picked plan on sign-up: the words", () => {
  it("names the price from TIER_PRICE_USD, never a typed figure", () => {
    expect(planIntentPrice({ tier: "family", interval: "monthly" })).toBe(`$${TIER_PRICE_USD.family.monthly} a month`);
    expect(planIntentPrice({ tier: "player", interval: "yearly" })).toBe(`$${TIER_PRICE_USD.player.yearly} a year`);
    expect(readFileSync("lib/plan-intent.ts", "utf8").includes("$1")).toBe(false);
  });

  it("stops saying 'free account. Free. No card.' and names the plan above both sign-up routes", () => {
    const src = readFileSync(SIGNUP, "utf8");
    expect(src).toContain('planIntent ? "Create your account" : "Create your free account"');
    // The plan line is the card's subtitle, which AuthCard prints above the
    // Google button, not a note inside the email form.
    const subtitleAt = src.indexOf("subtitle={", src.indexOf("if (step === 0)"));
    expect(subtitleAt).toBeGreaterThan(-1);
    expect(src.slice(subtitleAt, subtitleAt + 400)).toContain("planIntentName(planIntent)");
    expect(src).toContain("planIntentPrice(planIntent)");
    expect(src).toContain("Nothing is charged until you confirm there.");
    expect(src).toContain('afterSignupPath.startsWith("/pricing") ? "Create account" : "Create free account"');
  });
});

describe("'Continue with Google' carries the plan", () => {
  const pick = { tier: "family" as const, interval: "monthly" as const };
  const next = resumeCheckoutPath(pick);

  it("the sign-up Google button is given the checkout path as next", () => {
    expect(readFileSync(SIGNUP, "utf8")).toContain("next: planIntent ? resumeCheckoutPath(planIntent) : undefined");
    // It survives the redirect guard every hop applies.
    expect(safeRedirectPath(next)).toBe(next);
  });

  it("a new Google user reaches /auth/complete with the plan; a returning one goes to the checkout banner", async () => {
    const noop = () => {};
    const landed = await landAfterOAuth({ loadPlayer: async () => null, beginSession: noop }, next, "/auth/complete", "player");
    expect(landed).toBe(completePathFor("/auth/complete", next, "player"));
    const carried = new URL(new URL(landed, ORIGIN).searchParams.get("next")!, ORIGIN);
    expect(parsePlanIntent(carried.searchParams.get("checkout"), carried.searchParams.get("interval"))).toEqual(pick);

    const player = { role: "player", onboarded: true } as never;
    expect(await landAfterOAuth({ loadPlayer: async () => player, beginSession: noop }, next, "/auth/complete")).toBe(next);
  });

  it("an under-13 Google sign-up is never sent on to checkout", () => {
    expect(isResumeCheckoutPath("/pricing?checkout=family&interval=yearly")).toBe(true);
    expect(isResumeCheckoutPath("/pricing")).toBe(false);
    expect(isResumeCheckoutPath("/schools/duke-m")).toBe(false);
    expect(isResumeCheckoutPath(null)).toBe(false);
    expect(readFileSync("components/auth/complete-oauth-signup.tsx", "utf8")).toContain(
      "needsParentConsent && isResumeCheckoutPath(next) ? null : next"
    );
  });
});

describe("/pricing after sign-up", () => {
  it("the resume banner is the page's one green button while it shows, and says the price", () => {
    const src = readFileSync("components/pricing/seeded-pricing-view.tsx", "utf8");
    expect(src).toContain('variant={plan.recommended && !showResume ? "primary" : "secondary"}');
    expect(src).toContain("planIntentPrice(resume)");
  });
});
