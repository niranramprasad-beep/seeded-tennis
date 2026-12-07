// The fit engine — THE ONBOARDING DIAGNOSTIC. Its answers go through the
// same projection rule and the same report as the signed-in app.
//
// Moved verbatim from lib/fit.ts on 2026-11-21 (the fit.ts split; every
// declaration below is byte-identical to the original, which
// lib/fit-split-purity.test.ts checks). Import from "@/lib/fit", never from
// this file: lib/fit.ts is the engine's public entry point, and
// lib/fit/engine-files.ts lists the files the guard tests treat as
// "lib/fit.ts". "This module" and "here" in the comments below mean the fit
// engine as a whole.

import type { PlayerGender, SchoolLite } from "@/lib/types";
import { formatPlayerUtr } from "@/lib/utils";
import { isUsableUtr } from "@/lib/fit/pace";
import { PROJECTION_NOTE, formatProjection, projectUtr, recentChangePhrase } from "@/lib/projection-rule";
import type { RecruitingTimeUtr } from "@/lib/fit/projection";
import { buildFitReport, type FitReport, type FitView } from "@/lib/fit/bands";

/* ==========================================================================
 * THE ONBOARDING DIAGNOSTIC'S PROJECTION
 * ==========================================================================
 * Since 2026-12-06 (Niran) the quiz projects with THE public projection rule
 * (lib/projection-rule.ts), the same function, target date (August 1 of the
 * year before graduation) and per-gender cap as the home page fit card, so a
 * visitor gets one answer. The past ratings the quiz asks for (6 months and
 * a year ago) are context only ("up 0.6 in the last year"), never an input.
 * The fit report judges the projection as printed, to one decimal.
 *
 * The signed-in app keeps its own estimate (recruitingTimeUtr) and the Plan
 * UTR a player sets by hand; neither is touched here.
 */

export type DiagnosticProjectionBasis = "projection-rule" | "summer-started";

export interface DiagnosticProjection {
  /** The projection as printed and judged (projectUtr's `shown`). */
  value: number;
  /** How to print `value`: one decimal for a projection, the player's own
   * figure when it IS today's rating. */
  display: string;
  todayUtr: number;
  basis: DiagnosticProjectionBasis;
  /** True whenever the number is a projection rather than today's rating. */
  isEstimate: boolean;
  /** "up 0.6 in the last year" from the past answers, or null. Context
   * only: it moved nothing. */
  recentChange: string | null;
  /** Months (fractional) from now to the target; 0 once it has passed. */
  monthsToTarget: number;
  /** The target summer's calendar year: grad year − 1. */
  targetYear: number;
  /** The one-line sentence that must sit beside the number. */
  note: string;
  cappedByCeiling: boolean;
  /** The rating the fit report bands at, in the report's own shape. */
  recruiting: RecruitingTimeUtr;
}

/** The note when the summer before senior year has already passed. */
export const SUMMER_STARTED_NOTE = "The summer before senior year has passed, so this is today's UTR.";

/** The diagnostic's projection: THE public rule over its answers, in the
 * shape its card prints. Null without a usable rating today. */
export function diagnosticProjection(input: {
  todayUtr: number | null | undefined;
  sixMonthsAgoUtr?: number | null;
  yearAgoUtr?: number | null;
  graduationYear: number;
  gender: PlayerGender;
  /** projectionCaps for this gender, worked out on the server. */
  cap?: number | null;
  now?: Date;
}): DiagnosticProjection | null {
  const today = input.todayUtr;
  if (!isUsableUtr(today)) return null;
  const now = input.now ?? new Date();
  const p = projectUtr({
    currentUtr: today,
    graduationYear: input.graduationYear,
    gender: input.gender,
    today: now,
    cap: input.cap ?? null,
  });
  if (!p) return null;
  const note = p.isProjected ? PROJECTION_NOTE : p.targetPassed ? SUMMER_STARTED_NOTE : "This is today's UTR.";
  const recruiting: RecruitingTimeUtr = {
    value: p.shown,
    basis: p.isProjected ? "projected" : "current",
    low: p.shown,
    high: p.shown,
    assumption: p.isProjected ? note : null,
    year: p.targetYear,
    isProjected: p.isProjected,
    source: p.isProjected ? "typical-growth" : "current",
    pace: null,
    planningPacePerYear: null,
    upside: null,
    cappedByCeiling: p.capped,
  };
  return {
    value: p.shown,
    display: p.isProjected ? formatProjection(p) : formatPlayerUtr(today),
    todayUtr: today,
    basis: p.targetPassed ? "summer-started" : "projection-rule",
    isEstimate: p.isProjected,
    recentChange: recentChangePhrase({
      currentUtr: today,
      sixMonthsAgoUtr: input.sixMonthsAgoUtr,
      yearAgoUtr: input.yearAgoUtr,
    }),
    monthsToTarget: p.yearsLeft * 12,
    targetYear: p.targetYear,
    note,
    cappedByCeiling: p.capped,
    recruiting,
  };
}

/**
 * The onboarding diagnostic's whole fit report: its projection, and the
 * labels judged at exactly that number, by the one rule the app uses: the
 * rating's gap to the team number on each school's row (Niran,
 * 2026-11-30). The answered past ratings decide nothing.
 */
export function buildDiagnosticFitReport(input: {
  todayUtr: number | null | undefined;
  sixMonthsAgoUtr?: number | null;
  yearAgoUtr?: number | null;
  graduationYear: number;
  gender: PlayerGender;
  schools: Pick<SchoolLite, "slug" | "avgRosterUTR" | "utrRange">[];
  view?: FitView;
  cap?: number | null;
  now?: Date;
}): { projection: DiagnosticProjection; report: FitReport } | null {
  const now = input.now ?? new Date();
  const projection = diagnosticProjection({ ...input, now });
  if (!projection) return null;
  const report = buildFitReport({
    currentUtr: projection.todayUtr,
    graduationYear: input.graduationYear,
    gender: input.gender,
    schools: input.schools,
    view: input.view,
    recruitingUtr: projection.recruiting,
    now,
  });
  return report ? { projection, report } : null;
}
