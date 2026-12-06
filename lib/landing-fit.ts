import type { SchoolLite } from "@/lib/types";
import { buildFitReport, isUsableUtr, type BandCounts } from "@/lib/fit";
import { fitGap, type SchoolFitBand } from "@/lib/school-fit";
import { formatPlayerUtr, hasRealUtr, pluralNoun } from "@/lib/utils";

// The public landing page's fit checker (components/seeded/home/
// seeded-home-view.tsx), and only that card: it shows a visitor two answers,
// today's and a simple projection to the fall they start college (Niran,
// 2026-12-05). The signed-in app's estimate and Plan UTR (lib/fit/
// projection.ts, lib/fit/goal.ts) are untouched; this is a landing-page
// assumption, said on screen as one.
//
// Both answers come from the ONE fit rule (classifySchoolFit, through
// buildFitReport's today view): same thresholds, same team numbers, same
// "est." marks. Only the rating handed to it differs.

/** The landing projection's growth assumption, in UTR a year. */
export const LANDING_GROWTH_PER_YEAR = 1.25;
/** No landing projection goes above this. A rating already above it stays. */
export const LANDING_PROJECTION_CAP = 13.0;
/** The month (0-indexed) and day college starts, for the projection. */
const COLLEGE_START_MONTH = 7; // August
const COLLEGE_START_DAY = 1;
const MS_PER_YEAR = 365.25 * 24 * 60 * 60 * 1000;

/** The sentence under the projected block. Pinned by lib/landing-fit.test.ts. */
export const LANDING_PROJECTION_NOTE = `Projection assumes you gain ${LANDING_GROWTH_PER_YEAR} UTR a year. That is an assumption, not a promise.`;

/**
 * Years from `today` to August 1 of the graduation year, with decimals, never
 * below 0. Counted between calendar dates (today's local date and August 1),
 * so the answer is the same in every time zone.
 */
export function yearsUntilCollege(graduationYear: number, today: Date): number {
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const college = Date.UTC(graduationYear, COLLEGE_START_MONTH, COLLEGE_START_DAY);
  return Math.max(0, (college - start) / MS_PER_YEAR);
}

export interface LandingProjection {
  /** The projected rating, to one decimal (what the card prints and judges). */
  value: number;
  /** yearsUntilCollege. */
  yearsLeft: number;
  /** The projection was held at LANDING_PROJECTION_CAP. */
  capped: boolean;
  /** The fall the projection is for: the graduation year. */
  collegeYear: number;
}

/**
 * current + LANDING_GROWTH_PER_YEAR × yearsLeft, capped at
 * LANDING_PROJECTION_CAP and rounded to one decimal. With no time left the
 * rating is returned unchanged. The cap holds growth back; it never pulls a
 * rating that is already above it down. Null without a usable rating.
 */
export function projectLandingUtr(input: {
  currentUtr: number | null | undefined;
  graduationYear: number;
  today: Date;
}): LandingProjection | null {
  const { currentUtr, graduationYear, today } = input;
  if (!hasRealUtr(currentUtr) || !isUsableUtr(currentUtr)) return null;
  const yearsLeft = yearsUntilCollege(graduationYear, today);
  if (yearsLeft === 0) return { value: currentUtr, yearsLeft, capped: false, collegeYear: graduationYear };
  const raw = currentUtr + LANDING_GROWTH_PER_YEAR * yearsLeft;
  const capped = raw > LANDING_PROJECTION_CAP && currentUtr < LANDING_PROJECTION_CAP;
  const held = Math.max(currentUtr, Math.min(LANDING_PROJECTION_CAP, raw));
  return { value: Math.round(held * 10) / 10, yearsLeft, capped, collegeYear: graduationYear };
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
  today: { utr: number; counts: BandCounts; inRange: number };
  projected: {
    projection: LandingProjection;
    counts: BandCounts;
    inRange: number;
    /** "in-range": the Good match and Safe bet teams nearest the projected
     *  rating. "closest": nothing is in range, so the teams with the
     *  smallest gap above it. */
    listKind: "in-range" | "closest";
    list: LandingSchoolRow[];
    /** How many teams the list was drawn from (in range, or every team). */
    listOf: number;
  };
  /** Said when nothing is in range by fall: what the list covers. */
  coverageNote: string | null;
}

/** How many rows the card lists under the projected counts. */
export const LANDING_LIST_LIMIT = 5;

function inRange(counts: BandCounts): number {
  return counts.likely + counts.target;
}

/**
 * The honest line for an empty answer: the list is (nearly) all Division 1,
 * counted from the catalogue, never typed.
 */
export function landingCoverageNote(schools: readonly Pick<SchoolLite, "division">[], programLabel: string): string {
  const d1 = schools.filter((s) => s.division === "D1").length;
  const all = schools.length;
  const share =
    d1 === all
      ? `all ${all} ${programLabel} ${pluralNoun(all, "program", "programs")} on our list are Division 1`
      : `${d1} of the ${all} ${programLabel} ${pluralNoun(all, "program", "programs")} on our list are Division 1`;
  return `Seeded covers mostly Division 1 right now: ${share}. Most Division 2, Division 3, NAIA and junior college teams are not on it yet.`;
}

/**
 * Today's answer and the fall-of-college answer for one gender's programs.
 * Null without a usable rating (the card shows its prompt instead).
 */
export function landingFit(input: {
  currentUtr: number | null | undefined;
  graduationYear: number;
  gender: "female" | "male";
  schools: SchoolLite[];
  programLabel: string;
  today: Date;
}): LandingFitResult | null {
  const { currentUtr, graduationYear, gender, schools, programLabel, today } = input;
  const projection = projectLandingUtr({ currentUtr, graduationYear, today });
  if (!projection) return null;
  const judge = (utr: number) =>
    buildFitReport({ currentUtr: utr, graduationYear, gender, schools, view: "today", now: today });
  const todayReport = judge(currentUtr as number);
  const projectedReport = judge(projection.value);
  if (!todayReport || !projectedReport) return null;

  const rows: LandingSchoolRow[] = [];
  for (const school of schools) {
    const band = projectedReport.bandBySlug.get(school.slug);
    if (!band) continue;
    rows.push({ school, band, gap: fitGap(projection.value, school) });
  }
  const projectedInRange = inRange(projectedReport.todayCounts);
  const pool = projectedInRange > 0 ? rows.filter((r) => r.band === "likely" || r.band === "target") : rows;
  const list = [...pool]
    .sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap) || a.school.name.localeCompare(b.school.name))
    .slice(0, LANDING_LIST_LIMIT);

  return {
    today: { utr: currentUtr as number, counts: todayReport.todayCounts, inRange: inRange(todayReport.todayCounts) },
    projected: {
      projection,
      counts: projectedReport.todayCounts,
      inRange: projectedInRange,
      listKind: projectedInRange > 0 ? "in-range" : "closest",
      list,
      listOf: pool.length,
    },
    coverageNote: projectedInRange > 0 ? null : landingCoverageNote(schools, programLabel),
  };
}

/** "Today (6.00)" — the player's own rating, exact, as every screen prints it. */
export function landingTodayHeading(utr: number): string {
  return `Today (${formatPlayerUtr(utr)})`;
}

/** "By fall 2029 (projected 9.3)". */
export function landingProjectedHeading(projection: LandingProjection): string {
  return `By fall ${projection.collegeYear} (projected ${formatLandingProjection(projection.value)})`;
}
