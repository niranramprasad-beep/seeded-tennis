// A Plan UTR is the player's own goal (Niran, 2026-12-12). The main label is
// judged on the expected UTR (lib/projection-rule.ts); the goal gives only a
// second, smaller label where it differs ("If you reach your goal of 10.5:
// Good match", goalLabelLine). That second label follows the same one rule as
// every other label.
//
// History: from 2026-11-29 to 2026-12-12 a Plan UTR judged all four labels
// itself (with a 9.50 plan the Schools list had shown Johns Hopkins (est.
// 10.5) and Middlebury (est. 10.6) as Good match but St. Bonaventure (avg
// 9.97) as Long shot — Strong fit / Good match judged on the plan, Stretch /
// Long shot on today's rating grown at 1.5 a year).
//
// Since Niran, 2026-11-30 every label is ONE gap: the team number printed on
// the school's row (a checked roster's average, an unchecked team's estimate)
// minus the rating it is judged on. 0 or less Strong fit, up to 0.5 Good
// match, up to 1.5 Stretch, more Long shot. Before that day the team's floor
// and middle decided it (with a 1.0 gap below the floor), so "est. 10.5" and
// "avg 10.5" could give one player two labels.
//
// What guards what: "a goal's second label" checks the thresholds on the
// goal and that the goal never moves the main label. "labels are consistent
// with the team number" is the owner's property — a higher team number never
// gets a better label, two teams showing the same number get the same label,
// and no floor or median moves one — on goal, expected and today bases alike.
import { describe, expect, it } from "vitest";
import { buildFitReport, goalLabelLine, type FitReport } from "./fit";
import { GOOD_MATCH_GAP_UTR, STRETCH_GAP_UTR, explainSchoolFit, teamFitNumber, type SchoolFitBand } from "./school-fit";
import type { SchoolLite, SchoolUtrRange } from "./types";
import { mensD1Schools } from "./db/schools-data-mens";
import { womensD1Schools } from "./db/schools-data-womens";
import { extraSchools } from "./db/schools-data-extra";

const NOW = new Date("2026-11-29T12:00:00");
const RANK: Record<SchoolFitBand, number> = { "out-of-range": 0, reach: 1, target: 2, likely: 3 };

// `minCompetitiveUTR` (the floor) and, for a checked team, `avgRosterUTR`
// (its median) are carried only so the tests can move them and show that no
// label follows.
type Team = { slug: string; minCompetitiveUTR: number; avgRosterUTR: number; utrRange?: SchoolUtrRange };
/** An unchecked team: its row shows "Team est. <estimate>". */
const team = (slug: string, estimate: number, floor = estimate - 1.2): Team => ({ slug, minCompetitiveUTR: floor, avgRosterUTR: estimate });
/** A checked roster: its row shows "Team avg <mean>". Made-up numbers. */
const checkedTeam = (slug: string, mean: number | null, median = (mean ?? 10) + 0.6, floor = median - 1.1): Team => ({
  slug,
  minCompetitiveUTR: floor,
  avgRosterUTR: median,
  utrRange: { low: floor, middle: median, high: median + 1, mean, source: "x", sourceUrl: null, sourceDate: "2026-11-25" },
});
/** The number on the team's row, read straight off the fixture. */
const shown = (t: Team): number => t.utrRange?.mean ?? Number(t.avgRosterUTR.toFixed(1));

/** A report with a goal (Plan UTR) for a men's 6.00, class of 2029. */
function goalReport(goalUtr: number, schools: Team[], currentUtr = 6.0) {
  return buildFitReport({ currentUtr, graduationYear: 2029, gender: "male", schools, goalUtr, now: NOW })!;
}

/** The goal's labels, shaped like a report so the properties below can read
 *  them as they read any other basis. */
function goalLabels(goalUtr: number, schools: Team[]): Pick<FitReport, "bandBySlug" | "counts"> & { utr: { value: number } } {
  const r = goalReport(goalUtr, schools);
  const bandBySlug = new Map(r.rows.map((row) => [row.slug, row.goalBand!]));
  const counts = { likely: 0, target: 0, reach: 0, outOfRange: 0 };
  for (const b of bandBySlug.values()) {
    if (b === "out-of-range") counts.outOfRange++;
    else counts[b]++;
  }
  return { utr: { value: goalUtr }, bandBySlug, counts };
}

describe("a goal's second label: the same gap rule, on the goal", () => {
  const schools = [
    team("above", 9.4), // plan 9.50 above the team number
    team("at", 9.5), // gap 0
    checkedTeam("just-below", 9.51), // 0.01 below: Good match
    team("half-below", 10.0), // exactly 0.5 below: Good match
    checkedTeam("just-over-half", 10.01), // 0.51 below: Stretch
    team("one-and-a-half-below", 11.0), // exactly 1.5 below: Stretch
    team("float", 8.3), // the plan 6.80 / 7.80 cases below
    checkedTeam("just-over-one-and-a-half", 11.01), // 1.51 below: Long shot
    team("far", 12.8),
  ];

  it("Strong fit at or above the team number, Good match up to 0.5 below it", () => {
    expect(GOOD_MATCH_GAP_UTR).toBe(0.5);
    const r = goalLabels(9.5, schools);
    expect(r.bandBySlug.get("above")).toBe("likely");
    expect(r.bandBySlug.get("at")).toBe("likely");
    expect(r.bandBySlug.get("just-below")).toBe("target");
    expect(r.bandBySlug.get("half-below")).toBe("target");
  });

  it("Stretch when more than 0.5 and up to 1.5 below, Long shot when more", () => {
    expect(STRETCH_GAP_UTR).toBe(1.5);
    const r = goalLabels(9.5, schools);
    expect(r.bandBySlug.get("just-over-half")).toBe("reach");
    expect(r.bandBySlug.get("one-and-a-half-below")).toBe("reach");
    expect(r.bandBySlug.get("just-over-one-and-a-half")).toBe("out-of-range");
    expect(r.bandBySlug.get("far")).toBe("out-of-range");
    expect(r.counts).toEqual({ likely: 3, target: 2, reach: 2, outOfRange: 2 });
    // 8.3 − 6.8 is 1.5000000000000009 and 8.3 − 7.8 is 0.5000000000000009 in
    // floating point; still exactly 1.5 and exactly 0.5.
    expect(goalLabels(6.8, schools).bandBySlug.get("float")).toBe("reach");
    expect(goalLabels(6.79, schools).bandBySlug.get("float")).toBe("out-of-range");
    expect(goalLabels(7.8, schools).bandBySlug.get("float")).toBe("target");
    expect(goalLabels(7.79, schools).bandBySlug.get("float")).toBe("reach");
  });

  it("never moves the main label: that is the expected UTR's, goal or no goal", () => {
    const none = buildFitReport({ currentUtr: 6.0, graduationYear: 2029, gender: "male", schools, now: NOW })!;
    for (const goal of [6.5, 9.5, 12.8]) {
      const r = goalReport(goal, schools);
      expect(r.goal).toBe(goal);
      expect(r.utr).toEqual(none.utr);
      expect(r.utr.source).toBe("expected");
      for (const t of schools) expect(r.bandBySlug.get(t.slug), t.slug).toBe(none.bandBySlug.get(t.slug));
      expect(r.counts).toEqual(none.counts);
    }
  });

  it("depends on the goal alone, not today's rating", () => {
    const a = goalLabels(9.5, schools);
    const higherToday = goalReport(9.5, schools, 8.0);
    for (const t of schools) expect(higherToday.rows.find((row) => row.slug === t.slug)!.goalBand).toBe(a.bandBySlug.get(t.slug));
  });

  it("goalLabelLine: a second line only where the goal gives a different label", () => {
    const r = goalReport(9.5, schools);
    for (const row of r.rows) {
      const line = goalLabelLine(r, row.slug);
      if (row.goalBand === row.band) expect(line, row.slug).toBeNull();
      else expect(line, row.slug).toMatch(/^If you reach your goal of 9\.5: (Strong fit|Good match|Stretch|Long shot)$/);
    }
    expect(r.rows.some((row) => goalLabelLine(r, row.slug) != null)).toBe(true);
    // No goal, no line.
    const none = buildFitReport({ currentUtr: 6.0, graduationYear: 2029, gender: "male", schools, now: NOW })!;
    for (const row of none.rows) expect(goalLabelLine(none, row.slug)).toBeNull();
    expect(goalLabelLine(null, "above")).toBeNull();
  });

  it("the reported case: the team showing the lower number gets the better label", () => {
    // Shapes only (no real team's numbers), plan 9.50: an estimated team
    // showing 10.5 whose guessed floor is under the plan, one showing 10.6,
    // and a checked team showing 9.97 whose floor is over the plan. The floor
    // rule read Good match, Good match, Stretch (and before 2026-11-29, Long
    // shot) — upside down against the numbers on the rows.
    const r = goalLabels(9.5, [team("estimated", 10.5, 9.0), team("estimated-higher", 10.6, 9.1), checkedTeam("checked", 9.97, 10.4, 9.7)]);
    expect(r.bandBySlug.get("checked")).toBe("target"); // 0.47 below
    expect(r.bandBySlug.get("estimated")).toBe("reach"); // 1.0 below
    expect(r.bandBySlug.get("estimated-higher")).toBe("reach"); // 1.1 below
    expect(r.counts).toEqual({ likely: 0, target: 1, reach: 2, outOfRange: 0 });
  });

  it("a checked team is judged on its average, not its median or floor", () => {
    // Goal 9.50 against "avg 9.50" with a 10.8 median and a 9.9 floor: at the
    // number on the row, so a Strong fit. On the median it would be a Stretch.
    expect(goalLabels(9.5, [checkedTeam("x", 9.5, 10.8, 9.9)]).bandBySlug.get("x")).toBe("likely");
    // ...and the other way: a median and floor under the plan do not make a
    // team showing "avg 10.20" a Strong fit.
    expect(goalLabels(9.5, [checkedTeam("x", 10.2, 9.4, 8.6)]).bandBySlug.get("x")).toBe("reach");
  });
});

describe("the main label: the same rule on the rating the view carries (Niran, 2026-11-30)", () => {
  const report = (view?: "today" | "recruiting", schools: Team[] = SCHOOLS, cap: number | null = null) =>
    buildFitReport({ currentUtr: 8.2, graduationYear: 2029, gender: "male", schools, view, cap, now: NOW })!;
  // The rule written out, independently of classifySchoolFit: the number on
  // the row minus the rating, in whole hundredths.
  const expected = (rating: number, t: Team): SchoolFitBand => {
    const gap = Math.round(shown(t) * 100) - Math.round(rating * 100);
    return gap <= 0 ? "likely" : gap <= 50 ? "target" : gap <= 150 ? "reach" : "out-of-range";
  };
  const SCHOOLS = [
    team("today-safe", 8.0),
    team("today-at", 8.2),
    checkedTeam("today-just-below", 8.21), // 0.01 below today's 8.2
    team("today-half-below", 8.7), // exactly 0.5 below
    checkedTeam("today-just-over-half", 8.71),
    team("today-one-and-a-half-below", 9.7), // exactly 1.5 below
    checkedTeam("today-just-over-one-and-a-half", 9.71),
    team("mid", 10.4),
    team("high", 11.0),
    team("far", 12.5),
  ];

  it("the today view: today's rating, the gap rule", () => {
    const r = report("today");
    expect(r.view).toBe("today");
    for (const t of SCHOOLS) expect(r.bandBySlug.get(t.slug), t.slug).toBe(expected(8.2, t));
    expect(r.bandBySlug.get("today-safe")).toBe("likely");
    expect(r.bandBySlug.get("today-at")).toBe("likely");
    expect(r.bandBySlug.get("today-just-below")).toBe("target");
    expect(r.bandBySlug.get("today-half-below")).toBe("target");
    expect(r.bandBySlug.get("today-just-over-half")).toBe("reach");
    expect(r.bandBySlug.get("today-one-and-a-half-below")).toBe("reach");
    expect(r.bandBySlug.get("today-just-over-one-and-a-half")).toBe("out-of-range");
    expect(r.bandBySlug.get("far")).toBe("out-of-range");
  });

  it("the recruiting view: the expected UTR, the same rule", () => {
    const r = report("recruiting");
    expect(r.utr.source).toBe("expected");
    expect(r.utr.isProjected).toBe(true);
    expect(r.utr.value).toBeGreaterThan(8.2);
    for (const t of SCHOOLS) expect(r.bandBySlug.get(t.slug), t.slug).toBe(expected(r.utr.value, t));
  });

  it("a Stretch exists on both bases (the old engine read every team above as a Long shot)", () => {
    // 9.7 is exactly 1.5 above today's rating.
    expect(report("today").counts.reach).toBeGreaterThan(0);
    expect(report("recruiting").counts.reach).toBeGreaterThan(0);
  });

  it("a cap moves the expected UTR, never the number a label turns on", () => {
    const values = new Set<number>();
    for (const cap of [null, 12, 9]) {
      const r = report("recruiting", SCHOOLS, cap);
      values.add(r.utr.value);
      expect(r.utr.value).toBeGreaterThanOrEqual(8.2);
      for (const t of SCHOOLS) expect(r.bandBySlug.get(t.slug)).toBe(expected(r.utr.value, t));
    }
    expect(values.size).toBeGreaterThan(1);
  });
});

describe("labels are consistent with the team number", () => {
  // Deterministic pseudo-random teams: half estimated (one decimal on the
  // row), half checked (an exact average, with a median and a floor that
  // wander on either side of it).
  function rng(seed: number) {
    let x = seed;
    return () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
  }
  const rand = rng(42);
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const scattered: Team[] = Array.from({ length: 220 }, (_, i) => {
    const number = 6 + rand() * 8;
    const floor = r2(number - rand() * 2.5);
    return rand() < 0.5
      ? team(`r${i}`, r1(number), floor)
      : checkedTeam(`r${i}`, r2(number), r2(number + (rand() - 0.5) * 1.6), floor);
  });
  // Pairs whose rows show the SAME number: one estimated ("est. 10.5", a
  // guessed floor well below it), one checked ("avg 10.50", a median above
  // and a floor just below).
  const twins: Team[] = Array.from({ length: 40 }, (_, i) => {
    const number = r1(6 + rand() * 8);
    return [
      team(`twin-est-${i}`, number, r2(number - 0.6 - rand() * 2)),
      checkedTeam(`twin-avg-${i}`, number, r2(number + 0.3 + rand()), r2(number - rand() * 0.4)),
    ];
  }).flat();
  const random: Team[] = [...scattered, ...twins];
  const catalog: Team[] = [...mensD1Schools, ...womensD1Schools, ...extraSchools].map((s) => team(s.slug, s.avgRosterUTR, s.minCompetitiveUTR));

  /** The same teams with every floor moved, and every checked team's median
   *  moved: the numbers on the rows are untouched. */
  const moved = (schools: Team[]): Team[] =>
    schools.map((t, i) => {
      const floor = r2(t.minCompetitiveUTR + (i % 2 ? 1.7 : -2.3));
      if (!t.utrRange) return { ...t, minCompetitiveUTR: floor };
      const median = r2(t.avgRosterUTR + (i % 3 ? -1.4 : 1.9));
      return { ...t, minCompetitiveUTR: floor, avgRosterUTR: median, utrRange: { ...t.utrRange, low: floor, middle: median } };
    });

  const reports = (schools: Team[]) => [
    ...[7.0, 8.2, 9.5, 10.75, 12.3].map((goal) => ({ name: `goal ${goal}`, r: goalLabels(goal, schools) })),
    // The main label: the same rule on the expected UTR (default view) and
    // on today's rating (the today view), with and without a cap.
    {
      name: "expected UTR",
      r: buildFitReport({ currentUtr: 8.2, graduationYear: 2029, gender: "male", schools, now: NOW })!,
    },
    {
      name: "expected UTR, capped",
      r: buildFitReport({ currentUtr: 8.2, graduationYear: 2029, gender: "male", schools, cap: 9, now: NOW })!,
    },
    {
      name: "today's rating",
      r: buildFitReport({ currentUtr: 8.2, graduationYear: 2029, gender: "male", schools, view: "today", now: NOW })!,
    },
  ];

  it("the fixtures' shown number is the one on the row (teamFitNumber)", () => {
    for (const t of [...random, ...catalog]) expect(teamFitNumber(t).value, t.slug).toBe(shown(t));
    expect(random.some((t) => t.utrRange) && random.some((t) => !t.utrRange)).toBe(true);
    // Checked teams whose median sits below their average exist, and ones
    // whose median sits above it: a rule that read the median would break
    // the properties below in both directions.
    expect(scattered.some((t) => t.utrRange && t.avgRosterUTR < shown(t))).toBe(true);
    expect(scattered.some((t) => t.utrRange && t.avgRosterUTR > shown(t))).toBe(true);
  });

  for (const [label, schools] of [["random teams", random], ["the legacy catalog", catalog]] as const) {
    const built = reports(schools as Team[]);
    const builtMoved = reports(moved(schools as Team[]));

    built.forEach(({ name, r }, index) => {
      it(`${label}, ${name}: a higher team number never gets a better label`, () => {
        const bad: string[] = [];
        for (const a of schools) {
          for (const b of schools) {
            if (shown(b) <= shown(a)) continue;
            const ba = r.bandBySlug.get(a.slug)!;
            const bb = r.bandBySlug.get(b.slug)!;
            // No exception: there used to be one (a Strong fit was judged on
            // the middle, the rest on the floor). One number, one order.
            if (RANK[bb] > RANK[ba]) bad.push(`${b.slug} ${shown(b)} (${bb}) over ${a.slug} ${shown(a)} (${ba})`);
          }
        }
        expect(bad).toEqual([]);
      });

      it(`${label}, ${name}: two teams showing the same number get the same label`, () => {
        const byNumber = new Map<number, Team[]>();
        for (const t of schools) byNumber.set(shown(t), [...(byNumber.get(shown(t)) ?? []), t]);
        const shared = [...byNumber.values()].filter((group) => group.length > 1);
        expect(shared.length).toBeGreaterThan(0);
        for (const group of shared) {
          const labels = new Set(group.map((t) => r.bandBySlug.get(t.slug)));
          expect([...labels], group.map((t) => t.slug).join(", ")).toHaveLength(1);
        }
        // An estimated team and a checked team on one number: the case the
        // floor rule split. (40 twin pairs; a few land on the same number.)
        if (label === "random teams") {
          const mixed = shared.filter((group) => group.some((t) => t.utrRange) && group.some((t) => !t.utrRange));
          expect(mixed.length).toBeGreaterThanOrEqual(30);
          for (let i = 0; i < 40; i++) {
            expect(r.bandBySlug.get(`twin-avg-${i}`), `twin ${i}`).toBe(r.bandBySlug.get(`twin-est-${i}`));
          }
        }
      });

      it(`${label}, ${name}: moving every floor (and every checked team's median) moves no label`, () => {
        const after = builtMoved[index].r;
        expect(after.utr.value).toBe(r.utr.value);
        for (const t of schools) expect(after.bandBySlug.get(t.slug), t.slug).toBe(r.bandBySlug.get(t.slug));
        expect(after.counts).toEqual(r.counts);
      });
    });
  }
});

describe("the words around a label: one label up, no pace read (verifier, 2026-11-29)", () => {
  const asSchool = (t: Team) =>
    ({
      id: "x", name: "X", shortName: "X", city: null, state: null, conference: "", division: "D1", gender: "men",
      primaryColor: "", secondaryColor: "", textColor: "", usNewsRanking: null,
      ...t,
    }) as unknown as SchoolLite;
  // Row: "Team avg 10.31" (median 10.9, floor 9.8 — never named).
  const CHECKED = checkedTeam("x", 10.31, 10.9, 9.8);
  const input = { graduationYear: 2029, now: NOW };

  it("a checked team stored without an average: no next step, and no exact rating of anyone's", () => {
    // Median 10.8. "Reaching 9.xx" would name neither the rating needed
    // (9.30) nor one the reader can tell from their own 8.00, so there is no
    // next step at all (independent verifier, 2026-11-30). The catalog merge
    // refuses such a range (lib/catalog/merge.ts rule 5).
    const noMean = checkedTeam("x", null, 10.8, 10.0);
    const band = goalLabels(8.5, [noMean]).bandBySlug.get("x");
    expect(band).toBe("out-of-range"); // 2.3 below the median
    const ex = explainSchoolFit(8.0, asSchool(noMean), { ...input, band });
    expect(ex.nextBand).toBeNull();
    expect(ex.summary).toBe("You're 8.00 today, below the middle of the team's roster (10.xx).");
    // Stretch and Good match on the median: still nothing to name.
    for (const b of ["reach", "target"] as const) {
      expect(explainSchoolFit(8.0, asSchool(noMean), { ...input, band: b }).nextBand).toBeNull();
    }
  });

  it("what would move it: one label up and the date, no pace read; a Long shot is unreachable (D2)", () => {
    const ex = explainSchoolFit(6.0, asSchool(CHECKED), { ...input, band: "out-of-range" });
    expect(ex.nextBand!.message).toBe("Reaching 8.81 by Aug 1, 2028 would make this a Stretch for you.");
    expect(ex.nextBand!.message).not.toMatch(/pace|planning limit/);
    expect(ex.unreachable).toBe(true);
  });
});
