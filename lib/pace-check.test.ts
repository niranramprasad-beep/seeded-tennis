// THE roadmap pace check (lib/pace-check.ts): exactly one status, in plain
// words, for every case the brief names (Niran, 2026-12-12) — On pace,
// Close, Needs a faster pace, no goal, and a senior whose
// target date has passed. Today is fixed at 2026-12-12.
import { describe, expect, it } from "vitest";
import { CLOSE_GAP_UTR, paceCheck } from "@/lib/pace-check";
import { projectUtr, projectionYearlyGain } from "@/lib/projection-rule";

const TODAY = new Date(2026, 11, 12);
// A men's player at 6.0, class of 2029: expected 7.9 by summer 2028.
const BASE = { currentUtr: 6, graduationYear: 2029, gender: "male" as const, cap: null, today: TODAY };
const EXPECTED = projectUtr({ ...BASE, gender: "male" })!.shown;

const check = (goalUtr: number | null, over: Partial<typeof BASE> = {}) => paceCheck({ ...BASE, ...over, goalUtr })!;

describe("paceCheck: one status for each case", () => {
  it("the fixture's expected number is the rule's, 7.9", () => {
    expect(EXPECTED).toBe(7.9);
  });

  it("no goal: the expected path only, and a prompt to set one", () => {
    const c = check(null);
    expect(c.status).toBe("no-goal");
    expect(c.title).toBe("Projected for summer 2028");
    expect(c.detail).toBe("Set a goal to see if you're on pace for it.");
    expect(c.goal).toBeNull();
  });

  it("On pace: expected at the goal", () => {
    const c = check(7.9);
    expect(c.status).toBe("on-pace");
    expect(c.title).toBe("On pace");
    expect(c.detail).toBe("Your Recruiting UTR for summer 2028 is 7.9, at or above your goal of 7.9.");
  });

  it("On pace: expected above the goal", () => {
    expect(check(7.2).status).toBe("on-pace");
  });

  it("On pace: a goal already reached says so", () => {
    const c = check(5.5);
    expect(c.status).toBe("on-pace");
    expect(c.detail).toBe("You've already reached your goal of 5.5. Set a higher one.");
  });

  it("Close: expected within 0.3 below the goal, edge included", () => {
    for (const goal of [7.91, 8.0, 8.1, 8.2]) {
      const c = check(goal);
      expect(c.status, String(goal)).toBe("close");
      expect(c.title).toBe("Close");
    }
    expect(check(8.2).detail).toBe("Your Recruiting UTR for summer 2028 is 7.9, 0.3 below your goal of 8.2.");
    expect(CLOSE_GAP_UTR).toBe(0.3);
  });

  it("Needs a faster pace: the goal more than 0.3 above expected", () => {
    const c = check(8.21);
    expect(c.status).toBe("faster");
    const far = check(8.5);
    expect(far.title).toBe("Needs a faster pace");
    const years = projectUtr({ ...BASE })!.yearsLeft;
    expect(far.neededPerYear).toBeCloseTo((8.5 - 6) / years, 6);
    expect(far.typicalPerYear).toBe(projectionYearlyGain(6, "male"));
    // 2.5 over ~1.64 years is about 1.5 a year; the rule's gain at 6.0 is 1.25.
    expect(far.detail).toBe("Your goal needs about 1.5 a year. Typical at your level is about 1.3.");
  });

  it("a senior past the target date: today's UTR is the number, coaches are deciding now", () => {
    for (const goal of [null, 9, 12]) {
      const c = check(goal, { currentUtr: 8.2, graduationYear: 2027 });
      expect(c.status).toBe("senior");
      expect(c.title).toBe("Coaches are deciding now");
      expect(c.expected).toBe(8.2);
      expect(c.detail).toBe("The summer before senior year has passed, so your number is your UTR today, 8.20.");
    }
  });

  it("no rating today: no check at all, never a made-up number", () => {
    expect(paceCheck({ ...BASE, currentUtr: 0, goalUtr: 8 })).toBeNull();
    expect(paceCheck({ ...BASE, currentUtr: null, goalUtr: 8 })).toBeNull();
  });

  it("the women's rule and a cap feed the same check", () => {
    const w = paceCheck({ ...BASE, gender: "female", goalUtr: null })!;
    expect(w.title).toBe("Projected for summer 2028");
    // The women's number (the title no longer carries it; the line above
    // the status does: "Recruiting UTR 7.4 (… today)").
    expect(w.expected).toBe(7.4);
    // A cap below the uncapped number holds the expected number at the cap.
    const capped = paceCheck({ ...BASE, cap: 7, goalUtr: 7 })!;
    expect(capped.expected).toBe(7);
    expect(capped.status).toBe("on-pace");
  });

  it("never says guaranteed, will, or a percent chance", () => {
    const all = [null, 5.5, 7.9, 8.1, 8.5, 12].flatMap((g) => {
      const c = check(g);
      const s = check(g, { graduationYear: 2027 });
      return [c.title, c.detail, s.title, s.detail];
    });
    for (const line of all) {
      expect(line).not.toMatch(/guarantee/i);
      expect(line).not.toMatch(/\bwill\b/i);
      expect(line).not.toMatch(/%|percent/i);
    }
  });
});
