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

import { projectUtrToDate, yearsBetweenDates, type ProjectionGender } from "@/lib/projection-rule";
import { startOfLocalDay } from "@/lib/time";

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
  return p ? { shown: p.shown, exact: p.value } : { shown: input.currentUtr, exact: input.currentUtr };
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
