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
  planPace,
  planPathValuesAt,
  recentLoggedRatingCount,
  PACE_BAR_LABELS,
  PACE_CARD_TITLE,
  PACE_LANDING_LABELS,
  RAISE_GOAL_MIN_RATINGS,
  RAISE_GOAL_WINDOW_MONTHS,
  NEAR_GOAL_DAYS,
  planStops,
  planTrackCaption,
  hasGoalPath,
  STOP_NUMBER_LABELS,
  typicalUtrAt,
  clampGoal,
  goalCardNumbers,
  goalRange,
  loggedRatingCount,
  loggedTile,
  stepGoal,
  GOAL_CARD_TITLE,
  GOAL_NUMBER_LABELS,
  GOAL_PREVIEW_TEAMS_NOTE,
  GOAL_STEP,
  type PlanPathInput,
} from "./plan-momentum";
import { buildFitReport, planGoalInputError } from "./fit";
import { projectionYearlyGain, projectUtr, projectUtrToDate, yearsBetweenDates } from "./projection-rule";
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

  it("a step too small for a weekly figure never prints 0.00 a week", () => {
    const next = nextCheckpoint({ ...BASE, goalUtr: 6.2 })!;
    expect(next.line).toBe("Next checkpoint: 5.96 by Dec 31, 2026 · +0.01 · 17 days left · under 0.01 a week");
    for (let g = 596; g <= 1300; g += 1) {
      const line = nextCheckpoint({ ...BASE, goalUtr: g / 100 })?.line ?? "";
      expect(line, String(g)).not.toMatch(/ 0\.00 a week/);
    }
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

/* ----------------------------------- Part 4: the pace card and pace goal */

describe("planPace: where the pace lands, and the offer to raise the goal", () => {
  const YEARS = yearsBetweenDates(TODAY, BASE.goalDate);
  // Three ratings on three days inside the last 6 months: enough to offer.
  const THREE = [
    { recordedAt: "2026-07-01", utr: 5.5 },
    { recordedAt: "2026-09-15", utr: 5.7 },
    { recordedAt: "2026-12-01", utr: 5.95 },
  ];
  const TWO = THREE.slice(1);
  const pace = (over: Partial<PlanPathInput> = {}, entries: typeof THREE | null = THREE) => planPace({ input: { ...BASE, ...over } }, entries)!;
  // 5.95 + 0.9 a year for the time left.
  const LANDS = paceUtrAt(BASE, BASE.goalDate) as number;

  it("the landing is worked out from the pace: today's rating plus the pace for the time left", () => {
    expect(LANDS).toBe(Math.round((5.95 + 0.9 * YEARS) * 100) / 100);
    expect(LANDS).toBe(7.42);
    for (const goalUtr of [null, 6.5, 7, LANDS, 9, 12]) {
      const p = pace({ goalUtr });
      expect(p.paceLands).toBe(LANDS);
      expect(p.landings[0]).toEqual({ label: "Your pace lands at", value: "7.42" });
    }
  });

  it("BEHIND: the pace lands below the goal. An amber note says how much more a year; no button", () => {
    const p = pace({ goalUtr: 9 });
    expect(p.verdict).toBe("behind");
    expect(p.sentence).toBe("You are behind your goal. At your pace you finish at 7.42, not 9.00.");
    const needed = (9 - 5.95) / YEARS;
    expect(p.behindNote).toBe(`Your goal needs ${(needed - 0.9).toFixed(2)} a year more than your pace.`);
    expect(p.behindNote).toBe("Your goal needs 0.97 a year more than your pace.");
    expect(p.raise).toBeNull();
    expect(p.raiseNote).toBeNull();
  });

  it("AHEAD: the pace lands above the goal. 'You are ahead', and a button to raise the goal to the landing", () => {
    const p = pace({ goalUtr: 7 });
    expect(p.verdict).toBe("ahead");
    expect(p.sentence).toBe("You are ahead. At your pace you finish at 7.42.");
    expect(p.behindNote).toBeNull();
    expect(p.raise).toEqual({
      to: 7.42,
      label: "Raise goal to 7.42",
      confirm: "Raise your goal from 7.00 to 7.42?",
      confirmNote: "Your fit labels stay the same. They are judged on your Recruiting UTR, not on your goal.",
      keepLabel: "Keep 7.00",
    });
    expect(p.raiseNote).toBeNull();
  });

  it("the line between ahead, matches and behind is 0.01, compared as printed", () => {
    expect(pace({ goalUtr: LANDS - 0.01 }).verdict).toBe("ahead");
    expect(pace({ goalUtr: LANDS - 0.01 }).raise!.to).toBe(LANDS);
    const same = pace({ goalUtr: LANDS });
    expect(same.verdict).toBe("matches");
    expect(same.sentence).toBe("Your goal matches your pace. At your pace you finish at 7.42.");
    expect(same.raise).toBeNull();
    expect(same.behindNote).toBeNull();
    expect(pace({ goalUtr: LANDS + 0.01 }).verdict).toBe("behind");
    expect(pace({ goalUtr: LANDS + 0.01 }).raise).toBeNull();
    // A goal a hair under the landing that prints the same is a match, not
    // an offer to raise by nothing.
    expect(pace({ goalUtr: LANDS - 0.004 }).verdict).toBe("matches");
  });

  it("the button needs 3 logged ratings in the last 6 months; with fewer the words stay and say why", () => {
    expect(RAISE_GOAL_MIN_RATINGS).toBe(3);
    expect(RAISE_GOAL_WINDOW_MONTHS).toBe(6);
    for (const [entries, n] of [[TWO, 2], [TWO.slice(1), 1], [[], 0], [null, 0]] as const) {
      const p = pace({ goalUtr: 7 }, entries as typeof THREE | null);
      expect(p.verdict).toBe("ahead");
      expect(p.sentence).toBe("You are ahead. At your pace you finish at 7.42.");
      expect(p.raise).toBeNull();
      expect(p.raiseNote).toBe(`To raise your goal from your pace, log 3 ratings in 6 months. You have ${n}.`);
    }
    expect(pace({ goalUtr: 7 }, THREE).raise).not.toBeNull();
  });

  it("counts recent ratings by day, inside the window, never the future", () => {
    const e = (recordedAt: string, utr = 6) => ({ recordedAt, utr });
    // Three rows on one day are one rating.
    expect(recentLoggedRatingCount([e("2026-12-01"), e("2026-12-01"), e("2026-12-01")], TODAY)).toBe(1);
    // Exactly 6 months ago counts; the day before does not.
    expect(recentLoggedRatingCount([e("2026-06-14"), e("2026-06-13")], TODAY)).toBe(1);
    // Today counts; tomorrow does not.
    expect(recentLoggedRatingCount([e("2026-12-14"), e("2026-12-15")], TODAY)).toBe(1);
    // Not ratings.
    expect(recentLoggedRatingCount([e("2026-12-01", 0), e("2026-11-01", 99), e("nope", 6), e("2026-10-01", NaN)], TODAY)).toBe(0);
    expect(recentLoggedRatingCount(null, TODAY)).toBe(0);
    expect(recentLoggedRatingCount(THREE, TODAY)).toBe(3);
    // Old ratings do not make a pace recent: three from last winter, none since.
    const old = [e("2026-01-05"), e("2026-02-05"), e("2026-03-05")];
    expect(pace({ goalUtr: 7 }, old).raise).toBeNull();
  });

  it("the new goal is capped at the cap for the player's gender", () => {
    const capped = pace({ goalUtr: 7, cap: 7.2 });
    expect(capped.raise!.to).toBe(7.2);
    expect(capped.raise!.label).toBe("Raise goal to 7.20");
    expect(capped.raiseNote).toBe("Your pace lands at 7.42. Goals from your pace stop at 7.20.");
    // The landing shown is still the pace's own.
    expect(capped.landings[0].value).toBe("7.42");
    // A cap at or below the saved goal: nothing to raise to.
    for (const cap of [7, 6.5]) {
      const none = pace({ goalUtr: 7, cap });
      expect(none.verdict).toBe("ahead");
      expect(none.raise).toBeNull();
      expect(none.raiseNote).toBe(`Your goal is already at 7.00, and goals from your pace stop at ${cap.toFixed(2)}.`);
    }
    // No cap from the server: the landing itself.
    expect(pace({ goalUtr: 7, cap: null }).raise!.to).toBe(7.42);
    // A cap above the landing changes nothing.
    expect(pace({ goalUtr: 7, cap: 11 }).raise!.to).toBe(7.42);
    expect(pace({ goalUtr: 7, cap: 11 }).raiseNote).toBeNull();
  });

  it("NEVER suggests a lower goal, on any rating, pace, goal or cap", () => {
    let offers = 0;
    for (const currentUtr of [3, 5.95, 8.2, 10.4, 12.9]) {
      for (const pacePerYear of [-1, -0.01, 0, 0.05, 0.4, 0.9, 1.6, 3, 9]) {
        for (const goalUtr of [null, 2, currentUtr - 0.5, currentUtr, currentUtr + 0.01, currentUtr + 0.4, currentUtr + 1, currentUtr + 2.5, 16.5]) {
          for (const cap of [null, 7, 11, 15, 16]) {
            for (const gender of ["male", "female"] as const) {
              const input = { ...BASE, currentUtr, pacePerYear, goalUtr, cap, gender };
              const p = planPace({ input }, THREE)!;
              const text = [p.sentence, p.behindNote, p.raiseNote, p.raise?.label, p.raise?.confirm].filter(Boolean).join(" ");
              expect(text).not.toMatch(/lower|reduce|drop your goal|ease/i);
              if (!p.raise) continue;
              offers++;
              const lands = paceUtrAt(input, input.goalDate) as number;
              expect(p.verdict).toBe("ahead");
              expect(goalUtr).not.toBeNull();
              // Above the saved goal by at least 0.01, as printed.
              expect(Math.round(p.raise.to * 100) - Math.round((goalUtr as number) * 100)).toBeGreaterThanOrEqual(1);
              // Never above where the pace lands, the cap or the scale.
              expect(p.raise.to).toBeLessThanOrEqual(lands);
              if (cap != null) expect(p.raise.to).toBeLessThanOrEqual(cap);
              expect(p.raise.to).toBeLessThanOrEqual(16.5);
              // A goal the editor itself would accept, in hundredths.
              expect(planGoalInputError(p.raise.to, currentUtr)).toBeNull();
              expect(Math.round(p.raise.to * 100) / 100).toBe(p.raise.to);
            }
          }
        }
      }
    }
    expect(offers).toBeGreaterThan(50);
  });

  it("NO GOAL: the landing still shows; nothing is offered", () => {
    const p = pace({ goalUtr: null });
    expect(p.verdict).toBe("no-goal");
    expect(p.sentence).toBe("At your pace you finish at 7.42. Set a goal to see if that is enough.");
    expect(p.raise).toBeNull();
    expect(p.bars[1]).toMatchObject({ label: "Goal needs", perYear: null, value: "No goal set", fraction: 0 });
    expect(pace({ goalUtr: null, pacePerYear: null }).sentence).toBe("Set a goal and log your UTR to see if you are moving fast enough.");
  });

  it("GOAL REACHED: no offer, even though the pace lands above it", () => {
    for (const goalUtr of [5.5, 5.95]) {
      const p = pace({ goalUtr });
      expect(p.verdict).toBe("reached");
      expect(p.sentence).toBe(`You are already at your goal of ${goalUtr.toFixed(2)}. Set a higher one to see if your pace gets you there.`);
      expect(p.raise).toBeNull();
      expect(p.raiseNote).toBeNull();
      expect(p.bars[1].value).toBe("Goal reached");
    }
  });

  it("NO PACE: says what a pace needs; the pace numbers read Not tracked, never a guess", () => {
    const p = pace({ pacePerYear: null });
    expect(p.verdict).toBe("no-pace");
    expect(p.sentence).toBe("Your pace is not tracked yet. It needs a rating you logged 5 to 13 months ago.");
    expect(p.paceLands).toBeNull();
    expect(p.landings[0].value).toBe("Not tracked");
    expect(p.bars[0]).toMatchObject({ label: "You", perYear: null, value: "Not tracked", fraction: 0 });
    expect(p.raise).toBeNull();
    expect(p.behindNote).toBeNull();
  });

  it("a falling rating: the landing is today's rating, the bar is empty, and the note counts the whole gap", () => {
    const p = pace({ pacePerYear: -0.3 });
    expect(p.verdict).toBe("behind");
    expect(p.paceLands).toBe(5.95);
    expect(p.bars[0]).toMatchObject({ value: "−0.30 a year", fraction: 0 });
    expect(p.behindNote).toBe(`Your goal needs ${((9 - 5.95) / YEARS + 0.3).toFixed(2)} a year more than your pace.`);
  });

  it("a falling pace is not called a finish: the sentence says it is held at today's rating", () => {
    expect(pace({ pacePerYear: -0.3 }).sentence).toBe("You are behind your goal. Your logged pace is going down, so it is held at today's 5.95, not 9.00.");
    expect(pace({ pacePerYear: -0.3, goalUtr: null }).sentence).toBe("Your logged pace is going down, so it is held at today's 5.95. Set a goal to see what it needs.");
    // A flat pace is a finish like any other.
    expect(pace({ pacePerYear: 0 }).sentence).toBe("You are behind your goal. At your pace you finish at 5.95, not 9.00.");
  });

  // Independent verifier, 2026-12-14: one hundredth behind with years left,
  // the yearly gap prints as 0.00, and the note read "needs 0.00 a year more".
  it("BEHIND by a hundredth, years out: the note never says 0.00", () => {
    const built = buildPlanMomentum({
      today: TODAY,
      goalDate: summerBeforeSeniorYear(2030),
      currentUtr: 8,
      goalUtr: 8.8,
      entries: [{ recordedAt: "2025-12-14", utr: 7.7 }],
      gender: "male",
      cap: 16,
    });
    const p = planPace(built, [{ recordedAt: "2025-12-14", utr: 7.7 }])!;
    expect(p.verdict).toBe("behind");
    expect(p.sentence).toBe("You are behind your goal. At your pace you finish at 8.79, not 8.80.");
    expect(p.behindNote).toBe("Your goal needs less than 0.01 a year more than your pace.");
    expect(p.raise).toBeNull();
    // Swept: whatever the goal and the pace, a behind note never prints 0.00.
    for (let g = 600; g <= 1200; g += 1) {
      for (const pacePerYear of [0.1, 0.33, 0.9, 1.7, 2.6]) {
        const q = pace({ goalUtr: g / 100, pacePerYear });
        if (q.verdict !== "behind") continue;
        expect(q.behindNote, `${g} ${pacePerYear}`).not.toBeNull();
        expect(q.behindNote, `${g} ${pacePerYear}`).not.toMatch(/\b0\.00\b/);
      }
    }
  });

  it("under three months out, the note states the gap and the days left, not a yearly rate", () => {
    const dayBefore = new Date(2028, 6, 31, 9);
    const p = pace({ today: dayBefore, goalUtr: 6.5 });
    expect(p.verdict).toBe("behind");
    expect(p.sentence).toBe("You are behind your goal. At your pace you finish at 5.95, not 6.50.");
    expect(p.behindNote).toBe("Your goal needs 0.55 more than your pace gives in the 1 day left.");
    const sixWeeks = pace({ today: new Date(2028, 5, 20), goalUtr: 6.5 });
    expect(sixWeeks.behindNote).toBe(`Your goal needs ${(6.5 - (sixWeeks.paceLands as number)).toFixed(2)} more than your pace gives in the 42 days left.`);
    expect(NEAR_GOAL_DAYS).toBe(92);
    // Three months or more out, it is the yearly rate again.
    expect(pace({ today: new Date(2028, 3, 20), goalUtr: 9 }).behindNote).toMatch(/ a year more than your pace\.$/);
    // Nothing blank or broken the day before the goal date.
    for (const goalUtr of [null, 5.5, 5.96, 6.5, 12]) {
      const q = pace({ today: dayBefore, goalUtr });
      expect(JSON.stringify(q)).not.toMatch(/NaN|Infinity|undefined/);
      expect(q.raise == null || q.raise.to > (goalUtr ?? 0)).toBe(true);
    }
  });

  // Independent verifier, 2026-12-14: built by hand, "6 months before Aug 31"
  // was "Feb 31" = Mar 3, and the button disappeared for two days.
  it("the 6-month window holds a month-end inside its month", () => {
    const entries = [
      { recordedAt: "2026-03-01", utr: 5.5 },
      { recordedAt: "2026-03-02", utr: 5.6 },
      { recordedAt: "2026-08-01", utr: 5.9 },
    ];
    for (const [y, m, d] of [[2026, 7, 29], [2026, 7, 30], [2026, 7, 31]]) {
      expect(recentLoggedRatingCount(entries, new Date(y, m, d)), `${m + 1}/${d}`).toBe(3);
    }
    // Sep 1: the window opens on Mar 1, so all three still count; Sep 2: two.
    expect(recentLoggedRatingCount(entries, new Date(2026, 8, 1))).toBe(3);
    expect(recentLoggedRatingCount(entries, new Date(2026, 8, 2))).toBe(2);
    // Exactly six months back counts, on a month-end too.
    expect(recentLoggedRatingCount([{ recordedAt: "2026-06-30", utr: 6 }], new Date(2026, 11, 31))).toBe(1);
    expect(recentLoggedRatingCount([{ recordedAt: "2026-06-29", utr: 6 }], new Date(2026, 11, 31))).toBe(0);
    expect(recentLoggedRatingCount([{ recordedAt: "2025-08-31", utr: 6 }], new Date(2026, 1, 28))).toBe(1);
    // The count never drops and comes back while no rating leaves the window.
    let last = 3;
    for (let day = 0; day < 40; day++) {
      const n = recentLoggedRatingCount(entries, new Date(2026, 7, 20 + day));
      expect(n).toBeLessThanOrEqual(last);
      last = n;
    }
  });

  it("a cap that is not a real number on the scale is no cap; a fractional one is cut down, never rounded up", () => {
    for (const cap of [Number.NaN, Number.POSITIVE_INFINITY, 0, -3, undefined as unknown as number]) {
      const p = pace({ goalUtr: 7, cap });
      expect(JSON.stringify(p), String(cap)).not.toMatch(/NaN|Infinity|0\.00\./);
      expect(p.raise?.to, String(cap)).toBe(7.42);
    }
    const cut = pace({ goalUtr: 7, cap: 7.005 });
    expect(cut.raise).toBeNull();
    expect(pace({ goalUtr: 7, cap: 7.019 }).raise?.to).toBe(7.01);
  });

  it("no card without a real rating today", () => {
    for (const currentUtr of [0, -1, Number.NaN, 17]) {
      expect(planPace({ input: { ...BASE, currentUtr } }, THREE), String(currentUtr)).toBeNull();
    }
  });

  it("capped: the sentence states the real landing, the button and the confirm state the capped goal, and a note joins them", () => {
    const p = pace({ goalUtr: 6.5, cap: 7 });
    expect(p.sentence).toBe("You are ahead. At your pace you finish at 7.42.");
    expect(p.raise).toMatchObject({ to: 7, label: "Raise goal to 7.00", confirm: "Raise your goal from 6.50 to 7.00?" });
    expect(p.raiseNote).toBe("Your pace lands at 7.42. Goals from your pace stop at 7.00.");
  });

  it("the card's verdict agrees with the chip at the top of the page, and saving the offer ends it", () => {
    for (const goalUtr of [null, 5.5, 6.5, 7, 7.41, 7.42, 7.43, 9]) {
      for (const pacePerYear of [null, -0.3, 0.2, 0.9, 2]) {
        const input = { ...BASE, goalUtr, pacePerYear };
        const p = planPace({ input }, THREE)!;
        const status = goalPaceStatus(input);
        // The chip has one word for "matches" and "ahead": on goal pace.
        const chip = { "no-goal": "no-goal", reached: "reached", "no-pace": "no-pace", ahead: "on-goal-pace", matches: "on-goal-pace", behind: "behind-goal-pace" }[p.verdict];
        expect(status, `${goalUtr} ${pacePerYear}`).toBe(chip);
        if (p.raise) {
          const after = planPace({ input: { ...input, goalUtr: p.raise.to } }, THREE)!;
          expect(after.raise, `${goalUtr} ${pacePerYear}`).toBeNull();
          expect(["matches", "ahead"]).toContain(after.verdict);
        }
      }
    }
  });

  it("no branch, on any date, offers or words a lower goal", () => {
    const days = [TODAY, new Date(2027, 1, 28), new Date(2027, 7, 31), new Date(2028, 6, 31)];
    for (const today of days) {
      const entries = [0, 40, 100].map((back) => {
        const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back);
        return { recordedAt: localDateKey(d), utr: 5.9 };
      });
      for (let g = 500; g <= 1300; g += 13) {
        for (const pacePerYear of [null, -1, 0, 0.5, 1.5, 4]) {
          for (const cap of [null, 6, 7, 11]) {
            const p = planPace({ input: { ...BASE, today, goalUtr: g / 100, pacePerYear, cap } }, entries)!;
            const label = `${localDateKey(today)} ${g} ${pacePerYear} ${cap}`;
            if (p.raise) expect(p.raise.to, label).toBeGreaterThan(g / 100);
            expect(`${p.sentence} ${p.behindNote ?? ""} ${p.raiseNote ?? ""}`, label).not.toMatch(/lower|reduce|drop your goal|ease/i);
          }
        }
      }
    }
  });

  it("three bars on one scale: You, Goal needs, Typical", () => {
    const p = pace({ goalUtr: 9 });
    expect(p.bars.map((b) => b.label)).toEqual(["You", "Goal needs", "Typical, at your rating today"]);
    expect(Object.values(PACE_BAR_LABELS)).toEqual(p.bars.map((b) => b.label));
    const [you, goal, typical] = p.bars;
    expect(you.value).toBe("+0.90 a year");
    expect(goal.perYear).toBeCloseTo((9 - 5.95) / YEARS, 10);
    expect(goal.value).toBe("+1.87 a year");
    // The largest fills the bar; the others are in proportion to it.
    expect(goal.fraction).toBe(1);
    expect(you.fraction).toBeCloseTo(0.9 / (goal.perYear as number), 10);
    expect(typical.fraction).toBeCloseTo((typical.perYear as number) / (goal.perYear as number), 10);
    for (const b of p.bars) {
      expect(b.fraction).toBeGreaterThanOrEqual(0);
      expect(b.fraction).toBeLessThanOrEqual(1);
    }
  });

  it("the typical rate is the rule's rate at today's rating, labelled as today's; its landing is the Recruiting UTR", () => {
    for (const [currentUtr, gender] of [[5.95, "male"], [8.2, "female"], [11.4, "male"]] as const) {
      const p = pace({ currentUtr, gender, goalUtr: currentUtr + 1 });
      const typical = p.bars[2];
      expect(typical.label).toMatch(/today/);
      expect(typical.perYear).toBe(projectionYearlyGain(currentUtr, gender));
      const rule = projectUtr({ currentUtr, graduationYear: 2029, gender, today: TODAY, cap: 16 })!;
      expect(p.landings[1]).toEqual({ label: "Typical pace lands at", value: rule.shown.toFixed(1) });
      // Not the rate times the years left: the rule slows as the rating rises.
      expect(p.barsNote).toMatch(/slows as a rating rises/);
    }
    expect(Object.values(PACE_LANDING_LABELS)).toEqual(["Your pace lands at", "Typical pace lands at"]);
    // At the cap the rule adds nothing: a rate of zero, and today's own figure.
    const top = pace({ currentUtr: 12, cap: 11, goalUtr: 13 });
    expect(top.bars[2]).toMatchObject({ perYear: 0, value: "+0.00 a year", fraction: 0 });
    expect(top.landings[1].value).toBe("12.00");
  });

  it("says when the landing is", () => {
    expect(pace().landingsNote).toBe("On Aug 1, 2028, the summer before senior year.");
  });

  it("once the goal date has come there is no pace card", () => {
    expect(planPace({ input: { ...BASE, today: new Date(2028, 7, 1) } }, THREE)).toBeNull();
    expect(planPace({ input: { ...BASE, today: new Date(2029, 0, 1) } }, THREE)).toBeNull();
  });

  it("built from a player's real entries: three recent ratings and a year-old one", () => {
    const entries = [{ recordedAt: "2025-12-14", utr: 4.95 }, ...THREE];
    const m = buildPlanMomentum({ today: TODAY, goalDate: BASE.goalDate, currentUtr: 5.95, goalUtr: 7, gender: "male", cap: 16, entries });
    expect(m.input.pacePerYear).toBeCloseTo(1, 5);
    const p = planPace(m, entries)!;
    expect(p.verdict).toBe("ahead");
    expect(p.raise!.to).toBe(paceUtrAt(m.input, m.input.goalDate));
    expect(m.status).toBe("on-goal-pace");
  });
});

describe("raising the goal changes no fit label", () => {
  // Clearly-fake teams around the player's rating.
  const team = (slug: string, avg: number) => ({ slug, avgRosterUTR: avg, minCompetitiveUTR: avg - 1 });
  const schools = [team("fake-a", 5.5), team("fake-b", 6.2), team("fake-c", 7.0), team("fake-d", 8.4), team("fake-e", 9.9)];
  const subject = { currentUtr: 5.95, graduationYear: 2029, gender: "male" as const, cap: 16, now: TODAY };

  it("the labels are the same with no goal, the old goal and the raised goal", () => {
    const labels = (goalUtr: number | null) =>
      buildFitReport({ ...subject, schools: schools as never, goalUtr })!.rows.map((r) => `${r.slug}:${r.band}:${r.todayBand}:${r.recruitingBand}`);
    const none = labels(null);
    expect(new Set(none.map((l) => l.split(":")[1])).size).toBeGreaterThan(1);
    for (const goal of [7, 7.42, 9, 12]) expect(labels(goal)).toEqual(none);
  });

  it("the pace maths is outside the fit engine, and the fit engine never reads it", () => {
    // Code only: the file's header comment names buildFitReport to say it
    // is NOT used here.
    const lib = readFileSync("lib/plan-momentum.ts", "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    expect(lib).not.toMatch(/classifySchoolFit|buildFitReport|fitBasis|teamFitNumber|school-fit/);
    for (const f of ["lib/fit/bands.ts", "lib/fit/projection.ts", "lib/fit/goal.ts", "lib/fit/pace.ts", "lib/school-fit.ts", "lib/projection-rule.ts"]) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(/from ["'][^"']*plan-momentum["']/);
    }
  });
});

describe("the pace card, as built", () => {
  const card = readFileSync("components/seeded/roadmap/momentum/pace-card.tsx", "utf8");
  const layout = readFileSync("components/seeded/roadmap/seeded-roadmap-layout.tsx", "utf8");

  it("is titled 'Are you moving fast enough?'", () => {
    expect(PACE_CARD_TITLE).toBe("Are you moving fast enough?");
    expect(card).toMatch(/\{PACE_CARD_TITLE\}/);
  });

  it("a parent reads the words and gets no button", () => {
    expect(card).toMatch(/const offer = canEditGoal \? pace\.raise : null;/);
    // Every button hangs off `offer`, never off pace.raise directly.
    expect(card.match(/pace\.raise\b/g)).toHaveLength(1);
    // Part 5: no offer while another goal is being tried in the goal card.
    expect(layout).toMatch(/<PaceCard pace=\{pace\} canEditGoal=\{canEditGoal && !previewing\} onRaise=\{planGoal\.setGoal\}/);
    expect(layout).toMatch(/const canEditGoal = player\.role !== "parent";/);
  });

  it("the first button only opens the confirm step; the goal is saved on the second tap, through the one save path", () => {
    expect(card).toMatch(/\{offer && !confirming && \(\s*<SeededButton ref=\{openerRef\} type="button" variant="secondary" className="mt-4" loading=\{saving\} onClick=\{openConfirm\}>/);
    // openConfirm opens the step for the number on offer and saves nothing.
    expect(card).toMatch(/const openConfirm = \(\) => \{\s*if \(!offer\) return;\s*openedAt\.current = Date\.now\(\);\s*setError\(""\);\s*setConfirmTo\(offer\.to\);\s*\};/);
    // A double tap on the first button cannot also press the second.
    expect(card).toMatch(/if \(Date\.now\(\) - openedAt\.current < CONFIRM_GUARD_MS\) return;/);
    // onRaise is called in exactly one place, with the offered number, and
    // only while the confirm step for that number is open.
    expect(card.match(/onRaise\(/g)).toHaveLength(1);
    expect(card).toMatch(/if \(!offer \|\| !confirming \|\| saving\) return;/);
    expect(card).toMatch(/await onRaise\(offer\.to\);/);
    expect(card).toMatch(/\{offer && confirming && \(/);
    expect(card.match(/onClick=\{\(\) => void raise\(\)\}/g)).toHaveLength(1);
    // No effect, timer or mount hook saves anything.
    expect(card).not.toMatch(/useEffect\([^)]*onRaise|setTimeout|setInterval/);
  });

  // Independent verifier, 2026-12-14.
  it("a confirm step is for one number: a changed offer closes it in the same render, with no stale frame", () => {
    expect(card).toMatch(/const \[confirmTo, setConfirmTo\] = useState<number \| null>\(null\);/);
    expect(card).toMatch(/const confirming = offer != null && confirmTo === offer\.to;/);
    // Not kept in step by an effect.
    expect(card).not.toMatch(/setConfirming/);
  });

  it("a held Enter cannot confirm: focus goes to the question, never to the save button", () => {
    expect(card).not.toMatch(/autoFocus/);
    expect(card).toMatch(/if \(confirming\) questionRef\.current\?\.focus\(\);/);
    expect(card).toMatch(/<div\s+ref=\{questionRef\}\s+tabIndex=\{-1\}\s+role="group"\s+aria-labelledby="plan-raise-question"/);
    // "Keep" hands focus back to the button that opened the step.
    expect(card).toMatch(/else if \(wasConfirming\.current\) openerRef\.current\?\.focus\(\);/);
  });

  it("a failed save says so, outside the confirm step, which the failed save closes", () => {
    expect(card).toMatch(/catch \{[\s\S]{0,400}setConfirmTo\(null\);\s*setError\("Your goal was not saved\. Try again\."\);/);
    const alert = card.indexOf('role="alert"');
    const stepEnds = card.indexOf("{/* Outside the confirm step");
    expect(stepEnds).toBeGreaterThan(card.indexOf("{offer && confirming && ("));
    expect(alert).toBeGreaterThan(stepEnds);
    // Nothing clears the message behind the player's back: only opening the
    // step again or a new save attempt does.
    expect(card.match(/setError\(""\)/g)).toHaveLength(2);
    expect(card).not.toMatch(/useEffect\(\(\) => \{[^}]*setError/);
  });

  it("a parent is told nothing about raising the goal: no button, no how-to note, no save error", () => {
    expect(card).toMatch(/\{canEditGoal && pace\.raiseNote && \(/);
    expect(card).toMatch(/\{error && canEditGoal && \(/);
    expect(card.match(/pace\.raiseNote/g)).toHaveLength(2);
  });

  it("the note for a pace below the goal is amber, and the card works nothing out itself", () => {
    expect(card).toMatch(/\{pace\.behindNote && \(\s*<p className="[^"]*--c-gold-tint-bg/);
    expect(card).not.toMatch(/toFixed\(|formatPacePerYear|paceUtrAt|pacePerYear|goalUtr/);
    expect(card).not.toMatch(/font-mono|text-xs\b|text-\[(?:\d|1[0-2])(?:\.\d+)?px\]|font-(thin|extralight|light)\b/);
    expect(layout).toMatch(/planPace\(momentum, utrEntries\)/);
  });
});

/* ==========================================================================
 * PART 5: the goal card, and the two Plan bugs
 * ========================================================================== */

describe("goalRange: the goals the slider can reach", () => {
  it("starts at the first 0.05 above today's rating and ends at the cap", () => {
    expect(goalRange(5.95, 16, 9)).toEqual({ min: 6, max: 16, step: GOAL_STEP });
    expect(goalRange(6, 16, null)).toEqual({ min: 6.05, max: 16, step: 0.05 });
    expect(goalRange(9.42, 11, null)).toEqual({ min: 9.45, max: 11, step: 0.05 });
    expect(goalRange(9.44, 11, null)!.min).toBe(9.45);
    expect(goalRange(9.45, 11, null)!.min).toBe(9.5);
  });

  it("every goal in the range is one the editor accepts", () => {
    for (const utr of [1, 3.33, 5.95, 6, 9.42, 12.99, 16.4]) {
      for (const cap of [null, 11, 15, 16]) {
        const r = goalRange(utr, cap, null)!;
        expect(planGoalInputError(r.min, utr), `${utr} ${cap}`).toBeNull();
        expect(planGoalInputError(r.max, utr), `${utr} ${cap}`).toBeNull();
        expect(r.max).toBeGreaterThanOrEqual(r.min);
        expect(r.max).toBeLessThanOrEqual(16.5);
      }
    }
  });

  it("reaches a saved goal above the cap, and never passes the 16.5 scale", () => {
    expect(goalRange(9.42, 11, 12.5)!.max).toBe(12.5);
    expect(goalRange(9.42, null, null)!.max).toBe(16.5);
    expect(goalRange(9.42, 99, null)!.max).toBe(16.5);
  });

  it("a rating at or above the cap still has a goal to pick; the top of the scale has none", () => {
    expect(goalRange(11.5, 11, null)).toEqual({ min: 11.55, max: 11.55, step: 0.05 });
    expect(goalRange(16.5, 16, null)).toBeNull();
    expect(goalRange(0, 16, null)).toBeNull();
    expect(goalRange(Number.NaN, 16, null)).toBeNull();
  });
});

describe("stepGoal and clampGoal: the minus and plus buttons", () => {
  const range = goalRange(5.95, 16, 9)!;

  it("moves one 0.05 step on the grid, in hundredths", () => {
    expect(stepGoal(9, 1, range)).toBe(9.05);
    expect(stepGoal(9, -1, range)).toBe(8.95);
    // A saved goal off the grid snaps to it on the way.
    expect(stepGoal(7.42, 1, range)).toBe(7.45);
    expect(stepGoal(7.42, -1, range)).toBe(7.4);
    // No floating-point dust.
    let v = 6;
    for (let i = 0; i < 60; i++) v = stepGoal(v, 1, range);
    expect(v).toBe(9);
  });

  it("stops at the ends of the range", () => {
    expect(stepGoal(range.min, -1, range)).toBe(range.min);
    expect(stepGoal(range.max, 1, range)).toBe(range.max);
    expect(clampGoal(99, range)).toBe(16);
    expect(clampGoal(1, range)).toBe(6);
    expect(clampGoal(Number.NaN, range)).toBe(6);
  });

  it("a goal already reached steps up into the range", () => {
    const r = goalRange(8.2, 16, 7.5)!;
    expect(stepGoal(7.5, 1, r)).toBe(r.min);
  });
});

describe("goalCardNumbers: total to gain, needed a year, days left", () => {
  it("the three numbers for a goal ahead", () => {
    const numbers = goalCardNumbers(BASE);
    expect(numbers.map((n) => n.label)).toEqual([GOAL_NUMBER_LABELS.total, GOAL_NUMBER_LABELS.perYear, GOAL_NUMBER_LABELS.days]);
    const days = calendarDaysBetween(BASE.today, BASE.goalDate);
    const years = yearsBetweenDates(BASE.today, BASE.goalDate);
    expect(numbers[0].value).toBe("+3.05");
    expect(numbers[1].value).toBe(`+${((9 - 5.95) / years).toFixed(2)} a year`);
    expect(numbers[2].value).toBe(String(days));
  });

  it("they follow the goal that is on show", () => {
    expect(goalCardNumbers({ ...BASE, goalUtr: 7 })[0].value).toBe("+1.05");
    expect(goalCardNumbers({ ...BASE, goalUtr: 7 })[1].value).not.toBe(goalCardNumbers(BASE)[1].value);
  });

  it("no goal, and a goal already reached, say so instead of a number", () => {
    expect(goalCardNumbers({ ...BASE, goalUtr: null }).map((n) => n.value).slice(0, 2)).toEqual(["No goal set", "No goal set"]);
    expect(goalCardNumbers({ ...BASE, goalUtr: 5.5 }).map((n) => n.value).slice(0, 2)).toEqual(["0.00", "Goal reached"]);
    expect(goalCardNumbers({ ...BASE, goalUtr: 5.95 }).map((n) => n.value).slice(0, 2)).toEqual(["0.00", "Goal reached"]);
  });

  it("days left never goes below zero, and no number is blank", () => {
    const past = { ...BASE, today: new Date(2028, 8, 1) };
    expect(goalCardNumbers(past)[2].value).toBe("0");
    for (const input of [BASE, past, { ...BASE, goalUtr: null }, { ...BASE, goalUtr: 5 }]) {
      for (const n of goalCardNumbers(input)) expect(n.value).not.toMatch(/^$|NaN|Infinity|undefined/);
    }
  });
});

describe("the profile card's last tile (bug: \"Not tracked · logged record\" beside logged ratings)", () => {
  it("with results logged, it is the win–loss record", () => {
    expect(loggedTile({ wins: 3, losses: 1 }, 4)).toEqual({ value: "3–1", label: "logged record" });
  });

  it("with ratings logged and no results, it is the real count of ratings", () => {
    expect(loggedTile(null, 4)).toEqual({ value: "4", label: "logged ratings" });
    expect(loggedTile({ wins: 0, losses: 0 }, 1)).toEqual({ value: "1", label: "logged rating" });
  });

  it("\"Not tracked\" only when nothing at all is logged", () => {
    expect(loggedTile(null, 0).value).toBe("Not tracked");
    expect(loggedTile({ wins: 0, losses: 0 }, 0).value).toBe("Not tracked");
    // Never the bug's pairing.
    for (const n of [1, 2, 7, 40]) expect(loggedTile(null, n).value).not.toBe("Not tracked");
  });

  it("the count is the chart's own: every rating the player logged", () => {
    const entries = [
      { utr: 5.62, recordedAt: "2026-02-10" },
      { utr: 5.8, recordedAt: "2026-06-18" },
      { utr: 5.95, recordedAt: "2026-11-17" },
    ];
    expect(loggedRatingCount(entries)).toBe(3);
    expect(loggedRatingCount(undefined)).toBe(0);
    expect(loggedTile(null, loggedRatingCount(entries)).value).toBe("3");
  });
});

describe("no estimate on /plan is ever below today's rating (bug: the summer estimate under today's)", () => {
  // Read as PRINTED: one decimal for an estimate, two for the player's own.
  const printed = (text: string) => Number.parseFloat(text);
  const DAYS = [new Date(2026, 11, 14, 15, 30), new Date(2027, 6, 31, 9), new Date(2027, 7, 1, 9), new Date(2028, 1, 29, 23, 59)];

  it("the typical-pace number, on every date, for every rating, gender, year and cap", () => {
    for (const today of DAYS) {
      for (const gender of ["male", "female"] as const) {
        for (const gradYear of [2027, 2028, 2029, 2030, 2031]) {
          for (const cap of [null, 11, 15, 16]) {
            for (let c = 100; c <= 1650; c += 7) {
              const currentUtr = c / 100;
              const input: PlanPathInput = { today, goalDate: summerBeforeSeniorYear(gradYear), currentUtr, goalUtr: null, pacePerYear: null, gender, cap };
              const label = `${currentUtr} ${gender} ${gradYear} ${cap} ${localDateKey(today)}`;
              const end = typicalUtrAt(input, input.goalDate);
              expect(end.shown, label).toBeGreaterThanOrEqual(currentUtr);
              expect(end.exact, label).toBeGreaterThanOrEqual(currentUtr);
              expect(printed(formatTypicalUtr(end.shown, currentUtr)), label).toBeGreaterThanOrEqual(currentUtr);
              for (const cp of planCheckpoints(input)) {
                expect(cp.typicalUtr, label).toBeGreaterThanOrEqual(currentUtr);
                expect(printed(formatTypicalUtr(cp.typicalUtr, currentUtr)), label).toBeGreaterThanOrEqual(currentUtr);
              }
            }
          }
        }
      }
    }
  });

  it("the pace card's two landings, even on a falling pace", () => {
    for (const currentUtr of [3.33, 5.95, 9.94, 9.96, 10.04, 12.49]) {
      for (const pacePerYear of [-2, -0.3, 0, 0.004, 0.4, 3]) {
        const m = buildPlanMomentum({ today: TODAY, goalDate: BASE.goalDate, currentUtr, goalUtr: null, entries: [], gender: "female", cap: 11 });
        const pace = planPace({ ...m, input: { ...m.input, pacePerYear } }, [])!;
        for (const landing of pace.landings) {
          if (landing.value === "Not tracked") continue;
          expect(printed(landing.value), `${currentUtr} ${pacePerYear} ${landing.label}`).toBeGreaterThanOrEqual(currentUtr);
        }
      }
    }
  });

  it("the Recruiting UTR the page prints above the chart", () => {
    for (let c = 100; c <= 1650; c += 3) {
      for (const cap of [null, 11, 16]) {
        const p = projectUtr({ currentUtr: c / 100, graduationYear: 2029, gender: "female", today: TODAY, cap })!;
        expect(p.shown, `${c} ${cap}`).toBeGreaterThanOrEqual(c / 100);
      }
    }
  });
});

describe("the page while it loads", () => {
  const layout = readFileSync("components/seeded/roadmap/seeded-roadmap-layout.tsx", "utf8");

  it("never shows 'No goal set' or an empty chart before the saved goal and the ratings have loaded", () => {
    // Found on the live page, 2026-12-14: a player with a saved goal saw the
    // no-goal headline for a moment on every load.
    expect(layout).toMatch(/const planReady = waitedLongEnough \|\| \(planGoal\.loaded && \(previewEntries != null \|\| !entriesLoading\)\)/);
    expect(layout).toMatch(/<div data-plan-momentum className=\{cn\(!planReady && "invisible"\)\} aria-busy=\{!planReady \|\| undefined\}>/);
  });

  it("a load that never answers does not leave the page blank", () => {
    expect(layout).toMatch(/setTimeout\(\(\) => setWaitedLongEnough\(true\), PLAN_LOAD_WAIT_MS\)/);
    expect(layout).toMatch(/const PLAN_LOAD_WAIT_MS = 4000;/);
  });
});

describe("the goal card, as built", () => {
  const card = readFileSync("components/seeded/roadmap/momentum/goal-card.tsx", "utf8");
  const layout = readFileSync("components/seeded/roadmap/seeded-roadmap-layout.tsx", "utf8");

  it("the words", () => {
    expect(GOAL_CARD_TITLE).toBe("Try a different goal");
    expect(GOAL_PREVIEW_TEAMS_NOTE).toBe("Team count updates when you save.");
    expect(GOAL_NUMBER_LABELS).toEqual({ total: "Total to gain", perYear: "Needed a year", days: "Days left" });
    expect(card).toMatch(/Save goal/);
    expect(card).toMatch(/>\s*Reset\s*</);
  });

  it("the slider and the two buttons only preview: one place saves, and only from Save goal", () => {
    expect(card.match(/onSave\(/g)).toHaveLength(1);
    expect(card).toMatch(/await onSave\(shownGoal\);/);
    expect(card.match(/onClick=\{\(\) => void save\(\)\}/g)).toHaveLength(1);
    // The slider and the step buttons call onPreview, never onSave.
    expect(card).toMatch(/onChange=\{\(e\) => onPreview\(/);
    expect(card).toMatch(/onPreview\(stepGoal\(/);
    expect(card).not.toMatch(/useEffect|setTimeout|setInterval/);
    // Save goal and Reset hand keyboard focus to the slider, not to nowhere.
    expect(card.match(/sliderRef\.current\?\.focus\(\);/g)).toHaveLength(2);
    // Save goal exists only while a different goal is on show.
    expect(card).toMatch(/if \(!previewing \|\| shownGoal == null \|\| saving\) return;/);
    expect(card).toMatch(/\{previewing && shownGoal != null && \(/);
    // The layout's preview is plain state; the save is the page's one path.
    expect(layout).toMatch(/const \[previewGoal, setPreviewGoal\] = useState<number \| null>\(null\);/);
    expect(layout).toMatch(/onPreview=\{setPreviewGoal\}\s*onSave=\{planGoal\.setGoal\}/);
    expect(layout.match(/setPreviewGoal/g)).toHaveLength(2);
  });

  it("Reset goes back to the saved goal, and a saved preview stops being one", () => {
    expect(card.match(/onPreview\(null\)/g)).toHaveLength(2);
    expect(layout).toMatch(
      /const previewing = previewInRange && \(savedGoal == null \|\| Math\.round\(previewGoal \* 100\) !== Math\.round\(savedGoal \* 100\)\);/
    );
    // Only a goal the slider can reach is ever tried, so only one is saved.
    expect(layout).toMatch(
      /const previewInRange = previewGoal != null && range != null && previewGoal >= range\.min && previewGoal <= range\.max;/
    );
    expect(layout).toMatch(/const shownGoal = previewing \? previewGoal : savedGoal;/);
  });

  it("the chart, the track and the pace card draw the goal on show; the top of the page and fit stay on the saved one", () => {
    expect(layout).toMatch(/const savedMomentum = useMemo\(\(\) => momentumFor\(savedGoal\), \[momentumFor, savedGoal\]\);/);
    expect(layout).toMatch(/const momentum = useMemo\(\(\) => \(previewing \? momentumFor\(shownGoal\) : savedMomentum\)/);
    expect(layout).toMatch(/<PlanTop\s+status=\{savedMomentum\.status\}/);
    expect(layout).toMatch(/goalUtr=\{savedGoal\}/);
    expect(layout).toMatch(/<PlanPath momentum=\{momentum\}/);
    expect(layout).toMatch(/planPace\(momentum, utrEntries\)/);
    // No fit input reads the preview.
    expect(layout).not.toMatch(/useFitReport\([^)]*(previewGoal|shownGoal)/);
    expect(layout).not.toMatch(/goalMoreTeamsLine\([^)]*(previewGoal|shownGoal)/);
  });

  it("a parent reads the goal and gets no slider, step button or Save goal", () => {
    expect(card).toMatch(/const editable = canEditGoal && range != null;/);
    // Every control sits behind `editable`.
    const controls = card.split("{editable && (").length - 1;
    expect(controls).toBe(3);
    expect(card.indexOf('type="range"')).toBeGreaterThan(card.indexOf("{editable && ("));
    expect(card.indexOf("Save goal\n")).toBeGreaterThan(card.lastIndexOf("{editable && ("));
  });

  it("every control is a real button or input with a name, and the type follows the page's rules", () => {
    expect(card).toMatch(/<StepButton label="Lower the goal by 0\.05"/);
    expect(card).toMatch(/<StepButton label="Raise the goal by 0\.05"/);
    expect(card).toMatch(/<SeededButton type="button" variant="secondary" aria-label=\{label\}/);
    expect(card).toMatch(/aria-label=\{`Try a goal \$\{when\}`\}/);
    // The slider and the Reset link draw the page's focus ring themselves;
    // the buttons get it from SeededButton.
    expect(card.match(/focus-visible:outline-focus/g)!.length).toBeGreaterThanOrEqual(2);
    expect(card).not.toMatch(/font-mono|text-xs\b|text-\[(?:\d|1[0-2])(?:\.\d+)?px\]|font-(thin|extralight|light)\b/);
    expect(card).not.toMatch(/toFixed\(|formatPacePerYear|yearsBetweenDates|calendarDaysBetween/);
  });

  it("the old three boxes and their heading are gone", () => {
    expect(layout).not.toMatch(/ExpectedPathCheckpoints|expected-path|expectedPath\(/);
    expect(() => readFileSync("components/seeded/roadmap/expected-path.tsx", "utf8")).toThrow();
    for (const f of ["components/seeded/roadmap/seeded-roadmap-layout.tsx", "components/seeded/roadmap/momentum/plan-path.tsx", "components/seeded/roadmap/momentum/momentum-chart.tsx"]) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(/Expected path\. An estimate|What each number means|what each number means/);
    }
  });
});
