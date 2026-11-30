// Pure math behind the "what if my UTR is ___ by June {senior summer
// year}?" slider on /schools and /plan. No React — just turning a chosen
// pace into a hypothetical UTR number.
//
// The slider always drives the fit by substituting its hypothetical value
// for the rating fit is judged on — never a forked copy of that math (see
// lib/school-fit.ts). Since D2 (Niran, 2026-11-30) a label depends only on
// that rating and the team's floor and middle, so a what-if needs no
// projection input at all. Until then the below-the-floor Stretch / Long
// shot split was decided from a projected history, and this file built a
// synthetic one for each hypothetical (whatIfProjectionFor, deleted with
// the split). The synthetic line itself (syntheticUtrHistoryFor) is still
// here for realisticPaceProjectionFor below.
import type { PlayerGender } from "@/lib/types";
import { computeUtrProjection, type UtrDataPoint } from "@/lib/utr-projection";
import { REALISTIC_UTR_CEILING } from "@/lib/config/recruiting";
import {
  REALISTIC_UTR_IMPROVEMENT_PER_YEAR,
  summerBeforeSeniorYear,
  type SchoolFitProjectionInput,
} from "@/lib/school-fit";

export type WhatIfPaceMode = "mine" | "plus1.5" | "custom";

/** The "+1.5 per year" hypothetical pace — a clearly-labeled guess, never
 * persisted as a preference and never confused with a player's real
 * regression-derived pace. */
export const WHAT_IF_HYPOTHETICAL_PACE_PER_YEAR = 1.5;

/** Mirrors utr-projection.ts's own PROJECTION_FLOOR — the real UTR scale's
 * practical bottom. Not re-exported from there (it's a private constant),
 * duplicated here as a single plain number rather than reaching into that
 * module's internals. */
const REALISTIC_UTR_FLOOR = 1.0;

const MS_PER_YEAR = 365.25 * 24 * 60 * 60 * 1000;

/** Clamps a hypothetical UTR to the same realistic floor/ceiling
 * computeUtrProjection's own soft cap targets — a what-if number should
 * never land somewhere that doesn't exist on the real UTR scale. */
export function clampToRealisticUtr(value: number, gender: PlayerGender): number {
  const ceiling = REALISTIC_UTR_CEILING[gender];
  return Math.min(ceiling, Math.max(REALISTIC_UTR_FLOOR, value));
}

export interface MyPaceInput {
  utrHistory: UtrDataPoint[];
  graduationYear: number;
  gender: PlayerGender;
  now?: Date;
}

/**
 * The player's real regression-derived UTR at the senior-summer milestone
 * — null when there isn't enough real history (<3 points) to fit a trend,
 * the same honesty rule computeUtrProjection already enforces everywhere
 * else in the app. Never fabricates a number when there's no real signal.
 */
export function computeMyPaceUTR(input: MyPaceInput): number | null {
  const computed = computeUtrProjection(input.utrHistory, {
    ceiling: REALISTIC_UTR_CEILING[input.gender],
  });
  if (!computed) return null;
  const milestone = summerBeforeSeniorYear(input.graduationYear);
  return Math.round(computed.predict(milestone) * 100) / 100;
}

export interface PlusPaceInput {
  currentUTR: number;
  graduationYear: number;
  gender: PlayerGender;
  /** Defaults to WHAT_IF_HYPOTHETICAL_PACE_PER_YEAR; only ever overridden in tests. */
  ratePerYear?: number;
  now?: Date;
}

/**
 * A clearly-labeled hypothetical, not derived from any real history:
 * today's real UTR plus a flat assumed per-year rate, applied over the
 * real years remaining until the senior-summer milestone (never negative —
 * a milestone that's already passed contributes zero additional years).
 */
export function computePlusPaceUTR(input: PlusPaceInput): number {
  const now = input.now ?? new Date();
  const milestone = summerBeforeSeniorYear(input.graduationYear);
  const yearsRemaining = Math.max(0, (milestone.getTime() - now.getTime()) / MS_PER_YEAR);
  const rate = input.ratePerYear ?? WHAT_IF_HYPOTHETICAL_PACE_PER_YEAR;
  return clampToRealisticUtr(input.currentUTR + rate * yearsRemaining, input.gender);
}

export interface SyntheticHistoryInput {
  /** Where the player is today — the line's anchor. */
  currentUTR: number;
  /** Where the hypothetical says they'll be at the senior-summer milestone. */
  targetUTR: number;
  graduationYear: number;
  now?: Date;
}

/**
 * Three points on the straight line from today's UTR to the hypothetical
 * UTR at the senior-summer milestone, placed in the past so that
 * computeUtrProjection's weighted regression recovers exactly that line and
 * predicts `targetUTR` at the milestone.
 *
 * Three because that's computeUtrProjection's minimum; collinear because
 * the hypothetical is a straight-line assumption by construction, and an
 * exact fit keeps the uncertainty band at its floor rather than inventing
 * spread. These points are never shown to the player, never stored, and
 * never mixed with their real entries — they exist only to express an
 * assumption in the shape a logged history has. Each is marked
 * `synthetic: true`, so recruitingTimeUtr() never reads one as a logged pace.
 */
export function syntheticUtrHistoryFor(input: SyntheticHistoryInput): UtrDataPoint[] {
  const now = input.now ?? new Date();
  const milestone = summerBeforeSeniorYear(input.graduationYear);
  const yearsRemaining = Math.max(0, (milestone.getTime() - now.getTime()) / MS_PER_YEAR);

  // Milestone already gone (the player is a senior or past it): there is no
  // future window left to improve in. A flat line at the hypothetical value is the honest
  // representation — it says "if you were at X", not "if you climb to X".
  if (yearsRemaining <= 0) {
    return [1, 0.5, 0].map((yearsAgo) => ({
      date: new Date(now.getTime() - yearsAgo * MS_PER_YEAR),
      utr: input.targetUTR,
      synthetic: true as const,
    }));
  }

  const slopePerYear = (input.targetUTR - input.currentUTR) / yearsRemaining;
  return [1, 0.5, 0].map((yearsAgo) => ({
    date: new Date(now.getTime() - yearsAgo * MS_PER_YEAR),
    utr: input.currentUTR - slopePerYear * yearsAgo,
    synthetic: true as const,
  }));
}

/** The player's explicit choice in the what-if panel: a pace they picked and
 * the UTR it produced. `null` until they touch anything. */
export interface WhatIfOverride {
  mode: WhatIfPaceMode;
  utr: number;
}

export interface WhatIfDisplayState {
  hypotheticalUTR: number;
  /** The mode driving the math. */
  paceMode: WhatIfPaceMode;
  /** What the UI highlights — null until the player picks a pace, so no
   * button is lit next to a number it didn't produce. */
  activePaceMode: WhatIfPaceMode | null;
  isAtRealCurrent: boolean;
}

/**
 * What the what-if panel should show, derived from the player's choice plus
 * the current props — never stored.
 *
 * P1-FIT-2: the hook used to seed `useState(currentUTR)` and
 * `useState(defaultMode)` on first render, which happens before the player
 * and their UTR history have loaded. It captured the placeholder
 * `currentUTR: 7` (lib/auth.ts, lib/data/user.ts) and kept it, so a 5.81
 * player saw "You 7.0" on every row of /schools.
 *
 * Deriving — rather than re-seeding from an effect, which loses the same
 * race one tick later — makes that class of bug impossible: with no
 * override, the panel holds nothing of its own that could go stale.
 */
export function resolveWhatIfDisplay(
  override: WhatIfOverride | null,
  props: { currentUTR: number; defaultMode: WhatIfPaceMode }
): WhatIfDisplayState {
  if (!override) {
    return {
      hypotheticalUTR: props.currentUTR,
      paceMode: props.defaultMode,
      activePaceMode: null,
      isAtRealCurrent: true,
    };
  }
  return {
    hypotheticalUTR: override.utr,
    paceMode: override.mode,
    activePaceMode: override.mode,
    isAtRealCurrent: false,
  };
}

/* ------------------------------------------------------------ P1-FIT-4 */
// The pre-auth journey (the homepage calculator) has no logged UTR history:
// the visitor has typed one number. This builds the straight line from that
// number at the top of the realistic range (REALISTIC_UTR_IMPROVEMENT_PER_YEAR
// .max) to the summer before senior year, in the shape a logged history has.
//
// It used to be how the homepage told Stretch from Long shot, when a
// projection decided that split. Since D2 (Niran, 2026-11-30) nothing
// projected decides a label, and every point here is marked `synthetic`,
// which recruitingTimeUtr() never reads as a pace — so passing it to
// buildFitReport changes no number on the page. The line itself is
// synthetic in exactly the sense syntheticUtrHistoryFor documents — a
// restatement of an assumption, never stored, never shown, never mixed
// with real entries.
export interface RealisticPaceProjectionInput {
  /** The one number the visitor typed. */
  currentUTR: number;
  graduationYear: number;
  gender: PlayerGender;
  /** Injectable for tests; defaults to `new Date()`. */
  now?: Date;
}

export function realisticPaceProjectionFor(
  input: RealisticPaceProjectionInput
): SchoolFitProjectionInput {
  const now = input.now ?? new Date();
  const targetUTR = computePlusPaceUTR({
    currentUTR: input.currentUTR,
    graduationYear: input.graduationYear,
    gender: input.gender,
    ratePerYear: REALISTIC_UTR_IMPROVEMENT_PER_YEAR.max,
    now,
  });
  return {
    utrHistory: syntheticUtrHistoryFor({
      currentUTR: input.currentUTR,
      targetUTR,
      graduationYear: input.graduationYear,
      now,
    }),
    graduationYear: input.graduationYear,
    gender: input.gender,
    now,
  };
}
