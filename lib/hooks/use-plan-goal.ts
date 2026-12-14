"use client";

import { useMemo } from "react";
import type { Player } from "@/lib/types";
import { resolvePlanGoal, type PlanGoal } from "@/lib/fit";
import { useFitReport } from "@/lib/hooks/use-fit-report";
import { useStoredPlanUtr } from "@/lib/hooks/use-plan-utr";

const NO_SCHOOLS: never[] = [];

export interface UsePlanGoalResult {
  /** Null until the player sets a goal — there is no default goal (PR D,
   *  D1: it used to default to the estimate). Screens show "Set a goal". */
  goal: PlanGoal | null;
  /** False until the saved goal has been read — so a screen does not show
   *  "Set a goal" and then swap to the chosen goal. */
  loaded: boolean;
  /** The Recruiting UTR for the summer before senior year (THE public rule,
   *  `report.utr.value`) a screen may OFFER as a goal. Null without a
   *  projection. Never applied on its own. */
  estimate: number | null;
  /** Saves a goal; `null` clears it (no goal). */
  setGoal: (value: number | null) => Promise<void>;
}

/**
 * The one way a screen gets the player's own goal (the Plan UTR) and the
 * expected number it may offer instead. /plan and /schools both call it
 * (same SWR key), so the goal is one number everywhere.
 */
export function usePlanGoal(
  player: Pick<Player, "currentUTR" | "graduationYear" | "gender">
): UsePlanGoalResult {
  const { planUtr: chosen, setPlanUtr: setGoal } = useStoredPlanUtr();

  // The goal is the one the player saved, or none. The expected number
  // (report.utr) rides along only so a screen can OFFER it — resolvePlanGoal
  // never defaults to it (PR D, D1). No schools: only the rating is needed.
  const report = useFitReport({ player, schools: NO_SCHOOLS, withGoal: false });
  const estimate = report?.utr.isProjected ? report.utr.value : null;
  const goal = useMemo(
    () => resolvePlanGoal({ chosenGoalUtr: chosen ?? null, estimate: report?.utr ?? null }),
    [chosen, report]
  );

  return { goal, loaded: chosen !== undefined, estimate, setGoal };
}
