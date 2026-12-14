import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  CHECKPOINT_CADENCE,
  GOAL_CHECKPOINT_NAME,
  GOAL_PACE_CHIP,
  LOGGED_TREND_EMPTY_NOTE,
  MOMENTUM_LINE_NAMES,
  TYPICAL_PACE_NOTE,
  buildPlanMomentum,
  calendarDaysBetween,
  formatTypicalUtr,
  formatUtrChange,
  goalPaceStatus,
  goalPathUtrAt,
  loggedTrend,
  nextCheckpoint,
  paceUtrAt,
  planChartSummary,
  planCheckpoints,
  planPathValuesAt,
  planStops,
  planTrackCaption,
  hasGoalPath,
  STOP_NUMBER_LABELS,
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

/* ------------------------------------------------- Part 2: top and chart */

describe("goalPaceStatus: one status at the top of the page", () => {
  it("on goal pace when the logged pace lands at or above the goal, behind when below", () => {
    // 5.95 to 9.00 in 1.63 years needs about 1.87 a year.
    expect(goalPaceStatus({ ...BASE, pacePerYear: 0.9 })).toBe("behind-goal-pace");
    expect(goalPaceStatus({ ...BASE, pacePerYear: 2.2 })).toBe("on-goal-pace");
    // Exactly on it, as printed.
    const exact = paceUtrAt({ ...BASE, pacePerYear: 1 }, BASE.goalDate) as number;
    expect(goalPaceStatus({ ...BASE, pacePerYear: 1, goalUtr: exact })).toBe("on-goal-pace");
    expect(goalPaceStatus({ ...BASE, pacePerYear: 1, goalUtr: exact + 0.01 })).toBe("behind-goal-pace");
  });

  it("the other four states", () => {
    expect(goalPaceStatus({ ...BASE, goalUtr: null })).toBe("no-goal");
    expect(goalPaceStatus({ ...BASE, pacePerYear: null })).toBe("no-pace");
    expect(goalPaceStatus({ ...BASE, goalUtr: 5.95 })).toBe("reached");
    expect(goalPaceStatus({ ...BASE, goalUtr: 5.5 })).toBe("reached");
    expect(goalPaceStatus({ ...BASE, today: new Date(2028, 7, 1) })).toBe("senior");
    // A falling rating is behind, never ahead.
    expect(goalPaceStatus({ ...BASE, pacePerYear: -1 })).toBe("behind-goal-pace");
  });

  it("the chip says it in the brief's words", () => {
    expect(GOAL_PACE_CHIP["on-goal-pace"]).toBe("On goal pace");
    expect(GOAL_PACE_CHIP["behind-goal-pace"]).toBe("Behind goal pace");
    expect(GOAL_PACE_CHIP.senior).toBeNull();
  });
});

describe("nextCheckpoint: the line under the headline", () => {
  it("states the value, its date, the gain, the days left and the gain a week", () => {
    const next = nextCheckpoint(BASE)!;
    expect(next.line).toBe("Next checkpoint: 6.04 by Dec 31, 2026 · +0.09 · 17 days left · +0.04 a week");
    expect(next.checkpoint).toEqual(planCheckpoints(BASE)[0]);
  });

  it("leaves the weekly figure out with under a week to go", () => {
    const line = nextCheckpoint({ ...BASE, today: new Date(2026, 11, 28) })!.line;
    expect(line).toMatch(/· 3 days left$/);
    expect(nextCheckpoint({ ...BASE, today: new Date(2028, 6, 31) })!.line).toMatch(/· 1 day left$/);
  });

  it("nothing to state with no goal, a goal already reached, or no time left", () => {
    expect(nextCheckpoint({ ...BASE, goalUtr: null })).toBeNull();
    expect(nextCheckpoint({ ...BASE, goalUtr: 5 })).toBeNull();
    expect(nextCheckpoint({ ...BASE, today: new Date(2028, 8, 1) })).toBeNull();
  });

  it("formats a change with its sign", () => {
    expect(formatUtrChange(0.54)).toBe("+0.54");
    expect(formatUtrChange(-0.1)).toBe("−0.10");
    expect(formatUtrChange(0.001)).toBe("0.00");
  });
});

describe("loggedTrend: the player's real points, nothing invented", () => {
  const e = (recordedAt: string, utr: number) => ({ recordedAt, utr });

  it("fewer than two logged ratings: no trend, and a note says why", () => {
    expect(loggedTrend([], TODAY)).toEqual([]);
    expect(loggedTrend(null, TODAY)).toEqual([]);
    expect(loggedTrend([e("2026-11-17", 5.95)], TODAY)).toEqual([]);
    // Three rows on one day are one rating.
    expect(loggedTrend([e("2026-11-18", 5.9), e("2026-11-18", 5.95), e("2026-11-18", 5.95)], TODAY)).toEqual([]);
    expect(LOGGED_TREND_EMPTY_NOTE).toBe("Log results to see your trend");
  });

  it("returns only ratings the player logged: oldest first, one a day, the last year, never the future", () => {
    const entries = [
      e("2025-10-18", 5.5), // older than 12 months: left out
      e("2026-06-18", 5.8),
      e("2026-02-10", 5.62),
      e("2026-11-17", 5.9),
      e("2026-11-17", 5.95), // the later row of the same day wins
      e("2027-01-05", 6.4), // after today: left out
      e("2026-09-05", 99), // not a rating
      e("not-a-date", 6),
    ];
    const trend = loggedTrend(entries, TODAY);
    expect(trend.map((p) => [localDateKey(p.date), p.utr])).toEqual([
      ["2026-02-10", 5.62],
      ["2026-06-18", 5.8],
      ["2026-11-17", 5.95],
    ]);
    for (const p of trend) expect(entries.some((x) => x.recordedAt === localDateKey(p.date) && x.utr === p.utr)).toBe(true);
  });

  it("a rating logged exactly 12 months ago, or today, counts", () => {
    expect(loggedTrend([e("2025-12-14", 5.2), e("2026-12-14", 5.95)], TODAY)).toHaveLength(2);
    expect(loggedTrend([e("2025-12-13", 5.2), e("2026-12-14", 5.95)], TODAY)).toEqual([]);
  });
});

describe("planPathValuesAt: what the hover card prints", () => {
  it("is the three lines' own values on that date, and names a checkpoint when it is one", () => {
    const cps = planCheckpoints(BASE);
    const at = planPathValuesAt(BASE, cps[2].date);
    expect(at.checkpoint).toEqual(cps[2]);
    expect(at.goalPathUtr).toBe(cps[2].goalPathUtr);
    expect(at.paceUtr).toBe(cps[2].paceUtr);
    expect(at.typicalUtr).toBe(cps[2].typicalUtr);
    const between = planPathValuesAt(BASE, new Date(2027, 5, 12, 18));
    expect(between.checkpoint).toBeNull();
    expect(between.goalPathUtr).toBe(goalPathUtrAt(BASE, new Date(2027, 5, 12)));
  });

  it("prints the rule's number to one decimal, and today's own figure when the rule adds nothing", () => {
    expect(formatTypicalUtr(7.9, 5.95)).toBe("7.9");
    expect(formatTypicalUtr(5.95, 5.95)).toBe("5.95");
  });
});

describe("buildPlanMomentum: the page's numbers from the player's real data", () => {
  const args = {
    today: TODAY,
    goalDate: BASE.goalDate,
    currentUtr: 5.95,
    goalUtr: 9,
    gender: "male" as const,
    cap: 16,
  };

  it("takes the pace from lib/fit's one pace window", () => {
    // A rating exactly a year ago, 1.00 lower: +1.00 a year.
    const m = buildPlanMomentum({ ...args, entries: [{ recordedAt: "2025-12-14", utr: 4.95 }, { recordedAt: "2026-12-01", utr: 5.95 }] });
    expect(m.input.pacePerYear).toBeCloseTo(1, 5);
    expect(m.status).toBe("behind-goal-pace");
    expect(m.checkpoints).toHaveLength(8);
    expect(m.next!.line).toMatch(/^Next checkpoint: 6\.04 by Dec 31, 2026/);
  });

  it("no logged ratings: no pace, no trend, and nothing crashes", () => {
    for (const entries of [undefined, null, []]) {
      const m = buildPlanMomentum({ ...args, entries });
      expect(m.input.pacePerYear).toBeNull();
      expect(m.status).toBe("no-pace");
      expect(m.logged).toEqual([]);
      expect(m.checkpoints.every((c) => c.paceUtr === null && c.goalPathUtr !== null)).toBe(true);
    }
  });

  it("no goal, and a goal date already past", () => {
    const noGoal = buildPlanMomentum({ ...args, goalUtr: null, entries: [] });
    expect(noGoal.status).toBe("no-goal");
    expect(noGoal.next).toBeNull();
    const senior = buildPlanMomentum({ ...args, today: new Date(2028, 9, 1), entries: [] });
    expect(senior.status).toBe("senior");
    expect(senior.checkpoints).toEqual([]);
    expect(planChartSummary(senior)).toBe("5.95 today.");
  });

  it("the summary a screen reader hears carries the same numbers", () => {
    const m = buildPlanMomentum({ ...args, entries: [{ recordedAt: "2025-12-14", utr: 4.95 }, { recordedAt: "2026-12-01", utr: 5.95 }] });
    const lands = paceUtrAt(m.input, m.input.goalDate) as number;
    expect(planChartSummary(m)).toBe(
      `5.95 today. Goal 9.00 by Aug 1, 2028. Your pace reaches ${lands.toFixed(2)}. Typical pace reaches 7.9. 2 logged ratings from the last 12 months.`
    );
  });
});

describe("the chart and the page top, as built", () => {
  const chart = readFileSync("components/seeded/roadmap/momentum/momentum-chart.tsx", "utf8");
  const top = readFileSync("components/seeded/roadmap/momentum/plan-top.tsx", "utf8");
  const layout = readFileSync("components/seeded/roadmap/seeded-roadmap-layout.tsx", "utf8");

  it("the chart is hand-drawn SVG, with no chart library", () => {
    expect(chart).toMatch(/<svg role="img"/);
    expect(chart + top).not.toMatch(/from "(recharts|d3[^"]*|chart\.js|victory|@nivo[^"]*|visx[^"]*|@visx[^"]*)"/);
  });

  it("no text under 12.5px, no monospace, no thin weight", () => {
    for (const src of [chart, top]) {
      expect(src).not.toMatch(/font-mono|font-mono-active|NUMBER_FONT/);
      expect(src).not.toMatch(/font-(thin|extralight|light)\b/);
      expect(src).not.toMatch(/text-xs\b|text-\[(?:\d|1[0-2])(?:\.\d+)?px\]/);
      expect(src).not.toMatch(/fontSize=["{]?(?:\d|1[0-2])\b/);
    }
    expect(chart).toMatch(/const TEXT = 13;/);
  });

  it("draws the four lines by their one set of names, and says what the typical line is", () => {
    expect(Object.values(MOMENTUM_LINE_NAMES)).toEqual(["Logged ratings", "Goal path", "Your pace", "Typical pace"]);
    expect(TYPICAL_PACE_NOTE).toMatch(/Seeded's estimate/);
    expect(TYPICAL_PACE_NOTE).toMatch(/not a promise/);
    expect(chart).toMatch(/\{TYPICAL_PACE_NOTE\}/);
    // The goal path is a thick line with a fill; the other two are broken lines.
    expect(chart).toMatch(/fill="url\(#plan-goal-fill\)"/);
    expect(chart).toMatch(/strokeWidth="4" strokeLinecap="round"/);
    expect(chart.match(/strokeDasharray=/g)!.length).toBeGreaterThanOrEqual(2);
  });

  it("the logged line is drawn through loggedTrend's points and ends at today's rating", () => {
    expect(chart).toMatch(/const loggedPoints = logged\.map\(\(p\) => \(\{ cx: x\(p\.date\.getTime\(\)\), cy: y\(p\.utr\) \}\)\);/);
    expect(chart).toMatch(/\{logged\.length === 0 && <p[^>]*>\{LOGGED_TREND_EMPTY_NOTE\}<\/p>\}/);
    expect(layout).toMatch(/<PlanPath momentum=\{momentum\}/);
    expect(readFileSync("components/seeded/roadmap/momentum/plan-path.tsx", "utf8")).toMatch(
      /<MomentumChart\s+input=\{momentum\.input\}\s+logged=\{momentum\.logged\}\s+checkpoints=\{momentum\.checkpoints\}/
    );
  });

  it("the page reads its numbers from buildPlanMomentum, top first, then the chart", () => {
    expect(layout).toMatch(/buildPlanMomentum\(\{/);
    const topAt = layout.indexOf("<PlanTop");
    const chartAt = layout.indexOf("<PlanPath");
    expect(topAt).toBeGreaterThan(-1);
    expect(chartAt).toBeGreaterThan(topAt);
    expect(top).toMatch(/\{hasGoal \? "Change goal" : "Set a goal"\}/);
    expect(top).toMatch(/<Link href="\/matches"[^>]*>\s*Log a result\s*<\/Link>/);
  });

  it("'Change goal' opens the one Plan UTR editor; a parent gets no goal button", () => {
    expect(layout).toMatch(/<SeededDialog open=\{goalDialogOpen\}[\s\S]{0,200}<PlanUtrControl[\s\S]{0,400}onSave=\{planGoal\.setGoal\}\s*defaultOpen/);
    expect(layout).toMatch(/const canEditGoal = player\.role !== "parent";/);
    expect(top).toMatch(/\{canEditGoal && status !== "senior" && \(/);
  });
});

/* ------------------------------------------- Part 3: the milestone track */

describe("planStops: the track under the chart", () => {
  const args = {
    today: TODAY,
    goalDate: BASE.goalDate,
    currentUtr: 5.95,
    goalUtr: 9 as number | null,
    gender: "male" as const,
    cap: 16,
    entries: [{ recordedAt: "2025-12-14", utr: 4.95 }, { recordedAt: "2026-12-01", utr: 5.95 }],
  };
  const m = buildPlanMomentum(args);
  const stops = planStops(m);

  it("one stop for today, then one for each checkpoint, in order", () => {
    expect(stops).toHaveLength(m.checkpoints.length + 1);
    expect(stops.map((s) => s.index)).toEqual(stops.map((_, i) => i));
    expect(stops.map((s) => s.name)).toEqual(["Today", ...m.checkpoints.map((c) => c.name)]);
    expect(stops[stops.length - 1].name).toBe("Senior summer");
  });

  it("today's stop says 'You are here'; the next checkpoint's says 'next'; no other stop is tagged", () => {
    expect(stops[0].tag).toBe("You are here");
    expect(stops[1].tag).toBe("next");
    expect(stops.slice(2).every((s) => s.tag === null)).toBe(true);
    expect(stops[0].utr).toBe("5.95");
    expect(stops[0].step).toBeNull();
  });

  it("each stop prints its checkpoint's own goal-path rating and step", () => {
    m.checkpoints.forEach((c, i) => {
      const s = stops[i + 1];
      expect(s.utr).toBe((c.goalPathUtr as number).toFixed(2));
      expect(s.step).toBe(`+${(c.step as number).toFixed(2)}`);
      expect(s.date).toEqual(c.date);
    });
    expect(stops[1].utr).toBe("6.04");
    expect(stops[1].step).toBe("+0.09");
    expect(stops[2].step).toBe("+0.46");
  });

  it("the bar under the track: name and date, one plain line, four numbers", () => {
    const winter = stops[2].detail;
    expect(winter.title).toBe("Winter '27 · Mar 31, 2027");
    expect(winter.line).toBe("Reach 6.50 to stay on the path.");
    expect(winter.numbers.map((n) => n.label)).toEqual(["This step", "Days from today", "At your pace", "At typical pace"]);
    expect(Object.values(STOP_NUMBER_LABELS)).toEqual(winter.numbers.map((n) => n.label));
    const c = m.checkpoints[1];
    expect(winter.numbers.map((n) => n.value)).toEqual(["+0.46", "107", (c.paceUtr as number).toFixed(2), c.typicalUtr.toFixed(1)]);
    // The last stop is the goal itself.
    expect(stops[stops.length - 1].detail.line).toBe("Reach 9.00 and you have hit your goal.");
    // Today.
    expect(stops[0].detail.title).toBe("Today · Dec 14, 2026");
    expect(stops[0].detail.line).toBe("You are here, at 5.95.");
    expect(stops[0].detail.numbers.map((n) => n.value)).toEqual(["0.00", "0", "5.95", "5.95"]);
  });

  it("a screen reader hears the stop in full", () => {
    expect(stops[0].label).toBe("Today, Dec 14, 2026. 5.95. You are here.");
    expect(stops[1].label).toBe("Fall '26, Dec 31, 2026. Goal path 6.04, +0.09. Next checkpoint.");
    expect(stops[2].label).toBe("Winter '27, Mar 31, 2027. Goal path 6.50, +0.46.");
  });

  it("no logged pace: the pace number says Not tracked, never a made-up figure", () => {
    const none = planStops(buildPlanMomentum({ ...args, entries: [] }));
    for (const s of none) expect(s.detail.numbers[2].value).toBe("Not tracked");
    expect(none[2].utr).toBe("6.50");
  });

  it("no goal: stops carry the typical-pace rating, no step, and say to set a goal", () => {
    const m2 = buildPlanMomentum({ ...args, goalUtr: null });
    const s2 = planStops(m2);
    expect(hasGoalPath(m2.input)).toBe(false);
    expect(planTrackCaption(m2.input)).toBe("Checkpoints every 3 months, at typical pace");
    expect(s2).toHaveLength(m2.checkpoints.length + 1);
    m2.checkpoints.forEach((c, i) => {
      expect(s2[i + 1].utr).toBe(c.typicalUtr.toFixed(1));
      expect(s2[i + 1].step).toBeNull();
      expect(s2[i + 1].detail.line).toBe("Set a goal to see what to reach by this date.");
      expect(s2[i + 1].detail.numbers[0].value).toBe("No goal set");
    });
    expect(s2[1].label).toBe(`Fall '26, Dec 31, 2026. Typical pace ${m2.checkpoints[0].typicalUtr.toFixed(1)}. Next checkpoint.`);
  });

  it("a goal already reached: no falling path, a line saying so", () => {
    const m3 = buildPlanMomentum({ ...args, goalUtr: 5.5 });
    const s3 = planStops(m3);
    expect(hasGoalPath(m3.input)).toBe(false);
    expect(s3[1].step).toBeNull();
    expect(s3[1].detail.line).toBe("You are already at your goal. Set a higher one to see a path.");
    expect(s3[1].detail.numbers[0].value).toBe("Goal reached");
    // No stop prints a rating below today's.
    for (const s of s3) expect(Number(s.utr)).toBeGreaterThanOrEqual(5.95);
  });

  it("with a goal the caption says what the numbers are, in 'every 3 months' words", () => {
    expect(hasGoalPath(m.input)).toBe(true);
    expect(planTrackCaption(m.input)).toBe("Checkpoints every 3 months, on your goal path");
  });

  it("a goal date under 3 months away: today and Senior summer, nothing else", () => {
    const near = planStops(buildPlanMomentum({ ...args, today: new Date(2028, 6, 5), entries: [] }));
    expect(near.map((s) => s.name)).toEqual(["Today", "Senior summer"]);
    expect(near[1].tag).toBe("next");
    expect(near[1].detail.numbers[1].value).toBe("27");
  });

  it("the goal date has come: no track", () => {
    expect(planStops(buildPlanMomentum({ ...args, today: new Date(2028, 7, 1) }))).toEqual([]);
  });
});

describe("the track, as built", () => {
  const track = readFileSync("components/seeded/roadmap/momentum/milestone-track.tsx", "utf8");
  const path = readFileSync("components/seeded/roadmap/momentum/plan-path.tsx", "utf8");
  const chart = readFileSync("components/seeded/roadmap/momentum/momentum-chart.tsx", "utf8");

  it("every stop is a real button with a pressed state, a spoken label and a visible focus style", () => {
    expect(track).toMatch(/<button[\s\S]{0,200}type="button"\s+aria-pressed=\{on\}\s+aria-label=\{s\.label\}/);
    expect(track).toMatch(/focus-visible:outline focus-visible:outline-2[^"]*focus-visible:outline-focus/);
    expect(track).not.toMatch(/role="button"|<div[^>]*onClick/);
  });

  it("pointing, tabbing or tapping selects a stop", () => {
    expect(track).toMatch(/onClick=\{\(\) => onSelect\(s\.index\)\}/);
    expect(track).toMatch(/onMouseEnter=\{\(\) => onSelect\(s\.index\)\}/);
    expect(track).toMatch(/onFocus=\{\(\) => onSelect\(s\.index\)\}/);
  });

  it("the track scrolls sideways on a phone and never wraps a stop out of sight", () => {
    expect(track).toMatch(/overflow-x-auto/);
    expect(track).toMatch(/className="flex min-w-max sm:min-w-0"/);
  });

  it("the chart and the track share one selected stop, both ways", () => {
    expect(path).toMatch(/<MomentumChart[\s\S]*?selected=\{selected\}[\s\S]*?onSelect=/);
    expect(path).toMatch(/<MilestoneTrack[\s\S]*?selected=\{selected\}\s+onSelect=\{setPicked\}/);
    // The chart marks the selected stop, and a pointer near a checkpoint
    // selects its stop.
    expect(chart).toMatch(/const active = hover \?\? stopDate;/);
    expect(chart).toMatch(/onSelect\?\.\(near\.i \+ 1\);/);
  });

  it("the track's words and numbers come from planStops, not from the component", () => {
    expect(path).toMatch(/planStops\(momentum\)/);
    expect(track).not.toMatch(/toFixed\(|formatUtr|goalPathUtr|typicalUtr|paceUtr/);
    expect(track).not.toMatch(/font-mono|text-xs\b|text-\[(?:\d|1[0-2])(?:\.\d+)?px\]|font-(thin|extralight|light)\b/);
  });
});
