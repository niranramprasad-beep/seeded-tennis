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
  /** The projected rating, unrounded: what the fit rule judges. Print it
   *  with formatLandingProjection (one decimal). */
  value: number;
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
  return { value: Math.max(currentUtr, held), yearsLeft, capped, collegeYear: graduationYear };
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
