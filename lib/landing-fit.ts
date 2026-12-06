import type { SchoolLite } from "@/lib/types";
import { buildFitReport, isUsableUtr, type BandCounts } from "@/lib/fit";
import { fitGap, type SchoolFitBand } from "@/lib/school-fit";
import { hasRealUtr, pluralNoun } from "@/lib/utils";

// The public landing page's fit checker (components/seeded/home/
// seeded-home-view.tsx), and only that card: it shows a visitor where they
// could stand by the fall they start college, from a simple projection
// (Niran, 2026-12-05). There is no "today" answer beside it any more
// (2026-12-06): today's rating is one line of context. The signed-in app's
// estimate and Plan UTR (lib/fit/projection.ts, lib/fit/goal.ts) are
// untouched; this is a landing-page assumption, said on screen as one.
//
// The answer comes from the ONE fit rule (classifySchoolFit, through
// buildFitReport's today view) run on the projected rating: same
// thresholds, same team numbers, same "est." marks.

/** The month (0-indexed) and day college starts, for the projection. */
const COLLEGE_START_MONTH = 7; // August
const COLLEGE_START_DAY = 1;
const MS_PER_YEAR = 365.25 * 24 * 60 * 60 * 1000;

/** The sentence under the card. Pinned by lib/landing-fit.test.ts. */
export const LANDING_PROJECTION_NOTE =
  "Projection assumes players improve faster at lower UTRs and slower at higher ones. Rates are estimates based on how recruits have improved in the past. It is an assumption, not a promise.";

/** A program gender, as the catalogue spells it. */
export type LandingGender = "men" | "women";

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

/**
 * The yearly gain the landing projection assumes at a given rating (Niran,
 * 2026-12-05): faster low, slower high.
 *   base  = clamp(2.25 − utr / 6, 0.50, 1.5)
 *   men   = base
 *   women = max(0.35, 0.70 × base)
 */
export function landingYearlyGain(utr: number, gender: LandingGender): number {
  const base = Math.min(1.5, Math.max(0.5, 2.25 - utr / 6));
  return gender === "men" ? base : Math.max(0.35, 0.7 * base);
}

/**
 * The cap for each gender: the highest top of any CHECKED team of that
 * gender, as a whole number. `utrRange.high` is already a whole number (the
 * public range, migration 058); it is floored again so nothing exact can
 * pass. Computed on the server (app/page.tsx), which sends only these two
 * whole numbers. Null when a gender has no checked team: no cap.
 */
export function landingProjectionCaps(
  schools: readonly Pick<SchoolLite, "gender" | "utrRange">[]
): Record<LandingGender, number | null> {
  const caps: Record<LandingGender, number | null> = { men: null, women: null };
  for (const s of schools) {
    const high = s.utrRange?.high;
    if (typeof high !== "number" || !Number.isFinite(high)) continue;
    const whole = Math.floor(high);
    const g = s.gender as LandingGender;
    if (g !== "men" && g !== "women") continue;
    caps[g] = caps[g] === null ? whole : Math.max(caps[g] as number, whole);
  }
  return caps;
}

export interface LandingProjection {
  /** The projected rating, unrounded. */
  value: number;
  /** The rating the card prints AND the fit rule judges: `value` to one
   *  decimal, never below today's rating (today's exact rating when nothing
   *  changed). Judging the printed number keeps "projected 10.2" and a team
   *  printed at 10.18 from disagreeing (the one fit rule compares numbers as
   *  printed, lib/fit-gap-rule.test.ts). */
  shown: number;
  /** yearsUntilCollege. */
  yearsLeft: number;
  /** The projection was held at the cap. */
  capped: boolean;
  /** The fall the projection is for: the graduation year. */
  collegeYear: number;
}

/**
 * Steps one year at a time from `today` to August 1 of the graduation year,
 * working the gain out again from the new rating at the start of each step;
 * the last step is the fraction of a year left. A graduation date already
 * past returns the rating unchanged. Then min(projected, cap), never below
 * the current rating. Pure: `today` and `cap` are arguments. Null without a
 * usable rating.
 */
export function projectLandingUtr(input: {
  currentUtr: number | null | undefined;
  graduationYear: number;
  gender: LandingGender;
  today: Date;
  cap: number | null;
}): LandingProjection | null {
  const { currentUtr, graduationYear, gender, today, cap } = input;
  if (!hasRealUtr(currentUtr) || !isUsableUtr(currentUtr)) return null;
  const yearsLeft = yearsUntilCollege(graduationYear, today);
  let utr = currentUtr;
  let left = yearsLeft;
  while (left > 0) {
    const step = Math.min(1, left);
    utr += landingYearlyGain(utr, gender) * step;
    left -= step;
  }
  const capped = cap !== null && utr > cap && currentUtr < cap;
  const held = cap === null ? utr : Math.min(utr, cap);
  const value = Math.max(currentUtr, held);
  const shown = value === currentUtr ? currentUtr : Math.max(currentUtr, Math.round(value * 10) / 10);
  return { value, shown, yearsLeft, capped, collegeYear: graduationYear };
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
export function formatLandingCurrent(utr: number): string {
  const hundredths = Math.round(utr * 100);
  return hundredths % 10 === 0 ? (hundredths / 100).toFixed(1) : (hundredths / 100).toFixed(2);
}

/** "Today 9.4 → fall 2028 projected 10.2": the card's one line of context. */
export function landingContextLine(currentUtr: number, projection: LandingProjection): string {
  return `Today ${formatLandingCurrent(currentUtr)} → fall ${projection.collegeYear} projected ${formatLandingCurrent(projection.shown)}`;
}
