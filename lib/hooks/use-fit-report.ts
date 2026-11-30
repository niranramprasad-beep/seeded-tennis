"use client";

import { useMemo } from "react";
import useSWR from "swr";
import type { Player, SchoolLite } from "@/lib/types";
import { activePlanUtr, buildFitReport, utrHistoryFromEntries, type FitReport, type FitView } from "@/lib/fit";
import { loadUtrEntries, loadUtrEntriesFor } from "@/lib/db/plan";
import { useStoredPlanUtr } from "@/lib/hooks/use-plan-utr";
import { summerBeforeSeniorYear } from "@/lib/school-fit";

/**
 * The one way an app screen gets fit bands.
 *
 * Every signed-in surface that shows a band — Today, Schools, a school
 * page, the compare drawer, Outreach, the parent dashboard, the weekly
 * report — goes through here, so they cannot disagree about which rating
 * judges fit or what it says. Before this they each called the classifier
 * with whatever rating they happened to hold, and the pre-auth fit report
 * alone told a family four different stories on one screen.
 *
 * Returns `null` when the player has no usable rating. That is not an
 * error state to paper over: with no rating there are no bands, and the
 * caller must render its own honest prompt.
 */
export function useFitReport(input: {
  player: Pick<Player, "currentUTR" | "graduationYear" | "gender">;
  schools: Pick<SchoolLite, "slug" | "minCompetitiveUTR" | "avgRosterUTR">[];
  view?: FitView;
  /**
   * "plan" (the default): judge fit on the player's stored Plan UTR while
   * it applies (lib/fit activePlanUtr), else on the estimate. "estimate":
   * never the plan — for the one reader that needs the estimate itself
   * (usePlanGoal offers it as a plan). A parent's view (`historyUserId`)
   * is always "estimate": the player's settings are theirs alone (RLS).
   */
  judgeOn?: "plan" | "estimate";
  /**
   * Whose history the summer estimate's pace reads. Defaults to the
   * signed-in user. A parent viewing their child's fit must pass the
   * CHILD's id — before loadUtrEntries() was scoped, this silently used a
   * pool of every family member's ratings.
   */
  historyUserId?: string | null;
  /** Skip the history fetch on pre-auth surfaces that have none. */
  withHistory?: boolean;
}): FitReport | null {
  const { player, schools, view, judgeOn = "plan", historyUserId, withHistory = true } = input;
  const usesPlan = judgeOn === "plan" && !historyUserId && withHistory;
  const { planUtr: storedPlan } = useStoredPlanUtr(usesPlan);
  const planUtr = usesPlan
    ? activePlanUtr({
        planUtr: storedPlan,
        currentUtr: player.currentUTR,
        goalDate: summerBeforeSeniorYear(player.graduationYear),
      })
    : null;

  // Shares SWR's "utr-entries" cache key with every other screen, so this
  // costs nothing extra on a page that already loaded the player's history.
  const { data: entries } = useSWR(
    withHistory ? (historyUserId ? ["utr-entries", historyUserId] : "utr-entries") : null,
    () => (historyUserId ? loadUtrEntriesFor(historyUserId) : loadUtrEntries())
  );

  // The history decides one thing in buildFitReport: when a rating is 5–13
  // months old, the pace the summer estimate is carried at
  // (recruitingTimeUtr, rule 2). It decides no label (D2, 2026-11-30).
  // Dates are parsed as
  // LOCAL days; `new Date("YYYY-MM-DD")` is UTC midnight, the day before in
  // every US time zone, which would move a rating across that window's edge.
  const projectionInput = useMemo(
    () =>
      entries && entries.length
        ? {
            utrHistory: utrHistoryFromEntries(entries),
            graduationYear: player.graduationYear,
            gender: player.gender,
          }
        : undefined,
    [entries, player.graduationYear, player.gender]
  );

  return useMemo(
    () =>
      buildFitReport({
        currentUtr: player.currentUTR,
        graduationYear: player.graduationYear,
        gender: player.gender,
        schools,
        view,
        planUtr,
        projectionInput,
      }),
    [player.currentUTR, player.graduationYear, player.gender, schools, view, planUtr, projectionInput]
  );
}
