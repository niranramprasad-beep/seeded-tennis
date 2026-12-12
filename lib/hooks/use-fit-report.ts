"use client";

import { useMemo } from "react";
import type { Player, SchoolLite } from "@/lib/types";
import { activePlanUtr, buildFitReport, type FitReport, type FitView } from "@/lib/fit";
import { useStoredPlanUtr } from "@/lib/hooks/use-plan-utr";
import { useProjectionCap } from "@/lib/context/projection-caps-context";
import { summerBeforeSeniorYear } from "@/lib/school-fit";

/**
 * The one way an app screen gets fit labels.
 *
 * Every signed-in surface that shows a label — Today, Schools, a school
 * page, Plan, Outreach, the parent dashboard — goes through here, so they
 * cannot disagree about which rating judges fit or what it says.
 *
 * The rating is the EXPECTED number for the summer before senior year: THE
 * public projection rule (lib/projection-rule.ts projectUtr) on today's
 * rating, with the player's gender and the server-computed cap
 * (ProjectionCapsProvider). The same number for the player and for a parent
 * (Niran, 2026-12-12). The player's own Plan UTR, while it applies, judges
 * only a second label per row (FitRow.goalBand); a parent's screen has none
 * (the player's settings are theirs alone, RLS).
 *
 * Returns `null` when the player has no usable rating: the caller renders
 * its own honest prompt.
 */
export function useFitReport(input: {
  player: Pick<Player, "currentUTR" | "graduationYear" | "gender">;
  schools: Pick<SchoolLite, "slug" | "avgRosterUTR" | "utrRange">[];
  view?: FitView;
  /** Set on a parent's screen (the child's id): no Plan UTR is read. */
  historyUserId?: string | null;
  /** False on surfaces with no signed-in player: no Plan UTR is read. */
  withGoal?: boolean;
}): FitReport | null {
  const { player, schools, view, historyUserId, withGoal = true } = input;
  const readsGoal = withGoal && !historyUserId;
  const { planUtr: storedPlan } = useStoredPlanUtr(readsGoal);
  const goalUtr = readsGoal
    ? activePlanUtr({
        planUtr: storedPlan,
        currentUtr: player.currentUTR,
        goalDate: summerBeforeSeniorYear(player.graduationYear),
      })
    : null;
  const cap = useProjectionCap(player.gender);

  return useMemo(
    () =>
      buildFitReport({
        currentUtr: player.currentUTR,
        graduationYear: player.graduationYear,
        gender: player.gender,
        schools,
        view,
        cap,
        goalUtr,
      }),
    [player.currentUTR, player.graduationYear, player.gender, schools, view, cap, goalUtr]
  );
}
