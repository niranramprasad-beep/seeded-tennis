// /plan's small note under the chart: "Your last 12 months: +0.38" (Niran,
// 2026-12-13). It replaced the profile card's "your pace" tile ("+0.38 a
// year"), which read like a forecast beside the expected path. This is only
// what happened: today's rating minus the logged rating the pace window
// picks (lib/fit loggedPaceFor: the one closest to a year ago, else to six
// months ago), over the real number of months between them. Nothing is
// annualised and nothing is projected from it.
//
// Hidden (null) with fewer than two logged ratings, or when no logged rating
// is 5 to 13 months old: there is no honest "last N months" to state.

import { loggedPaceFor, utrHistoryFromEntries } from "@/lib/fit";

export function lastMonthsNote(input: {
  currentUtr: number | null | undefined;
  entries: readonly { utr: number; recordedAt: string }[] | null | undefined;
  now?: Date;
}): string | null {
  const { currentUtr, entries } = input;
  if (currentUtr == null || !entries || entries.length < 2) return null;
  const pace = loggedPaceFor({ currentUtr, history: utrHistoryFromEntries(entries), now: input.now ?? new Date() });
  if (!pace) return null;
  const change = Math.round((currentUtr - pace.from.utr) * 100) / 100;
  const amount = change === 0 ? "no change" : `${change < 0 ? "−" : "+"}${Math.abs(change).toFixed(2)}`;
  // loggedPaceFor counts months with a fraction (a rating from April 12 is
  // 8.03 months before December 13): the note says whole months.
  return `Your last ${Math.round(pace.months)} months: ${amount}`;
}
