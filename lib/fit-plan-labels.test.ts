// With a Plan UTR set, all four labels come from the plan (Niran,
// 2026-11-29), and the labels are consistent with the team lines they are
// judged on.
//
// Why: with a 9.50 plan the Schools list showed Johns Hopkins (est. 10.5)
// and Middlebury (est. 10.6) as Good match but St. Bonaventure (avg 9.97) as
// Long shot, and Stretch was always 0. Safe bet / Good match were judged on
// the plan, Stretch / Long shot on today's rating grown at 1.5 a year.
//
// Since D2 (Niran, 2026-11-30) the same 1.0 rule judges the estimate and
// today's rating when no plan is set: "without a Plan UTR" catches the old
// no-plan engine, where a projection of the logged ratings split Stretch
// from Long shot and a player with three or more ratings almost never saw a
// Stretch.
//
// What guards what: "a Plan UTR judges all four labels" catches that bug
// (it fails on the old engine). "labels are consistent with the team lines"
// is the owner's property — a higher floor never gets a better label — which
// any floor-split rule satisfies, so it guards future rules, not this bug;
// it runs on plan, estimate and today bases alike. "the words around a plan
// label" stop the row's other lines from reading today's pace beside a
// plan-judged label (independent verifier).
import { describe, expect, it } from "vitest";
import { buildFitReport } from "./fit";
import { STRETCH_GAP_UTR, explainSchoolFit, type SchoolFitBand } from "./school-fit";
import type { SchoolLite } from "./types";
import { mensD1Schools } from "./db/schools-data-mens";
import { womensD1Schools } from "./db/schools-data-womens";
import { extraSchools } from "./db/schools-data-extra";

const NOW = new Date("2026-11-29T12:00:00");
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
    expect(STRETCH_GAP_UTR).toBe(1.0);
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

describe("without a Plan UTR, the same 1.0 rule on the rating the view carries (Niran, D2, 2026-11-30)", () => {
  // A steady logged climb (made-up numbers): three ratings, so the old engine
  // projected them to the summer before senior year to split Stretch from
  // Long shot — and almost nothing was ever a Stretch.
  const LOGGED = [
    { date: new Date("2025-11-29T12:00:00"), utr: 7.6 },
    { date: new Date("2026-05-29T12:00:00"), utr: 7.9 },
    { date: new Date("2026-11-20T12:00:00"), utr: 8.2 },
  ];
  const report = (view?: "today" | "recruiting", schools: Team[] = SCHOOLS, history = LOGGED) =>
    buildFitReport({
      currentUtr: 8.2,
      graduationYear: 2029,
      gender: "male",
      schools,
      view,
      projectionInput: { utrHistory: history, graduationYear: 2029, gender: "male", now: NOW },
      now: NOW,
    })!;
  // The rule written out, independently of classifySchoolFit.
  const expected = (rating: number, t: Team): SchoolFitBand =>
    rating >= t.avgRosterUTR ? "likely" : rating >= t.minCompetitiveUTR ? "target" : t.minCompetitiveUTR - rating <= 1.0 + 1e-9 ? "reach" : "out-of-range";
  const SCHOOLS = [
    team("today-safe", 7.0, 8.0),
    team("today-good", 8.0, 9.0),
    team("today-just-below", 8.21, 9.0),
    team("today-one-below", 9.2, 10.0), // exactly 1.0 below today's 8.2
    team("today-just-over-one", 9.21, 10.0),
    team("far", 11.5, 12.5),
  ];

  it("the today view: today's rating, the 1.0 rule", () => {
    const r = report("today");
    expect(r.view).toBe("today");
    for (const t of SCHOOLS) expect(r.bandBySlug.get(t.slug), t.slug).toBe(expected(8.2, t));
    expect(r.bandBySlug.get("today-one-below")).toBe("reach");
    expect(r.bandBySlug.get("today-just-over-one")).toBe("out-of-range");
  });

  it("the recruiting view: the summer estimate, the same rule", () => {
    const r = report("recruiting");
    expect(r.utr.source).not.toBe("plan");
    expect(r.utr.isProjected).toBe(true);
    for (const t of SCHOOLS) expect(r.bandBySlug.get(t.slug), t.slug).toBe(expected(r.utr.value, t));
  });

  it("a player with three or more logged ratings sees a Stretch", () => {
    // The reported problem: on the old engine every below-floor team for this
    // player read Long shot. 9.2 is 1.0 above today's rating.
    expect(report("today").counts.reach).toBeGreaterThan(0);
    expect(report("recruiting").counts.reach).toBeGreaterThan(0);
  });

  it("the history moves the estimate, never the line a label turns on", () => {
    const hot = [
      { date: new Date("2025-11-29T12:00:00"), utr: 5.6 },
      { date: new Date("2026-05-29T12:00:00"), utr: 6.9 },
      { date: new Date("2026-11-20T12:00:00"), utr: 8.2 },
    ];
    // Today: one rating, one set of labels, whatever the history.
    for (const h of [LOGGED, hot, []]) {
      const r = report("today", SCHOOLS, h);
      for (const t of SCHOOLS) expect(r.bandBySlug.get(t.slug)).toBe(expected(8.2, t));
    }
    // Recruiting: the label is the estimate's, whatever estimate the history gave.
    for (const h of [LOGGED, hot, []]) {
      const r = report("recruiting", SCHOOLS, h);
      for (const t of SCHOOLS) expect(r.bandBySlug.get(t.slug)).toBe(expected(r.utr.value, t));
    }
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
    // No Plan UTR: the same rule on the estimate (default view) and on
    // today's rating (the today view), with and without a logged history.
    {
      name: "estimate, logged history",
      r: buildFitReport({ currentUtr: 8.2, graduationYear: 2029, gender: "male", schools, projectionInput: { utrHistory: HISTORY.map((h, i) => ({ ...h, utr: 7.4 + i * 0.4 })), graduationYear: 2029, gender: "male", now: NOW }, now: NOW })!,
    },
    {
      name: "estimate, one rating",
      r: buildFitReport({ currentUtr: 8.2, graduationYear: 2029, gender: "male", schools, projectionInput: { utrHistory: [{ date: new Date("2026-11-29T12:00:00"), utr: 8.2 }], graduationYear: 2029, gender: "male", now: NOW }, now: NOW })!,
    },
    {
      name: "estimate, no history",
      r: buildFitReport({ currentUtr: 8.2, graduationYear: 2029, gender: "male", schools, now: NOW })!,
    },
    {
      name: "today's rating, logged history",
      r: buildFitReport({ currentUtr: 8.2, graduationYear: 2029, gender: "male", schools, view: "today", projectionInput: { utrHistory: HISTORY.map((h, i) => ({ ...h, utr: 7.4 + i * 0.4 })), graduationYear: 2029, gender: "male", now: NOW }, now: NOW })!,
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

describe("the words around a plan label read the plan, not today's pace (verifier, 2026-11-29)", () => {
  const checked = (floor: number, middle: number) =>
    ({
      id: "x", slug: "x", name: "X", shortName: "X", city: null, state: null, conference: "", division: "D1", gender: "men",
      primaryColor: "", secondaryColor: "", textColor: "", usNewsRanking: null,
      minCompetitiveUTR: floor, avgRosterUTR: middle,
      utrRange: { low: floor, middle, high: middle + 1, mean: null, source: "x", sourceUrl: null, sourceDate: "2026-11-25" },
    }) as unknown as SchoolLite;
  const input = { graduationYear: 2029, now: NOW };

  it("a plan Long shot names the plan that would move it, with no pace read; it is a Long shot, so unreachable (D2)", () => {
    // Today 8.00, plan 8.50, floor 9.8: more than 1.0 below on the plan.
    const school = checked(9.8, 10.6);
    const band = planReport(8.5, [team("x", 9.8, 10.6)]).bandBySlug.get("x");
    expect(band).toBe("out-of-range");
    const ex = explainSchoolFit(8.0, school, { ...input, band, planUtr: 8.5 });
    expect(ex.nextBand!.message).toBe("A plan UTR at or above 9.xx would make this a Good match.");
    expect(ex.nextBand!.message).not.toMatch(/pace|planning limit/);
    // The label decides realism (D2, 2026-11-30): a Long shot on any basis.
    expect(ex.unreachable).toBe(true);
    expect(ex.pace).toEqual({ status: "no-estimate" });
  });

  it("a plan Stretch is not also 'won't realistically close'", () => {
    const band = planReport(9.5, [team("x", 10.0, 10.8)]).bandBySlug.get("x");
    expect(band).toBe("reach");
    const ex = explainSchoolFit(6.0, checked(10.0, 10.8), { ...input, band, planUtr: 9.5 });
    expect(ex.unreachable).toBe(false);
    expect(ex.alternatives).toEqual([]);
    expect(ex.nextBand!.message).toBe("A plan UTR at or above 10.xx would make this a Good match.");
  });

  it("without a plan, the same: no pace read, Long shot unreachable", () => {
    const ex = explainSchoolFit(6.0, checked(10.0, 10.8), { ...input, band: "out-of-range" });
    expect(ex.nextBand!.message).toBe("Reaching 10.xx by Jun 1, 2028 would make this a Good match for you.");
    expect(ex.unreachable).toBe(true);
  });
});
