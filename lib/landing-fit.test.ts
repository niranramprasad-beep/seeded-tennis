import { describe, expect, it } from "vitest";
import {
  LANDING_PROJECTION_CAP,
  LANDING_PROJECTION_NOTE,
  landingCoverageNote,
  landingFit,
  landingProjectedHeading,
  landingTodayHeading,
  projectLandingUtr,
  yearsUntilCollege,
} from "./landing-fit";
import { buildFitReport } from "./fit";
import type { SchoolLite } from "./types";

// The landing page checker's projection (Niran, 2026-12-05): current UTR +
// 1.25 a year to August 1 of the graduation year, capped at 13.0, one
// decimal. "today" is an argument so these never depend on the clock.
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

describe("projectLandingUtr", () => {
  it("UTR 6.0, class of 2029, on 2026-12-05 → about 9.3", () => {
    const p = projectLandingUtr({ currentUtr: 6.0, graduationYear: 2029, today: DEC_5_2026 })!;
    expect(p.value).toBe(9.3);
    expect(p.collegeYear).toBe(2029);
    expect(p.capped).toBe(false);
    expect(landingProjectedHeading(p)).toBe("By fall 2029 (projected 9.3)");
  });

  it("a graduation year already past: no change", () => {
    const p = projectLandingUtr({ currentUtr: 8.4, graduationYear: 2025, today: DEC_5_2026 })!;
    expect(p.value).toBe(8.4);
    expect(p.yearsLeft).toBe(0);
  });

  it("a high UTR hits the 13.0 cap", () => {
    const p = projectLandingUtr({ currentUtr: 11.5, graduationYear: 2030, today: DEC_5_2026 })!;
    expect(p.value).toBe(LANDING_PROJECTION_CAP);
    expect(p.capped).toBe(true);
  });

  it("the cap never pulls a rating that is already above it down", () => {
    const p = projectLandingUtr({ currentUtr: 13.6, graduationYear: 2028, today: DEC_5_2026 })!;
    expect(p.value).toBe(13.6);
    expect(p.capped).toBe(false);
  });

  it("a senior with under one year left grows by less than one year's gain", () => {
    const years = yearsUntilCollege(2027, DEC_5_2026);
    expect(years).toBeGreaterThan(0);
    expect(years).toBeLessThan(1);
    const p = projectLandingUtr({ currentUtr: 9.5, graduationYear: 2027, today: DEC_5_2026 })!;
    // 9.5 + 1.25 × 0.65 = 10.31 → 10.3
    expect(p.value).toBe(10.3);
  });

  it("applies to every graduation year, each a little further out", () => {
    const values = [2027, 2028, 2029, 2030, 2031, 2032].map(
      (y) => projectLandingUtr({ currentUtr: 5.0, graduationYear: y, today: DEC_5_2026 })!.value
    );
    for (let i = 1; i < values.length; i++) expect(values[i]).toBeGreaterThan(values[i - 1]);
  });

  it("is one decimal", () => {
    for (const utr of [4.37, 7.91, 10.05]) {
      const v = projectLandingUtr({ currentUtr: utr, graduationYear: 2028, today: DEC_5_2026 })!.value;
      expect(Number(v.toFixed(1))).toBe(v);
    }
  });

  it("no usable rating → null, never a default", () => {
    expect(projectLandingUtr({ currentUtr: 0, graduationYear: 2029, today: DEC_5_2026 })).toBeNull();
    expect(projectLandingUtr({ currentUtr: null, graduationYear: 2029, today: DEC_5_2026 })).toBeNull();
    expect(projectLandingUtr({ currentUtr: 25, graduationYear: 2029, today: DEC_5_2026 })).toBeNull();
  });
});

describe("landingFit — the one fit rule, run twice", () => {
  const schools = [team("a", 6.2), team("b", 9.0), team("c", 9.6, { checked: true }), team("d", 10.4), team("e", 12.0)];

  it("today and projected counts are buildFitReport's today counts for each rating", () => {
    const r = landingFit({ currentUtr: 6.0, graduationYear: 2029, gender: "female", schools, programLabel: "women's", today: DEC_5_2026 })!;
    const at = (utr: number) =>
      buildFitReport({ currentUtr: utr, graduationYear: 2029, gender: "female", schools, view: "today", now: DEC_5_2026 })!.todayCounts;
    expect(r.today.counts).toEqual(at(6.0));
    expect(r.projected.counts).toEqual(at(9.3));
    expect(landingTodayHeading(r.today.utr)).toBe("Today (6.00)");
    // 9.3 vs 9.0 = Safe bet; vs 9.6 (checked) = Good match; vs 10.4 = Stretch.
    expect(r.projected.counts).toEqual({ likely: 2, target: 1, reach: 1, outOfRange: 1 });
  });

  it("lists in-range teams nearest the projected rating, and says nothing about coverage", () => {
    const r = landingFit({ currentUtr: 6.0, graduationYear: 2029, gender: "female", schools, programLabel: "women's", today: DEC_5_2026 })!;
    expect(r.projected.listKind).toBe("in-range");
    expect(r.projected.list.map((x) => x.school.slug)).toEqual(["b", "c", "a"]);
    expect(r.projected.listOf).toBe(3);
    expect(r.coverageNote).toBeNull();
  });

  it("never empty: nothing in range → the closest teams by gap and the coverage note", () => {
    const hard = [team("x", 12.0), team("y", 11.0), team("z", 13.5), team("w", 10.6, { division: "D3" })];
    const r = landingFit({ currentUtr: 4.0, graduationYear: 2028, gender: "female", schools: hard, programLabel: "women's", today: DEC_5_2026 })!;
    expect(r.projected.inRange).toBe(0);
    expect(r.projected.listKind).toBe("closest");
    expect(r.projected.list.map((x) => x.school.slug)).toEqual(["w", "y", "x", "z"]);
    expect(r.coverageNote).toBe(
      "Seeded covers mostly Division 1 right now: 3 of the 4 women's programs on our list are Division 1. Most Division 2, Division 3, NAIA and junior college teams are not on it yet."
    );
  });

  it("the coverage note counts the catalogue, never a typed number", () => {
    expect(landingCoverageNote([{ division: "D1" }, { division: "D1" }], "men's")).toMatch(/all 2 men's programs on our list are Division 1/);
  });

  it("no usable rating → null", () => {
    expect(landingFit({ currentUtr: 0, graduationYear: 2029, gender: "female", schools, programLabel: "women's", today: DEC_5_2026 })).toBeNull();
  });

  it("the assumption sentence", () => {
    expect(LANDING_PROJECTION_NOTE).toBe("Projection assumes you gain 1.25 UTR a year. That is an assumption, not a promise.");
  });
});
