import { describe, expect, it } from "vitest";
import {
  LANDING_PROJECTION_NOTE,
  formatLandingProjection,
  landingProjectionCaps,
  landingYearlyGain,
  landingCoverageNote,
  landingFit,
  formatLandingCurrent,
  landingContextLine,
  nearestBothSides,
  projectLandingUtr,
  yearsUntilCollege,
} from "./landing-fit";
import { buildFitReport } from "./fit";
import type { SchoolLite } from "./types";

// The landing page checker's projection (Niran, 2026-12-05): a yearly gain
// that shrinks as the rating rises, stepped a year at a time to August 1 of
// the graduation year, capped per gender. "today" and the cap are arguments
// so these never depend on the clock or the catalogue.
const DEC_5_2026 = new Date(2026, 11, 5, 12);

// Fictional teams, judged on their (estimated or checked) TEAM number only.
// No individual player's rating appears here.
function team(slug: string, teamNumber: number, opts: { checked?: boolean; division?: "D1" | "D2" | "D3" } = {}): SchoolLite {
  return {
    id: slug,
    slug,
    name: `School ${slug}`,
    shortName: slug,
    division: opts.division ?? "D1",
    gender: "women",
    avgRosterUTR: teamNumber,
    minCompetitiveUTR: teamNumber - 1,
    ...(opts.checked ? { utrRange: { mean: teamNumber } } : {}),
  } as unknown as SchoolLite;
}

describe("yearsUntilCollege", () => {
  it("counts to August 1 of the graduation year, with decimals", () => {
    expect(yearsUntilCollege(2029, DEC_5_2026)).toBeCloseTo(2.6557, 3);
  });
  it("is never below zero", () => {
    expect(yearsUntilCollege(2025, DEC_5_2026)).toBe(0);
    expect(yearsUntilCollege(2026, DEC_5_2026)).toBe(0);
  });
  it("reads today's calendar date, not the hour", () => {
    expect(yearsUntilCollege(2029, new Date(2026, 11, 5, 0, 1))).toBe(yearsUntilCollege(2029, new Date(2026, 11, 5, 23, 59)));
  });
});

// The test caps (14 men, 13 women) are fixtures for the cap rule, not the
// catalogue's real caps (app/page.tsx works those out from checked teams).
const CAP = { men: 14, women: 13 } as const;
const project = (gender: "men" | "women", currentUtr: number | null, graduationYear: number, cap: number | null = CAP[gender]) =>
  projectLandingUtr({ currentUtr, graduationYear, gender, today: DEC_5_2026, cap });

describe("landingYearlyGain", () => {
  it("base = clamp(2.25 − utr/6, 0.50, 1.5); men = base", () => {
    expect(landingYearlyGain(3, "men")).toBe(1.5);
    expect(landingYearlyGain(9, "men")).toBeCloseTo(0.75, 10);
    expect(landingYearlyGain(12, "men")).toBe(0.5);
  });
  it("women = max(0.35, 0.70 × base)", () => {
    expect(landingYearlyGain(3, "women")).toBeCloseTo(1.05, 10);
    expect(landingYearlyGain(9, "women")).toBeCloseTo(0.525, 10);
    expect(landingYearlyGain(12, "women")).toBe(0.35);
  });
});

describe("projectLandingUtr — the final rule (today 2026-12-05, caps 14 / 13)", () => {
  it.each([
    ["men", 9.4, 2028, 10.5],
    ["men", 6.0, 2029, 8.9],
    ["women", 9.4, 2028, 10.2],
    ["women", 6.0, 2029, 8.1],
  ] as const)("%s %s, class of %s → about %s", (gender, utr, year, expected) => {
    const p = project(gender, utr, year)!;
    expect(formatLandingProjection(p.value)).toBe(expected.toFixed(1));
    expect(p.capped).toBe(false);
    expect(p.collegeYear).toBe(year);
  });

  it("steps a year at a time, working the gain out again each year, then a partial year", () => {
    // men 9.4 → +0.683 (a full year) → 10.083 → +0.569 × 0.656 → 10.457
    const years = yearsUntilCollege(2028, DEC_5_2026);
    const first = 9.4 + landingYearlyGain(9.4, "men");
    const expected = first + landingYearlyGain(first, "men") * (years - 1);
    expect(project("men", 9.4, 2028)!.value).toBeCloseTo(expected, 10);
    expect(project("men", 9.4, 2028)!.value).toBeCloseTo(10.457, 3);
  });

  it("men 13.2, class of 2030 → capped at 14", () => {
    const p = project("men", 13.2, 2030)!;
    expect(p.value).toBe(14);
    expect(p.capped).toBe(true);
  });

  it("women 12.6, class of 2030 → capped at 13", () => {
    const p = project("women", 12.6, 2030)!;
    expect(p.value).toBe(13);
    expect(p.capped).toBe(true);
  });

  it.each(["men", "women"] as const)("%s: a graduation year already past → unchanged", (gender) => {
    for (const utr of [4.37, 9.4, 13.2]) {
      const p = project(gender, utr, 2025)!;
      expect(p.value).toBe(utr);
      expect(p.yearsLeft).toBe(0);
    }
  });

  it("the cap never pulls a rating that is already above it down", () => {
    const p = project("women", 13.6, 2028)!;
    expect(p.value).toBe(13.6);
    expect(p.capped).toBe(false);
  });

  it("no checked team for a gender → no cap", () => {
    expect(project("men", 13.2, 2030, null)!.value).toBeGreaterThan(14);
  });

  it("a senior with under one year left grows by part of one year's gain", () => {
    const years = yearsUntilCollege(2027, DEC_5_2026);
    expect(years).toBeLessThan(1);
    expect(project("men", 9.5, 2027)!.value).toBeCloseTo(9.5 + landingYearlyGain(9.5, "men") * years, 10);
  });

  it("is pure: the same today and cap give the same answer", () => {
    expect(project("women", 7.91, 2030)).toEqual(project("women", 7.91, 2030));
  });

  it("prints to one decimal, and the fit rule judges what is printed", () => {
    const p = project("women", 9.4, 2028)!;
    expect(Number(p.value.toFixed(1))).not.toBe(p.value);
    expect(p.shown).toBe(10.2);
    expect(formatLandingProjection(p.value)).toBe("10.2");
  });

  it("what is printed is never below today's rating, and a past year prints today's rating as typed", () => {
    expect(project("men", 9.47, 2025)!.shown).toBe(9.47);
    // 9.44 + a sliver rounds to 9.4, below today: held at today's rating.
    const sliver = projectLandingUtr({ currentUtr: 9.44, graduationYear: 2027, gender: "women", today: new Date(2027, 6, 31, 12), cap: 13 })!;
    expect(sliver.value).toBeGreaterThan(9.44);
    expect(sliver.shown).toBe(9.44);
  });

  it("no usable rating → null, never a default", () => {
    expect(project("men", 0, 2029)).toBeNull();
    expect(project("men", null, 2029)).toBeNull();
    expect(project("men", 25, 2029)).toBeNull();
  });
});

describe("landingProjectionCaps — whole numbers from checked teams only", () => {
  const s = (gender: "men" | "women", high?: number) =>
    ({ gender, ...(high === undefined ? {} : { utrRange: { high } }) }) as unknown as SchoolLite;
  it("the highest checked top for each gender, floored", () => {
    expect(landingProjectionCaps([s("men", 13), s("men", 14), s("women", 12), s("women"), s("men")])).toEqual({ men: 14, women: 12 });
  });
  it("a gender with no checked team has no cap", () => {
    expect(landingProjectionCaps([s("men", 13), s("women")])).toEqual({ men: 13, women: null });
  });
  it("only ever returns whole numbers", () => {
    const caps = landingProjectionCaps([s("men", 13.9), s("women", 12.2)]);
    expect(Number.isInteger(caps.men)).toBe(true);
    expect(Number.isInteger(caps.women)).toBe(true);
  });
});

describe("landingFit — the one fit rule, on the projected rating only", () => {
  const schools = [team("a", 6.2), team("b", 8.0), team("c", 8.4, { checked: true }), team("d", 9.3), team("e", 12.0)];
  const fit = (currentUtr: number | null, graduationYear: number, list: SchoolLite[] = schools) =>
    landingFit({ currentUtr, graduationYear, gender: "female", schools: list, programLabel: "women's", today: DEC_5_2026, cap: 13 });

  it("the counts are buildFitReport's at the projected rating, and there is no today answer", () => {
    const r = fit(6.0, 2029)!;
    const at = (utr: number) =>
      buildFitReport({ currentUtr: utr, graduationYear: 2029, gender: "female", schools, view: "today", now: DEC_5_2026 })!.todayCounts;
    expect(r.counts).toEqual(at(r.projection.shown));
    expect(formatLandingProjection(r.projection.value)).toBe("8.1");
    // 8.10 vs 8.0 = Safe bet; vs 8.4 (checked) = Good match; vs 9.3 = Stretch.
    expect(r.counts).toEqual({ likely: 2, target: 1, reach: 1, outOfRange: 1 });
    expect(Object.keys(r)).not.toContain("today");
  });

  it("a team printed between the exact and the printed projection gets the label the printed numbers say", () => {
    // women 9.4 / 2028 → 10.157, printed 10.2. A checked team averaging
    // 10.18 is at or below the printed 10.2: a Safe bet, as the screen reads.
    const r = fit(9.4, 2028, [team("m", 10.18, { checked: true })])!;
    expect(r.list[0].band).toBe("likely");
  });

  it("one line of context, with the real numbers", () => {
    const r = fit(9.4, 2028)!;
    expect(landingContextLine(r.currentUtr, r.projection)).toBe("Today 9.4 → fall 2028 projected 10.2");
    expect(formatLandingCurrent(6)).toBe("6.0");
    expect(formatLandingCurrent(9.47)).toBe("9.47");
  });

  it("nearest in range: both sides of the projection, a mix of levels, never five Safe bets", () => {
    const many = [...schools, team("f", 5.0), team("g", 7.0), team("h", 7.5), team("i", 7.8)];
    const r = fit(6.0, 2029, many)!;
    // Six Safe bets below 8.10; the list takes the two nearest and fills
    // with the nearest above, in fit order.
    expect(r.list.map((x) => x.school.slug)).toEqual(["i", "b", "c", "d", "e"]);
    expect(r.list.map((x) => x.band)).toEqual(["likely", "likely", "target", "reach", "out-of-range"]);
    expect(r.coverageNote).toBeNull();
  });

  it("a short side's places go to the other (all Safe bets only when nothing is above)", () => {
    const easy = [team("p", 5.0), team("q", 6.0), team("r", 7.0), team("s", 7.5), team("t", 8.0), team("u", 4.0)];
    expect(fit(6.0, 2029, easy)!.list.map((x) => x.school.slug)).toEqual(["p", "q", "r", "s", "t"]);
  });

  it("never empty: nothing in range → the closest teams by gap and the coverage note", () => {
    const hard = [team("x", 12.0), team("y", 11.0), team("z", 13.5), team("w", 10.6, { division: "D3" })];
    const r = fit(4.0, 2028, hard)!;
    expect(r.inRange).toBe(0);
    expect(r.list.map((x) => x.school.slug)).toEqual(["w", "y", "x", "z"]);
    expect(r.coverageNote).toBe(
      "Seeded covers mostly Division 1 right now: 3 of the 4 women's programs on our list are Division 1. Most Division 2, Division 3, NAIA and junior college teams are not on it yet."
    );
  });

  it("the coverage note counts the catalogue, and says 'only' when it is all Division 1", () => {
    expect(landingCoverageNote([{ division: "D1" }, { division: "D1" }], "men's")).toBe(
      "Seeded only covers Division 1 right now: all 2 men's programs on our list are Division 1. Division 2, Division 3, NAIA and junior college teams are not on it yet."
    );
  });

  it("nearestBothSides never returns more than the limit", () => {
    const rows = schools.map((school, i) => ({ school, band: "likely" as const, gap: i - 2 }));
    expect(nearestBothSides(rows, 3)).toHaveLength(3);
  });

  it("no usable rating → null", () => {
    expect(fit(0, 2029)).toBeNull();
  });

  it("the assumption sentence", () => {
    expect(LANDING_PROJECTION_NOTE).toBe(
      "Projection assumes players improve faster at lower UTRs and slower at higher ones. Rates are estimates based on how recruits have improved in the past. It is an assumption, not a promise."
    );
    expect(LANDING_PROJECTION_NOTE).not.toMatch(/1\.25|13\.0|13\.5/);
  });
});
