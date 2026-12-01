import { describe, expect, it } from "vitest";
import { homeRedirectFor } from "@/components/home/authed-home-redirect";

// Herdy, 2026-12-01: a signed-in player who had not finished onboarding was
// sent from the homepage to /today, whose AuthGate sent them on to
// /onboarding — so they could never see the homepage. Only an onboarded
// player (or a parent) is bounced off it now.

describe("homeRedirectFor", () => {
  it("sends a parent to /family, onboarded or not", () => {
    expect(homeRedirectFor({ role: "parent", onboarded: false })).toBe("/family");
    expect(homeRedirectFor({ role: "parent", onboarded: true })).toBe("/family");
  });

  it("sends an onboarded player to /today", () => {
    expect(homeRedirectFor({ role: "player", onboarded: true })).toBe("/today");
  });

  it("leaves a player who has not finished onboarding on the homepage", () => {
    expect(homeRedirectFor({ role: "player", onboarded: false })).toBeNull();
    expect(homeRedirectFor({ role: null, onboarded: false })).toBeNull();
    expect(homeRedirectFor({})).toBeNull();
  });
});
