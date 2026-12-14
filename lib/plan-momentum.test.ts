import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  CHECKPOINT_CADENCE,
  GOAL_CHECKPOINT_NAME,
  calendarDaysBetween,
  goalPathUtrAt,
  paceUtrAt,
  planCheckpoints,
  typicalUtrAt,
  type PlanPathInput,
} from "./plan-momentum";
import { projectUtr, projectUtrToDate } from "./projection-rule";
import { summerBeforeSeniorYear } from "./school-fit";
import { localDateKey } from "./time";

// /plan's checkpoints every 3 months (Niran, 2026-12-14). Clearly-fake
// players: a men's 5.95 in the Class of 2029, as the staging sweep persona.

const TODAY = new Date(2026, 11, 14, 15, 30); // Dec 14, 2026, mid-afternoon
const BASE: PlanPathInput = {
  today: TODAY,
  goalDate: summerBeforeSeniorYear(2029), // Aug 1, 2028
  currentUtr: 5.95,
  goalUtr: 9,
  pacePerYear: 0.9,
  gender: "male",
  cap: 16,
};

const keys = (input: PlanPathInput) => planCheckpoints(input).map((c) => `${localDateKey(c.date)} ${c.name}`);

describe("planCheckpoints: one every 3 months, then the goal date", () => {
  it("has a checkpoint at each Mar 31, Jun 30, Sep 30 and Dec 31 on the way, named by season", () => {
    expect(keys(BASE)).toEqual([
      "2026-12-31 Fall '26",
      "2027-03-31 Winter '27",
      "2027-06-30 Spring '27",
      "2027-09-30 Summer '27",
      "2027-12-31 Fall '27",
      "2028-03-31 Winter '28",
      "2028-06-30 Spring '28",
      "2028-08-01 Senior summer",
    ]);
  });

  it("the goal date is the last checkpoint and the only one called Senior summer", () => {
    const cps = planCheckpoints(BASE);
    expect(cps.filter((c) => c.isGoal)).toHaveLength(1);
    expect(cps[cps.length - 1].isGoal).toBe(true);
    expect(cps[cps.length - 1].name).toBe(GOAL_CHECKPOINT_NAME);
    expect(cps.filter((c) => c.name === GOAL_CHECKPOINT_NAME)).toHaveLength(1);
  });

  it("a goal date a few weeks after a quarter end keeps both: Jun 30, then Aug 1 32 days later", () => {
    const cps = planCheckpoints(BASE);
    const spring = cps[cps.length - 2];
    const goal = cps[cps.length - 1];
    expect(spring.name).toBe("Spring '28");
    expect(goal.daysFromToday - spring.daysFromToday).toBe(32);
    // The last step is small and still positive.
    expect(goal.step).toBeGreaterThan(0);
    expect(goal.step).toBeLessThan(spring.step as number);
  });

  it("counts days from today's calendar day, whatever the time of day", () => {
    const cps = planCheckpoints(BASE);
    expect(cps[0].daysFromToday).toBe(17); // Dec 14 → Dec 31
    expect(planCheckpoints({ ...BASE, today: new Date(2026, 11, 14, 23, 59) })[0].daysFromToday).toBe(17);
    expect(planCheckpoints({ ...BASE, today: new Date(2026, 11, 14, 0, 0) })[0].daysFromToday).toBe(17);
    expect(cps[cps.length - 1].daysFromToday).toBe(calendarDaysBetween(TODAY, BASE.goalDate));
  });

  it("a checkpoint is never today: on a quarter end the first one is the next quarter end", () => {
    const cps = planCheckpoints({ ...BASE, today: new Date(2026, 11, 31, 9) });
    expect(localDateKey(cps[0].date)).toBe("2027-03-31");
    expect(cps.every((c) => c.daysFromToday >= 1)).toBe(true);
  });

  it("a goal date under 3 months away: only the checkpoints that are left", () => {
    // Jul 10, 2028: no quarter end before Aug 1.
    expect(keys({ ...BASE, today: new Date(2028, 6, 10) })).toEqual(["2028-08-01 Senior summer"]);
    // Jun 20, 2028: Jun 30, then the goal date.
    expect(keys({ ...BASE, today: new Date(2028, 5, 20) })).toEqual(["2028-06-30 Spring '28", "2028-08-01 Senior summer"]);
    // Jul 31, 2028: one day left.
    const last = planCheckpoints({ ...BASE, today: new Date(2028, 6, 31) });
    expect(last).toHaveLength(1);
    expect(last[0].daysFromToday).toBe(1);
    expect(last[0].goalPathUtr).toBe(9);
  });

  it("no checkpoints once the goal date has come", () => {
    expect(planCheckpoints({ ...BASE, today: new Date(2028, 7, 1) })).toEqual([]);
    expect(planCheckpoints({ ...BASE, today: new Date(2029, 0, 5) })).toEqual([]);
  });
});

describe("the goal path", () => {
  it("rises in a straight line to the goal, and the steps add up to the whole gain as printed", () => {
    const cps = planCheckpoints(BASE);
    expect(cps[cps.length - 1].goalPathUtr).toBe(9);
    let previous = 5.95;
    for (const c of cps) {
      expect(c.goalPathUtr as number).toBeGreaterThan(previous);
      expect(Math.round((c.step as number) * 100)).toBe(Math.round((c.goalPathUtr as number) * 100) - Math.round(previous * 100));
      previous = c.goalPathUtr as number;
    }
    const sum = cps.reduce((s, c) => s + Math.round((c.step as number) * 100), 0);
    expect(sum).toBe(Math.round((9 - 5.95) * 100));
  });

  it("is the straight line's own value on each date", () => {
    const total = calendarDaysBetween(TODAY, BASE.goalDate);
    for (const c of planCheckpoints(BASE)) {
      const expected = Math.round((5.95 + ((9 - 5.95) * c.daysFromToday) / total) * 100) / 100;
      expect(c.goalPathUtr).toBe(expected);
    }
    expect(goalPathUtrAt(BASE, TODAY)).toBe(5.95);
    expect(goalPathUtrAt(BASE, new Date(2030, 0, 1))).toBe(9);
    expect(goalPathUtrAt(BASE, new Date(2020, 0, 1))).toBe(5.95);
  });

  it("no goal: no goal path and no step, and the other two numbers are still there", () => {
    for (const goalUtr of [null, 0, Number.NaN]) {
      const cps = planCheckpoints({ ...BASE, goalUtr });
      expect(cps).toHaveLength(8);
      for (const c of cps) {
        expect(c.goalPathUtr).toBeNull();
        expect(c.step).toBeNull();
        expect(Number.isFinite(c.typicalUtr)).toBe(true);
        expect(Number.isFinite(c.paceUtr as number)).toBe(true);
      }
    }
  });
});

describe("the typical-pace number is the projection rule's own", () => {
  it("on the goal date it is the Recruiting UTR every other screen prints", () => {
    for (const p of [
      { currentUtr: 5.95, graduationYear: 2029, gender: "male" as const },
      { currentUtr: 8.7, graduationYear: 2031, gender: "male" as const },
      { currentUtr: 6, graduationYear: 2029, gender: "female" as const },
      { currentUtr: 9, graduationYear: 2028, gender: "female" as const },
      { currentUtr: 12.3, graduationYear: 2030, gender: "female" as const },
    ]) {
      for (const cap of [null, 13, 16]) {
        const rule = projectUtr({ ...p, today: TODAY, cap })!;
        const cps = planCheckpoints({ ...BASE, ...p, goalDate: summerBeforeSeniorYear(p.graduationYear), cap });
        expect(cps[cps.length - 1].typicalUtr).toBe(rule.shown);
        const at = projectUtrToDate({ currentUtr: p.currentUtr, gender: p.gender, today: TODAY, date: summerBeforeSeniorYear(p.graduationYear), cap })!;
        expect(at.value).toBe(rule.value);
        expect(at.shown).toBe(rule.shown);
        expect(at.yearsLeft).toBe(rule.yearsLeft);
      }
    }
  });

  it("never falls and never sits below today's rating", () => {
    for (const cap of [null, 16, 6]) {
      let previous = 5.95;
      for (const c of planCheckpoints({ ...BASE, cap })) {
        expect(c.typicalUtr).toBeGreaterThanOrEqual(previous);
        previous = c.typicalUtr;
      }
    }
    expect(typicalUtrAt(BASE, new Date(2020, 0, 1))).toEqual({ shown: 5.95, exact: 5.95 });
  });
});

describe("the current-pace number", () => {
  it("is today's rating plus the logged pace for the time to the date", () => {
    const cps = planCheckpoints(BASE);
    const goal = cps[cps.length - 1];
    const years = (Date.UTC(2028, 7, 1) - Date.UTC(2026, 11, 14)) / (365.25 * 86_400_000);
    expect(goal.paceUtr).toBe(Math.round((5.95 + 0.9 * years) * 100) / 100);
    expect(paceUtrAt(BASE, TODAY)).toBe(5.95);
  });

  it("no logged pace: null on every checkpoint", () => {
    expect(planCheckpoints({ ...BASE, pacePerYear: null }).every((c) => c.paceUtr === null)).toBe(true);
    expect(paceUtrAt({ ...BASE, pacePerYear: Number.NaN }, BASE.goalDate)).toBeNull();
  });

  it("a falling rating is never projected below today's", () => {
    for (const c of planCheckpoints({ ...BASE, pacePerYear: -0.6 })) expect(c.paceUtr).toBe(5.95);
  });

  it("never leaves the UTR scale", () => {
    const cps = planCheckpoints({ ...BASE, currentUtr: 14, goalUtr: 15, pacePerYear: 4 });
    expect(cps[cps.length - 1].paceUtr).toBe(16.5);
  });
});

describe("the words", () => {
  it("say 'every 3 months', never 'quarterly'", () => {
    expect(CHECKPOINT_CADENCE).toBe("every 3 months");
    const names = planCheckpoints(BASE).map((c) => c.name).join(" ");
    expect(names).not.toMatch(/quarter/i);
    // No string in the module a player could be shown says it either.
    const src = readFileSync("lib/plan-momentum.ts", "utf8");
    const strings = src.match(/(["'`])(?:(?!\1).)*\1/g) ?? [];
    expect(strings.filter((s) => /quarter/i.test(s))).toEqual([]);
  });
});
