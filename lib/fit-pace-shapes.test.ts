import { describe, expect, it } from "vitest";
import {
  buildDiagnosticFitReport,
  buildFitReport,
  closestSchoolsFromReport,
  diagnosticProjection,
  expectedPath,
  isRealisticTarget,
  projectionPath,
  projectionTargetDate,
  resolvePlanGoal,
  type FitReport,
} from "./fit";
import { projectUtr } from "./projection-rule";
import { explainSchoolFit } from "./school-fit";
import { sortSchoolsForSeeded } from "./school-sort";
import type { PlayerGender, SchoolLite } from "./types";

// PR D, D1 (owner's decisions, 2026-11-19), re-pointed 2026-12-12. Three
// player shapes — a fast recent jump, a steady climb, no history — and every
// screen's source for "where is this player headed" and "which band":
//
//   fit report            buildFitReport — /schools, /today, /plan, /family
//   school page           a ONE-school report + explainSchoolFit (Pace row)
//   /schools rows         the catalog report's bandBySlug, and its sort
//   /today headline       a TARGETS-only report's on-track count + note
//   /plan                 closest schools, realistic targets, expected path
//   onboarding            diagnosticProjection / buildDiagnosticFitReport
//   /today chart          projectionPath
//
// Until 2026-12-12 the app planned with the player's own logged pace (capped
// at 1.5 a year) and showed a faster pace as an "upside". Now every screen
// shows THE public rule's number (lib/projection-rule.ts): logged ratings are
// context only and change nothing, so the three shapes differ only in
// today's rating — and the app's number is the onboarding quiz's number.

const NOW = new Date(2026, 10, 19, 12); // Thu Nov 19 2026, local noon

/** An unchecked team: its row shows "Team est. <number>", the one number a
 *  label is judged against (Niran, 2026-11-30). The floor is on every school
 *  and no label reads it. */
const school = (slug: string, number: number): SchoolLite =>
  ({
    id: slug,
    slug,
    name: slug,
    shortName: slug,
    city: "X",
    state: "NC",
    conference: "C",
    division: "D1",
    gender: "men",
    usNewsRanking: 50,
    minCompetitiveUTR: number - 1.1,
    avgRosterUTR: number,
  }) as unknown as SchoolLite;

/** A checked roster (made-up numbers): its row shows "Team avg <mean>"; the
 *  median and floor are for the range bar only. */
const checkedSchool = (slug: string, mean: number, median: number, floor: number): SchoolLite =>
  ({
    ...school(slug, median),
    minCompetitiveUTR: floor,
    utrRange: { low: floor, middle: median, high: median + 1.2, mean, source: "test", sourceUrl: null, sourceDate: "2026-11-25" },
  }) as SchoolLite;

/** The number on a team's row, read straight off the fixture. */
const shown = (s: SchoolLite) => s.utrRange?.mean ?? s.avgRosterUTR;

// Team numbers from the owner's 2026-11-19 audit (chosen around the old
// capped and uncapped numbers); any spread of team numbers serves here.
const CATALOG = [
  school("elite", 13.6),
  school("high", 11.5),
  school("flip-a", 9.0),
  school("flip-b", 9.4),
  school("mid", 8.6),
  checkedSchool("checked", 8.37, 9.1, 7.7),
  school("near", 7.9),
  school("low", 6.4),
];
const TARGETS = ["elite", "flip-a", "flip-b", "checked", "near"];

interface Shape {
  name: string;
  currentUtr: number;
  graduationYear: number;
  gender: PlayerGender;
  entries: { utr: number; recordedAt: string }[];
  /** What the player would have answered in the onboarding diagnostic. */
  diagnostic: { sixMonthsAgoUtr?: number; yearAgoUtr?: number };
}

const SHAPES: Shape[] = [
  {
    // The owner's signed-in production audit, entry for entry.
    name: "fast recent jump — men's 5.80, Class of 2029 (owner's audit)",
    currentUtr: 5.8,
    graduationYear: 2029,
    gender: "male",
    entries: [
      { utr: 4.5, recordedAt: "2026-03-30" },
      { utr: 5.65, recordedAt: "2026-08-15" },
      { utr: 5.76, recordedAt: "2026-09-20" },
      { utr: 5.79, recordedAt: "2026-10-05" },
      { utr: 5.7, recordedAt: "2026-10-20" },
      { utr: 5.78, recordedAt: "2026-11-02" },
      { utr: 5.81, recordedAt: "2026-11-08" },
      { utr: 5.8, recordedAt: "2026-11-16" },
    ],
    diagnostic: { sixMonthsAgoUtr: 4.5 },
  },
  {
    name: "steady — men's 7.00, Class of 2029, +1.00 a year",
    currentUtr: 7,
    graduationYear: 2029,
    gender: "male",
    entries: [
      { utr: 6, recordedAt: "2025-11-19" },
      { utr: 6.5, recordedAt: "2026-05-19" },
      { utr: 7, recordedAt: "2026-11-16" },
    ],
    diagnostic: { yearAgoUtr: 6, sixMonthsAgoUtr: 6.5 },
  },
  {
    name: "no history — men's 6.50, Class of 2029",
    currentUtr: 6.5,
    graduationYear: 2029,
    gender: "male",
    entries: [],
    diagnostic: {},
  },
];

const subject = (s: Shape) => ({
  currentUtr: s.currentUtr,
  graduationYear: s.graduationYear,
  gender: s.gender,
  now: NOW,
});
const reportFor = (s: Shape, schools: SchoolLite[]) => buildFitReport({ ...subject(s), schools })!;
const bandsOf = (r: FitReport) => Object.fromEntries(r.rows.map((row) => [row.slug, row.band]));

describe("every screen shows the public rule's number and the same bands", () => {
  for (const s of SHAPES) {
    describe(s.name, () => {
      const report = reportFor(s, CATALOG);
      const value = report.utr.value;
      const bands = bandsOf(report);

      it("the number is the public rule's — logged ratings are context only", () => {
        const rule = projectUtr({ currentUtr: s.currentUtr, graduationYear: s.graduationYear, gender: s.gender, today: NOW, cap: null })!;
        expect(report.utr.isProjected).toBe(true);
        expect(report.utr.source).toBe("expected");
        expect(value).toBe(rule.shown);
        expect(value).toBeGreaterThanOrEqual(s.currentUtr);
      });

      it("school page: a one-school report and its Pace row agree with the catalog report", () => {
        for (const sch of CATALOG) {
          const one = reportFor(s, [sch]);
          expect(one.utr).toEqual(report.utr);
          expect(one.bandBySlug.get(sch.slug), sch.slug).toBe(bands[sch.slug]);
          const explanation = explainSchoolFit(s.currentUtr, sch, {
            graduationYear: s.graduationYear,
            now: NOW,
            band: one.bandBySlug.get(sch.slug),
            estimate: one.utr,
          });
          expect(explanation.band).toBe(bands[sch.slug]);
          expect(explanation.pace.status === "ready" ? explanation.pace.projectedUTR : NaN).toBe(value);
        }
      });

      it("/schools: the rows' chips and the 'Fit' sort read the same bands", () => {
        // The sort takes the report's rating and orders by the gap the chips
        // were judged on, so the rows run Strong fit → Long shot.
        const sorted = sortSchoolsForSeeded(CATALOG, "fit", value);
        const RANK = { likely: 0, target: 1, reach: 2, "out-of-range": 3 } as const;
        const ranks = sorted.map((sch) => RANK[bands[sch.slug] as keyof typeof RANK]);
        expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
        // Lowest team number first: the checked team is placed by its
        // average, not its median.
        expect(sorted.map((sch) => sch.slug)).toEqual(["low", "near", "checked", "mid", "flip-a", "flip-b", "high", "elite"]);
        // 'Gap' reads the same number: nearest team first, on either side.
        const hundredthsAway = (sch: SchoolLite) => Math.abs(Math.round(shown(sch) * 100) - Math.round(value * 100));
        const byGap = sortSchoolsForSeeded(CATALOG, "gap", value).map(hundredthsAway);
        expect(byGap).toEqual([...byGap].sort((a, b) => a - b));
      });

      it("/today: the targets-only report gives the same bands, on-track count and note number", () => {
        const targets = CATALOG.filter((sch) => TARGETS.includes(sch.slug));
        const today = reportFor(s, targets);
        expect(today.utr.value).toBe(value);
        for (const sch of targets) expect(today.bandBySlug.get(sch.slug)).toBe(bands[sch.slug]);
        const onTrack = (r: FitReport) =>
          targets.filter((sch) => ["target", "likely"].includes(r.bandBySlug.get(sch.slug) ?? "")).length;
        expect(onTrack(today)).toBe(onTrack(report));
        // No plan set → no plan on Today.
        expect(resolvePlanGoal({ chosenGoalUtr: null, estimate: today.utr })).toBeNull();
      });

      it("/plan: closest schools, realistic targets and the expected path all read the report", () => {
        const closest = closestSchoolsFromReport(report, CATALOG, 5);
        expect(closest).toHaveLength(5);
        for (const row of closest) {
          expect(row.band).toBe(bands[row.school.slug]);
          // The gap fit is judged on: the number on the team's row (a checked
          // team's average, never its median) minus the report's rating.
          expect(row.gap).toBe(Math.round((shown(row.school) - value) * 100) / 100);
        }
        // Nearest team number first, on either side; a tie goes by name.
        const hundredthsAway = (sch: SchoolLite) => Math.abs(Math.round(shown(sch) * 100) - Math.round(value * 100));
        const nearest = [...CATALOG].sort((a, b) => hundredthsAway(a) - hundredthsAway(b) || a.name.localeCompare(b.name)).slice(0, 5);
        expect(closest.map((row) => row.school.slug)).toEqual(nearest.map((sch) => sch.slug));
        for (const sch of CATALOG) {
          expect(isRealisticTarget(report, sch.slug)).toBe(["target", "likely"].includes(bands[sch.slug]));
        }
        // The roadmap's last checkpoint is the report's number, on August 1.
        const path = expectedPath({ ...subject(s), cap: null });
        expect(path[path.length - 1].value).toBe(value);
        expect(path[path.length - 1].date.getTime()).toBe(projectionTargetDate(s.graduationYear).getTime());
      });

      it("/today's chart ends at the report's number", () => {
        const path = projectionPath({ ...subject(s), cap: null });
        expect(path[path.length - 1].value).toBe(value);
      });

      it("onboarding: the quiz's number is the app's number, with the same labels", () => {
        const diag = diagnosticProjection({ todayUtr: s.currentUtr, ...s.diagnostic, ...subject(s) })!;
        expect(diag.value).toBe(value);
        const built = buildDiagnosticFitReport({ todayUtr: s.currentUtr, ...s.diagnostic, ...subject(s), schools: CATALOG })!;
        expect(built.report.utr.value).toBe(value);
        for (const sch of CATALOG) expect(built.report.bandBySlug.get(sch.slug), sch.slug).toBe(bands[sch.slug]);
      });
    });
  }
});
