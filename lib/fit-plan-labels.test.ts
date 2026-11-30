// With a Plan UTR set, all four labels come from the plan (Niran,
// 2026-11-30), and the labels are consistent with the team lines they are
// judged on: a team with a higher floor never gets a better label than a
// team with a lower floor, except that Safe bet is judged on the middle.
//
// Why: with a 9.50 plan the Schools list showed Johns Hopkins (est. 10.5)
// and Middlebury (est. 10.6) as Good match but St. Bonaventure (avg 9.97) as
// Long shot, and Stretch was always 0. Safe bet / Good match were judged on
// the plan, Stretch / Long shot on today's rating grown at 1.5 a year.
import { describe, expect, it } from "vitest";
import { buildFitReport } from "./fit";
import { PLAN_STRETCH_GAP_UTR, type SchoolFitBand } from "./school-fit";
import { mensD1Schools } from "./db/schools-data-mens";
import { womensD1Schools } from "./db/schools-data-womens";
import { extraSchools } from "./db/schools-data-extra";

const NOW = new Date("2026-11-30T12:00:00");
const RANK: Record<SchoolFitBand, number> = { "out-of-range": 0, reach: 1, target: 2, likely: 3 };

type Team = { slug: string; minCompetitiveUTR: number; avgRosterUTR: number };
const team = (slug: string, floor: number, middle: number): Team => ({ slug, minCompetitiveUTR: floor, avgRosterUTR: middle });

// A slow logged trend (made-up numbers): today's rating grown at 1.5 a year
// never reaches a 9.xx floor by the summer before senior year.
const HISTORY = [
  { date: new Date("2026-02-15T12:00:00"), utr: 4.8 },
  { date: new Date("2026-07-01T12:00:00"), utr: 5.5 },
  { date: new Date("2026-11-20T12:00:00"), utr: 6.0 },
];

function planReport(planUtr: number, schools: Team[], history = HISTORY) {
  return buildFitReport({
    currentUtr: 6.0,
    graduationYear: 2029,
    gender: "male",
    schools,
    planUtr,
    projectionInput: { utrHistory: history, graduationYear: 2029, gender: "male", now: NOW },
    now: NOW,
  })!;
}

describe("a Plan UTR judges all four labels", () => {
  const schools = [
    team("above-middle", 8.8, 9.4), // plan 9.50 at or above the middle
    team("at-middle", 9.0, 9.5),
    team("at-floor", 9.5, 10.4), // at the floor exactly: Good match
    team("just-below", 9.51, 10.0), // 0.01 below the floor
    team("one-below", 10.5, 11.0), // exactly 1.0 below: Stretch
    team("one-below-float", 10.6, 11.0), // plan 9.60 case below
    team("just-over-one", 10.51, 11.0), // 1.01 below: Long shot
    team("far", 12.0, 12.8),
  ];

  it("Safe bet at or above the middle, Good match at or above the floor", () => {
    const r = planReport(9.5, schools);
    expect(r.utr.source).toBe("plan");
    expect(r.bandBySlug.get("above-middle")).toBe("likely");
    expect(r.bandBySlug.get("at-middle")).toBe("likely");
    expect(r.bandBySlug.get("at-floor")).toBe("target");
  });

  it("Stretch when 1.0 or less below the floor, Long shot when more", () => {
    expect(PLAN_STRETCH_GAP_UTR).toBe(1.0);
    const r = planReport(9.5, schools);
    expect(r.bandBySlug.get("just-below")).toBe("reach");
    expect(r.bandBySlug.get("one-below")).toBe("reach");
    expect(r.bandBySlug.get("just-over-one")).toBe("out-of-range");
    expect(r.bandBySlug.get("far")).toBe("out-of-range");
    // 10.6 − 9.6 is 0.9999999999999996 in floating point; still exactly 1.0.
    expect(planReport(9.6, schools).bandBySlug.get("one-below-float")).toBe("reach");
  });

  it("ignores the logged history and today's rating: no growth enters", () => {
    const fast = [
      { date: new Date("2025-11-30T12:00:00"), utr: 4.0 },
      { date: new Date("2026-05-30T12:00:00"), utr: 5.0 },
      { date: new Date("2026-11-20T12:00:00"), utr: 6.0 },
    ];
    const a = planReport(9.5, schools);
    const b = planReport(9.5, schools, fast);
    const c = planReport(9.5, schools, []);
    for (const s of schools) {
      expect(b.bandBySlug.get(s.slug)).toBe(a.bandBySlug.get(s.slug));
      expect(c.bandBySlug.get(s.slug)).toBe(a.bandBySlug.get(s.slug));
    }
    // Today and the recruiting view are the same answer for a plan.
    expect(a.todayCounts).toEqual(a.recruitingCounts);
  });

  it("the reported case: a below-floor team within 1.0 is a Stretch, not a Long shot", () => {
    // Shapes only (no real team's numbers): an estimated team whose floor is
    // under the plan, and a checked team whose floor is just over it.
    const r = planReport(9.5, [team("estimated", 9.0, 10.5), team("checked", 9.7, 9.97)]);
    expect(r.bandBySlug.get("estimated")).toBe("target");
    expect(r.bandBySlug.get("checked")).toBe("reach");
    expect(r.counts.reach).toBe(1);
  });
});

describe("labels are consistent with the team lines", () => {
  // Deterministic pseudo-random teams with middle >= floor.
  function rng(seed: number) {
    let x = seed;
    return () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
  }
  const rand = rng(42);
  const random: Team[] = Array.from({ length: 300 }, (_, i) => {
    const floor = Math.round((6 + rand() * 8) * 100) / 100;
    return team(`r${i}`, floor, Math.round((floor + rand() * 2) * 100) / 100);
  });
  const catalog: Team[] = [...mensD1Schools, ...womensD1Schools, ...extraSchools].map((s) => team(s.slug, s.minCompetitiveUTR, s.avgRosterUTR));

  const reports = (schools: Team[]) => [
    ...[7.0, 8.2, 9.5, 10.75, 12.3].map((plan) => ({ name: `plan ${plan}`, r: planReport(plan, schools) })),
    // No Plan UTR: today's rule, with and without a logged history.
    {
      name: "estimate, logged history",
      r: buildFitReport({ currentUtr: 8.2, graduationYear: 2029, gender: "male", schools, projectionInput: { utrHistory: HISTORY.map((h, i) => ({ ...h, utr: 7.4 + i * 0.4 })), graduationYear: 2029, gender: "male", now: NOW }, now: NOW })!,
    },
    {
      name: "estimate, one rating",
      r: buildFitReport({ currentUtr: 8.2, graduationYear: 2029, gender: "male", schools, projectionInput: { utrHistory: [{ date: new Date("2026-11-29T12:00:00"), utr: 8.2 }], graduationYear: 2029, gender: "male", now: NOW }, now: NOW })!,
    },
  ];

  for (const [label, schools] of [["random teams", random], ["the legacy catalog", catalog]] as const) {
    for (const { name, r } of reports(schools as Team[])) {
      it(`${label}, ${name}: a higher floor never gets a better label, unless that team is a Safe bet on its middle`, () => {
        const bad: string[] = [];
        for (const a of schools) {
          for (const b of schools) {
            if (b.minCompetitiveUTR <= a.minCompetitiveUTR) continue;
            const ba = r.bandBySlug.get(a.slug)!;
            const bb = r.bandBySlug.get(b.slug)!;
            if (RANK[bb] <= RANK[ba]) continue;
            // The one allowed case: Safe bet is judged on the middle, so a
            // higher-floor team with a lower middle can be a Safe bet while a
            // lower-floor, higher-middle team is a Good match.
            const allowed = bb === "likely" && ba === "target" && b.avgRosterUTR < a.avgRosterUTR;
            if (!allowed) bad.push(`${b.slug}(${bb}) over ${a.slug}(${ba})`);
          }
        }
        expect(bad).toEqual([]);
      });

      it(`${label}, ${name}: a team at least as high on both lines never gets a better label`, () => {
        for (const a of schools) {
          for (const b of schools) {
            if (b.minCompetitiveUTR >= a.minCompetitiveUTR && b.avgRosterUTR >= a.avgRosterUTR) {
              expect(RANK[r.bandBySlug.get(b.slug)!]).toBeLessThanOrEqual(RANK[r.bandBySlug.get(a.slug)!]);
            }
          }
        }
      });
    }
  }
});
