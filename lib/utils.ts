import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * THE formatter for a player's own rating — logged, current, typed, in a
 * chip, a chart label, an input, a coach email or an export. Always two
 * decimals: 5.95, 5.80, 9.00.
 *
 * UTR is published to two decimals, and `utr_entries.utr` / `profiles.
 * current_utr` are numeric(4,2). Rounding one to a single decimal is not a
 * display choice, it is a different rating: 5.95 printed as "6.0" on the
 * school page, the tournament checker and — worst — the subject line of a
 * coach email a minor signs ("UTR 6.0 (self-reported)"). Guarded by
 * lib/player-utr-format.test.ts.
 *
 * Estimates (the projection to the summer before senior year, team ranges)
 * are a different kind of number and use `formatUtrEstimate` — see
 * docs/DECISIONS.md, 2026-11-18.
 */
export function formatPlayerUtr(value: number): string {
  return value.toFixed(2);
}

/**
 * A PLAYER's rating that Seeded projected rather than one they logged: the
 * Recruiting UTR for the summer before senior year. One decimal, as the public
 * site prints the same projection (lib/projection-rule.ts formatProjection;
 * Niran, 2026-12-12: "to one decimal"). It replaced D6's two decimals
 * (2026-11-30), which printed the same number "7.40" in the app and "7.4"
 * on the public site. The rule rounds to 0.1 where it is made, so nothing is
 * lost. A player's own logged rating stays exact (`formatPlayerUtr`); a
 * TEAM's estimate is `formatTeamEstimate`.
 */
export function formatUtrEstimate(value: number): string {
  return value.toFixed(1);
}

/**
 * A tournament draw's average UTR, as the tournament checker prints it: one
 * decimal. It is neither one player's rating nor a team's, so D6's
 * two-decimal rule for player ratings does not reach it.
 */
export function formatDrawUtr(value: number): string {
  return value.toFixed(1);
}

/**
 * THE formatter for a TEAM's number — its floor, middle or top (Niran,
 * 2026-11-27): the whole number only, "10.xx", like every college player's
 * rating on a roster. A checked team's top is its best player's exact
 * rating and its middle can be one player's (a median), so an exact team
 * number would undo the roster banding. Only what is printed is banded.
 * Never print a floor, middle or top any other way, nor a distance to one.
 * (The AVERAGE prints exactly, and so does a gap to it: formatTeamAverage.)
 */
export function formatTeamUtr(value: number): string {
  return `${Math.floor(value)}.xx`;
}

/**
 * A team's banded floor-to-top range: "9.xx–11.xx", or just "8.xx" when the
 * floor and top share a whole number, so the page never reads "8.xx–8.xx"
 * (Niran, 2026-11-29). Built on formatTeamUtr, so nothing exact prints.
 */
export function formatTeamUtrRange(min: number, max: number): string {
  const lo = formatTeamUtr(min);
  const hi = formatTeamUtr(max);
  return lo === hi ? lo : `${lo}\u2013${hi}`;
}

/**
 * THE formatter for a team's AVERAGE — `utrRange.mean`, the arithmetic mean
 * of the reliable ratings on the checked roster (team_ranges.mean, 056). It
 * is the one team number printed exactly, to two decimals (Niran,
 * 2026-11-29): a mean is no single player's rating, so it gives none away.
 * Floor, middle and top still go through formatTeamUtr. Pass nothing but a
 * mean here, or a rating derived from the mean alone: the rating a label
 * starts at, mean − 0.5 or − 1.5 (lib/school-fit.ts labelStartsAt;
 * lib/fit-words.test.ts checks the call sites).
 */
export function formatTeamAverage(mean: number): string {
  return mean.toFixed(2);
}

/**
 * THE formatter for an UNCHECKED team's estimate — the legacy catalog's
 * `avgRosterUTR` / `minCompetitiveUTR` for a school with no `utrRange`
 * (Niran, 2026-11-29). Those numbers are Seeded's own estimates, not any
 * player's rating, so banding them "10.xx" like a checked roster would dress
 * a guess as a read figure. One decimal, like every other estimate
 * (`formatUtrEstimate`), and always printed with an "est." label. Never pass
 * a checked team's floor, middle, top or mean here: a checked team's numbers
 * are players' ratings and go through formatTeamUtr / formatTeamAverage
 * (lib/fit-words.test.ts checks the call sites).
 */
export function formatTeamEstimate(value: number): string {
  return value.toFixed(1);
}

/**
 * THE formatter for a UTR Seeded COMPUTED as a target — a plan checkpoint on
 * the line to the goal, the "Estimate" at the player's own pace, the planning
 * value a "We plan with …" sentence names. Rounded to the nearest 0.05 and
 * printed at two decimals: 6.59 → "6.60", 7.12 → "7.10", 8.1 → "8.10".
 *
 * A straight line between two ratings lands on hundredths no one will ever
 * be asked to hit ("6.59 by Jun '27"); 0.05 is as fine as a target means.
 * Display only — the stored and compared value is untouched, so no band
 * moves. A rating the player LOGGED or TYPED (their goal included) keeps its
 * exact two decimals through `formatPlayerUtr`. The one-decimal estimate in
 * ProjectionNote and team ranges stays `formatUtrEstimate` (DECISIONS
 * 2026-11-18). Guarded by lib/target-utr-format.test.ts.
 */
export function formatTargetUtr(value: number): string {
  // toFixed(6) first: 6.575 * 20 is 131.49999999999997 in floating point.
  return (Math.round(Number((value * 20).toFixed(6))) / 20).toFixed(2);
}

/**
 * A plan checkpoint. Every checkpoint is a target (formatTargetUtr) except
 * the last one, which IS the player's goal — the number they typed — so it
 * prints exactly as typed and a chart never reads "8.75" beside "your goal
 * of 8.73".
 */
export function formatCheckpointUtr(value: number, goalValue?: number | null): string {
  return goalValue != null && value === goalValue ? formatPlayerUtr(value) : formatTargetUtr(value);
}

/**
 * THE formatter for a UTR pace — how fast a rating moves. Two decimals, "a
 * year", and signed by default: "+1.45 a year", "−0.10 a year". Unsigned
 * for a pace something NEEDS: "needs about 2.25 a year".
 *
 * Re-exported from lib/fit.ts, which owns the one pace number every screen
 * prints (playerPacePerYear). It lives here only because lib/school-fit.ts
 * needs it too and cannot import lib/fit.ts (fit imports school-fit). Until
 * 2026-11-19 the same player read "+1.45 last 6 months", "+1.5/yr" and
 * "needs 2.25 a year" on three screens (PR D, D1). Guarded by
 * lib/pace-honesty.test.ts.
 */
export function formatPacePerYear(perYear: number, options: { signed?: boolean } = {}): string {
  const v = Math.round(perYear * 100) / 100;
  const abs = Math.abs(v).toFixed(2);
  if (options.signed === false) return `${abs} a year`;
  return `${v < 0 ? "−" : "+"}${abs} a year`;
}

/** Picks between the two by what the number IS — for a value that is an
 * estimate before the summer before senior year and the player's real
 * rating after it (lib/fit.ts `RecruitingTimeUtr.isProjected`). */
export function formatUtrFor(value: number, isEstimate: boolean): string {
  return isEstimate ? formatUtrEstimate(value) : formatPlayerUtr(value);
}

/** @deprecated Use `formatPlayerUtr`. Kept as an alias so existing callers
 * get the same two-decimal rule instead of the old "9.0" / "9.50" mix. */
export const formatUTR = formatPlayerUtr;

/** True when this is a UTR somebody actually entered.
 *
 * `currentUTR <= 0` is this codebase's convention for "not logged yet"
 * (lib/fit.ts:94, explainSchoolFit's note, lib/data/user.ts). Use this
 * wherever a rating is DISPLAYED, so an unknown one reads "Not tracked"
 * instead of "0.0" — which would be a different invented number, not an
 * improvement on 7.0. */
export function hasRealUtr(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/** `formatUTR` for display: the number when it is real, "Not tracked"
 * otherwise. */
export function formatUtrOrNotTracked(value: number | null | undefined): string {
  return hasRealUtr(value) ? formatPlayerUtr(value) : "Not tracked";
}

/** What a UTR input starts with: the player's rating at two decimals (the
 * chip beside it says "5.80"; the input said "5.8" — C19), or empty when
 * there is none, so the 0 sentinel never appears as "0.00" in a field. */
export function utrInputValue(value: number | null | undefined): string {
  return hasRealUtr(value) ? formatPlayerUtr(value) : "";
}

export function monthsBetween(from: Date, to: Date): number {
  return Math.max(
    0,
    (to.getFullYear() - from.getFullYear()) * 12 +
      (to.getMonth() - from.getMonth())
  );
}

// Guards the coach-outreach "To" field: the recipient is typed by the user
// (Seeded stores no coach contacts — P0-3), so this is the only thing between
// a typo and a Gmail compose window addressed to nobody. Deliberately a
// shape check, not RFC 5322 — it exists to catch "coach@" and "no spaces
// allowed", and nothing client-side can tell us an address really exists.
const EMAIL_SHAPE = /^[^\s@,;]+@[^\s@,;.]+(\.[^\s@,;.]+)+$/;

export function isValidEmailAddress(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 254 && EMAIL_SHAPE.test(trimmed);
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/** "1 match", "2 matches", "0 matches". The one way a count meets a noun —
 * "1 matches logged" shipped because every screen hand-rolled its own
 * `${n} …s`. Pass both forms: English plurals are not a suffix rule
 * ("match"/"matches", "entry"/"entries"). */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${pluralNoun(n, one, many)}`;
}

/** The noun alone, for when the count is rendered separately (a stat tile's
 * big number and its label): "1" + "coach emailed this week". */
export function pluralNoun(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}
