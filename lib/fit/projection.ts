// The fit engine — PROJECTION. Where a signed-in player's rating is expected
// to be by the summer before senior year, and the checkpoints on the way.
//
// ONE RULE (Niran, 2026-12-12). The signed-in app projects with THE public
// rule, lib/projection-rule.ts projectUtr — the same function, target date
// (August 1 of the year before graduation), per-gender yearly gain and
// server-computed per-gender cap as the home page fit card, the /onboarding
// quiz and the Schools form. So the number a visitor reads before sign-up is
// the number the app shows after it. This file only puts the rule's answer
// into the shape the app's screens read; it computes no growth of its own.
//
// Until 2026-12-12 the app had its own estimate here (typical growth of
// 1.0 a year to June 1, or the player's logged pace capped at 1.5, and its
// own ceiling). It could disagree with the public site for the same player
// and, above that ceiling, came out lower than today's rating. It is gone.
// Logged past ratings are context only now ("your pace" on /plan), never an
// input, exactly as on the public site.
//
// Import from "@/lib/fit", never from this file: lib/fit.ts is the engine's
// public entry point.

import type { PlayerGender } from "@/lib/types";
import { PROJECTION_NOTE, formatProjection, projectUtr } from "@/lib/projection-rule";
import { summerBeforeSeniorYear } from "@/lib/school-fit";
import { startOfLocalDay } from "@/lib/time";
import { formatPlayerUtr } from "@/lib/utils";

/** The projection target: August 1 of the summer before senior year — the
 * public rule's target (lib/projection-rule.ts). */
export function projectionTargetDate(graduationYear: number): Date {
  return summerBeforeSeniorYear(graduationYear);
}

/** "summer 2030" — how every screen names the projection target. */
export function projectionTargetLabel(year: number): string {
  return `summer ${year}`;
}

export type FitBasisKind = "projected" | "current";

/** Which rule produced a RecruitingTimeUtr. */
export type RecruitingUtrSource =
  /** Today's rating: the target date has passed. */
  | "current"
  /** THE public projection rule (projectUtr). */
  | "expected";

export interface RecruitingTimeUtr {
  /** The rating that judges fit: projectUtr's `shown` — one decimal for a
   * projection, today's exact rating when nothing changed. Never below
   * today's rating. */
  value: number;
  /** Whether `value` is a projection or the rating the player holds now. */
  basis: FitBasisKind;
  /** The sentence that must appear wherever `value` does. Null when the
   * number is simply the player's real rating and needs no caveat. */
  assumption: string | null;
  /** Calendar year of the target summer (graduation year − 1). */
  year: number;
  /** True when `value` differs from today's rating. */
  isProjected: boolean;
  /** The target date (August 1 of the summer before senior year) has
   * passed: coaches are deciding now, on today's rating. */
  targetPassed: boolean;
  source: RecruitingUtrSource;
  /** Held at the per-gender cap. */
  cappedByCeiling: boolean;
}

/** What every "where is this player headed" helper takes. `cap` is the
 * server-computed cap for the player's gender (projectionCaps), or null when
 * that gender has no checked team. */
export interface ProjectionSubject {
  currentUtr: number | null | undefined;
  graduationYear: number;
  gender: PlayerGender;
  cap: number | null;
  now?: Date;
}

/**
 * THE rating that judges fit on every signed-in screen: projectUtr, the
 * public rule, put in the app's shape. Null without a usable rating — not a
 * default, not a zero: callers render an honest prompt.
 */
export function recruitingTimeUtr(input: ProjectionSubject): RecruitingTimeUtr | null {
  const p = projectUtr({
    currentUtr: input.currentUtr,
    graduationYear: input.graduationYear,
    gender: input.gender,
    today: input.now ?? new Date(),
    cap: input.cap,
  });
  if (!p) return null;
  return {
    value: p.shown,
    basis: p.isProjected ? "projected" : "current",
    assumption: p.isProjected ? PROJECTION_NOTE : null,
    year: p.targetYear,
    isProjected: p.isProjected,
    targetPassed: p.targetPassed,
    source: p.isProjected ? "expected" : "current",
    cappedByCeiling: p.capped,
  };
}

/* ==========================================================================
 * THE EXPECTED PATH (/plan's roadmap)
 * ==========================================================================
 * Checkpoints from today to the summer before senior year: today's rating,
 * then August 1 of each year up to and including the target. Each August 1
 * is projectUtr with that date as its target — the rule asked "where by this
 * summer?" with a class year one later — so the last checkpoint IS
 * recruitingTimeUtr's value, by construction, and every checkpoint is the
 * rule's own answer, never an interpolation. The rule only adds growth, so
 * the path never falls and never sits below today's rating.
 */
export interface ExpectedCheckpoint {
  date: Date;
  /** The rating at `date`: today's exact rating first, then projectUtr's
   * `shown` (one decimal). */
  value: number;
  /** As printed: "6.00" for today, "6.9" for a projection. */
  display: string;
  isToday: boolean;
  /** The summer before senior year — the number fit is judged on. When the
   * target has passed, today's checkpoint is the final one. */
  isFinal: boolean;
}

export function expectedPath(input: ProjectionSubject): ExpectedCheckpoint[] {
  const now = input.now ?? new Date();
  const final = recruitingTimeUtr({ ...input, now });
  if (!final) return [];
  const current = input.currentUtr as number;
  const today: ExpectedCheckpoint = {
    date: startOfLocalDay(now),
    value: current,
    // Two decimals, as /plan's profile card prints the same rating beside
    // it (formatUtrOrNotTracked; Niran, 2026-12-13). It read "6.0" here and
    // "6.00" on the card.
    display: formatPlayerUtr(current),
    isToday: true,
    isFinal: final.targetPassed,
  };
  if (final.targetPassed) return [today];
  const out: ExpectedCheckpoint[] = [today];
  const firstYear = now.getTime() < new Date(now.getFullYear(), 7, 1).getTime() ? now.getFullYear() : now.getFullYear() + 1;
  for (let year = firstYear; year <= final.year; year++) {
    // projectUtr's target for class year `year + 1` is August 1 of `year`.
    const p = projectUtr({ currentUtr: current, graduationYear: year + 1, gender: input.gender, today: now, cap: input.cap });
    if (!p || p.targetPassed) continue;
    out.push({
      date: summerBeforeSeniorYear(year + 1),
      value: p.shown,
      display: formatProjection(p),
      isToday: false,
      isFinal: year === final.year,
    });
  }
  return out;
}

/** One point of the expected path, as a chart draws it. */
export interface UtrEstimatePoint {
  date: Date;
  value: number;
}

/**
 * The expected path as a chart line: today's rating, then each August 1 to
 * the summer before senior year (expectedPath). Empty when nothing is
 * projected (the target has passed, or the rule adds nothing), so there is
 * nothing to draw beyond today.
 */
export function projectionPath(input: ProjectionSubject): UtrEstimatePoint[] {
  const path = expectedPath(input);
  if (path.length < 2 || !path.some((p) => !p.isToday && p.value !== path[0].value)) return [];
  return path.map((p) => ({ date: p.date, value: p.value }));
}
