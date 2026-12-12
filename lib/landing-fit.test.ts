import { describe, expect, it } from "vitest";
import {
  LANDING_FOOTNOTE,
  LANDING_LIST_LIMIT,
  landingProjectionCaps,
  landingYearlyGain,
  landingCountParts,
  landingFit,
  formatLandingCurrent,
  landingHeadline,
  landingSubline,
  closestToLevel,
  projectLandingUtr,
} from "./landing-fit";
import { FIT_BAND_LABEL_COUNTED } from "@/components/seeded/ui/fit-badge";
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
    landingFit({ currentUtr, graduationYear, gender: "female", schools: list, today: DEC_5_2026, cap: 13 });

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

  it("the headline is the projection, and the line under it today's rating", () => {
    const r = fit(9.4, 2028)!;
    expect(landingHeadline(r.projection)).toBe("Projected 9.7");
    expect(landingSubline(r.currentUtr)).toBe("by the summer before senior year (9.4 today)");
    expect(formatLandingCurrent(6)).toBe("6.0");
    expect(formatLandingCurrent(9.47)).toBe("9.47");
  });

  it("three teams, the closest to the player's level from either side, in fit order", () => {
    expect(LANDING_LIST_LIMIT).toBe(3);
    const many = [...schools, team("f", 5.0), team("g", 7.0), team("h", 7.5), team("i", 7.8)];
    const r = fit(6.0, 2029, many)!;
    // Projected 7.4: g (0.4 below), h (0.1 above) and i (0.4 above) are the
    // closest; a (6.2) and b (8.0) are further away.
    expect(r.list.map((x) => x.school.slug)).toEqual(["g", "h", "i"]);
    expect(r.list.map((x) => x.band)).toEqual(["likely", "target", "target"]);
  });

  it("at least one Good match when one exists, even when it is not among the closest three", () => {
    const rows = [
      { slug: "s1", band: "likely" as const, gap: 0 },
      { slug: "s2", band: "likely" as const, gap: -0.05 },
      { slug: "s3", band: "likely" as const, gap: -0.1 },
      { slug: "g1", band: "target" as const, gap: 0.3 },
      { slug: "r1", band: "reach" as const, gap: 0.9 },
    ].map(({ slug, band, gap }) => ({ school: team(slug, 10), band, gap }));
    expect(closestToLevel(rows).map((x) => x.school.slug)).toEqual(["s2", "s1", "g1"]);
    // No Good match anywhere: simply the closest three.
    const none = rows.filter((x) => x.band !== "target");
    expect(closestToLevel(none).map((x) => x.school.slug)).toEqual(["s3", "s2", "s1"]);
  });

  it("never empty: nothing in range → still the three closest teams, and counts for what there is", () => {
    const hard = [team("x", 12.0), team("y", 11.0), team("z", 13.5), team("w", 10.6, { division: "D3" })];
    const r = fit(4.0, 2028, hard)!;
    expect(r.inRange).toBe(0);
    expect(r.list.map((x) => x.school.slug)).toEqual(["w", "y", "x"]);
    expect(landingCountParts(r.counts, FIT_BAND_LABEL_COUNTED).map((p) => p.text)).toEqual(["4 Long shots"]);
  });

  it("the counts sentence: Good matches first, zero groups left out, one and many", () => {
    const counts = { likely: 73, target: 26, reach: 23, outOfRange: 2 };
    expect(landingCountParts(counts, FIT_BAND_LABEL_COUNTED).map((p) => p.text)).toEqual([
      "26 Good matches",
      "73 Safe bets",
      "23 Stretches",
      "2 Long shots",
    ]);
    expect(
      landingCountParts({ likely: 1, target: 0, reach: 1, outOfRange: 0 }, FIT_BAND_LABEL_COUNTED).map((p) => p.text)
    ).toEqual(["1 Safe bet", "1 Stretch"]);
  });

  it("closestToLevel never returns more than the limit", () => {
    const rows = schools.map((school, i) => ({ school, band: "likely" as const, gap: i - 2 }));
    expect(closestToLevel(rows, 2)).toHaveLength(2);
    expect(closestToLevel(rows)).toHaveLength(3);
  });

  it("no usable rating → null", () => {
    expect(fit(0, 2029)).toBeNull();
  });

  it("the small line under the button", () => {
    expect(LANDING_FOOTNOTE).toBe("An estimate, not a promise.");
  });
});
