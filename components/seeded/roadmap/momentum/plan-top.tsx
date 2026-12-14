"use client";

import Link from "next/link";
import { Num, NumText } from "@/components/seeded/ui/num";
import { Pill, type PillTone } from "@/components/seeded/ui/pill";
import { SeededButton, seededLinkButtonClass } from "@/components/seeded/ui/button";
import { GOAL_PACE_CHIP, type GoalPaceStatus } from "@/lib/plan-momentum";
import { formatPlayerUtr } from "@/lib/utils";

const CHIP_TONE: Record<GoalPaceStatus, PillTone> = {
  senior: "neutral",
  "no-goal": "neutral",
  reached: "green",
  "no-pace": "neutral",
  "on-goal-pace": "green",
  "behind-goal-pace": "gold",
};

/**
 * The top of /plan (Niran, 2026-12-14): one status chip, the headline
 * "5.96 today. 9.47 by senior summer." with the goal in green, one line for
 * the next checkpoint, and two buttons. Every number is handed in from
 * lib/plan-momentum.ts; nothing is worked out here.
 */
export function PlanTop({
  status,
  currentUtr,
  goalUtr,
  nextLine,
  note,
  canEditGoal,
  onChangeGoal,
  quiet = false,
}: {
  status: GoalPaceStatus;
  currentUtr: number;
  /** The saved Plan UTR, or null. */
  goalUtr: number | null;
  /** "Next checkpoint: 6.14 by Dec 31, 2026 · …". Null when there is none. */
  nextLine: string | null;
  /** The line shown when there is no next checkpoint to state. */
  note: string | null;
  /** False for a parent: they read the plan and cannot change the goal. */
  canEditGoal: boolean;
  onChangeGoal: () => void;
  /** True while the goal card holds an unsaved goal: its "Save goal" is the
   * one green button then, so the buttons here are plain. */
  quiet?: boolean;
}) {
  const chip = GOAL_PACE_CHIP[status];
  const today = formatPlayerUtr(currentUtr);
  const hasGoal = goalUtr != null;
  return (
    <section aria-labelledby="plan-headline">
      {chip && (
        <Pill tone={CHIP_TONE[status]} className="h-7 px-3 text-[13px]">
          {chip}
        </Pill>
      )}
      <p id="plan-headline" className="mt-3 font-seeded text-[28px] font-bold leading-[1.1] tracking-[-0.02em] text-balance text-ink sm:text-4xl">
        <Num>{today}</Num> today.{" "}
        {status === "senior" ? (
          "Coaches are deciding now."
        ) : status === "no-goal" ? (
          "Set a goal for senior summer."
        ) : status === "reached" ? (
          <>
            You reached your goal of <Num className="text-grass">{formatPlayerUtr(goalUtr as number)}</Num>.
          </>
        ) : (
          <>
            <Num className="text-grass">{formatPlayerUtr(goalUtr as number)}</Num> by senior summer.
          </>
        )}
      </p>
      {(nextLine ?? note) && (
        <p className="mt-2 text-[15px] text-stone">
          <NumText text={(nextLine ?? note) as string} />
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {canEditGoal && status !== "senior" && (
          <SeededButton variant={quiet || (hasGoal && status !== "reached") ? "secondary" : "primary"} onClick={onChangeGoal}>
            {hasGoal ? "Change goal" : "Set a goal"}
          </SeededButton>
        )}
        <Link href="/matches" className={seededLinkButtonClass(!quiet && hasGoal && status !== "reached" && canEditGoal ? "primary" : "secondary")}>
          Log a result
        </Link>
      </div>
    </section>
  );
}
