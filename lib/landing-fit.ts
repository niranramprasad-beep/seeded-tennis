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
  formatOwnUtr,
  projectUtr,
  projectionCaps,
  projectionYearlyGain,
  type Projection,
  type ProjectionGender,
} from "@/lib/projection-rule";

/** The one small line under the card's button, before its "How we
 *  calculate fit" link (Niran, 2026-12-12; was PROJECTION_NOTE). */
export const LANDING_FOOTNOTE = "An estimate, not a promise.";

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
  /** The visitor's rating today, exact, for the line under the headline. */
  currentUtr: number;
  projection: LandingProjection;
  /** The four counts, judged on the projected rating only. */
  counts: BandCounts;
  /** Safe bet + Good match at the projection. */
  inRange: number;
  /** The teams closest to the projected rating, in fit order (smallest gap
   *  first). Never empty while the catalogue has a team: with nothing in
   *  range they are simply the closest by gap. */
  list: LandingSchoolRow[];
}

/** How many teams the card lists (Niran, 2026-12-12: three, not five). */
export const LANDING_LIST_LIMIT = 3;

/**
 * The teams closest to the player's level: the smallest distance between
 * the projected rating and the team number, either side, nearest first. When
 * a Good match exists and none made the cut, the closest Good match takes
 * the last place, so the list shows at least one (Niran, 2026-12-12).
 * Returned in fit order: smallest gap (signed) first, then name.
 */
export function closestToLevel(rows: readonly LandingSchoolRow[], limit = LANDING_LIST_LIMIT): LandingSchoolRow[] {
  const byDistance = (a: LandingSchoolRow, b: LandingSchoolRow) =>
    Math.abs(a.gap) - Math.abs(b.gap) || a.school.name.localeCompare(b.school.name);
  const sorted = [...rows].sort(byDistance);
  const picked = sorted.slice(0, limit);
  if (picked.length > 0 && !picked.some((r) => r.band === "target")) {
    const good = sorted.find((r) => r.band === "target");
    if (good) picked[picked.length - 1] = good;
  }
  return picked.sort((a, b) => a.gap - b.gap || a.school.name.localeCompare(b.school.name));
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
  today: Date;
  /** landingProjectionCaps for this gender, from the server. */
  cap: number | null;
}): LandingFitResult | null {
  const { currentUtr, graduationYear, gender, schools, today, cap } = input;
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
  return {
    currentUtr: currentUtr as number,
    projection,
    counts: report.todayCounts,
    inRange: report.todayCounts.likely + report.todayCounts.target,
    list: closestToLevel(rows),
  };
}

/** The visitor's own rating as they typed it: exact, one decimal at least
 *  ("9.4", "6.0", "9.47"). */
export const formatLandingCurrent = formatOwnUtr;

/** "Projected 9.7": the card's headline, the projection as fit judges it. */
export function landingHeadline(projection: LandingProjection): string {
  return `Projected ${formatLandingCurrent(projection.shown)}`;
}

/** "by the summer before senior year (9.4 today)": the line under it. */
export function landingSubline(currentUtr: number): string {
  return `by the summer before senior year (${formatLandingCurrent(currentUtr)} today)`;
}

/** The order the card's one counts sentence names the labels in (Niran,
 *  2026-12-12): Good match first, then Safe bet, Stretch, Long shot. */
export const LANDING_COUNT_ORDER = ["target", "likely", "reach", "out-of-range"] as const satisfies readonly SchoolFitBand[];

const COUNT_KEY = { likely: "likely", target: "target", reach: "reach", "out-of-range": "outOfRange" } as const;

/** The parts of "26 Good matches · 73 Safe bets · 23 Stretches · 2 Long
 *  shots", in LANDING_COUNT_ORDER, with every zero group left out. The
 *  words come from the caller's label tables (the one fit pill). */
export function landingCountParts(
  counts: BandCounts,
  label: Record<SchoolFitBand, { one: string; many: string }>
): { band: SchoolFitBand; count: number; text: string }[] {
  return LANDING_COUNT_ORDER.flatMap((band) => {
    const count = counts[COUNT_KEY[band]];
    return count > 0 ? [{ band, count, text: `${count} ${pluralNoun(count, label[band].one, label[band].many)}` }] : [];
  });
}
