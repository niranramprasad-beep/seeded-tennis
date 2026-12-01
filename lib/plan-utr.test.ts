// The stored Plan UTR (Niran, 2026-11-27): ONE number the player sets, used
// everywhere fit is judged — Schools, Plan, Today, a school page, the
// tournament checker — with a quarterly checkpoint line and one realism
// note on /plan. Clearly-fake numbers only.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { activePlanUtr, buildFitReport, planCheckpoints, planRealismNote } from "./fit";
import { judgingRatingFor, ratingBasisLabel } from "./fit-copy";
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
const GOAL_DATE = new Date(2028, 5, 1); // summer before senior year, class of 2029

describe("activePlanUtr — when the plan judges fit", () => {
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
  it("once the summer before senior year has begun → no plan: a senior is judged today (verifier HIGH 1)", () => {
    expect(at(12, 9, new Date(2028, 5, 1))).toBeNull();
    expect(at(12, 9, new Date(2028, 10, 1))).toBeNull();
    expect(at(12, 9, new Date(2028, 4, 31))).toBe(12);
  });
});

describe("buildFitReport judges on the plan, and every screen can tell", () => {
  // Unchecked teams: `number` is the estimate on the school's row, the one
  // number a label is judged against (Niran, 2026-11-30). Each floor is set
  // where the old floor-and-middle rule would have answered differently.
  const school = (slug: string, number: number, floor: number) =>
    ({ id: slug, slug, name: slug, shortName: slug, minCompetitiveUTR: floor, avgRosterUTR: number }) as unknown as SchoolLite;
  const schools = [
    school("a", 10, 9), // the plan is above it
    school("b", 11.1, 10.9), // exactly 0.5 above the plan
    school("c", 11.2, 10.4), // 0.6 above the plan (its floor is under it)
    school("d", 12.1, 10.5), // exactly 1.5 above the plan
    school("e", 13, 12),
  ];
  const report = buildFitReport({ currentUtr: 9, graduationYear: 2029, gender: "male", schools, planUtr: 10.6, now: NOW })!;

  it("the plan is the judging rating, as given", () => {
    expect(report.utr.value).toBe(10.6);
    expect(report.utr.source).toBe("plan");
    expect(report.utr.year).toBe(summerBeforeSeniorYear(2029).getFullYear());
    expect(report.bandBySlug.get("a")).toBe("likely");
    expect(report.bandBySlug.get("b")).toBe("target");
    expect(report.bandBySlug.get("c")).toBe("reach");
    expect(report.bandBySlug.get("d")).toBe("reach");
    expect(report.bandBySlug.get("e")).toBe("out-of-range");
  });
  it("today's 9.00 judges nothing while the plan applies: both views are the plan's", () => {
    // On today's rating "a" would be a Stretch (1.0 below) and "b" a Long shot.
    expect(report.todayCounts).toEqual(report.recruitingCounts);
    expect(report.counts).toEqual({ likely: 1, target: 1, reach: 2, outOfRange: 1 });
    for (const row of report.rows) expect(row.todayBand, row.slug).toBe(row.recruitingBand);
  });
  it("its label says 'your plan', never 'estimate' or 'today'", () => {
    const judging = judgingRatingFor({ report })!;
    expect(judging.basis).toEqual({ kind: "plan", year: 2028 });
    expect(ratingBasisLabel(judging.basis)).toBe("by summer 2028, your plan");
  });
});

describe("planCheckpoints — the quarterly line to the plan", () => {
  const line = planCheckpoints({ currentUtr: 9, planUtr: 11, goalDate: GOAL_DATE, now: NOW });

  it("the 1st of every Mar / Jun / Sep / Dec from a month out to the summer before senior year", () => {
    // Dec 1 2026 is four days after NOW: too close to be a checkpoint.
    expect(line.map((c) => c.label)).toEqual(["Mar 2027", "Jun 2027", "Sep 2027", "Dec 2027", "Mar 2028", "Jun 2028"]);
    for (const c of line) expect(c.date.getDate()).toBe(1);
  });
  it("ends exactly at the plan, and only the last one is the plan", () => {
    expect(line[line.length - 1]).toMatchObject({ utr: 11, isPlan: true });
    expect(line.filter((c) => c.isPlan)).toHaveLength(1);
  });
  it("rises on a straight line in time, two decimals", () => {
    for (let i = 1; i < line.length; i++) expect(line[i].utr).toBeGreaterThan(line[i - 1].utr);
    const span = GOAL_DATE.getTime() - NOW.getTime();
    const mar = line[0];
    expect(mar.utr).toBe(Math.round((9 + (2 * (mar.date.getTime() - NOW.getTime())) / span) * 100) / 100);
  });
  it("a goal date that is not a quarter date still ends the line at the plan", () => {
    const g = new Date(2027, 6, 15); // Jul 15 2027
    const l = planCheckpoints({ currentUtr: 9, planUtr: 10, goalDate: g, now: NOW });
    expect(l[l.length - 1]).toMatchObject({ label: "Jul 2027", utr: 10, isPlan: true });
    expect(l[l.length - 1].date.getTime()).toBe(g.getTime());
    expect(l.slice(0, -1).every((c) => !c.isPlan && c.date < g)).toBe(true);
  });
  it("nothing without a rating, without an active plan, or once the date has passed", () => {
    expect(planCheckpoints({ currentUtr: null, planUtr: 11, goalDate: GOAL_DATE, now: NOW })).toEqual([]);
    expect(planCheckpoints({ currentUtr: 0, planUtr: 11, goalDate: GOAL_DATE, now: NOW })).toEqual([]);
    expect(planCheckpoints({ currentUtr: 9, planUtr: null, goalDate: GOAL_DATE, now: NOW })).toEqual([]);
    expect(planCheckpoints({ currentUtr: 11.2, planUtr: 11, goalDate: GOAL_DATE, now: NOW })).toEqual([]);
    expect(planCheckpoints({ currentUtr: 9, planUtr: 11, goalDate: new Date(2026, 5, 1), now: NOW })).toEqual([]);
  });
  it("Today's next checkpoint is the first box on /plan (one function)", () => {
    expect(readFileSync("components/dashboard/dashboard-view.tsx", "utf8")).toMatch(/planCheckpoints\(\{/);
    expect(readFileSync("components/seeded/roadmap/seeded-roadmap-layout.tsx", "utf8")).toMatch(/planCheckpoints\(\{/);
  });
});

describe("planRealismNote — one plain sentence, from the player's own pace", () => {
  const base = { currentUtr: 9, planUtr: 11, goalDate: GOAL_DATE, now: NOW };
  // 2.00 UTR over ~1.51 years ≈ 1.32 a year.
  it("says the pace the plan needs, against the player's own pace", () => {
    expect(planRealismNote({ ...base, ownPacePerYear: 1.5 })).toBe(
      "Your plan needs about +1.32 a year, and your pace so far is +1.50 a year. Keep that up and you're on track."
    );
    expect(planRealismNote({ ...base, ownPacePerYear: 0.8 })).toBe(
      "Your plan needs about +1.32 a year, but your pace so far is +0.80 a year. You'd need to speed up, so keep some schools on your list that fit your UTR today."
    );
  });
  it("no logged pace: says how to find out, invents nothing", () => {
    expect(planRealismNote({ ...base, ownPacePerYear: null })).toBe(
      "Your plan needs about +1.32 a year. Log your UTR every few months and Seeded will show whether you're keeping up."
    );
  });
  it("never cites a 1.5-a-year limit or 'a stretch'", () => {
    for (const own of [null, 0.2, 3]) {
      const note = planRealismNote({ ...base, ownPacePerYear: own })!;
      expect(note).not.toMatch(/1\.5 a year|1\.5-a-year|stretch|planning limit/);
    }
  });
  it("null without a rating, a plan, or time left", () => {
    expect(planRealismNote({ ...base, currentUtr: null, ownPacePerYear: 1 })).toBeNull();
    expect(planRealismNote({ ...base, planUtr: null, ownPacePerYear: 1 })).toBeNull();
    expect(planRealismNote({ ...base, goalDate: new Date(2026, 0, 1), ownPacePerYear: 1 })).toBeNull();
  });
  it("is shown once: on /plan only, across every screen", () => {
    const using = UI_FILES.filter((f) => /planRealismNote\(/.test(readFileSync(f, "utf8")));
    expect(using).toEqual(["components/seeded/roadmap/seeded-roadmap-layout.tsx"]);
  });
});

describe("one stored value, read by every fit screen", () => {
  it("useFitReport reads the stored plan by default; only a parent's view and usePlanGoal's estimate skip it", () => {
    const src = readFileSync("lib/hooks/use-fit-report.ts", "utf8");
    expect(src).toMatch(/judgeOn = "plan"/);
    // Exactly this gate: the plan, unless it is a parent's view (historyUserId) or a pre-auth screen.
    expect(src).toMatch(/const usesPlan = judgeOn === "plan" && !historyUserId && withHistory;/);
    expect(src).toMatch(/useStoredPlanUtr\(usesPlan\)/);
    expect(src).toMatch(/activePlanUtr\(\{\s*planUtr: storedPlan,\s*currentUtr: player\.currentUTR,\s*goalDate: summerBeforeSeniorYear\(player\.graduationYear\),?\s*\}\)/);
    // ...and the plan really reaches the report.
    expect(src).toMatch(/buildFitReport\(\{[\s\S]*?\bplanUtr,[\s\S]*?\}\)/);
    expect(src).not.toMatch(/usesPlan = false|planUtr: null,/);
    expect(readFileSync("lib/hooks/use-plan-goal.ts", "utf8")).toMatch(/judgeOn: "estimate"/);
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
    expect(resting).not.toMatch(/type="range"|type="number"|Use my estimate|Clear/);
    expect(resting.match(/<SeededButton/g)?.length).toBe(2);
    // "Use my estimate" and "Clear" change the draft only; Cancel keeps the old plan.
    expect(src).toMatch(/onClick=\{\(\) => edit\(formatPlayerUtr\(estimate as number\)\)\}/);
    expect(src).toMatch(/setCleared\(true\);/);
    expect(src).toMatch(/const cancel = \(\) => \{\s*reset\(\);\s*setOpen\(false\);\s*\};/);
    expect(src).toMatch(/>\s*Cancel\s*</);
  });
  it("Today's pill says 'in range at your plan UTR' when the tiers came from the plan", () => {
    expect(readFileSync("components/seeded/dashboard/seeded-dashboard-layout.tsx", "utf8")).toMatch(
      /onTrackPill\(onTrackCount, targetSchools\.length, fitReport\?\.utr\.source === "plan"\)/
    );
  });
  it("the control asks for a rating first and goes quiet once the date has passed", () => {
    const src = readFileSync("components/seeded/ui/plan-utr-control.tsx", "utf8");
    expect(src).toMatch(/const datePassed = new Date\(\) >= new Date\(seniorSummerYear, 5, 1\);/);
    expect(src).toMatch(/if \(currentUtr == null \|\| datePassed\) \{\s*return \(/);
    expect(src).toMatch(/Log your UTR first\./);
  });
  it("a parent never gets the control on /schools", () => {
    expect(readFileSync("components/seeded/schools/seeded-schools-browser.tsx", "utf8")).toMatch(
      /hasUtr && !viewingAsParent \? \(\s*<PlanUtrControl/
    );
  });
});

describe("Plan milestones (Niran, 2026-11-30)", () => {
  it("the Plan page draws the checkpoints as the milestone track, from planCheckpoints only", () => {
    const layout = readFileSync("components/seeded/roadmap/seeded-roadmap-layout.tsx", "utf8");
    expect(layout).toMatch(/<PlanMilestones checkpoints=\{checkpoints\} currentUtr=\{realUtr\} \/>/);
    expect(layout).not.toMatch(/Quarterly UTR checkpoints/);
    const src = readFileSync("components/seeded/roadmap/plan-milestones.tsx", "utf8");
    expect(src).toMatch(/Milestones to/);
    // Its numbers are the player's own; no team number reaches it.
    expect(src).not.toMatch(/formatTeam|utrRange|avgRosterUTR/);
  });
});
