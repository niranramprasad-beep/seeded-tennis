// The words on /plan's one chart, "The road to X" (Niran, 2026-12-13). The
// chart draws the expected path's checkpoints (lib/fit expectedPath) and
// nothing else: the same numbers as the tiles under it. Pure, so
// lib/road-chart.test.ts can pin the title and the goal label.

import type { ExpectedCheckpoint } from "@/lib/fit";
import { formatOwnUtr } from "@/lib/projection-rule";

/** A goal the player saved, or null. */
function realGoal(goal: number | null | undefined): number | null {
  return goal != null && Number.isFinite(goal) && goal > 0 ? goal : null;
}

/**
 * "The road to 8.0": the goal when one is saved, otherwise the Recruiting UTR
 * at the last checkpoint, exactly as its tile prints it. Null when there is
 * no road to draw (no rating, or a senior past the target date).
 */
export function roadChartTitle(input: {
  checkpoints: readonly ExpectedCheckpoint[];
  goal: number | null | undefined;
}): string | null {
  if (input.checkpoints.length < 2) return null;
  const goal = realGoal(input.goal);
  const end = input.checkpoints[input.checkpoints.length - 1];
  return `The road to ${goal != null ? formatOwnUtr(goal) : end.display}`;
}

/** "Your goal 8.0": the label on the dashed goal line. Null without a goal. */
export function roadGoalLabel(goal: number | null | undefined): string | null {
  const g = realGoal(goal);
  return g == null ? null : `Your goal ${formatOwnUtr(g)}`;
}
