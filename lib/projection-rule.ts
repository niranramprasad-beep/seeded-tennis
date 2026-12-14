// THE projection rule for the public site (Niran, 2026-12-06): the home
// page fit card, the /onboarding quiz's side panel and its fit report, and
// the Schools page's "enter your UTR" form all project a rating with this
// file and nothing else, so one player gets one answer.
//
// The signed-in app uses it too (Niran, 2026-12-12): lib/fit/projection.ts
// recruitingTimeUtr and expectedPath call projectUtr and nothing else, with
// the caps the server computes here (ProjectionCapsProvider). A player's
// Plan UTR stays a number they set by hand (lib/fit/goal.ts).
//
// The rule:
//   base  = clamp(2.25 − utr / 6, 0.50, 1.5)
//   men   gain a year = base
//   women gain a year = max(0.35, 0.70 × base)
//   step one year at a time to the target date, working the gain out again
//   at the start of each step; the last step is the part of a year left.
//   Target: August 1 of the year BEFORE the graduation year (the summer
//   before senior year). A target already past: the rating as it is today.
//   Cap per gender: the highest whole-number team top for that gender + 1,
//   worked out on the server (projectionCaps), never below today's rating.
//   Fit is judged on the projection as printed, to one decimal.
//
// Past ratings (6 months and a year ago) are context only ("up 0.6 in the
// last year"), never an input.
//
// Pure: `today` and `cap` are arguments. lib/projection-rule.test.ts pins it.

import type { SchoolLite } from "@/lib/types";

/** How every screen names the projection. */
export const PROJECTION_LABEL = "projected for the summer before senior year";
/** The same, at the start of a line or heading. */
export const PROJECTION_LABEL_CAP = "Projected for the summer before senior year";
/** The one-line caveat that sits beside a projected number. */
export const PROJECTION_NOTE = "Projection is an estimate, not a promise.";

const TARGET_MONTH = 7; // August (0-indexed)
const TARGET_DAY = 1;
const MS_PER_YEAR = 365.25 * 24 * 60 * 60 * 1000;

/** The target's calendar year for a class year. */
export function projectionTargetYear(graduationYear: number): number {
  return graduationYear - 1; // TARGET DATE: summer before senior year. Use `graduationYear` for fall of the grad year.
}

/** Years from `today` to the target, with decimals, never below 0. Counted
 * between calendar dates, so the answer is the same in every time zone. */
export function yearsToProjectionTarget(graduationYear: number, today: Date): number {
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const target = Date.UTC(projectionTargetYear(graduationYear), TARGET_MONTH, TARGET_DAY);
  return Math.max(0, (target - start) / MS_PER_YEAR);
}

export type ProjectionGender = "men" | "women";

function genderOf(g: ProjectionGender | "male" | "female"): ProjectionGender {
  return g === "men" || g === "male" ? "men" : "women";
}

/** The yearly gain the rule assumes at a given rating. */
export function projectionYearlyGain(utr: number, gender: ProjectionGender | "male" | "female"): number {
  const base = Math.min(1.5, Math.max(0.5, 2.25 - utr / 6));
  return genderOf(gender) === "men" ? base : Math.max(0.35, 0.7 * base);
}

/**
 * The cap for each gender: the highest whole-number team top of that
 * gender, plus one. `utrRange.high` is already a whole number on the page
 * (migration 058); it is floored again so nothing exact can pass. Computed on
 * the server, which sends only these two whole numbers. Null when a gender
 * has no checked team: no cap.
 */
export function projectionCaps(
  schools: readonly Pick<SchoolLite, "gender" | "utrRange">[]
): ProjectionCaps {
  const top: Record<ProjectionGender, number | null> = { men: null, women: null };
  for (const s of schools) {
    const high = s.utrRange?.high;
    if (typeof high !== "number" || !Number.isFinite(high)) continue;
    const g = s.gender as ProjectionGender;
    if (g !== "men" && g !== "women") continue;
    const whole = Math.floor(high);
    top[g] = top[g] === null ? whole : Math.max(top[g] as number, whole);
  }
  return {
    men: top.men === null ? null : top.men + 1,
    women: top.women === null ? null : top.women + 1,
  };
}

/** The two whole-number caps the server sends. */
export type ProjectionCaps = Record<ProjectionGender, number | null>;

export interface Projection {
  /** The projected rating, unrounded. */
  value: number;
  /** What every screen prints AND the fit rule judges: `value` to one
   * decimal, never below today's rating (today's exact rating when nothing
   * changed). */
  shown: number;
  /** True when `shown` differs from today's rating. */
  isProjected: boolean;
  /** The target date is already past: `shown` is today's rating. */
  targetPassed: boolean;
  /** Held at the cap. */
  capped: boolean;
  /** Years from today to the target. */
  yearsLeft: number;
  /** The calendar year of the target summer. */
  targetYear: number;
}

/** True for a rating on the real UTR scale. */
function usable(utr: number | null | undefined): utr is number {
  return typeof utr === "number" && Number.isFinite(utr) && utr >= 1 && utr <= 16.5;
}

/** Years between two calendar dates, with decimals, never below 0. Counted
 * between calendar dates, as yearsToProjectionTarget is. */
export function yearsBetweenDates(from: Date, to: Date): number {
  const start = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const end = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.max(0, (end - start) / MS_PER_YEAR);
}

/** The rule's growth over `yearsLeft` years from a usable rating: one year at
 * a time, the gain worked out again at the start of each step, held at the
 * cap, never below today's rating. projectUtr and projectUtrToDate both end
 * here, so there is one rule. */
function grow(
  currentUtr: number,
  gender: ProjectionGender | "male" | "female",
  yearsLeft: number,
  cap: number | null
): Pick<Projection, "value" | "shown" | "isProjected" | "capped"> {
  let utr = currentUtr;
  let left = yearsLeft;
  while (left > 0) {
    const step = Math.min(1, left);
    utr += projectionYearlyGain(utr, gender) * step;
    left -= step;
  }
  // The cap never sits below today's rating.
  const ceiling = cap === null ? null : Math.max(cap, currentUtr);
  const capped = ceiling !== null && utr > ceiling;
  const value = Math.max(currentUtr, ceiling === null ? utr : Math.min(utr, ceiling));
  const shown = value === currentUtr ? currentUtr : Math.max(currentUtr, Math.round(value * 10) / 10);
  return { value, shown, isProjected: shown !== currentUtr, capped };
}

/** THE projection. Null without a usable rating. */
export function projectUtr(input: {
  currentUtr: number | null | undefined;
  graduationYear: number;
  gender: ProjectionGender | "male" | "female";
  today: Date;
  /** projectionCaps for this gender, from the server. */
  cap: number | null;
}): Projection | null {
  const { currentUtr, graduationYear, gender, today, cap } = input;
  if (!usable(currentUtr)) return null;
  const yearsLeft = yearsToProjectionTarget(graduationYear, today);
  return {
    ...grow(currentUtr, gender, yearsLeft, cap),
    targetPassed: yearsLeft === 0,
    yearsLeft,
    targetYear: projectionTargetYear(graduationYear),
  };
}

/**
 * The same rule asked "where by this date?" for any date on the way to the
 * target (Niran, 2026-12-14: /plan's checkpoints every 3 months and its
 * chart). On August 1 of the summer before senior year it is projectUtr's
 * own answer (lib/plan-momentum.test.ts). A date already past: today's
 * rating. Null without a usable rating.
 */
export function projectUtrToDate(input: {
  currentUtr: number | null | undefined;
  gender: ProjectionGender | "male" | "female";
  today: Date;
  date: Date;
  /** projectionCaps for this gender, from the server. */
  cap: number | null;
}): Pick<Projection, "value" | "shown" | "isProjected" | "capped" | "yearsLeft"> | null {
  if (!usable(input.currentUtr)) return null;
  const yearsLeft = yearsBetweenDates(input.today, input.date);
  return { ...grow(input.currentUtr, input.gender, yearsLeft, input.cap), yearsLeft };
}

/** A rating as the visitor typed it: exact, one decimal at least ("9.4",
 * "6.0", "9.47"). */
export function formatOwnUtr(utr: number): string {
  const hundredths = Math.round(utr * 100);
  return hundredths % 10 === 0 ? (hundredths / 100).toFixed(1) : (hundredths / 100).toFixed(2);
}

/** The projection as every screen prints it: one decimal, or today's own
 * figure when nothing changed. */
export function formatProjection(p: Pick<Projection, "shown" | "isProjected">): string {
  return p.isProjected ? p.shown.toFixed(1) : formatOwnUtr(p.shown);
}

/**
 * Context from the past ratings the quiz asks for, never an input:
 * "up 0.6 in the last year", "down 0.2 in the last 6 months", "no change in
 * the last year". The year-ago answer wins when both are given. Null when
 * neither is.
 */
export function recentChangePhrase(input: {
  currentUtr: number | null | undefined;
  sixMonthsAgoUtr?: number | null;
  yearAgoUtr?: number | null;
}): string | null {
  if (!usable(input.currentUtr)) return null;
  const [past, span] = usable(input.yearAgoUtr)
    ? [input.yearAgoUtr, "the last year"]
    : usable(input.sixMonthsAgoUtr)
      ? [input.sixMonthsAgoUtr, "the last 6 months"]
      : [null, ""];
  if (past === null) return null;
  const diff = Math.round((input.currentUtr - past) * 100) / 100;
  if (diff === 0) return `no change in ${span}`;
  const size = formatOwnUtr(Math.abs(diff));
  return `${diff > 0 ? "up" : "down"} ${size} in ${span}`;
}
