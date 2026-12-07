import type { SchoolLite } from "@/lib/types";
import { buildFitReport, isUsableUtr, type BandCounts } from "@/lib/fit";
import { fitGap, type SchoolFitBand } from "@/lib/school-fit";
import { hasRealUtr, pluralNoun } from "@/lib/utils";

// The public landing page's fit checker (components/seeded/home/
// seeded-home-view.tsx). Its projection is THE public projection rule
// (lib/projection-rule.ts, Niran, 2026-12-06): the same function, cap and
// target date as the /onboarding quiz, so one player gets one answer. The
// signed-in app's estimate and Plan UTR are untouched.
//
// The answer comes from the ONE fit rule (classifySchoolFit, through
// buildFitReport's today view) run on the projection as printed: same
// thresholds, same team numbers, same "est." marks.

import {
  PROJECTION_LABEL,
  PROJECTION_NOTE,
  formatOwnUtr,
  projectUtr,
  projectionCaps,
  projectionYearlyGain,
  type Projection,
  type ProjectionGender,
} from "@/lib/projection-rule";

/** The sentence under the card. */
export const LANDING_PROJECTION_NOTE = PROJECTION_NOTE;

/** A program gender, as the catalogue spells it. */
export type LandingGender = ProjectionGender;

/** The rule's yearly gain (lib/projection-rule.ts). */
export const landingYearlyGain = projectionYearlyGain;

/** The rule's caps: the highest whole-number team top per gender, plus one. */
export const landingProjectionCaps = projectionCaps;

export type LandingProjection = Projection;

/** The rule's projection (lib/projection-rule.ts projectUtr). */
export function projectLandingUtr(input: {
  currentUtr: number | null | undefined;
  graduationYear: number;
  gender: LandingGender;
  today: Date;
  cap: number | null;
}): LandingProjection | null {
  if (!hasRealUtr(input.currentUtr) || !isUsableUtr(input.currentUtr)) return null;
  return projectUtr(input);
}

/** "9.3": a landing projection as the card prints it. */
export function formatLandingProjection(value: number): string {
  return value.toFixed(1);
}

export interface LandingSchoolRow {
  school: SchoolLite;
  band: SchoolFitBand;
  /** fitGap: team number minus the projected rating. */
  gap: number;
}

export interface LandingFitResult {
  /** The visitor's rating today, exact, for the one line of context. */
  currentUtr: number;
  projection: LandingProjection;
  /** The four counts, judged on the projected rating only. */
  counts: BandCounts;
  /** Safe bet + Good match at the projection. */
  inRange: number;
  /** The teams nearest the projected rating, from both sides of it, in fit
   *  order (smallest gap first). With nothing in range, the closest by gap. */
  list: LandingSchoolRow[];
  /** Said when nothing is a Safe bet or Good match: what the list covers. */
  coverageNote: string | null;
}

/** How many rows the card lists under the counts. */
export const LANDING_LIST_LIMIT = 5;
/** Of those, how many may come from below the projected rating (Safe bets),
 *  so the list is a mix of levels when one exists, never five Safe bets. */
const LANDING_LIST_BELOW = 2;

/**
 * The honest line for an empty answer: what the list covers, counted from
 * the catalogue, never typed.
 */
export function landingCoverageNote(schools: readonly Pick<SchoolLite, "division">[], programLabel: string): string {
  const d1 = schools.filter((s) => s.division === "D1").length;
  const all = schools.length;
  const programs = pluralNoun(all, "program", "programs");
  return d1 === all
    ? `Seeded only covers Division 1 right now: all ${all} ${programLabel} ${programs} on our list are Division 1. Division 2, Division 3, NAIA and junior college teams are not on it yet.`
    : `Seeded covers mostly Division 1 right now: ${d1} of the ${all} ${programLabel} ${programs} on our list are Division 1. Most Division 2, Division 3, NAIA and junior college teams are not on it yet.`;
}

/**
 * The nearest teams on both sides of the projected rating: up to
 * LANDING_LIST_BELOW at or below it (gap ≤ 0) and the rest above it, each
 * side nearest first; a short side's places go to the other. Returned in
 * fit order: smallest gap (signed) first, then name.
 */
export function nearestBothSides(rows: readonly LandingSchoolRow[], limit = LANDING_LIST_LIMIT): LandingSchoolRow[] {
  const byDistance = (a: LandingSchoolRow, b: LandingSchoolRow) =>
    Math.abs(a.gap) - Math.abs(b.gap) || a.school.name.localeCompare(b.school.name);
  const below = rows.filter((r) => r.gap <= 0).sort(byDistance);
  const above = rows.filter((r) => r.gap > 0).sort(byDistance);
  let fromBelow = Math.min(LANDING_LIST_BELOW, below.length);
  const fromAbove = Math.min(limit - fromBelow, above.length);
  fromBelow = Math.min(limit - fromAbove, below.length);
  return [...below.slice(0, fromBelow), ...above.slice(0, fromAbove)].sort(
    (a, b) => a.gap - b.gap || a.school.name.localeCompare(b.school.name)
  );
}

/**
 * The card's answer for one gender's programs, judged on the projected
 * rating only. Null without a usable rating (the card shows its prompt).
 */
export function landingFit(input: {
  currentUtr: number | null | undefined;
  graduationYear: number;
  gender: "female" | "male";
  schools: SchoolLite[];
  programLabel: string;
  today: Date;
  /** landingProjectionCaps for this gender, from the server. */
  cap: number | null;
}): LandingFitResult | null {
  const { currentUtr, graduationYear, gender, schools, programLabel, today, cap } = input;
  const projection = projectLandingUtr({
    currentUtr,
    graduationYear,
    gender: gender === "male" ? "men" : "women",
    today,
    cap,
  });
  if (!projection) return null;
  const report = buildFitReport({
    currentUtr: projection.shown,
    graduationYear,
    gender,
    schools,
    view: "today",
    now: today,
  });
  if (!report) return null;

  const rows: LandingSchoolRow[] = [];
  for (const school of schools) {
    const band = report.bandBySlug.get(school.slug);
    if (!band) continue;
    rows.push({ school, band, gap: fitGap(projection.shown, school) });
  }
  const inRange = report.todayCounts.likely + report.todayCounts.target;
  return {
    currentUtr: currentUtr as number,
    projection,
    counts: report.todayCounts,
    inRange,
    list: nearestBothSides(rows),
    coverageNote: inRange > 0 ? null : landingCoverageNote(schools, programLabel),
  };
}

/** The visitor's own rating as they typed it: exact, one decimal at least
 *  ("9.4", "6.0", "9.47"). */
export const formatLandingCurrent = formatOwnUtr;

/** "Today 9.4 → 10.2 projected for the summer before senior year": the
 *  card's one line of context. */
export function landingContextLine(currentUtr: number, projection: LandingProjection): string {
  return `Today ${formatLandingCurrent(currentUtr)} → ${formatLandingCurrent(projection.shown)} ${PROJECTION_LABEL}`;
}
