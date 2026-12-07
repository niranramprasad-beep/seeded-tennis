import { describe, expect, it } from "vitest";
import {
  LANDING_PROJECTION_NOTE,
  landingProjectionCaps,
  landingYearlyGain,
  landingCoverageNote,
  landingFit,
  formatLandingCurrent,
  landingContextLine,
  nearestBothSides,
  projectLandingUtr,
} from "./landing-fit";
import { projectUtr, projectionYearlyGain } from "./projection-rule";
import { buildFitReport } from "./fit";
import type { SchoolLite } from "./types";

// The landing page checker (Niran, 2026-12-05, one rule since 2026-12-06).
// "today" and the cap are arguments so these never depend on the clock or
// the catalogue.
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

// The projection itself is THE public rule, pinned in
// lib/projection-rule.test.ts (Niran's six cases). Here: that the card uses
// it, its caps, and what the card does with the answer.
describe("the card projects with the one public rule", () => {
  it("is lib/projection-rule.ts's projectUtr, to the summer before senior year", () => {
    const mine = projectLandingUtr({ currentUtr: 9.4, graduationYear: 2028, gender: "women", today: DEC_5_2026, cap: 13 });
    const rule = projectUtr({ currentUtr: 9.4, graduationYear: 2028, gender: "women", today: DEC_5_2026, cap: 13 });
    expect(mine).toEqual(rule);
    expect(mine!.targetYear).toBe(2027);
    expect(landingYearlyGain).toBe(projectionYearlyGain);
  });
  it("no usable rating → null, never a default", () => {
    for (const u of [0, null, 25]) {
      expect(projectLandingUtr({ currentUtr: u, graduationYear: 2029, gender: "men", today: DEC_5_2026, cap: 16 })).toBeNull();
    }
  });
});

describe("landingProjectionCaps — whole numbers from checked teams only, plus one", () => {
  const s = (gender: "men" | "women", high?: number) =>
    ({ gender, ...(high === undefined ? {} : { utrRange: { high } }) }) as unknown as SchoolLite;
  it("the highest checked top for each gender, floored, plus one", () => {
    expect(landingProjectionCaps([s("men", 13), s("men", 14), s("women", 12), s("women"), s("men")])).toEqual({ men: 15, women: 13 });
  });
  it("a gender with no checked team has no cap", () => {
    expect(landingProjectionCaps([s("men", 13), s("women")])).toEqual({ men: 14, women: null });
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
    expect(formatLandingCurrent(r.projection.shown)).toBe("7.4");
    // 7.4 vs 6.2 = Safe bet; vs 8.0 and 8.4 (checked) = Stretch; 9.3, 12.0 = Long shot.
    expect(r.counts).toEqual({ likely: 1, target: 0, reach: 2, outOfRange: 2 });
    expect(Object.keys(r)).not.toContain("today");
  });

  it("a team printed between the exact and the printed projection gets the label the printed numbers say", () => {
    // women 9.4 / 2028 → 9.713, printed 9.7. A checked team averaging 9.71
    // is above the printed 9.7: a Good match, as the screen reads (the
    // unrounded 9.713 would have called it a Safe bet).
    const r = fit(9.4, 2028, [team("m", 9.71, { checked: true })])!;
    expect(r.projection.value).toBeGreaterThan(9.71);
    expect(r.list[0].band).toBe("target");
  });

  it("one line of context, with the real numbers", () => {
    const r = fit(9.4, 2028)!;
    expect(landingContextLine(r.currentUtr, r.projection)).toBe("Today 9.4 → 9.7 projected for the summer before senior year");
    expect(formatLandingCurrent(6)).toBe("6.0");
    expect(formatLandingCurrent(9.47)).toBe("9.47");
  });

  it("nearest in range: both sides of the projection, a mix of levels, never five Safe bets", () => {
    const many = [...schools, team("f", 5.0), team("g", 7.0), team("h", 7.5), team("i", 7.8)];
    const r = fit(6.0, 2029, many)!;
    // Three Safe bets below 7.4; the list takes the two nearest and fills
    // with the nearest above, in fit order.
    expect(r.list.map((x) => x.school.slug)).toEqual(["a", "g", "h", "i", "b"]);
    expect(r.list.map((x) => x.band)).toEqual(["likely", "likely", "target", "target", "reach"]);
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
    expect(LANDING_PROJECTION_NOTE).toBe("Projection is an estimate, not a promise.");
    expect(LANDING_PROJECTION_NOTE).not.toMatch(/1\.25|13\.0|13\.5/);
  });
});
