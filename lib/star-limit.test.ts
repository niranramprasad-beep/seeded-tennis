import { describe, expect, it } from "vitest";
import { starLimitToast, visitorStarMessage, VISITOR_STAR_ACTION } from "./star-limit";

describe("starLimitToast (final-check B22)", () => {
  it("never tells a signed-out visitor about their 'Free' plan or to upgrade", () => {
    const t = starLimitToast(false, 3);
    expect(t.message).not.toMatch(/^Free\b|Upgrade/);
    expect(t.message).toContain("3 schools");
  });
  it("keeps the upgrade sentence for a signed-in Free account", () => {
    expect(starLimitToast(true, 3)).toEqual({
      message: "Free tracks 3 schools. Upgrade to Player to track more.",
      action: { label: "See plans", href: "/pricing" },
    });
  });
});

describe("visitorStarMessage (QA final 2026-12-03, 2A02)", () => {
  it("tells a signed-out visitor the star lasts this visit only and points to an account", () => {
    const m = visitorStarMessage("Duke");
    expect(m).toMatch(/this visit only/);
    expect(m).toMatch(/Create a free account/);
    expect(m).not.toMatch(/^Added Duke to targets\.$/);
    expect(VISITOR_STAR_ACTION.href).toBe("/signup");
  });
});
