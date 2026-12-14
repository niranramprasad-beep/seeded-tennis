// THE roadmap pace check (Niran, 2026-12-12): the player's own goal (the
// Plan UTR they set by hand) against the EXPECTED number at the summer before
// senior year (THE public projection rule, lib/projection-rule.ts), in plain
// words, with exactly one status:
//
//   on-pace   expected is at or above the goal
//   close     expected is up to 0.3 below the goal
//   faster    the goal is more than 0.3 above expected: "Needs a faster
//             pace" (Niran, 2026-12-13; it read "Ahead of the typical pace
//             needed", which sounded like good news), with the yearly gain
//             the goal needs beside the rule's yearly gain at the player's
//             level
//   no-goal   no Plan UTR saved: the expected path only, and a prompt
//   senior    the target date has passed: today's rating is the number and
//             coaches are deciding now
//
// Pure: `today` and `cap` are arguments. lib/pace-check.test.ts covers every
// status. Never "guaranteed", "will" or a percent chance: an expected number
// is an estimate, not a promise.

import type { PlayerGender } from "@/lib/types";
import { formatOwnUtr, formatProjection, projectUtr, projectionYearlyGain } from "@/lib/projection-rule";
import { formatPlayerUtr } from "@/lib/utils";

/** How far below the goal the expected number may sit and still be "Close". */
export const CLOSE_GAP_UTR = 0.3;

export type PaceStatus = "on-pace" | "close" | "faster" | "no-goal" | "senior";

export interface PaceCheck {
  status: PaceStatus;
  /** The status in words, shown alone at the top of the roadmap. */
  title: string;
  /** One sentence under it. */
  detail: string;
  /** The expected number at the summer before senior year (projectUtr's
   * `shown`), or today's rating once that date has passed. */
  expected: number;
  /** The goal as saved, or null. */
  goal: number | null;
  /** UTR a year the goal needs from today's rating (status "faster"). */
  neededPerYear: number | null;
  /** The rule's yearly gain at today's rating (status "faster"). */
  typicalPerYear: number | null;
}

const PAST_TITLE = "Coaches are deciding now";

/** "1.1" — a yearly gain to one decimal. */
function perYear(v: number): string {
  return (Math.round(v * 10) / 10).toFixed(1);
}

/** Null without a usable rating today. */
export function paceCheck(input: {
  currentUtr: number | null | undefined;
  /** The Plan UTR as saved, or null. */
  goalUtr: number | null | undefined;
  graduationYear: number;
  gender: PlayerGender;
  /** projectionCaps for this gender, from the server. */
  cap: number | null;
  today: Date;
}): PaceCheck | null {
  const p = projectUtr({
    currentUtr: input.currentUtr,
    graduationYear: input.graduationYear,
    gender: input.gender,
    today: input.today,
    cap: input.cap,
  });
  if (!p) return null;
  const current = input.currentUtr as number;
  const summer = `summer ${p.targetYear}`;
  const goal =
    input.goalUtr != null && Number.isFinite(input.goalUtr) && input.goalUtr > 0 ? input.goalUtr : null;
  const base = { expected: p.shown, goal, neededPerYear: null, typicalPerYear: null };

  if (p.targetPassed) {
    return {
      ...base,
      status: "senior",
      title: PAST_TITLE,
      detail: `The summer before senior year has passed, so your number is your UTR today, ${formatPlayerUtr(current)}.`,
    };
  }

  const expectedText = formatProjection(p);
  if (goal == null) {
    return {
      ...base,
      status: "no-goal",
      // The number itself is the line above the status ("Recruiting UTR 7.9
      // (5.95 today)"), so the title says only what kind of number it is.
      title: `Projected for ${summer}`,
      detail: "Set a goal to see if you're on pace for it.",
    };
  }

  const goalText = formatOwnUtr(goal);
  // Both as printed, in hundredths, so the status matches what is on screen.
  const gap = Math.round(goal * 100) - Math.round(p.shown * 100);
  if (gap <= 0) {
    return {
      ...base,
      status: "on-pace",
      title: "On pace",
      detail:
        Math.round(goal * 100) <= Math.round(current * 100)
          ? `You've already reached your goal of ${goalText}. Set a higher one.`
          : `Your Recruiting UTR for ${summer} is ${expectedText}, at or above your goal of ${goalText}.`,
    };
  }
  if (gap <= Math.round(CLOSE_GAP_UTR * 100)) {
    return {
      ...base,
      status: "close",
      title: "Close",
      detail: `Your Recruiting UTR for ${summer} is ${expectedText}, ${formatOwnUtr(gap / 100)} below your goal of ${goalText}.`,
    };
  }
  const needed = (goal - current) / p.yearsLeft;
  const typical = projectionYearlyGain(current, input.gender);
  return {
    ...base,
    status: "faster",
    neededPerYear: needed,
    typicalPerYear: typical,
    title: "Needs a faster pace",
    detail: `Your goal needs about ${perYear(needed)} a year. Typical at your level is about ${perYear(typical)}.`,
  };
}
