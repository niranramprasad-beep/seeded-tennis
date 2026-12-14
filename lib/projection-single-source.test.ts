import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import {
  buildFitReport,
  expectedPath,
  projectionPath,
  projectionTargetDate,
  recruitingTimeUtr,
  resolvePlanGoal,
} from "./fit";
import { explainSchoolFit } from "./school-fit";
import { paceCheck } from "./pace-check";
import { buildUtrChart } from "./parent-dashboard";
import { projectUtr } from "./projection-rule";
import type { PlayerGender, SchoolLite } from "./types";
import { FIT_ENGINE_FILES } from "./fit/engine-files";

// C8 (2026-11-18). The school page printed two projections for one date:
//
//   Pace   "At the pace in your logged ratings: 8.5 by Jun 1, 2028"
//   note   "Bands use your estimated UTR for summer 2028, the summer before
//           senior year: 7.5"
//
// /today and /plan each shaded their own regression band too. There is ONE
// projection — since 2026-12-12 THE public rule, lib/projection-rule.ts
// projectUtr, reached through lib/fit.ts recruitingTimeUtr / expectedPath —
// and every screen reaches it through one of the functions below. Same
// pattern as fit-band-consistency.test.ts: lock the invariant on the shared
// functions every screen calls (the behaviour), then lock that each screen
// calls them (the wiring).

const NOW = new Date(2026, 10, 18, 12);

const PERSONAS: { name: string; currentUtr: number; graduationYear: number; gender: PlayerGender }[] = [
  { name: "sweep player — men's 5.95, Class of 2029", currentUtr: 5.95, graduationYear: 2029, gender: "male" },
  { name: "men's 8.7, Class of 2031", currentUtr: 8.7, graduationYear: 2031, gender: "male" },
  { name: "women's 6.0, Class of 2029", currentUtr: 6.0, graduationYear: 2029, gender: "female" },
  { name: "junior — women's 9.0, Class of 2028", currentUtr: 9.0, graduationYear: 2028, gender: "female" },
  { name: "near the top — women's 12.3, Class of 2030", currentUtr: 12.3, graduationYear: 2030, gender: "female" },
];

const SCHOOL = {
  id: "s",
  slug: "s",
  name: "S",
  shortName: "S",
  city: "X",
  state: "NC",
  division: "D1",
  conference: "C",
  gender: "men",
  minCompetitiveUTR: 9,
  avgRosterUTR: 10.5,
  usNewsRanking: 20,
} as unknown as SchoolLite;

describe("one player + one date = one projected UTR, on every screen", () => {
  for (const p of PERSONAS) {
    for (const cap of [null, 13]) {
      it(`${p.name}${cap != null ? ` · cap ${cap}` : ""}`, () => {
        // /schools, /today, /plan, /family and the school page: the
        // ProjectionNote prints report.utr.value. THE source.
        const report = buildFitReport({ ...p, schools: [SCHOOL], cap, now: NOW })!;
        const source = report.utr;
        expect(source.isProjected).toBe(true);
        // ...and it is the public rule's number, as the public site shows it.
        const rule = projectUtr({ currentUtr: p.currentUtr, graduationYear: p.graduationYear, gender: p.gender, today: NOW, cap })!;
        expect(source.value).toBe(rule.shown);

        const subject = { currentUtr: p.currentUtr, graduationYear: p.graduationYear, gender: p.gender, cap, now: NOW };
        // The school page's Pace row prints explainSchoolFit's pace, handed report.utr.
        const explanation = explainSchoolFit(p.currentUtr, SCHOOL as never, {
          graduationYear: p.graduationYear,
          now: NOW,
          band: report.bandBySlug.get(SCHOOL.slug),
          estimate: report.utr,
        });
        const checkpoints = expectedPath(subject);
        const path = projectionPath(subject);
        // There is no default goal (PR D, D1). The expected UTR is only
        // OFFERED ("Use my expected UTR").
        expect(resolvePlanGoal({ chosenGoalUtr: null, estimate: report.utr })).toBeNull();
        const offered = resolvePlanGoal({ chosenGoalUtr: 99, estimate: report.utr })!.estimate!;
        const check = paceCheck({ ...subject, goalUtr: null, today: NOW })!;
        const parentChart = buildUtrChart({
          entries: [],
          currentUtr: p.currentUtr,
          graduationYear: p.graduationYear,
          gender: p.gender,
          targetStart: null,
          cap,
          now: NOW,
        })!;

        const values = {
          "school page Pace row": explanation.pace.status === "ready" ? explanation.pace.projectedUTR : NaN,
          "final roadmap checkpoint (/plan)": checkpoints[checkpoints.length - 1].value,
          "chart end (/today)": path[path.length - 1].value,
          "roadmap pace check": check.expected,
          "expected UTR offered as a goal": offered,
          "parent chart (/family)": parentChart.projection!.value,
          recruitingTimeUtr: recruitingTimeUtr(subject)!.value,
        };
        for (const [where, v] of Object.entries(values)) {
          expect(v, `${where} disagrees with report.utr`).toBe(source.value);
        }

        // Same DATE, too: August 1 of the summer before senior year.
        const target = projectionTargetDate(p.graduationYear);
        expect(target.getMonth()).toBe(7);
        expect(target.getDate()).toBe(1);
        expect(checkpoints[checkpoints.length - 1].date.getTime()).toBe(target.getTime());
        expect(path[path.length - 1].date.getTime()).toBe(target.getTime());
        expect(parentChart.projection!.end.getTime()).toBe(target.getTime());
        if (explanation.pace.status === "ready") {
          const [y, m, d] = explanation.pace.byDate.split("-").map(Number);
          expect(new Date(y, m - 1, d).getTime()).toBe(target.getTime());
        }
      });
    }
  }

  it("the path starts at today's rating, never falls, and never sits below today", () => {
    for (const p of PERSONAS) {
      for (const cap of [null, 13, 7]) {
        const path = expectedPath({ ...p, cap, now: NOW });
        expect(path[0].value).toBe(p.currentUtr);
        expect(path[0].isToday).toBe(true);
        for (let i = 1; i < path.length; i++) {
          expect(path[i].value).toBeGreaterThanOrEqual(path[i - 1].value);
          expect(path[i].value).toBeGreaterThanOrEqual(p.currentUtr);
          expect(path[i].date.getMonth()).toBe(7);
        }
      }
    }
  });

  it("today's rating (target passed) means nothing projected to draw", () => {
    const senior = buildFitReport({ currentUtr: 11, graduationYear: 2027, gender: "male", schools: [SCHOOL], now: NOW })!;
    expect(senior.utr.isProjected).toBe(false);
    expect(senior.utr.targetPassed).toBe(true);
    const subject = { currentUtr: 11, graduationYear: 2027, gender: "male" as const, cap: null, now: NOW };
    expect(projectionPath(subject)).toEqual([]);
    expect(expectedPath(subject)).toEqual([expect.objectContaining({ isToday: true, isFinal: true, value: 11 })]);
    expect(projectionPath({ ...subject, currentUtr: null, graduationYear: 2030 })).toEqual([]);
  });

  it("the fit engine grows a rating only through projectUtr", () => {
    // lib/fit.ts's code is in lib/fit/*.ts since the 2026-11-21 split.
    const src = FIT_ENGINE_FILES.map((f) => readFileSync(f, "utf8")).join("\n");
    expect(src).not.toMatch(/projectUtrAtRecruiting\(|UTR_GROWTH_PER_YEAR|computeUtrProjection|PLANNING_PACE_CAP_PER_YEAR/);
    const start = src.indexOf("export function resolvePlanGoal(");
    expect(start).toBeGreaterThanOrEqual(0);
    const body = src.slice(start, src.indexOf("\n}\n", start));
    expect(body).not.toMatch(/recruitingTimeUtr\(|projectUtr\(|expectedPath\(/);
  });
});

/* ------------------------------------------------------- the wiring */

function code(path: string): string {
  return readFileSync(path, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((l) => !l.trim().startsWith("//"))
    .join("\n");
}

describe("each screen reads the one projection", () => {
  it("school page: the Pace row is handed the report's estimate", () => {
    const src = code("components/seeded/schools/seeded-school-detail.tsx");
    expect(src).toMatch(/explainSchoolFit\([^)]*\{[\s\S]{0,200}estimate:\s*report\?\.utr/);
    expect(src).not.toMatch(/logged ratings: \$\{/);
  });

  it("/today and /plan: the expected path from the shared rule, with the server's cap", () => {
    for (const f of ["components/seeded/dashboard/seeded-dashboard-layout.tsx", "components/seeded/roadmap/seeded-roadmap-layout.tsx"]) {
      expect(code(f), f).toMatch(/useProjectionCap\(player\.gender\)/);
    }
    expect(code("components/seeded/dashboard/seeded-dashboard-layout.tsx")).toMatch(/expectedPath\(/);
    // /plan (2026-12-14): its typical-pace line and numbers are the same
    // rule asked for a date (projectUtrToDate), handed the same cap. Its
    // three tiles of expectedPath were removed.
    const plan = code("components/seeded/roadmap/seeded-roadmap-layout.tsx");
    expect(plan).toMatch(/buildPlanMomentum\(\{ today, goalDate, currentUtr: realUtr, goalUtr, entries: utrEntries, gender: player\.gender, cap \}\)/);
    expect(plan).not.toMatch(/projectUtr\(|projectUtrToDate\(|projectionYearlyGain\(/);
    expect(code("lib/plan-momentum.ts")).toMatch(/projectUtrToDate\(\{ currentUtr: input\.currentUtr, gender: input\.gender, today: input\.today, date, cap: input\.cap \}\)/);
    expect(code("components/seeded/dashboard/seeded-dashboard-layout.tsx")).toMatch(/projectionPath\(subject\)/);
    const chart = code("components/seeded/dashboard/utr-vs-plan-chart.tsx");
    expect(chart).not.toMatch(/computeUtrProjection|\.predict\(|upperBound|lowerBound/);
    expect(chart).toMatch(/estimate/);
  });

  it("/schools, /today, /plan and the school page print the report's value in the ProjectionNote", () => {
    // The note prints the one line every page uses, from the report's own
    // number (lib/fit-copy.ts recruitingUtrLine formats it).
    expect(code("components/seeded/ui/projection-note.tsx")).toMatch(/recruitingUtrLine\(utr, today\)/);
    expect(code("lib/fit-copy.ts")).toMatch(/recruiting\.isProjected \? formatUtrEstimate\(recruiting\.value\) : formatPlayerUtr\(recruiting\.value\)/);
    for (const f of [
      "components/seeded/schools/seeded-schools-browser.tsx",
      "components/seeded/dashboard/seeded-dashboard-layout.tsx",
      "components/seeded/roadmap/seeded-roadmap-layout.tsx",
      "components/seeded/schools/seeded-school-detail.tsx",
    ]) {
      expect(code(f), f).toMatch(/<ProjectionNote[\s\S]{0,80}utr=\{(fitReport\?\.utr|report\.utr|judging)\}/);
    }
  });

  it("explainSchoolFit projects nothing itself: no .predict( in lib/school-fit.ts outside classifySchoolFit", () => {
    const src = code("lib/school-fit.ts");
    const start = src.indexOf("export function explainSchoolFit(");
    const explain = src.slice(start, src.indexOf("\n}\n", start));
    expect(explain.length).toBeGreaterThan(0);
    expect(explain).not.toMatch(/\.predict\(/);
  });

  it("no component computes a projection of its own", () => {
    const walk = (dir: string, acc: string[] = []): string[] => {
      for (const e of readdirSync(dir)) {
        const full = `${dir}/${e}`;
        if (statSync(full).isDirectory()) walk(full, acc);
        else if (/\.tsx?$/.test(e) && !e.includes(".test.")) acc.push(full);
      }
      return acc;
    };
    // Every component directory, charts included: the deleted Legacy /today
    // chart ran its own regression until the PR C review. Only the dev
    // harness is exempt.
    const offenders = walk("components")
      .filter((f) => !f.startsWith("components/dev/"))
      .filter((f) => /\bcomputeUtrProjection\b|\.predict\(|upperBound\(|lowerBound\(/.test(code(f)));
    expect(offenders, "every screen takes its projection from lib/fit.ts").toEqual([]);
  });
});
