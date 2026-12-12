import { describe, expect, it } from "vitest";
import { buildFitReport, countBands, expectedPath, projectionPath, projectionTargetDate, recruitingTimeUtr } from "./fit";
import { projectUtr, projectionYearlyGain, yearsToProjectionTarget } from "./projection-rule";
import type { SchoolLite } from "./types";

// The fit engine's projection is THE public rule (lib/projection-rule.ts)
// since 2026-12-12: recruitingTimeUtr is projectUtr, mapped. These pin the
// cases the old suite named — a senior gets no growth, a missing UTR
// produces nothing, the target is the summer before senior year — against
// that rule.
//
// All dates are injected. A test whose answer depends on the day it runs is
// a test that will fail on some future morning for no reason.
//
// Grades at the pinned date:
//   class of 2027 -> grade 12 (senior)    class of 2028 -> grade 11 (junior)
//   class of 2029 -> grade 10             class of 2030 -> grade 9
//   class of 2031 -> grade 8
const NOW = new Date("2026-11-14T12:00:00");

// Unchecked teams: `avgRosterUTR` is the estimate the school's row shows, and
// the one number a label is judged against (Niran, 2026-11-30). The floor
// (`minCompetitiveUTR`) is on every school and decides nothing here.
function school(over: Partial<SchoolLite> & { slug: string }): SchoolLite {
  return {
    id: over.slug,
    name: "Test",
    shortName: "Test",
    city: "Testville",
    state: "CA",
    conference: "Test",
    division: "D1",
    gender: "women",
    primaryColor: "#000",
    secondaryColor: "#fff",
    textColor: "#fff",
    avgRosterUTR: 10,
    minCompetitiveUTR: 9,
    usNewsRanking: 50,
    ...over,
  };
}

const project = (currentUtr: number | null, graduationYear: number, gender: "male" | "female" = "female", cap: number | null = null) =>
  recruitingTimeUtr({ currentUtr, graduationYear, gender, cap, now: NOW });
const publicRule = (currentUtr: number, graduationYear: number, gender: "male" | "female" = "female", cap: number | null = null) =>
  projectUtr({ currentUtr, graduationYear, gender, cap, today: NOW })!;

describe("the target is August 1 of the summer before senior year", () => {
  it("projectionTargetDate is August 1 of graduation year − 1", () => {
    for (const y of [2027, 2028, 2029, 2030, 2031]) {
      const d = projectionTargetDate(y);
      expect([d.getFullYear(), d.getMonth(), d.getDate()], String(y)).toEqual([y - 1, 7, 1]);
    }
  });

  it("a junior still has the coming summer; a senior has none", () => {
    expect(yearsToProjectionTarget(2028, NOW)).toBeGreaterThan(0.5);
    expect(yearsToProjectionTarget(2027, NOW)).toBe(0);
    expect(yearsToProjectionTarget(2026, NOW)).toBe(0);
  });
});

describe("recruitingTimeUtr is the public rule, number for number", () => {
  it.each([
    [6, 2029, "male"],
    [9.4, 2028, "male"],
    [9.4, 2028, "female"],
    [6, 2029, "female"],
    [9, 2031, "female"],
    [11, 2027, "female"],
  ] as const)("%s, class of %s, %s", (utr, grad, gender) => {
    const app = project(utr, grad, gender)!;
    const pub = publicRule(utr, grad, gender);
    expect(app.value).toBe(pub.shown);
    expect(app.isProjected).toBe(pub.isProjected);
    expect(app.targetPassed).toBe(pub.targetPassed);
    expect(app.year).toBe(grad - 1);
  });

  it("the same cap gives the same number", () => {
    expect(project(9, 2031, "female", 10)!.value).toBe(publicRule(9, 2031, "female", 10).shown);
    expect(project(9, 2031, "female", 10)!.cappedByCeiling).toBe(true);
  });
});

describe("Class of 2027, UTR 11 — a senior", () => {
  const p = project(11, 2027)!;

  it("gets no growth: coaches are deciding now, on today's rating", () => {
    expect(p.value).toBe(11);
    expect(p.isProjected).toBe(false);
    expect(p.targetPassed).toBe(true);
    expect(p.assumption).toBeNull();
  });

  it("leaves every band on today's rating", () => {
    const r = buildFitReport({ currentUtr: 11, graduationYear: 2027, gender: "female", schools: [school({ slug: "a", avgRosterUTR: 12.5 })], now: NOW })!;
    expect(r.rows[0].todayBand).toBe("reach"); // exactly 1.5 below the 12.5 on the row
    expect(r.rows[0].recruitingBand).toBe(r.rows[0].todayBand);
    expect(r.canToggle).toBe(false);
  });
});

describe("Class of 2031, UTR 9 — the case that read as 'all reaches'", () => {
  it("no longer shows every program as a reach", () => {
    const p = project(9, 2031)!;
    expect(p.isProjected).toBe(true);
    const catalog = [
      school({ slug: "a", avgRosterUTR: 10.5 }),
      school({ slug: "b", avgRosterUTR: 11.5 }),
      school({ slug: "d", avgRosterUTR: 9.0 }),
    ];
    const today = countBands(catalog, 9);
    const atRecruiting = countBands(catalog, p.value);
    expect(today.likely + today.target).toBe(1);
    expect(atRecruiting.likely + atRecruiting.target).toBeGreaterThan(today.likely + today.target);
  });
});

describe("Class of 2029, UTR 6 — a five-point gap does not close", () => {
  it("is a Long shot today and at the expected number", () => {
    const r = buildFitReport({ currentUtr: 6, graduationYear: 2029, gender: "female", schools: [school({ slug: "far", avgRosterUTR: 11 })], now: NOW })!;
    expect(r.rows[0]).toMatchObject({ todayBand: "out-of-range", recruitingBand: "out-of-range" });
  });
});

describe("missing or impossible UTR", () => {
  it("returns null rather than a default", () => {
    expect(project(null, 2030)).toBeNull();
    expect(recruitingTimeUtr({ currentUtr: undefined, graduationYear: 2030, gender: "male", cap: null })).toBeNull();
    expect(project(0, 2030)).toBeNull();
    expect(project(Number.NaN, 2030)).toBeNull();
    expect(buildFitReport({ currentUtr: null, graduationYear: 2030, gender: "male", schools: [], now: NOW })).toBeNull();
  });
});

describe("never below today, never past the cap", () => {
  it("holds for any rating, class year, gender and cap", () => {
    for (const gender of ["male", "female"] as const)
      for (const grad of [2026, 2027, 2028, 2029, 2030, 2031])
        for (const utr of [1, 3.3, 6, 8.75, 10, 12.4, 14, 16.5])
          for (const cap of [null, 5, 11, 16]) {
            const p = project(utr, grad, gender, cap)!;
            const tag = `${gender} ${grad} ${utr} cap ${cap}`;
            expect(p.value, tag).toBeGreaterThanOrEqual(utr);
            if (cap != null) expect(p.value, tag).toBeLessThanOrEqual(Math.max(cap, utr));
          }
  });
});

describe("the numbers are deterministic", () => {
  it("gives the same answer for the same inputs, every time", () => {
    expect(project(9.25, 2030)).toEqual(project(9.25, 2030));
  });

  it("a projection prints to one decimal, not two", () => {
    const p = project(7.33, 2030)!;
    expect(p.isProjected).toBe(true);
    expect(Math.round(p.value * 10) / 10).toBe(p.value);
  });
});

describe("one rating on one date gets one band (verifier H1, 2026-11-16)", () => {
  // Team numbers spread from below to far above the expected rating. Each
  // team's floor sits 1.2 under its number; no label reads it.
  const schools = [9, 10, 11, 11.5, 11.6, 12, 12.1, 12.5, 13, 13.1, 13.5, 14, 15].map((number, i) =>
    school({ slug: `s${i}`, avgRosterUTR: number, minCompetitiveUTR: number - 1.2 })
  );
  const base = { currentUtr: 8.7, graduationYear: 2031, gender: "male" as const, schools, now: NOW };

  it("a goal equal to the expected number gives the same label on every row", () => {
    const projected = buildFitReport({ ...base, view: "recruiting" })!;
    expect(projected.utr.isProjected).toBe(true);
    const withGoal = buildFitReport({ ...base, goalUtr: projected.utr.value })!;
    for (const r of withGoal.rows) expect(r.goalBand, r.slug).toBe(r.recruitingBand);
    // The goal never replaces the main label.
    for (const s of schools) expect(withGoal.bandBySlug.get(s.slug), s.slug).toBe(projected.bandBySlug.get(s.slug));
  });

  it("every label is the expected number's gap to the row's team number", () => {
    const projected = buildFitReport({ ...base, view: "recruiting" })!;
    const v = projected.utr.value;
    const hundredths = (x: number) => Math.round(x * 100);
    for (const s of schools) {
      const gap = hundredths(s.avgRosterUTR) - hundredths(v);
      const expected = gap <= 0 ? "likely" : gap <= 50 ? "target" : gap <= 150 ? "reach" : "out-of-range";
      expect(projected.bandBySlug.get(s.slug), `${s.slug} (${s.avgRosterUTR})`).toBe(expected);
    }
  });

  it("no floor moves a label: the same teams with every floor moved give the same report rows", () => {
    const projected = buildFitReport({ ...base, view: "recruiting" })!;
    for (const shift of [-3, 0.7, 2.5]) {
      const moved = schools.map((s) => ({ ...s, minCompetitiveUTR: s.minCompetitiveUTR + shift }));
      expect(buildFitReport({ ...base, schools: moved, view: "recruiting" })!.rows, String(shift)).toEqual(projected.rows);
    }
  });
});

describe("expectedPath / projectionPath (the roadmap's checkpoints and the charts' line)", () => {
  // Class of 2029 seen on 2026-11-15: checkpoints Aug 1 2027 and Aug 1 2028.
  const NOW2 = new Date(2026, 10, 15, 12);
  const base = { currentUtr: 8, graduationYear: 2029, gender: "male" as const, cap: null, now: NOW2 };

  it("starts at today's rating and ends at the expected number, one Aug 1 at a time", () => {
    const path = expectedPath(base);
    expect(path[0]).toMatchObject({ value: 8, isToday: true });
    expect(path.slice(1).map((c) => [c.date.getFullYear(), c.date.getMonth(), c.date.getDate()])).toEqual([
      [2027, 7, 1],
      [2028, 7, 1],
    ]);
    expect(path[path.length - 1].value).toBe(recruitingTimeUtr(base)!.value);
    expect(path[path.length - 1].isFinal).toBe(true);
    for (let i = 1; i < path.length; i++) expect(path[i].value).toBeGreaterThanOrEqual(path[i - 1].value);
  });

  it("each checkpoint is the public rule aimed at that August", () => {
    const path = expectedPath(base);
    const mid = projectUtr({ currentUtr: 8, graduationYear: 2028, gender: "male", cap: null, today: NOW2 })!;
    expect(path[1].value).toBe(mid.shown);
    // and the first full step grows at the rule's own yearly gain or less
    expect(path[1].value - 8).toBeLessThanOrEqual(projectionYearlyGain(8, "male") + 0.05);
  });

  it("a senior's path is today alone, and the chart line is empty", () => {
    const senior = { ...base, graduationYear: 2027 };
    expect(expectedPath(senior)).toHaveLength(1);
    expect(projectionPath(senior)).toEqual([]);
  });

  it("is empty without a rating", () => {
    for (const currentUtr of [null, undefined, 0, Number.NaN]) {
      expect(expectedPath({ ...base, currentUtr })).toEqual([]);
      expect(projectionPath({ ...base, currentUtr })).toEqual([]);
    }
  });
});
