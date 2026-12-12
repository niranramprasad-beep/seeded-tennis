import { describe, expect, it } from "vitest";
// computeUtrProjection (a regression through logged ratings) was deleted on
// 2026-12-12: the app projects with the shared rule, lib/projection-rule.ts.
import { gradeStandingName, nextFallDate } from "./utr-projection";

function d(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00`);
}

describe("nextFallDate", () => {
  it("picks this year's Sept 1 when still ahead", () => {
    expect(nextFallDate(d("2026-03-15"))).toEqual(new Date(2026, 8, 1));
  });

  it("rolls to next year's Sept 1 once past it", () => {
    expect(nextFallDate(d("2026-10-01"))).toEqual(new Date(2027, 8, 1));
  });

  it("treats Sept 1 itself as already being fall of that year", () => {
    expect(nextFallDate(new Date(2026, 8, 1))).toEqual(new Date(2026, 8, 1));
  });
});

describe("gradeStandingName", () => {
  it("names the four high school years", () => {
    expect(gradeStandingName(9)).toBe("freshman");
    expect(gradeStandingName(10)).toBe("sophomore");
    expect(gradeStandingName(11)).toBe("junior");
    expect(gradeStandingName(12)).toBe("senior");
  });

  it("falls back gracefully outside that range", () => {
    expect(gradeStandingName(8)).toBe("8th-grade");
  });
});
