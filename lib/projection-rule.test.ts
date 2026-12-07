import { describe, expect, it } from "vitest";
import {
  PROJECTION_LABEL,
  formatProjection,
  projectUtr,
  projectionCaps,
  projectionTargetYear,
  projectionYearlyGain,
  recentChangePhrase,
  yearsToProjectionTarget,
} from "./projection-rule";

// Niran's brief, 2026-12-06: today = 2026-12-06, test caps 16 (men) and 12
// (women). Each expected value was worked out from the rule by hand (a
// separate script, not this code): base = clamp(2.25 − utr/6, 0.5, 1.5);
// men gain base, women max(0.35, 0.7 × base); one year at a time to
// August 1 of grad year − 1, the last step a part year.
const today = new Date(2026, 11, 6);
const CAPS = { men: 16, women: 12 };
const shown = (utr: number, grad: number, gender: "men" | "women") =>
  formatProjection(projectUtr({ currentUtr: utr, graduationYear: grad, gender, today, cap: CAPS[gender] })!);

describe("the one projection rule", () => {
  it("men 6.0, class of 2029 -> 7.9", () => expect(shown(6.0, 2029, "men")).toBe("7.9"));
  it("men 9.4, class of 2028 -> 9.8", () => expect(shown(9.4, 2028, "men")).toBe("9.8"));
  it("women 9.4, class of 2028 -> 9.7", () => expect(shown(9.4, 2028, "women")).toBe("9.7"));
  it("women 6.0, class of 2029 -> 7.4", () => expect(shown(6.0, 2029, "women")).toBe("7.4"));

  it("men 14.9, class of 2030 -> held at the cap, 16.0", () => {
    const p = projectUtr({ currentUtr: 14.9, graduationYear: 2030, gender: "men", today, cap: 16 })!;
    expect(formatProjection(p)).toBe("16.0");
    expect(p.capped).toBe(true);
  });

  it("a senior whose summer has passed is unchanged", () => {
    const p = projectUtr({ currentUtr: 10.3, graduationYear: 2027, gender: "men", today, cap: 16 })!;
    expect(p.targetPassed).toBe(true);
    expect(p.isProjected).toBe(false);
    expect(formatProjection(p)).toBe("10.3");
    // Exact figure kept when nothing changed.
    expect(formatProjection(projectUtr({ currentUtr: 9.47, graduationYear: 2027, gender: "women", today, cap: 12 })!)).toBe(
      "9.47"
    );
  });

  it("targets August 1 of the year before graduation", () => {
    expect(projectionTargetYear(2029)).toBe(2028);
    expect(yearsToProjectionTarget(2028, new Date(2027, 7, 1))).toBe(0);
    expect(yearsToProjectionTarget(2029, new Date(2027, 7, 1))).toBeCloseTo(366 / 365.25, 6);
  });

  it("works the gain out again at the start of each year", () => {
    expect(projectionYearlyGain(6, "men")).toBe(1.25);
    expect(projectionYearlyGain(6, "women")).toBeCloseTo(0.875, 10);
    expect(projectionYearlyGain(3, "men")).toBe(1.5);
    expect(projectionYearlyGain(13, "men")).toBe(0.5);
    expect(projectionYearlyGain(13, "women")).toBe(0.35);
    // One full year from 6.0 for a man, then part of a second year at the new rate.
    const p = projectUtr({ currentUtr: 6, graduationYear: 2029, gender: "men", today, cap: null })!;
    const first = 6 + 1.25;
    const second = first + (2.25 - first / 6) * (p.yearsLeft - 1);
    expect(p.value).toBeCloseTo(second, 10);
  });

  it("the cap never sits below today's rating", () => {
    const p = projectUtr({ currentUtr: 12.4, graduationYear: 2029, gender: "women", today, cap: 12 })!;
    expect(p.shown).toBe(12.4);
    expect(p.isProjected).toBe(false);
  });

  it("never prints below today's rating", () => {
    for (let u = 1; u <= 16.5; u += 0.37) {
      for (const g of [2027, 2028, 2029, 2030, 2031] as const) {
        const p = projectUtr({ currentUtr: u, graduationYear: g, gender: "women", today, cap: 12 })!;
        expect(p.shown).toBeGreaterThanOrEqual(u);
      }
    }
  });

  it("no rating, no projection", () => {
    expect(projectUtr({ currentUtr: null, graduationYear: 2029, gender: "men", today, cap: 16 })).toBeNull();
    expect(projectUtr({ currentUtr: 0, graduationYear: 2029, gender: "men", today, cap: 16 })).toBeNull();
  });
});

describe("projectionCaps", () => {
  it("is the highest whole-number team top for each gender, plus one", () => {
    const caps = projectionCaps([
      { gender: "men", utrRange: { low: 12, middle: 13, high: 14, mean: 13.1, source: "", date: "" } as never },
      { gender: "men", utrRange: { low: 11, middle: 12, high: 15, mean: 12.2, source: "", date: "" } as never },
      { gender: "women", utrRange: { low: 9, middle: 10, high: 11, mean: 10.1, source: "", date: "" } as never },
      { gender: "women", utrRange: undefined },
    ]);
    expect(caps).toEqual({ men: 16, women: 12 });
  });
  it("no checked team: no cap", () => {
    expect(projectionCaps([])).toEqual({ men: null, women: null });
  });
});

describe("past ratings are context only", () => {
  it("says the change, the year-ago answer first", () => {
    expect(recentChangePhrase({ currentUtr: 9.4, yearAgoUtr: 8.8, sixMonthsAgoUtr: 9.1 })).toBe("up 0.6 in the last year");
    expect(recentChangePhrase({ currentUtr: 9.4, sixMonthsAgoUtr: 9.6 })).toBe("down 0.2 in the last 6 months");
    expect(recentChangePhrase({ currentUtr: 9.4, yearAgoUtr: 9.4 })).toBe("no change in the last year");
    expect(recentChangePhrase({ currentUtr: 9.4 })).toBeNull();
  });
  it("does not move the projection", () => {
    const a = projectUtr({ currentUtr: 9.4, graduationYear: 2028, gender: "men", today, cap: 16 });
    // projectUtr takes no past rating at all: the type has no place for one.
    expect(Object.keys(a!)).not.toContain("pace");
  });
});

it("one label everywhere", () => {
  expect(PROJECTION_LABEL).toBe("projected for the summer before senior year");
});
