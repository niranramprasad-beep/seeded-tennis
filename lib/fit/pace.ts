// The fit engine — PACE. The player's own logged pace (loggedPaceFor /
// playerPacePerYear) and the rating check it rests on (isUsableUtr).
//
// CONTEXT ONLY (Niran, 2026-12-12). The logged pace is a number /plan
// prints ("your pace"); it projects nothing. Every projection in the app is
// THE public rule (lib/projection-rule.ts projectUtr), which reads today's
// rating alone. The planning cap (1.5 a year) and the sentences that went
// with a logged-pace projection were deleted with the app's old estimate.
//
// Import from "@/lib/fit", never from this file.

import {
  localMonthsBetween,
  parseLocalDate,
  shiftLocalMonths,
  startOfLocalDay,
} from "@/lib/time";
import type { UtrDataPoint } from "@/lib/utr-projection";
import { formatPacePerYear } from "@/lib/utils";

export { formatPacePerYear };

/* --------------------------------------------------------- logged pace */

/**
 * WHICH LOGGED RATING SETS A PLAYER'S PACE.
 *
 * A pace needs two ratings far enough apart to mean something and recent
 * enough to still describe the player. The onboarding diagnostic asks for
 * "about 6 months ago" and "about a year ago" and saves them as utr_entries
 * at exactly those local dates, so the window is built around those two:
 *
 *   5 months ≤ age ≤ 13 months     the rating can set the pace
 *   9 months ≤ age ≤ 13 months     "about a year ago": the one closest to 12
 *   5 months ≤ age <  9 months     "about 6 months ago", used only when there
 *                                   is no year-ago rating: closest to 6
 *
 * Ages are LOCAL CALENDAR months, by day, both edges inclusive: on Nov 18
 * 2026 a rating dated Oct 18 2025 (13 months) or Jun 18 2026 (5 months)
 * counts; Oct 17 2025 and Jun 19 2026 do not. The month of slack either side
 * of 6 and 12 lets an answer saved at sign-up keep setting the pace for a
 * month afterwards; outside the window the player falls back to the
 * "Not tracked" until they log again.
 *
 * Ties (two ratings equally close) go to the more recent one, and two on the
 * same day to the later row — utr_entries loads in recorded order, so that
 * is the one entered last.
 */
export const LOGGED_PACE_MIN_MONTHS = 5;

export const LOGGED_PACE_MAX_MONTHS = 13;

/** At or above this age (up to LOGGED_PACE_MAX_MONTHS) a rating is "about a
 * year ago"; below it, "about 6 months ago". The midpoint of 6 and 12. */
export const LOGGED_PACE_YEAR_AGO_FROM_MONTHS = 9;

const YEAR_AGO_TARGET_MONTHS = 12;

const SIX_MONTHS_TARGET_MONTHS = 6;

export interface LoggedPace {
  /** UTR per month: (today's rating − `from.utr`) / `months`. Negative when
   * the rating went down. */
  perMonth: number;
  /** `perMonth` × 12 — THE pace number every screen prints, through
   * formatPacePerYear ("+1.45 a year"). */
  perYear: number;
  /** The logged rating the pace is measured from. */
  from: UtrDataPoint;
  /** Local calendar months from `from.date` to today (localMonthsBetween). */
  months: number;
}

/**
 * The player's own pace from their logged history, or null when no REAL
 * rating falls in the window above. Synthetic points (marked `synthetic`)
 * and ratings Postgres would refuse are never used.
 */
export function loggedPaceFor(input: {
  currentUtr: number;
  history?: readonly UtrDataPoint[] | null;
  now: Date;
}): LoggedPace | null {
  const { currentUtr, history, now } = input;
  if (!history?.length || !isUsableUtr(currentUtr)) return null;
  const dayOf = (monthsAgo: number) => startOfLocalDay(shiftLocalMonths(now, -monthsAgo)).getTime();
  const oldest = dayOf(LOGGED_PACE_MAX_MONTHS);
  const newest = dayOf(LOGGED_PACE_MIN_MONTHS);
  const yearAgoFrom = dayOf(LOGGED_PACE_YEAR_AGO_FROM_MONTHS);

  let year: { point: UtrDataPoint; months: number } | null = null;
  let six: { point: UtrDataPoint; months: number } | null = null;
  const closer = (months: number, best: { months: number } | null, target: number) =>
    // `<=`: history is oldest first, so a later point wins a tie.
    !best || Math.abs(months - target) <= Math.abs(best.months - target);

  for (const point of history) {
    if (point.synthetic || !isUsableUtr(point.utr) || !Number.isFinite(point.date?.getTime())) continue;
    const day = startOfLocalDay(point.date).getTime();
    if (day < oldest || day > newest) continue;
    const months = localMonthsBetween(point.date, now);
    if (day <= yearAgoFrom) {
      if (closer(months, year, YEAR_AGO_TARGET_MONTHS)) year = { point, months };
    } else if (closer(months, six, SIX_MONTHS_TARGET_MONTHS)) {
      six = { point, months };
    }
  }
  const chosen = year ?? six;
  if (!chosen) return null;
  const perMonth = (currentUtr - chosen.point.utr) / chosen.months;
  return {
    perMonth,
    perYear: perMonth * 12,
    from: chosen.point,
    months: chosen.months,
  };
}

/**
 * THE player's pace, UTR a year — the one pace number /plan, /schools,
 * /today, the school page and onboarding print (always through
 * formatPacePerYear). It is loggedPaceFor's window, annualised: the same
 * window. Context only: it projects nothing. Null when no logged
 * rating is 5–13 months old — a screen then says "Not tracked" rather than
 * deriving a pace some other way (the old "+1.45 last 6 months" tile did).
 */
export function playerPacePerYear(input: {
  currentUtr: number | null | undefined;
  history?: readonly UtrDataPoint[] | null;
  now?: Date;
}): number | null {
  if (!isUsableUtr(input.currentUtr)) return null;
  return loggedPaceFor({ currentUtr: input.currentUtr, history: input.history, now: input.now ?? new Date() })?.perYear ?? null;
}

/**
 * utr_entries rows as the history the logged pace reads. `recordedAt` is a
 * Postgres `date` ("YYYY-MM-DD") and is parsed as a LOCAL day:
 * `new Date("2026-05-18")` is UTC midnight — May 17 in every US time zone —
 * and would move a rating across the logged-pace window's edge.
 */
export function utrHistoryFromEntries(
  entries: readonly { utr: number; recordedAt: string }[]
): UtrDataPoint[] {
  return entries.map((e) => ({ date: parseLocalDate(e.recordedAt), utr: e.utr }));
}

/** A rating Postgres would accept (`between 1 and 16.5`, migration 006). */
export function isUsableUtr(v: number | null | undefined): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= 1 && v <= 16.5;
}
