// Sort modes for the Schools table — layered on top of whatever order the
// parent SchoolsBrowser's `ranked` list already provides (that stays the
// single source of base sort/filter state; see seeded-schools-browser.tsx's
// file banner). The fit modes order by the one gap fit is judged on
// (lib/school-fit.ts fitGap), so they are owned here instead of in the parent.
import type { SchoolLite } from "@/lib/types";
import { fitGap } from "@/lib/school-fit";

export type SeededSchoolSort = "default" | "gap" | "fit" | "academics";

export const SEEDED_SORT_LABEL: Record<SeededSchoolSort, string> = {
  default: "Default",
  gap: "Gap (closest first)",
  fit: "Fit (best first)",
  academics: "Academics",
};

/**
 * Re-sorts an already-filtered school list for one of the three Seeded-only
 * modes. "default" returns the input array unchanged (the base order the
 * parent already computed). Stable with respect to the input order for
 * ties (Array.prototype.sort is stable in every engine this app ships to).
 *
 * `utr` is the rating the labels on the rows were judged on (the fit
 * report's). Both fit modes order by fitGap, the team number on the row
 * minus that rating:
 *   - "fit" (best first): the gap itself, smallest first — the team the
 *     rating clears by the most, down to the team furthest above it. The
 *     label is a function of the same gap, so the rows also run Strong fit,
 *     Good match, Stretch, Long shot (Niran, 2026-11-30; it used to order
 *     by label and then by distance to a floor or middle).
 *   - "gap" (closest first): the size of the gap, smallest first — the
 *     teams nearest the rating on either side.
 */
export function sortSchoolsForSeeded<T extends SchoolLite>(schools: T[], sort: SeededSchoolSort, utr: number): T[] {
  if (sort === "default") return schools;

  const withMeta = schools.map((school) => ({ school, gap: fitGap(utr, school) }));

  if (sort === "gap") {
    withMeta.sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap));
  } else if (sort === "fit") {
    withMeta.sort((a, b) => a.gap - b.gap);
  } else {
    // No rank sorts last (the sheet's programs have none; none is invented).
    const rank = (r: number | null) => r ?? Number.POSITIVE_INFINITY;
    withMeta.sort(
      (a, b) =>
        rank(a.school.usNewsRanking) - rank(b.school.usNewsRanking) || a.school.name.localeCompare(b.school.name)
    );
  }

  return withMeta.map((row) => row.school);
}
