"use client";

import useSWR from "swr";
import type { SchoolLite } from "@/lib/types";
import { loadRosterLowestIfBelow } from "@/lib/db/roster";
import { belowRosterApplies, belowRosterLine, type JudgingRating } from "@/lib/fit-copy";

/**
 * The "Below everyone on this roster today (lowest 9.xx)." line for one
 * school, or null (Niran, 2026-11-30).
 *
 * `band` and `judging` must be the fit report's label for the school and the
 * rating it was judged on, so the line can never describe a different number
 * from the pill beside it. It asks the database only for a checked team with
 * a Good match label (belowRosterApplies); `school` may be null (no row is
 * expanded). Null while loading and on any failure: the line is an addition,
 * never a placeholder.
 */
export function useBelowRosterLine(
  school: Pick<SchoolLite, "utrRange" | "programSlug"> | null | undefined,
  band: string | null | undefined,
  judging: JudgingRating | null
): string | null {
  const ask = school != null && belowRosterApplies(school, band, judging);
  const slug = ask ? school.programSlug : undefined;
  const utr = ask && judging ? judging.utr : null;
  const { data } = useSWR(ask && slug && utr != null ? ["below-roster", slug, utr.toFixed(2)] : null, () =>
    loadRosterLowestIfBelow(slug, utr)
  );
  return ask ? belowRosterLine(data) : null;
}
