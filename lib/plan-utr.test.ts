// The stored Plan UTR (Niran, 2026-11-27): ONE number the player sets — their
// own goal. Since 2026-12-12 it never decides the main label (that is the
// expected number from the shared rule, lib/projection-rule.ts); it judges a
// second, smaller label where it differs ("If you reach your goal of 10.5:
// Good match"), and /plan's pace check compares it with the expected path
// (lib/pace-check.ts). Clearly-fake numbers only.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { activePlanUtr, buildFitReport, goalLabelLine, recruitingTimeUtr } from "./fit";
import { summerBeforeSeniorYear } from "./school-fit";
import type { SchoolLite } from "./types";

const NOW = new Date(2026, 10, 27, 12); // 27 Nov 2026

function walk(dir: string, acc: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    if (e === "node_modules" || e.startsWith(".")) continue;
    const full = join(dir, e);
    if (statSync(full).isDirectory()) walk(full, acc);
    else if (/\.tsx?$/.test(e) && !e.includes(".test.")) acc.push(full);
  }
  return acc;
}
const UI_FILES = [...walk("components"), ...walk("app")];
const GOAL_DATE = summerBeforeSeniorYear(2029); // August 1 2028

describe("activePlanUtr — when the plan is a live goal", () => {
  const at = (planUtr: number | null | undefined, currentUtr: number | null, now = NOW) =>
    activePlanUtr({ planUtr, currentUtr, goalDate: GOAL_DATE, now });
  it("a saved plan above today's rating, before the date, applies", () => {
    expect(at(10.5, 9)).toBe(10.5);
  });
  it("no plan, or a junk value, → none", () => {
    for (const v of [null, undefined, 0, -1, Number.NaN]) expect(at(v, 9)).toBeNull();
  });
  it("a plan today's rating has reached is spent (fit falls back to the estimate)", () => {
    expect(at(9, 9)).toBeNull();
    expect(at(8.5, 9)).toBeNull();
    expect(at(9.01, 9)).toBe(9.01);
  });
  it("no real rating (null or the 0 sentinel) → no plan: tiers need a real UTR (verifier HIGH 3)", () => {
    expect(at(7, null)).toBeNull();
    expect(at(7, 0)).toBeNull();
  });
  it("from August 1 of the summer before senior year → no plan: a senior is judged today (verifier HIGH 1)", () => {
    expect([GOAL_DATE.getFullYear(), GOAL_DATE.getMonth(), GOAL_DATE.getDate()]).toEqual([2028, 7, 1]);
    expect(at(12, 9, new Date(2028, 7, 1))).toBeNull();
    expect(at(12, 9, new Date(2028, 10, 1))).toBeNull();
    expect(at(12, 9, new Date(2028, 6, 31))).toBe(12);
  });
});

describe("buildFitReport: the expected number judges, the goal adds a second label", () => {
  // Unchecked teams: `number` is the estimate on the school's row, the one
  // number a label is judged against (Niran, 2026-11-30).
  const school = (slug: string, number: number, floor: number) =>
    ({ id: slug, slug, name: slug, shortName: slug, minCompetitiveUTR: floor, avgRosterUTR: number }) as unknown as SchoolLite;
  const schools = [
    school("a", 10, 9), // the goal is above it
    school("b", 11.1, 10.9), // exactly 0.5 above the goal
    school("c", 11.2, 10.4), // 0.6 above the goal
    school("d", 12.1, 10.5), // exactly 1.5 above the goal
    school("e", 13, 12),
  ];
  const base = { currentUtr: 9, graduationYear: 2029, gender: "male" as const, schools, now: NOW };
  const plain = buildFitReport(base)!;
  const report = buildFitReport({ ...base, goalUtr: 10.6 })!;

  it("the main labels are the expected number's, with or without a goal", () => {
    expect(report.utr).toEqual(recruitingTimeUtr({ currentUtr: 9, graduationYear: 2029, gender: "male", cap: null, now: NOW }));
    expect(report.utr.source).toBe("expected");
    expect([...report.bandBySlug]).toEqual([...plain.bandBySlug]);
    expect(report.counts).toEqual(plain.counts);
  });
  it("the goal's labels are the gap rule on the goal, as given", () => {
    expect(report.goal).toBe(10.6);
    const goalBand = (slug: string) => report.rows.find((r) => r.slug === slug)!.goalBand;
    expect(goalBand("a")).toBe("likely");
    expect(goalBand("b")).toBe("target");
    expect(goalBand("c")).toBe("reach");
    expect(goalBand("d")).toBe("reach");
    expect(goalBand("e")).toBe("out-of-range");
  });
  it("the second line shows only where the goal's label differs, in plain words", () => {
    for (const row of report.rows) {
      const line = goalLabelLine(report, row.slug);
      if (row.goalBand === row.recruitingBand) expect(line, row.slug).toBeNull();
      else expect(line, row.slug).toMatch(/^If you reach your goal of 10\.6: (Strong fit|Good match|Stretch|Long shot)$/);
    }
    expect(goalLabelLine(plain, "a")).toBeNull();
    expect(goalLabelLine(null, "a")).toBeNull();
  });
});

describe("one stored value, read by every fit screen", () => {
  it("useFitReport reads the stored plan as the goal; only a parent's view and usePlanGoal's estimate skip it", () => {
    const src = readFileSync("lib/hooks/use-fit-report.ts", "utf8");
    // Exactly this gate: the goal, unless it is a parent's view (historyUserId) or a surface with no player.
    expect(src).toMatch(/const readsGoal = withGoal && !historyUserId;/);
    expect(src).toMatch(/useStoredPlanUtr\(readsGoal\)/);
    expect(src).toMatch(/activePlanUtr\(\{\s*planUtr: storedPlan,\s*currentUtr: player\.currentUTR,\s*goalDate: summerBeforeSeniorYear\(player\.graduationYear\),?\s*\}\)/);
    // ...and the goal reaches the report as the goal, never as the judging rating.
    expect(src).toMatch(/buildFitReport\(\{[\s\S]*?\bgoalUtr,[\s\S]*?\}\)/);
    expect(src).not.toMatch(/buildFitReport\(\{[^}]*planUtr/);
    expect(readFileSync("lib/hooks/use-plan-goal.ts", "utf8")).toMatch(/withGoal: false/);
  });
  it("sign-out forgets the Plan UTR, so the next account is never judged on it", () => {
    expect(readFileSync("lib/context/player-context.tsx", "utf8")).toMatch(/mutate\(PLAN_UTR_KEY, undefined, \{ revalidate: false \}\)/);
  });
  it("the what-if slider is gone; Schools and Plan show the same control", () => {
    for (const f of ["components/seeded/schools/seeded-schools-browser.tsx", "components/seeded/roadmap/seeded-roadmap-layout.tsx"]) {
      const src = readFileSync(f, "utf8");
      expect(src, f).toMatch(/<PlanUtrControl/);
      expect(src, f).not.toMatch(/WhatIfPanel|useWhatIfUtr/);
    }
    expect(readFileSync("components/seeded/ui/plan-utr-control.tsx", "utf8")).toMatch(/Set your plan UTR/);
  });
  it("the tournament checker passes the plan, through the same rule, as its goal — never to a parent", () => {
    const src = readFileSync("components/seeded/tournament-fit/seeded-tournament-fit-view.tsx", "utf8");
    expect(src).toMatch(/goalUtr: planUtr \?\? null/);
    expect(src).toMatch(/const planUtr = isParent\s*\? null\s*: activePlanUtr\(\{ planUtr: storedPlan,/);
    expect(src).toMatch(/useStoredPlanUtr\(!isParent\)/);
  });
  it("the control saves only on Save: dragging or typing changes the draft", () => {
    const src = readFileSync("components/seeded/ui/plan-utr-control.tsx", "utf8");
    expect(src).toMatch(/type="range"[\s\S]*?onChange=\{\(e\) => edit\(/);
    expect(src).toMatch(/type="number"[\s\S]*?onChange=\{\(e\) => edit\(e\.target\.value\)\}/);
    // Save (a number, or null after Clear) and the no-plan message's Clear.
    expect(src.match(/void save\(/g)?.length).toBe(3);
  });
  it("a deliberate setting: the card shows the plan and one button; the editor saves only on Save (Niran, 2026-11-30)", () => {
    const src = readFileSync("components/seeded/ui/plan-utr-control.tsx", "utf8");
    // The resting card: no slider, no box, one button.
    const resting = src.slice(src.indexOf("if (!open) {"), src.indexOf("return (", src.indexOf("if (!open) {") + 40));
    expect(resting).toMatch(/Plan UTR <span className="font-mono tabular-nums">\{formatPlayerUtr\(saved\)\}<\/span>/);
    // One button either way: "Change plan UTR" in the corner with a plan,
    // "Set your plan UTR" (the primary) without.
    expect(resting).toMatch(/saved != null \? \(\s*<SeededButton\s+variant="secondary"\s+onClick=\{openEditor\}\s+aria-label="Change plan UTR"[\s\S]*?\{"Change plan UTR"\}/);
    expect(resting).toMatch(/saved == null \? \(\s*<div className="mt-3">\s*<SeededButton onClick=\{openEditor\}>\{"Set your plan UTR"\}/);
    expect(resting).not.toMatch(/type="range"|type="number"|Use my expected UTR|Clear/);
    expect(resting.match(/<SeededButton/g)?.length).toBe(2);
    // "Use my expected UTR" and "Clear" change the draft only; Cancel keeps the old plan.
    expect(src).toMatch(/onClick=\{\(\) => edit\(formatPlayerUtr\(estimate as number\)\)\}/);
    expect(src).toMatch(/setCleared\(true\);/);
    expect(src).toMatch(/const cancel = \(\) => \{\s*reset\(\);\s*setOpen\(false\);\s*\};/);
    expect(src).toMatch(/>\s*Cancel\s*</);
  });
  it("Today's pill counts the expected number's labels: the plan never colours it", () => {
    expect(readFileSync("components/seeded/dashboard/seeded-dashboard-layout.tsx", "utf8")).toMatch(
      /onTrackPill\(onTrackCount, targetSchools\.length\)/
    );
  });
  it("the control asks for a rating first and goes quiet once the date has passed", () => {
    const src = readFileSync("components/seeded/ui/plan-utr-control.tsx", "utf8");
    expect(src).toMatch(/const datePassed = new Date\(\) >= new Date\(seniorSummerYear, 7, 1\);/);
    expect(src).toMatch(/if \(currentUtr == null \|\| datePassed\) \{\s*return \(/);
    expect(src).toMatch(/Log your UTR first\./);
  });
  it("a parent never gets the control on /schools", () => {
    expect(readFileSync("components/seeded/schools/seeded-schools-browser.tsx", "utf8")).toMatch(
      /hasUtr && !viewingAsParent \? \(\s*<PlanUtrControl/
    );
  });
});
