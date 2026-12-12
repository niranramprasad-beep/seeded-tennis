// ONE vocabulary for the two UTR charts (final-check A3, 2026-11-21).
//
// /today's chart and /plan's chart draw each line the same way and name it
// the same way, here:
//
//   solid green   → Your UTR       (the ratings the player logged)
//   dotted green  → Expected path  (THE public projection rule: today, then
//                                   each August 1 to the summer before
//                                   senior year — lib/fit expectedPath)
//
// 2026-12-12: the dashed "Plan" line (quarterly checkpoints to the Plan UTR)
// is gone; the roadmap's checkpoints are the expected path, and the player's
// goal is judged against it in words (lib/pace-check.ts).

export const CHART_LINE_NAMES = {
  logged: "Your UTR",
  estimate: "Expected path",
} as const;

export interface ChartLegendInput {
  /** The dotted expected path is drawn. */
  estimate: boolean;
}

export interface ChartLegendItem {
  key: "logged" | "estimate";
  label: string;
}

/** The legend under both UTR charts — only lines that are drawn. */
export function chartLegendItems(input: ChartLegendInput): ChartLegendItem[] {
  const items: ChartLegendItem[] = [{ key: "logged", label: `${CHART_LINE_NAMES.logged} (logged)` }];
  if (input.estimate) items.push({ key: "estimate", label: CHART_LINE_NAMES.estimate });
  return items;
}
