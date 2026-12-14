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
  SCHOOL_FIT_BAND_LABEL,
} from "@/lib/school-fit";
import { formatOwnUtr } from "@/lib/projection-rule";
import { recruitingTimeUtr, type RecruitingTimeUtr } from "@/lib/fit/projection";

/* ==========================================================================
 * REALISTIC TARGETS (/plan's "Show realistic targets")
 * ==========================================================================
 * A target is realistic when the ONE estimate — the rating this module
 * projects to the summer before senior year — is no more than 0.5 below the
 * team number on its row: the report's recruiting-time label is Good match
 * or Strong fit. A Stretch or a Long shot is by definition further below it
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
  /** The label at the player's own Plan UTR (`FitReport.goal`), or null
   * without one. A second, smaller line where it differs from
   * `recruitingBand` ("If you reach your goal of 10.5: Good match",
   * goalLabelLine); it never replaces the main label. */
  goalBand: SchoolFitBand | null;
}

export interface FitReport {
  /** The rating that produced every number below. */
  utr: RecruitingTimeUtr;
  /** The player's own Plan UTR while it applies (lib/fit/goal.ts
   * activePlanUtr), or null. It judges only `FitRow.goalBand`. */
  goal: number | null;
  view: FitView;
  /** Counts for the SELECTED view. Headline, tabs and rows all read these,
   * which is the whole point: they cannot disagree. */
  counts: BandCounts;
  /**
   * "Programs in range" = Good match + Strong fit. NOT including Stretch.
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
 * The recruiting view judges every label on the EXPECTED number for the
 * summer before senior year: THE public projection rule (recruitingTimeUtr →
 * projectUtr), with the player's gender and the server-computed cap. The
 * player's own Plan UTR never replaces it (Niran, 2026-12-12): it judges a
 * second label per row (`goalBand`), shown only where it differs. Every label
 * comes from one rating and the team number on the school's row
 * (classifySchoolFit; Niran, 2026-11-30).
 */
export function buildFitReport(input: {
  currentUtr: number | null | undefined;
  graduationYear: number;
  gender: PlayerGender;
  schools: (Pick<SchoolLite, "slug"> & FitTeam)[];
  view?: FitView;
  /** projectionCaps for the player's gender, computed on the server. */
  cap?: number | null;
  /** The player's Plan UTR while it applies (activePlanUtr), or null. */
  goalUtr?: number | null;
  /**
   * The recruiting-time rating, already decided — only ever
   * `diagnosticProjection(...).recruiting`, the quiz's own projectUtr call.
   * Absent → recruitingTimeUtr() decides, as everywhere else.
   */
  recruitingUtr?: RecruitingTimeUtr | null;
  now?: Date;
}): FitReport | null {
  const utr: RecruitingTimeUtr | null =
    input.recruitingUtr ??
    recruitingTimeUtr({
      currentUtr: input.currentUtr,
      graduationYear: input.graduationYear,
      gender: input.gender,
      cap: input.cap ?? null,
      now: input.now,
    });
  if (!utr) return null;
  const goal =
    input.goalUtr != null && Number.isFinite(input.goalUtr) && input.goalUtr > 0 ? input.goalUtr : null;

  const current = input.currentUtr as number;
  // ONE rule for every label, in every view: the rating's gap to the team
  // number on the school's row (classifySchoolFit; Niran, 2026-11-30).
  // Today's rating judges the today view; the expected number for the summer
  // before senior year judges the recruiting view.
  const todayBasis = fitBasis(current);
  const recruitingBasis = fitBasis(utr.value);
  const goalBasis = goal != null ? fitBasis(goal) : null;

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
    const goalBand = goalBasis ? classifySchoolFit(goalBasis, school) : null;
    rows.push({ slug: school.slug, band: todayBand, todayBand, recruitingBand, differs: todayBand !== recruitingBand, goalBand });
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
    goal,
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
 * The second, smaller line under a school's label when the player's own Plan
 * UTR gives a different one: "If you reach your goal of 10.5: Good match".
 * Null without a goal, or when the goal gives the label already shown. The
 * goal prints as the player saved it.
 */
export function goalLabelLine(report: Pick<FitReport, "goal" | "rows"> | null | undefined, slug: string): string | null {
  if (report?.goal == null) return null;
  const row = report.rows.find((r) => r.slug === slug);
  if (!row?.goalBand || row.goalBand === row.band) return null;
  return `If you reach your goal of ${formatOwnUtr(report.goal)}: ${SCHOOL_FIT_BAND_LABEL[row.goalBand]}`;
}

const IN_RANGE: ReadonlySet<SchoolFitBand> = new Set<SchoolFitBand>(["likely", "target"]);

/**
 * How many more teams would be in range (Strong fit or Good match) at the
 * player's goal than at the rating the labels are judged on. The goal
 * changes no label (Niran, 2026-12-12); this is the one number it adds to
 * the roadmap (2026-12-14). Null without a goal, or when the goal is not
 * above that rating as printed. `only` limits the count to those teams (the
 * player's own team type).
 */
export function goalMoreTeamsInRange(
  report: Pick<FitReport, "goal" | "rows" | "utr"> | null | undefined,
  only?: ReadonlySet<string>
): number | null {
  if (report?.goal == null) return null;
  if (Math.round(report.goal * 100) <= Math.round(Number(report.utr.value.toFixed(2)) * 100)) return null;
  let more = 0;
  for (const row of report.rows) {
    if (only && !only.has(row.slug)) continue;
    if (row.goalBand && IN_RANGE.has(row.goalBand) && !IN_RANGE.has(row.recruitingBand)) more++;
  }
  return more;
}

/** "If you reach 8.0: 12 more teams in range." The line under the roadmap
 *  chart. Null when goalMoreTeamsInRange is. */
export function goalMoreTeamsLine(
  report: Pick<FitReport, "goal" | "rows" | "utr"> | null | undefined,
  only?: ReadonlySet<string>
): string | null {
  const more = goalMoreTeamsInRange(report, only);
  if (more == null || report?.goal == null) return null;
  const goal = formatOwnUtr(report.goal);
  if (more === 0) return `If you reach ${goal}: no more teams in range.`;
  return `If you reach ${goal}: ${more} more ${more === 1 ? "team" : "teams"} in range.`;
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
