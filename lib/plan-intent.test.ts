import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { safeLoginNext } from "@/lib/config/auth";
import { loginHrefForIntent, parsePlanIntent, planIntentName, resumeCheckoutPath, signupHrefFor } from "./plan-intent";

// Niran's run list, fix 7 (2026-11-29): a signed-out visitor who picks the
// Family plan keeps it through sign-up to checkout.

describe("plan intent: /pricing → /signup → /pricing?checkout=", () => {
  it("parses only paid tiers, and defaults the interval to yearly", () => {
    expect(parsePlanIntent("family", "monthly")).toEqual({ tier: "family", interval: "monthly" });
    expect(parsePlanIntent("player", null)).toEqual({ tier: "player", interval: "yearly" });
    expect(parsePlanIntent("free", "yearly")).toBeNull();
    expect(parsePlanIntent("admin", "yearly")).toBeNull();
    expect(parsePlanIntent(null, "yearly")).toBeNull();
    expect(parsePlanIntent("family", "weekly")).toEqual({ tier: "family", interval: "yearly" });
  });

  it("round-trips the Family pick through every hop", () => {
    const pick = { tier: "family" as const, interval: "monthly" as const };
    const signup = new URL(signupHrefFor(pick), "https://seededtennis.com");
    expect(signup.pathname).toBe("/signup");
    const carried = parsePlanIntent(signup.searchParams.get("plan"), signup.searchParams.get("interval"));
    expect(carried).toEqual(pick);
    const resume = new URL(resumeCheckoutPath(carried!), "https://seededtennis.com");
    expect(resume.pathname).toBe("/pricing");
    expect(parsePlanIntent(resume.searchParams.get("checkout"), resume.searchParams.get("interval"))).toEqual(pick);
    expect(planIntentName(pick)).toBe("Family plan");
  });

  it("a confirm-your-email sign-up reaches the same checkout through /login?next=", () => {
    const href = loginHrefForIntent({ tier: "family", interval: "yearly" });
    const next = new URL(href, "https://seededtennis.com").searchParams.get("next");
    expect(safeLoginNext(next)).toBe("/pricing?checkout=family&interval=yearly");
    expect(loginHrefForIntent(null)).toBe("/login");
  });
});

describe("the wiring", () => {
  it("/pricing sends a signed-out paid pick to /signup with the plan, not a bare /signup", () => {
    const src = readFileSync("components/pricing/use-plan-checkout.ts", "utf8");
    expect(src).toContain('router.push(t === "free" ? "/onboarding" : signupHrefFor({ tier: t, interval }))');
    expect(src).not.toMatch(/: "\/signup"\)/);
  });

  it("sign-up reads the plan and finishes at its checkout (never for an under-13 account)", () => {
    const src = readFileSync("components/auth/signup-flow.tsx", "utf8");
    expect(src).toMatch(/parsePlanIntent\(searchParams\.get\("plan"\), searchParams\.get\("interval"\)\)/);
    expect(src).toMatch(/planIntent && !needsParentConsent \? resumeCheckoutPath\(planIntent\)/);
    expect(src).toContain("router.replace(afterSignupPath)");
    expect(src).toContain("loginHrefForIntent(needsParentConsent ? null : planIntent)");
  });

  it("/pricing reads ?checkout= and offers the same checkout as the card's button", () => {
    const src = readFileSync("components/pricing/seeded-pricing-view.tsx", "utf8");
    expect(src).toMatch(/parsePlanIntent\(searchParams\.get\("checkout"\), searchParams\.get\("interval"\)\)/);
    expect(src).toContain("onClick={() => choose(resume.tier)}");
  });
});
