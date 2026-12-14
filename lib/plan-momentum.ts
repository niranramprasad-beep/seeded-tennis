// /plan's checkpoints every 3 months (Niran, 2026-12-14).
//
// From today to the goal date (August 1 of the summer before senior year)
// there is one checkpoint at each March 31, June 30, September 30 and
// December 31 in between, then the goal date itself. Each carries three
// numbers for its date:
//
//   goal path     a straight line from today's rating to the goal the player
//                 saved (the Plan UTR). Null with no goal.
//   typical pace  THE projection rule (lib/projection-rule.ts) asked "where by
//                 this date?". On the goal date it is the Recruiting UTR every
//                 other screen prints. Seeded's planning rule, not a measured
//                 average.
//   your pace     today's rating plus the player's own logged pace
//                 (lib/fit playerPacePerYear) for the time to that date. Null
//                 with no logged pace. Never below today's rating, never above
//                 the UTR scale.
//
// None of these decides a fit label: labels come from buildFitReport and the
// Recruiting UTR only (CLAUDE.md, "one fit path"). This file is display math
// for the Plan page.
//
// Pure: `today` is an argument. lib/plan-momentum.test.ts pins it.

import { formatPacePerYear, planGoalInputError, playerPacePerYear, utrHistoryFromEntries, LOGGED_PACE_MAX_MONTHS, LOGGED_PACE_MIN_MONTHS } from "@/lib/fit";
import { projectionYearlyGain, projectUtrToDate, yearsBetweenDates, type ProjectionGender } from "@/lib/projection-rule";
import { shiftLocalMonths, startOfLocalDay } from "@/lib/time";

/** How a player is told how often the checkpoints come. */
export const CHECKPOINT_CADENCE = "every 3 months";

/** The name of the last checkpoint: the goal date. */
export const GOAL_CHECKPOINT_NAME = "Senior summer";

/** The top of the UTR scale (profiles_current_utr_check allows 1 to 16.5). */
export const UTR_SCALE_MAX = 16.5;

// [month (0-indexed), day, season]. The season is the one that just ended.
const QUARTER_ENDS: readonly (readonly [number, number, string])[] = [
  [2, 31, "Winter"],
  [5, 30, "Spring"],
  [8, 30, "Summer"],
  [11, 31, "Fall"],
];

export interface PlanCheckpoint {
  /** Local midnight of the checkpoint's day. */
  date: Date;
  /** "Winter '27"; the last one is "Senior summer". */
  name: string;
  /** The goal date: the last checkpoint. */
  isGoal: boolean;
  /** Calendar days from today. Always at least 1. */
  daysFromToday: number;
  /** The goal path's rating on this date, in hundredths. Null with no goal. */
  goalPathUtr: number | null;
  /** `goalPathUtr` minus the previous checkpoint's (today's rating for the
   * first), in hundredths, so the steps add up to the whole gain as printed.
   * Null with no goal. */
  step: number | null;
  /** The projection rule's rating on this date, as every screen prints a
   * projection: one decimal, never below today's rating. */
  typicalUtr: number;
  /** Today's rating plus the player's logged pace to this date, in
   * hundredths. Null with no logged pace. */
  paceUtr: number | null;
}

export interface PlanPathInput {
  today: Date;
  /** August 1 of the summer before senior year (summerBeforeSeniorYear). */
  goalDate: Date;
  /** Today's real rating (hasRealUtr). */
  currentUtr: number;
  /** The Plan UTR the player saved, or one being previewed. Null: no goal. */
  goalUtr: number | null;
  /** The player's logged pace, UTR a year (playerPacePerYear). Null: none. */
  pacePerYear: number | null;
  gender: ProjectionGender | "male" | "female";
  /** projectionCaps for this gender, from the server. */
  cap: number | null;
}

const DAY_MS = 86_400_000;

const dayNumber = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS;

/** Calendar days from `from` to `to` (negative when `to` is earlier). */
export function calendarDaysBetween(from: Date, to: Date): number {
  return Math.round(dayNumber(to) - dayNumber(from));
}

const hundredths = (v: number) => Math.round(v * 100) / 100;

/** A goal worth drawing a path to: a real number. */
function realGoal(goal: number | null | undefined): number | null {
  return goal != null && Number.isFinite(goal) && goal > 0 ? goal : null;
}

/**
 * The goal path's rating on `date`: a straight line, by calendar days, from
 * today's rating to the goal on the goal date. Today's rating before today,
 * the goal after the goal date. Null with no goal or no time left.
 */
export function goalPathUtrAt(input: Pick<PlanPathInput, "today" | "goalDate" | "currentUtr" | "goalUtr">, date: Date): number | null {
  const goal = realGoal(input.goalUtr);
  const total = calendarDaysBetween(input.today, input.goalDate);
  if (goal == null || total <= 0) return null;
  const days = Math.min(total, Math.max(0, calendarDaysBetween(input.today, date)));
  if (days === total) return hundredths(goal);
  return hundredths(input.currentUtr + ((goal - input.currentUtr) * days) / total);
}

/**
 * Where the player's own logged pace puts them on `date`: today's rating plus
 * the pace for the years in between. Never below today's rating (a falling
 * rating is not projected further down) and never above the UTR scale. Null
 * with no logged pace.
 */
export function paceUtrAt(input: Pick<PlanPathInput, "today" | "currentUtr" | "pacePerYear">, date: Date): number | null {
  const pace = input.pacePerYear;
  if (pace == null || !Number.isFinite(pace)) return null;
  const years = yearsBetweenDates(input.today, date);
  const raw = input.currentUtr + pace * years;
  return hundredths(Math.min(Math.max(UTR_SCALE_MAX, input.currentUtr), Math.max(input.currentUtr, raw)));
}

/**
 * The projection rule's rating on `date` (projectUtrToDate), as printed: one
 * decimal, never below today's rating. `exact` is the unrounded value, for
 * drawing a smooth line.
 */
export function typicalUtrAt(
  input: Pick<PlanPathInput, "today" | "currentUtr" | "gender" | "cap">,
  date: Date
): { shown: number; exact: number } {
  const p = projectUtrToDate({ currentUtr: input.currentUtr, gender: input.gender, today: input.today, date, cap: input.cap });
  // currentUtr is a real rating by contract; an unusable one draws flat.
  if (!p) return { shown: input.currentUtr, exact: input.currentUtr };
  // An estimate for a later date is never below today's rating (Niran,
  // 2026-12-14: "the summer estimate can sit below today's rating. It must
  // never be"). The rule already holds that; this holds it here too, so no
  // number or line on /plan can dip under today whatever the rule returns.
  return { shown: Math.max(input.currentUtr, p.shown), exact: Math.max(input.currentUtr, p.value) };
}

/** The March 31 / June 30 / September 30 / December 31 dates strictly after
 * `today` and strictly before `goalDate`, oldest first. */
function quarterEndsBetween(today: Date, goalDate: Date): { date: Date; name: string }[] {
  const out: { date: Date; name: string }[] = [];
  const from = dayNumber(today);
  const to = dayNumber(goalDate);
  for (let year = today.getFullYear(); year <= goalDate.getFullYear(); year++) {
    for (const [month, day, season] of QUARTER_ENDS) {
      const date = new Date(year, month, day);
      const n = dayNumber(date);
      if (n > from && n < to) out.push({ date, name: `${season} '${String(year).slice(2)}` });
    }
  }
  return out;
}

/**
 * THE checkpoints from today to the goal date: one at each quarter end in
 * between, then the goal date as "Senior summer". Empty once the goal date
 * has come: there is nothing left to aim for.
 */
export function planCheckpoints(input: PlanPathInput): PlanCheckpoint[] {
  const today = startOfLocalDay(input.today);
  const goalDate = startOfLocalDay(input.goalDate);
  if (calendarDaysBetween(today, goalDate) <= 0) return [];
  const subject = { ...input, today, goalDate };
  const stops = [...quarterEndsBetween(today, goalDate), { date: goalDate, name: GOAL_CHECKPOINT_NAME }];
  let previous: number | null = realGoal(input.goalUtr) == null ? null : hundredths(input.currentUtr);
  return stops.map(({ date, name }, i) => {
    const goalPathUtr = goalPathUtrAt(subject, date);
    const step = goalPathUtr == null || previous == null ? null : hundredths(goalPathUtr - previous);
    previous = goalPathUtr;
    return {
      date,
      name,
      isGoal: i === stops.length - 1,
      daysFromToday: calendarDaysBetween(today, date),
      goalPathUtr,
      step,
      typicalUtr: typicalUtrAt(subject, date).shown,
      paceUtr: paceUtrAt(subject, date),
    };
  });
}

/* ==========================================================================
 * THE PAGE TOP (Part 2): one status, one headline, one "next" line
 * ========================================================================== */

/**
 * Where the player stands against their own goal:
 *   senior        the goal date has come: coaches decide on today's rating
 *   no-goal       no Plan UTR saved
 *   reached       today's rating is at or above the goal
 *   no-pace       a goal, but no logged pace to judge it with
 *   on-goal-pace  the logged pace lands at or above the goal on the goal date
 *   behind-goal-pace  it lands below
 * Compared as printed, in hundredths.
 */
export type GoalPaceStatus = "senior" | "no-goal" | "reached" | "no-pace" | "on-goal-pace" | "behind-goal-pace";

export function goalPaceStatus(input: PlanPathInput): GoalPaceStatus {
  if (calendarDaysBetween(input.today, input.goalDate) <= 0) return "senior";
  const goal = realGoal(input.goalUtr);
  if (goal == null) return "no-goal";
  if (Math.round(goal * 100) <= Math.round(input.currentUtr * 100)) return "reached";
  const lands = paceUtrAt(input, input.goalDate);
  if (lands == null) return "no-pace";
  return Math.round(lands * 100) >= Math.round(goal * 100) ? "on-goal-pace" : "behind-goal-pace";
}

/** The status chip's words. Null where the page says it another way (a
 * senior past the goal date keeps "Coaches are deciding now"). */
export const GOAL_PACE_CHIP: Record<GoalPaceStatus, string | null> = {
  senior: null,
  "no-goal": "No goal set",
  reached: "Goal reached",
  "no-pace": "Pace not tracked yet",
  "on-goal-pace": "On goal pace",
  "behind-goal-pace": "Behind goal pace",
};

/** "+0.54" / "−0.10" / "0.00": a change in rating, in hundredths. */
export function formatUtrChange(change: number): string {
  const v = Math.round(change * 100) / 100;
  if (v === 0) return "0.00";
  return `${v < 0 ? "−" : "+"}${Math.abs(v).toFixed(2)}`;
}

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Mar 31, 2027", from local components (the same in every time zone). */
export function formatCheckpointDate(date: Date): string {
  return `${MONTHS_SHORT[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

/** "17 days" / "1 day". */
export function formatDays(days: number): string {
  return `${days} ${days === 1 ? "day" : "days"}`;
}

export interface NextCheckpoint {
  checkpoint: PlanCheckpoint;
  /** "Next checkpoint: 6.14 by Dec 31, 2026 · +0.19 · 17 days left · +0.08 a
   * week". The weekly figure is left out with under a week to go, where it
   * would be larger than the gain itself. */
  line: string;
}

/**
 * The one line under the headline: the next checkpoint's goal-path rating,
 * its date, the gain, the days left and the gain a week. Null with no goal,
 * a goal already reached, or no time left.
 */
export function nextCheckpoint(input: PlanPathInput): NextCheckpoint | null {
  const status = goalPaceStatus(input);
  if (status === "senior" || status === "no-goal" || status === "reached") return null;
  const checkpoint = planCheckpoints(input)[0];
  if (!checkpoint || checkpoint.goalPathUtr == null || checkpoint.step == null) return null;
  const parts = [
    `Next checkpoint: ${checkpoint.goalPathUtr.toFixed(2)} by ${formatCheckpointDate(checkpoint.date)}`,
    formatUtrChange(checkpoint.step),
    `${formatDays(checkpoint.daysFromToday)} left`,
  ];
  if (checkpoint.daysFromToday >= 7) {
    // A step too small to show as a weekly figure (it would print "0.00 a
    // week" beside "+0.01") says so.
    const weekly = formatUtrChange(checkpoint.step / (checkpoint.daysFromToday / 7));
    if (weekly !== "0.00") parts.push(`${weekly} a week`);
    else if (formatUtrChange(checkpoint.step) !== "0.00") parts.push("under 0.01 a week");
  }
  return { checkpoint, line: parts.join(" · ") };
}

/* ==========================================================================
 * THE CHART (Part 2): what it draws, as data
 * ========================================================================== */

/**
 * The chart's four lines, named once: the legend, the hover card and the
 * cards under the chart all use these. "Typical pace" is Niran's name for
 * the projection rule's line (2026-12-14); TYPICAL_PACE_NOTE says what it is
 * wherever the name is shown, because it is Seeded's estimate and not a
 * measured average (lib/copy-honesty.test.ts allows the phrase in this file
 * only).
 */
export const MOMENTUM_LINE_NAMES = {
  logged: "Logged ratings",
  goal: "Goal path",
  pace: "Your pace",
  typical: "Typical pace",
} as const;

/** Said once beside the chart. */
export const TYPICAL_PACE_NOTE = "Typical pace is Seeded's estimate for a player at your level. An estimate, not a promise.";

/** What a screen reader hears for the chart: the same numbers it draws. */
export function planChartSummary(m: Pick<PlanMomentum, "input" | "checkpoints" | "logged">): string {
  const { input } = m;
  const hasFuture = m.checkpoints.length > 0;
  const goal = hasFuture ? m.checkpoints[m.checkpoints.length - 1].goalPathUtr : null;
  const pace = hasFuture ? paceUtrAt(input, input.goalDate) : null;
  return [
    `${input.currentUtr.toFixed(2)} today.`,
    goal != null && goal > input.currentUtr ? `Goal ${goal.toFixed(2)} by ${formatCheckpointDate(input.goalDate)}.` : "",
    pace != null ? `Your pace reaches ${pace.toFixed(2)}.` : "",
    hasFuture ? `Typical pace reaches ${formatTypicalUtr(typicalUtrAt(input, input.goalDate).shown, input.currentUtr)}.` : "",
    m.logged.length > 0 ? `${m.logged.length} logged ratings from the last ${LOGGED_TREND_MONTHS} months.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** How far back the logged line goes. */
export const LOGGED_TREND_MONTHS = 12;

/** Shown in place of a trend line with fewer than two logged ratings. */
export const LOGGED_TREND_EMPTY_NOTE = "Log results to see your trend";

export interface LoggedPoint {
  date: Date;
  utr: number;
}

/**
 * The player's real logged ratings as the chart draws them: one point per
 * day (the last one entered that day), oldest first, from the last 12 months
 * and never after today. Nothing is added, smoothed or filled in. Fewer than
 * two logged ratings: no trend (an empty list), and the chart shows today's
 * point alone.
 */
export function loggedTrend(
  entries: readonly { utr: number; recordedAt: string }[] | null | undefined,
  today: Date
): LoggedPoint[] {
  if (!entries?.length) return [];
  const todayN = dayNumber(today);
  // shiftLocalMonths holds a month-end inside its month ("Feb 29" a year back
  // is Feb 28, not Mar 1), as the logged-pace window does.
  const fromN = dayNumber(shiftLocalMonths(today, -LOGGED_TREND_MONTHS));
  const byDay = new Map<number, LoggedPoint>();
  for (const e of entries) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(e.recordedAt ?? "");
    if (!m || !Number.isFinite(e.utr) || e.utr < 1 || e.utr > UTR_SCALE_MAX) continue;
    const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const n = dayNumber(date);
    if (n > todayN || n < fromN) continue;
    // Entries load in recorded order, so a later row of the same day wins.
    byDay.set(n, { date, utr: e.utr });
  }
  const points = [...byDay.entries()].sort((a, b) => a[0] - b[0]).map(([, p]) => p);
  return points.length < 2 ? [] : points;
}

/** How many ratings the player has logged, counted as rows. */
export function loggedRatingCount(entries: readonly { utr: number }[] | null | undefined): number {
  return entries?.length ?? 0;
}

export interface PlanPathValues {
  date: Date;
  /** The checkpoint on this date, when it is one. */
  checkpoint: PlanCheckpoint | null;
  goalPathUtr: number | null;
  paceUtr: number | null;
  typicalUtr: number;
}

/** The three lines' ratings on any date from today to the goal date: what
 * the chart's hover card prints. */
export function planPathValuesAt(input: PlanPathInput, date: Date): PlanPathValues {
  const day = startOfLocalDay(date);
  const checkpoint = planCheckpoints(input).find((c) => calendarDaysBetween(c.date, day) === 0) ?? null;
  return {
    date: day,
    checkpoint,
    goalPathUtr: goalPathUtrAt(input, day),
    paceUtr: paceUtrAt(input, day),
    typicalUtr: typicalUtrAt(input, day).shown,
  };
}

/** A rating the projection rule produced, as every screen prints one: one
 * decimal, or the player's own figure when the rule added nothing. */
export function formatTypicalUtr(shown: number, currentUtr: number): string {
  return shown === currentUtr ? currentUtr.toFixed(2) : shown.toFixed(1);
}

/* ==========================================================================
 * THE MILESTONE TRACK (Part 3): one stop for today and for each checkpoint
 * ========================================================================== */

/** Is there a goal path to walk: a goal above today's rating, with time left. */
export function hasGoalPath(input: PlanPathInput): boolean {
  const status = goalPaceStatus(input);
  return status === "no-pace" || status === "on-goal-pace" || status === "behind-goal-pace";
}

/** The four numbers under the track, named once. */
export const STOP_NUMBER_LABELS = {
  step: "This step",
  days: "Days from today",
  pace: "At your pace",
  typical: "At typical pace",
} as const;

export interface PlanStopNumber {
  label: string;
  /** As printed. "Not tracked" where the player has no logged pace. */
  value: string;
}

export interface PlanStop {
  /** 0 is today; 1 the first checkpoint. The chart and the track share it. */
  index: number;
  /** "Today", "Winter '27", "Senior summer". */
  name: string;
  date: Date;
  /** "You are here" on today's stop, "next" on the first checkpoint's. */
  tag: string | null;
  /** The rating printed on the stop: today's own, then the goal path's. With
   * no goal path it is the typical pace's, and `caption` says so. */
  utr: string;
  /** "+0.54": the goal path's step to this stop. Null on today's stop and
   * with no goal path. */
  step: string | null;
  /** What a screen reader hears for the stop's button. */
  label: string;
  /** The bar under the track, when this stop is selected. */
  detail: {
    /** "Winter '27 · Mar 31, 2027" */
    title: string;
    /** "Reach 7.67 to stay on the path." */
    line: string;
    numbers: PlanStopNumber[];
  };
}

/** Said once above the track: what the numbers on the stops are. */
export function planTrackCaption(input: PlanPathInput): string {
  return hasGoalPath(input)
    ? `Checkpoints ${CHECKPOINT_CADENCE}, on your goal path`
    : `Checkpoints ${CHECKPOINT_CADENCE}, at typical pace`;
}

/**
 * The track under the chart: a stop for today, then one for each checkpoint.
 * Every number is the checkpoint's own (planCheckpoints): nothing is worked
 * out again here, only put into words. Empty once the goal date has come.
 */
export function planStops(m: Pick<PlanMomentum, "input" | "checkpoints" | "status">): PlanStop[] {
  const { input, checkpoints, status } = m;
  if (checkpoints.length === 0) return [];
  const path = hasGoalPath(input);
  const current = input.currentUtr.toFixed(2);
  const noPathLine =
    status === "reached"
      ? "You are already at your goal. Set a higher one to see a path."
      : "Set a goal to see what to reach by this date.";
  const noStep = status === "reached" ? "Goal reached" : "No goal set";

  const todayStop: PlanStop = {
    index: 0,
    name: "Today",
    date: input.today,
    tag: "You are here",
    utr: current,
    step: null,
    label: `Today, ${formatCheckpointDate(input.today)}. ${current}. You are here.`,
    detail: {
      title: `Today · ${formatCheckpointDate(input.today)}`,
      line: `You are here, at ${current}.`,
      numbers: [
        { label: STOP_NUMBER_LABELS.step, value: path ? "0.00" : noStep },
        { label: STOP_NUMBER_LABELS.days, value: "0" },
        { label: STOP_NUMBER_LABELS.pace, value: input.pacePerYear == null ? "Not tracked" : current },
        { label: STOP_NUMBER_LABELS.typical, value: current },
      ],
    },
  };

  const rest = checkpoints.map((c, i): PlanStop => {
    const onPath = path && c.goalPathUtr != null && c.step != null;
    const typical = formatTypicalUtr(c.typicalUtr, input.currentUtr);
    const utr = onPath ? (c.goalPathUtr as number).toFixed(2) : typical;
    const step = onPath ? formatUtrChange(c.step as number) : null;
    const date = formatCheckpointDate(c.date);
    const line = !onPath
      ? noPathLine
      : c.isGoal
        ? `Reach ${utr} and you have hit your goal.`
        : `Reach ${utr} to stay on the path.`;
    return {
      index: i + 1,
      name: c.name,
      date: c.date,
      tag: i === 0 ? "next" : null,
      utr,
      step,
      label: [
        `${c.name}, ${date}.`,
        onPath ? `Goal path ${utr}, ${step}.` : `Typical pace ${utr}.`,
        i === 0 ? "Next checkpoint." : "",
      ]
        .filter(Boolean)
        .join(" "),
      detail: {
        title: `${c.name} · ${date}`,
        line,
        numbers: [
          { label: STOP_NUMBER_LABELS.step, value: step ?? noStep },
          { label: STOP_NUMBER_LABELS.days, value: String(c.daysFromToday) },
          { label: STOP_NUMBER_LABELS.pace, value: c.paceUtr == null ? "Not tracked" : c.paceUtr.toFixed(2) },
          { label: STOP_NUMBER_LABELS.typical, value: typical },
        ],
      },
    };
  });
  return [todayStop, ...rest];
}

/* ==========================================================================
 * THE PACE CARD (Part 4): "Are you moving fast enough?" and the pace goal
 * ========================================================================== */

/** The card's heading. */
export const PACE_CARD_TITLE = "Are you moving fast enough?";

/** "Raise goal to X" is offered only with this many logged ratings... */
export const RAISE_GOAL_MIN_RATINGS = 3;
/** ...inside this many months. One or two ratings are not a pace to bet a
 * goal on. */
export const RAISE_GOAL_WINDOW_MONTHS = 6;

/** Under this many days to the goal date, the amber note states the gap
 * itself, not a yearly rate. */
export const NEAR_GOAL_DAYS = 92;

/** A cap a goal could be saved at, or null. */
function usableCap(cap: number | null | undefined): number | null {
  if (cap == null || !Number.isFinite(cap) || cap < 1) return null;
  return Math.min(UTR_SCALE_MAX, Math.floor(cap * 100 + 1e-6) / 100);
}

/**
 * How many ratings the player logged in the last 6 months, counted by day:
 * three rows entered on one afternoon are one rating. Today counts; a rating
 * dated after today does not.
 */
export function recentLoggedRatingCount(
  entries: readonly { utr: number; recordedAt: string }[] | null | undefined,
  today: Date
): number {
  if (!entries?.length) return 0;
  const todayN = dayNumber(today);
  // Six calendar months back, a month-end held inside its month: on Aug 31
  // the window opens on Feb 28, not "Feb 31" (Mar 3). Built by hand it was 1
  // to 3 days short at month ends, and the button came and went (independent
  // verifier, 2026-12-14).
  const fromN = dayNumber(shiftLocalMonths(today, -RAISE_GOAL_WINDOW_MONTHS));
  const days = new Set<number>();
  for (const e of entries) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(e.recordedAt ?? "");
    if (!m || !Number.isFinite(e.utr) || e.utr < 1 || e.utr > UTR_SCALE_MAX) continue;
    const n = dayNumber(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    if (n <= todayN && n >= fromN) days.add(n);
  }
  return days.size;
}

/**
 * The player's pace against their goal:
 *   no-goal  no Plan UTR saved
 *   reached  today's rating is at or above the goal
 *   no-pace  a goal, but no logged pace
 *   ahead    the pace lands at least 0.01 above the goal
 *   matches  it lands on the goal, as printed
 *   behind   it lands below
 */
export type PaceVerdict = "no-goal" | "reached" | "no-pace" | "ahead" | "matches" | "behind";

export interface PaceBar {
  key: "you" | "goal" | "typical";
  label: string;
  /** UTR gained a year. Null where there is none to show. */
  perYear: number | null;
  /** As printed: "+0.33 a year", or words where there is no number. */
  value: string;
  /** The bar's length, 0 to 1, on the one scale the three bars share. */
  fraction: number;
}

export interface RaiseGoalOffer {
  /** The new Plan UTR, in hundredths: where the pace lands, never above the
   * cap. Always above the saved goal. */
  to: number;
  /** "Raise goal to 9.47" */
  label: string;
  /** The one confirm step's question. */
  confirm: string;
  /** Said under the question. */
  confirmNote: string;
  /** The button that keeps the saved goal. */
  keepLabel: string;
}

export interface PlanPace {
  verdict: PaceVerdict;
  /** One plain sentence. */
  sentence: string;
  /** The amber note when the pace lands below the goal: how much more a
   * year the goal needs. Null otherwise. */
  behindNote: string | null;
  /** You, Goal needs, Typical: UTR gained a year, on one scale. */
  bars: PaceBar[];
  /** Said under the bars. */
  barsNote: string;
  /** Where the pace lands on the goal date, in hundredths. Null with no
   * logged pace. Always worked out from the pace, never copied from the goal. */
  paceLands: number | null;
  /** The two numbers under the bars. */
  landings: { label: string; value: string }[];
  /** "On Aug 1, 2028, the summer before senior year." */
  landingsNote: string;
  /** The offer to raise the goal. Null when there is none to make. A parent
   * is never shown its button (the component's `canEditGoal`). */
  raise: RaiseGoalOffer | null;
  /** Why an ahead player is not offered the button, or that the offer was
   * capped. Null when there is nothing to add. */
  raiseNote: string | null;
}

/** The fixed labels of the pace card. */
export const PACE_BAR_LABELS = { you: "You", goal: "Goal needs", typical: "Typical, at your rating today" } as const;
export const PACE_LANDING_LABELS = { pace: "Your pace lands at", typical: "Typical pace lands at" } as const;

const cents = (v: number) => Math.round(v * 100);

/**
 * THE pace card (Niran, 2026-12-14). Where the player's logged pace lands on
 * the goal date is always worked out (today's rating plus the pace for the
 * time left) and shown as its own number: the old text said "keeping this
 * pace hits" the goal's number, which was wrong whenever the two differed.
 *
 * The offer to raise the goal exists only when ALL of these hold:
 *   - the pace lands at least 0.01 above the saved goal;
 *   - the player logged at least 3 ratings in the last 6 months;
 *   - the new goal, capped at `cap` (projectionCaps for the player's gender),
 *     is still above the saved goal and is a goal the editor would accept.
 * Nothing here ever suggests a LOWER goal, and nothing here is read by a fit
 * label: raising the Plan UTR changes the goal line only.
 *
 * Null once the goal date has come.
 */
export function planPace(
  m: Pick<PlanMomentum, "input">,
  entries: readonly { utr: number; recordedAt: string }[] | null | undefined
): PlanPace | null {
  // The cap as a goal could be saved at: a real number on the scale, cut
  // down (never rounded up) to hundredths. Anything else is no cap.
  const input: PlanPathInput = { ...m.input, cap: usableCap(m.input.cap) };
  const years = yearsBetweenDates(input.today, input.goalDate);
  const daysLeft = calendarDaysBetween(input.today, input.goalDate);
  if (daysLeft <= 0 || years <= 0) return null;
  // No card without a real rating today (0 is "none logged", never a number).
  if (!Number.isFinite(input.currentUtr) || input.currentUtr < 1 || input.currentUtr > UTR_SCALE_MAX) return null;

  const current = input.currentUtr;
  const goal = realGoal(input.goalUtr);
  const pace = input.pacePerYear != null && Number.isFinite(input.pacePerYear) ? input.pacePerYear : null;
  const lands = paceUtrAt(input, input.goalDate);
  const typical = typicalUtrAt(input, input.goalDate);
  const goalAhead = goal != null && cents(goal) > cents(current);
  const needed = goalAhead ? ((goal as number) - current) / years : null;
  // The rule's yearly gain at today's rating. It slows as the rating rises,
  // so it is labelled as today's rate, and the landing below is the rule's
  // own answer for the goal date, not this rate times the years left.
  const typicalRate = typical.exact > current ? projectionYearlyGain(current, input.gender) : 0;

  const verdict: PaceVerdict =
    goal == null
      ? "no-goal"
      : !goalAhead
        ? "reached"
        : lands == null
          ? "no-pace"
          : cents(lands) - cents(goal) >= 1
            ? "ahead"
            : cents(lands) === cents(goal)
              ? "matches"
              : "behind";

  const landsText = lands == null ? null : lands.toFixed(2);
  const goalText = goal == null ? null : goal.toFixed(2);
  // A falling pace: no number on this page goes below today's rating, so the
  // landing is today's own rating, and the sentence says why instead of
  // calling that where the pace "finishes".
  const falling = pace != null && pace < 0;
  const sentence =
    verdict === "ahead"
      ? `You are ahead. At your pace you finish at ${landsText}.`
      : verdict === "matches"
        ? `Your goal matches your pace. At your pace you finish at ${landsText}.`
        : verdict === "behind"
          ? falling
            ? `You are behind your goal. Your logged pace is going down, so it is held at today's ${landsText}, not ${goalText}.`
            : `You are behind your goal. At your pace you finish at ${landsText}, not ${goalText}.`
          : verdict === "no-pace"
            ? `Your pace is not tracked yet. It needs a rating you logged ${LOGGED_PACE_MIN_MONTHS} to ${LOGGED_PACE_MAX_MONTHS} months ago.`
            : verdict === "reached"
              ? `You are already at your goal of ${goalText}. Set a higher one to see if your pace gets you there.`
              : landsText != null
                ? falling
                  ? `Your logged pace is going down, so it is held at today's ${landsText}. Set a goal to see what it needs.`
                  : `At your pace you finish at ${landsText}. Set a goal to see if that is enough.`
                : "Set a goal and log your UTR to see if you are moving fast enough.";

  // How much more the goal needs. A year, as the bars are; with under three
  // months left a yearly rate is a big number for a small gap ("182.13 a
  // year" one day out), so it is the gap itself and the days left. A gap
  // that prints as 0.00 a year (one hundredth short, years away) says so.
  let behindNote: string | null = null;
  if (verdict === "behind" && needed != null && pace != null && lands != null && goal != null) {
    const more = formatPacePerYear(needed - pace, { signed: false });
    behindNote =
      daysLeft < NEAR_GOAL_DAYS
        ? `Your goal needs ${((cents(goal) - cents(lands)) / 100).toFixed(2)} more than your pace gives in the ${formatDays(daysLeft)} left.`
        : more.startsWith("0.00")
          ? "Your goal needs less than 0.01 a year more than your pace."
          : `Your goal needs ${more} more than your pace.`;
  }

  // One scale for the three bars: the largest of the three rates.
  const scale = Math.max(pace ?? 0, needed ?? 0, typicalRate, 0.01);
  const fraction = (v: number | null) => (v == null ? 0 : Math.min(1, Math.max(0, v) / scale));
  const bars: PaceBar[] = [
    { key: "you", label: PACE_BAR_LABELS.you, perYear: pace, value: pace == null ? "Not tracked" : formatPacePerYear(pace), fraction: fraction(pace) },
    {
      key: "goal",
      label: PACE_BAR_LABELS.goal,
      perYear: needed,
      value: needed != null ? formatPacePerYear(needed) : goal == null ? "No goal set" : "Goal reached",
      fraction: fraction(needed),
    },
    { key: "typical", label: PACE_BAR_LABELS.typical, perYear: typicalRate, value: formatPacePerYear(typicalRate), fraction: fraction(typicalRate) },
  ];

  // The pace goal.
  const recent = recentLoggedRatingCount(entries, input.today);
  let raise: RaiseGoalOffer | null = null;
  let raiseNote: string | null = null;
  if (verdict === "ahead" && lands != null && goal != null) {
    const capped = input.cap != null && Number.isFinite(input.cap) && lands > input.cap;
    const to = hundredths(capped ? (input.cap as number) : lands);
    const toText = to.toFixed(2);
    if (cents(to) <= cents(goal)) {
      raiseNote = `Your goal is already at ${goalText}, and goals from your pace stop at ${(input.cap as number).toFixed(2)}.`;
    } else if (recent < RAISE_GOAL_MIN_RATINGS) {
      raiseNote = `To raise your goal from your pace, log ${RAISE_GOAL_MIN_RATINGS} ratings in ${RAISE_GOAL_WINDOW_MONTHS} months. You have ${recent}.`;
    } else if (planGoalInputError(to, current) == null) {
      raise = {
        to,
        label: `Raise goal to ${toText}`,
        confirm: `Raise your goal from ${goalText} to ${toText}?`,
        confirmNote: "Your fit labels stay the same. They are judged on your Recruiting UTR, not on your goal.",
        keepLabel: `Keep ${goalText}`,
      };
      if (capped) raiseNote = `Your pace lands at ${landsText}. Goals from your pace stop at ${toText}.`;
    }
  }

  return {
    verdict,
    sentence,
    behindNote,
    bars,
    barsNote: "UTR gained a year. The typical rate slows as a rating rises, so it is the rate at your rating today.",
    paceLands: lands,
    landings: [
      { label: PACE_LANDING_LABELS.pace, value: landsText ?? "Not tracked" },
      { label: PACE_LANDING_LABELS.typical, value: formatTypicalUtr(typical.shown, current) },
    ],
    landingsNote: `On ${formatCheckpointDate(input.goalDate)}, the summer before senior year.`,
    raise,
    raiseNote,
  };
}

/* ==========================================================================
 * THE GOAL CARD (Part 5): "Try a different goal"
 * ========================================================================== */

export const GOAL_CARD_TITLE = "Try a different goal";

/** One click of the minus or plus button, and the slider's step. */
export const GOAL_STEP = 0.05;

/** Shown in place of the "more teams in range" line while a goal is being
 * previewed: that count is worked out for the SAVED goal only. */
export const GOAL_PREVIEW_TEAMS_NOTE = "Team count updates when you save.";

export const GOAL_NUMBER_LABELS = { total: "Total to gain", perYear: "Needed a year", days: "Days left" } as const;

export interface GoalRange {
  min: number;
  max: number;
  step: number;
}

/**
 * The goals the slider can reach: from the first 0.05 above today's rating
 * (a goal must be above it, planGoalInputError) up to the cap for the
 * player's gender, or the saved goal when that is higher, and never past the
 * 16.5 scale. Null when there is no goal above today's rating to pick.
 */
export function goalRange(currentUtr: number, cap: number | null, savedGoal: number | null): GoalRange | null {
  if (!Number.isFinite(currentUtr) || currentUtr <= 0) return null;
  const stepCents = Math.round(GOAL_STEP * 100);
  const min = (Math.floor(cents(currentUtr) / stepCents) * stepCents + stepCents) / 100;
  if (min > UTR_SCALE_MAX) return null;
  const top = Math.max(cap != null && Number.isFinite(cap) ? cap : UTR_SCALE_MAX, realGoal(savedGoal) ?? 0, min);
  return { min, max: Math.min(UTR_SCALE_MAX, hundredths(top)), step: GOAL_STEP };
}

/** A previewed goal held inside the range, in hundredths. */
export function clampGoal(value: number, range: GoalRange): number {
  if (!Number.isFinite(value)) return range.min;
  return hundredths(Math.min(range.max, Math.max(range.min, value)));
}

/** The goal one step down (-1) or up (+1), on the 0.05 grid, inside the range. */
export function stepGoal(value: number, direction: -1 | 1, range: GoalRange): number {
  const stepCents = Math.round(range.step * 100);
  const v = cents(value);
  const next = direction === 1 ? Math.floor(v / stepCents) * stepCents + stepCents : Math.ceil(v / stepCents) * stepCents - stepCents;
  return clampGoal(next / 100, range);
}

/**
 * The goal card's three small numbers for the goal on show (the saved one,
 * or the one being previewed): how much there is to gain in all, what that
 * is a year, and the days left.
 */
export function goalCardNumbers(input: PlanPathInput): { label: string; value: string }[] {
  const days = Math.max(0, calendarDaysBetween(input.today, input.goalDate));
  const years = yearsBetweenDates(input.today, input.goalDate);
  const goal = realGoal(input.goalUtr);
  const ahead = goal != null && cents(goal) > cents(input.currentUtr);
  return [
    { label: GOAL_NUMBER_LABELS.total, value: goal == null ? "No goal set" : ahead ? formatUtrChange(goal - input.currentUtr) : "0.00" },
    {
      label: GOAL_NUMBER_LABELS.perYear,
      value: goal == null ? "No goal set" : ahead && years > 0 ? formatPacePerYear((goal - input.currentUtr) / years) : "Goal reached",
    },
    { label: GOAL_NUMBER_LABELS.days, value: String(days) },
  ];
}

/**
 * The profile card's last tile (Niran, 2026-12-14). It read "Not tracked ·
 * logged record" beside a chart full of logged ratings, because it counted
 * match results only. Now: the win–loss record when results are logged;
 * otherwise the real number of ratings the player has logged; "Not tracked"
 * only when there is neither.
 */
export function loggedTile(
  record: { wins: number; losses: number } | null,
  ratingCount: number
): { value: string; label: string } {
  if (record && record.wins + record.losses > 0) return { value: `${record.wins}–${record.losses}`, label: "logged record" };
  if (ratingCount > 0) return { value: String(ratingCount), label: ratingCount === 1 ? "logged rating" : "logged ratings" };
  return { value: "Not tracked", label: "logged ratings · log your UTR to start" };
}

/* ==========================================================================
 * EVERYTHING THE PAGE READS, BUILT ONCE
 * ========================================================================== */

export interface PlanMomentum {
  /** What every helper above takes, with the logged pace filled in. */
  input: PlanPathInput;
  status: GoalPaceStatus;
  /** Empty once the goal date has come. */
  checkpoints: PlanCheckpoint[];
  /** The logged ratings the chart draws (empty with fewer than two). */
  logged: LoggedPoint[];
  next: NextCheckpoint | null;
}

/**
 * The Plan page's numbers for one player on one day, from their real data:
 * today's rating, the goal they saved (or one being previewed), and their
 * logged ratings. The logged pace is lib/fit playerPacePerYear, the one pace
 * number every screen prints.
 */
export function buildPlanMomentum(args: {
  today: Date;
  goalDate: Date;
  currentUtr: number;
  goalUtr: number | null;
  entries: readonly { utr: number; recordedAt: string }[] | null | undefined;
  gender: ProjectionGender | "male" | "female";
  cap: number | null;
}): PlanMomentum {
  const pacePerYear = playerPacePerYear({
    currentUtr: args.currentUtr,
    history: utrHistoryFromEntries(args.entries ?? []),
    now: args.today,
  });
  const input: PlanPathInput = {
    today: startOfLocalDay(args.today),
    goalDate: startOfLocalDay(args.goalDate),
    currentUtr: args.currentUtr,
    goalUtr: realGoal(args.goalUtr),
    pacePerYear,
    gender: args.gender,
    cap: args.cap,
  };
  return {
    input,
    status: goalPaceStatus(input),
    checkpoints: planCheckpoints(input),
    logged: loggedTrend(args.entries, args.today),
    next: nextCheckpoint(input),
  };
}
