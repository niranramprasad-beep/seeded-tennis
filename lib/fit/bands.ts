// The fit engine — BANDS. The only place a rating becomes bands
// (buildFitReport), and what screens read off the report.
//
// Moved verbatim from lib/fit.ts on 2026-11-21 (the fit.ts split; every
// declaration below is byte-identical to the original, which
// lib/fit-split-purity.test.ts checks). Import from "@/lib/fit", never from
// this file: lib/fit.ts is the engine's public entry point, and
// lib/fit/engine-files.ts lists the files the guard tests treat as
// "lib/fit.ts". "This module" and "here" in the comments below mean the fit
// engine as a whole.

import type { PlayerGender, SchoolLite } from "@/lib/types";
import {
  classifySchoolFit,
  fitBasis,
  fitGap,
  type ClosestSchoolResult,
  type FitTeam,
  type SchoolFitBand,
  type SchoolFitProjectionInput,
  summerBeforeSeniorYear,
} from "@/lib/school-fit";
import {
  recruitingTimeUtr,
  type RecruitingTimeUtr,
  type UtrProjection,
} from "@/lib/fit/projection";

export interface SchoolBandComparison {
  slug: string;
  /** Band from the rating the player has right now. */
  today: SchoolFitBand;
  /** Band at the projected rating, normal pace. The headline number. */
  projected: SchoolFitBand;
  /** Shown on expand. */
  projectedSlow: SchoolFitBand;
  projectedFast: SchoolFitBand;
  /** True when the projection moves this school into a better band — the
   * thing worth drawing attention to. */
  improves: boolean;
}

/* ==========================================================================
 * REALISTIC TARGETS (/plan's "Show realistic targets")
 * ==========================================================================
 * A target is realistic when the ONE estimate — the rating this module
 * projects to the summer before senior year — is no more than 0.5 below the
 * team number on its row: the report's recruiting-time label is Good match
 * or Safe bet. A Stretch or a Long shot is by definition further below it
 * (up to 1.5, or more). For a player whose summer has begun the recruiting
 * label IS today's.
 *
 * Read from the report built WITHOUT the what-if override: dragging the
 * slider must not change which targets are "realistic" for the player they
 * actually are.
 */
export function isRealisticTarget(report: FitReport | null, slug: string): boolean {
  const row = report?.rows.find((r) => r.slug === slug);
  return row != null && (row.recruitingBand === "target" || row.recruitingBand === "likely");
}

/**
 * Band today vs band at the projection, per school. Each rating is banded
 * by the one rule (classifySchoolFit): the label depends only on the rating
 * and the team number on the school's row.
 */
export function compareSchoolBands(
  schools: (Pick<SchoolLite, "slug"> & FitTeam)[],
  currentUtr: number,
  projection: UtrProjection | null
): SchoolBandComparison[] {
  const BAND_RANK: Record<SchoolFitBand, number> = {
    "out-of-range": 0,
    reach: 1,
    target: 2,
    likely: 3,
  };

  return schools.map((school) => {
    const today = classifySchoolFit(fitBasis(currentUtr), school);
    const projected = projection ? classifySchoolFit(fitBasis(projection.normal), school) : today;
    return {
      slug: school.slug,
      today,
      projected,
      projectedSlow: projection ? classifySchoolFit(fitBasis(projection.slow), school) : today,
      projectedFast: projection ? classifySchoolFit(fitBasis(projection.fast), school) : today,
      improves: BAND_RANK[projected] > BAND_RANK[today],
    };
  });
}

export interface BandCounts {
  likely: number;
  target: number;
  reach: number;
  outOfRange: number;
}

/** Band totals at a given rating. Used to show the before/after the
 * trajectory makes — "2 targets today, 19 by junior year". */
export function countBands(schools: FitTeam[], utr: number): BandCounts {
  const counts: BandCounts = { likely: 0, target: 0, reach: 0, outOfRange: 0 };
  for (const school of schools) {
    const band = classifySchoolFit(fitBasis(utr), school);
    if (band === "out-of-range") counts.outOfRange++;
    else counts[band]++;
  }
  return counts;
}

export type FitView = "recruiting" | "today";

export interface FitRow {
  slug: string;
  /** Band in the selected view — what the row renders. */
  band: SchoolFitBand;
  /** Band at today's rating. */
  todayBand: SchoolFitBand;
  /** Band at the recruiting-time rating. */
  recruitingBand: SchoolFitBand;
  /** The two views disagree for this school, so the row should say so. */
  differs: boolean;
}

export interface FitReport {
  /** The rating that produced every number below. */
  utr: RecruitingTimeUtr;
  view: FitView;
  /** Counts for the SELECTED view. Headline, tabs and rows all read these,
   * which is the whole point: they cannot disagree. */
  counts: BandCounts;
  /**
   * "Programs in range" = Good match + Safe bet. NOT including Stretch.
   *
   * This is the product's existing meaning — the trajectory panel has
   * always read `likely + target` — and it is the honest one: a Stretch is
   * by definition more than 0.5 below the team's number, so counting it as
   * "in range" would inflate every number a family reads. Defined
   * once here so the headline, the panel and the tabs cannot drift apart
   * on what the phrase means, which is the drift this whole module exists
   * to stop.
   */
  inRange: number;
  rows: FitRow[];
  bandBySlug: ReadonlyMap<string, SchoolFitBand>;
  /** Counts in each view, so a screen can show "today vs summer 2030"
   * without computing anything itself. */
  todayCounts: BandCounts;
  recruitingCounts: BandCounts;
  todayInRange: number;
  recruitingInRange: number;
  /** True only when a projection applies AND the two views actually differ.
   * A toggle that changes nothing is worse than no toggle. */
  canToggle: boolean;
}

function inRangeOf(c: BandCounts): number {
  return c.target + c.likely;
}

function sameCounts(a: BandCounts, b: BandCounts): boolean {
  return (
    a.likely === b.likely &&
    a.target === b.target &&
    a.reach === b.reach &&
    a.outOfRange === b.outOfRange
  );
}

/**
 * THE ONLY PLACE THAT TURNS A RATING INTO BANDS.
 *
 * Returns null when there is no usable rating — every surface renders its
 * honest prompt for that case and shows no bands at all.
 *
 * `projectionInput` is the player's logged history. Its `utrHistory` is
 * handed to recruitingTimeUtr, so a player with a logged rating 5–13 months
 * old is projected at THEIR pace (rule 2), the same number the onboarding
 * diagnostic showed them before sign-up. Synthetic points (the homepage's
 * realistic-pace line) are marked and never read as a pace, so a pre-auth
 * visitor still gets typical growth. It decides no label: every label comes
 * from one rating and the team number on the school's row
 * (classifySchoolFit; Niran, 2026-11-30).
 */
export function buildFitReport(input: {
  currentUtr: number | null | undefined;
  graduationYear: number;
  gender: PlayerGender;
  schools: (Pick<SchoolLite, "slug"> & FitTeam)[];
  view?: FitView;
  /** Logged history, for the pace the summer estimate is carried at
   *  (recruitingTimeUtr). It decides no label (D2, 2026-11-30). */
  projectionInput?: SchoolFitProjectionInput;
  /**
   * The player's Plan UTR — the one rating they set for the summer before
   * senior year (lib/db/settings.ts planGoalUtr; lib/fit/goal.ts
   * activePlanUtr decides when it applies). It is ALREADY a future number,
   * so it is used exactly as given with no projection applied: running it
   * through recruitingTimeUtr would add growth to a figure that already
   * contains growth. The report's `utr.source` is then "plan", which is how
   * every screen knows to say "your plan UTR" rather than "estimate".
   */
  planUtr?: number | null;
  /**
   * The recruiting-time rating, already decided by recruitingTimeUtr() —
   * only ever `diagnosticProjection(...).recruiting`, which reads the
   * diagnostic's answered past ratings rather than a logged history.
   * Absent → recruitingTimeUtr() decides from `projectionInput`, as
   * everywhere else.
   */
  recruitingUtr?: RecruitingTimeUtr | null;
  now?: Date;
}): FitReport | null {
  const override =
    input.planUtr != null && Number.isFinite(input.planUtr) && input.planUtr > 0
      ? input.planUtr
      : null;

  const utr: RecruitingTimeUtr | null = override
    ? {
        value: override,
        basis: "current",
        low: override,
        high: override,
        assumption: null,
        year: summerBeforeSeniorYear(input.graduationYear).getFullYear(),
        isProjected: false,
        source: "plan",
        pace: null,
        planningPacePerYear: null,
        upside: null,
        cappedByCeiling: false,
      }
    : input.recruitingUtr ??
      recruitingTimeUtr({
        currentUtr: input.currentUtr,
        graduationYear: input.graduationYear,
        gender: input.gender,
        now: input.now,
        history: input.projectionInput?.utrHistory,
      });
  if (!utr) return null;

  const current = override ?? (input.currentUtr as number);
  // ONE rule for every label, in every view: the rating's gap to the team
  // number on the school's row (classifySchoolFit; Niran, 2026-11-30). The
  // Plan UTR judges both views when it applies; without one, today's rating
  // judges the today view and the estimate for the summer before senior
  // year judges the recruiting view. No history, no growth and no floor
  // enter a label.
  const todayBasis = fitBasis(current);
  const recruitingBasis = override ? todayBasis : fitBasis(utr.value);

  const todayCounts: BandCounts = { likely: 0, target: 0, reach: 0, outOfRange: 0 };
  const recruitingCounts: BandCounts = { likely: 0, target: 0, reach: 0, outOfRange: 0 };
  const rows: FitRow[] = [];
  const bandBySlug = new Map<string, SchoolFitBand>();

  const bump = (c: BandCounts, b: SchoolFitBand) => {
    if (b === "out-of-range") c.outOfRange++;
    else c[b]++;
  };

  for (const school of input.schools) {
    const todayBand = classifySchoolFit(todayBasis, school);
    const recruitingBand = utr.isProjected
      ? classifySchoolFit(recruitingBasis, school)
      : todayBand;
    bump(todayCounts, todayBand);
    bump(recruitingCounts, recruitingBand);
    rows.push({ slug: school.slug, band: todayBand, todayBand, recruitingBand, differs: todayBand !== recruitingBand });
  }

  const differ = utr.isProjected && !sameCounts(todayCounts, recruitingCounts);
  // Pre-junior players default to the recruiting view: it is the question
  // they are actually asking, and "every program is a Reach" is a true,
  // useless answer about a 13-year-old.
  const view: FitView = input.view ?? (utr.isProjected ? "recruiting" : "today");
  const counts = view === "recruiting" ? recruitingCounts : todayCounts;

  for (const row of rows) {
    row.band = view === "recruiting" ? row.recruitingBand : row.todayBand;
    bandBySlug.set(row.slug, row.band);
  }

  return {
    utr,
    view,
    counts,
    inRange: inRangeOf(counts),
    rows,
    bandBySlug,
    todayCounts,
    recruitingCounts,
    todayInRange: inRangeOf(todayCounts),
    recruitingInRange: inRangeOf(recruitingCounts),
    canToggle: differ,
  };
}

/**
 * "Closest schools to you" on /plan — read off the fit report, never
 * classified again. Ranked by the size of the gap fit is judged on (fitGap:
 * the rating that judged the labels, `report.utr.value`, against the team
 * number on each school's row), smallest first, then by name; each row
 * carries the report's own label.
 *
 * `catalog` must be the schools the report was built over; a school the
 * report has no label for is left out.
 */
export function closestSchoolsFromReport(
  report: FitReport | null | undefined,
  catalog: readonly SchoolLite[],
  limit = 5
): ClosestSchoolResult[] {
  if (!report) return [];
  const utr = report.utr.value;
  const out: ClosestSchoolResult[] = [];
  for (const school of catalog) {
    const band = report.bandBySlug.get(school.slug);
    if (!band) continue;
    out.push({ school, gap: fitGap(utr, school), band });
  }
  return out
    .sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap) || a.school.name.localeCompare(b.school.name))
    .slice(0, limit);
}
