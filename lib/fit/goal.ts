// The fit engine — THE PLAN GOAL. The goal a player chose (never a default),
// when it is a live goal, and why a typed goal can't be saved. Whether the
// player is on pace for it is lib/pace-check.ts; the quarterly checkpoint
// line and the logged-pace realism note were deleted on 2026-12-12 (the
// roadmap shows the expected path instead).
//
// Moved verbatim from lib/fit.ts on 2026-11-21 (the fit.ts split; every
// declaration below is byte-identical to the original, which
// lib/fit-split-purity.test.ts checks). Import from "@/lib/fit", never from
// this file: lib/fit.ts is the engine's public entry point, and
// lib/fit/engine-files.ts lists the files the guard tests treat as
// "lib/fit.ts". "This module" and "here" in the comments below mean the fit
// engine as a whole.

import { formatPlayerUtr } from "@/lib/utils";
import type { RecruitingTimeUtr } from "@/lib/fit/projection";

/* ==========================================================================
 * THE PLAN GOAL
 * ==========================================================================
 * /plan's goal used to be the floor of the HARDEST target school (Duke,
 * 12.0, for a 5.95 player). So the goal, every checkpoint on /plan and the
 * "Next checkpoint" chip on /today jumped whenever a target was added
 * (8.90 → 9.0 → 9.50 in one session), and the default plan asked for
 * 3.9 UTR a year — a pace almost nobody manages, presented as "your plan".
 *
 * C11 (2026-11-18) then made the goal default to the fit report's estimate.
 * That was reversed on 2026-11-19 (PR D, D1): an estimate is where Seeded
 * thinks a player is headed, not something the player decided to aim for,
 * and with a fast logged pace it put a goal on screen that the pace warning
 * beside it called unrealistic. Now a goal exists ONLY when the player set
 * one. No goal → null, and /plan shows "Set a goal". Adding a target never
 * moves a goal, and this function computes no projection of its own.
 */
export interface PlanGoal {
  /** The goal the player chose. */
  value: number;
  /** The fit report's planning estimate (`report.utr.value`), offered as a
   * realistic goal the player can pick. Null without a projection. */
  estimate: number | null;
}

export function resolvePlanGoal(input: {
  /** The goal the player saved, if any (lib/db/settings.ts). */
  chosenGoalUtr: number | null | undefined;
  /** `report.utr` — the fit report's rating for the summer before senior
   * year. Offered, never defaulted to. */
  estimate: RecruitingTimeUtr | null | undefined;
}): PlanGoal | null {
  const chosen = input.chosenGoalUtr;
  if (chosen == null || !Number.isFinite(chosen) || chosen <= 0) return null;
  const est = input.estimate?.isProjected ? input.estimate.value : null;
  return { value: chosen, estimate: est };
}

/**
 * THE rule for when the Plan UTR is a live goal: the value the player saved,
 * while it is still ahead of them and its date is still ahead. While it
 * applies it judges a SECOND label per school ("If you reach your goal of
 * 10.5: Good match", lib/fit/bands.ts goalLabelLine); the main label is
 * always the expected number (Niran, 2026-12-12). Null when:
 *  - there is no real rating (null or the 0 sentinel): a typed plan is not
 *    a UTR, and every tier derived from one needs a real rating first
 *    (CLAUDE.md, hasRealUtr; verifier HIGH 3);
 *  - today's rating has reached it: the plan is spent, and judging a player
 *    on a number below the one they hold would understate them; /plan says
 *    "Set a higher one";
 *  - the summer before senior year (`goalDate`, August 1) has come: a plan
 *    "by August 2026" says nothing in November 2026, and a senior is judged
 *    on their rating today (verifier HIGH 1).
 * Every screen gets this through useFitReport, so Schools, Plan, Today and a
 * school page cannot disagree about it.
 */
export function activePlanUtr(input: {
  planUtr: number | null | undefined;
  currentUtr: number | null | undefined;
  /** August 1 of the summer before senior year (summerBeforeSeniorYear). */
  goalDate: Date;
  now?: Date;
}): number | null {
  const { planUtr, currentUtr } = input;
  if (planUtr == null || !Number.isFinite(planUtr) || planUtr <= 0) return null;
  if (currentUtr == null || !(currentUtr > 0)) return null;
  if (Math.round(planUtr * 100) <= Math.round(currentUtr * 100)) return null;
  if ((input.now ?? new Date()).getTime() >= input.goalDate.getTime()) return null;
  return planUtr;
}

/**
 * Why a goal the player typed can't be saved, or null when it can. A goal is
 * a rating not reached yet: one at or below today's rating would put every
 * checkpoint behind the player (docs/DECISIONS.md, 2026-11-18). With no real
 * rating (null / the 0 sentinel) any 1–16.5 goal is accepted.
 */
export function planGoalInputError(value: number, currentUtr: number | null | undefined): string | null {
  if (!Number.isFinite(value) || value < 1 || value > 16.5) return "Enter a UTR between 1.00 and 16.50.";
  if (currentUtr != null && currentUtr > 0 && Math.round(value * 100) <= Math.round(currentUtr * 100)) {
    return `Your plan UTR needs to be above your current UTR, ${formatPlayerUtr(currentUtr)}.`;
  }
  return null;
}
