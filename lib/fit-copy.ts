import type { SchoolLite } from "@/lib/types";
import type { BandCounts, FitReport, RecruitingTimeUtr } from "@/lib/fit";
import { PLANNING_PACE_CAP_PER_YEAR, formatPacePerYear, isUsableUtr, projectionTargetLabel } from "@/lib/fit";
import { GOOD_MATCH_GAP_UTR, SCHOOL_FIT_BAND_LABEL as SCHOOL_FIT_LABELS, STRETCH_GAP_UTR, fitGap, teamGapPhrase, type FitTeam } from "@/lib/school-fit";
import { formatPlayerUtr, formatTeamAverage, formatTeamEstimate, formatTeamUtr, formatTeamUtrRange, formatUtrEstimate, formatUtrFor, hasRealUtr, plural, pluralNoun } from "@/lib/utils";

// The words that sit next to the fit counts — the homepage calculator's
// button, the zero state when nothing is in range, the fit report's headline
// and the "above / below the team average" phrasing. Pure functions, so the
// tests (lib/honest-zero-state.test.ts) read exactly what a screen prints.
//
// WHY (owner's audit, 2026-11-21, A-001/A-002/A-006/A-007). The homepage
// card showed "0 / 0 / 0" with a button reading "See my — schools", the
// button's number counted Reach as well as Target and Likely in nobody's
// head but the code's, the fit report led with a projection instead of
// today, and "Gap to team average +0.3" left a family to work out which way
// the sign went.
//
// "IN RANGE" = Target + Likely, never Reach. That is FitReport.inRange's
// definition (lib/fit.ts) and every count here uses it, so the homepage
// button, the zero state and the fit report headline cannot disagree on what
// the phrase means.

/** Target + Likely — the one meaning of "in range" (FitReport.inRange). */
function inRangeCount(counts: Pick<BandCounts, "target" | "likely">): number {
  return counts.target + counts.likely;
}

export interface ClosestProgram {
  slug: string;
  name: string;
  /** fitGap: the program's team number minus the player's UTR. Always more
   *  than GOOD_MATCH_GAP_UTR — anything nearer is already in range. */
  gap: number;
  /** "0.80 below the team average of 10.20" (teamGapPhrase). */
  relation: string;
}

/**
 * The program nearest to being in range for `utr`: the smallest gap (fitGap,
 * the team number on the row minus the rating) that is still more than
 * GOOD_MATCH_GAP_UTR, so the program is a Stretch or a Long shot. A program
 * with no usable team number is skipped — one is never invented to fill it
 * in. Ties go to the name first alphabetically, so the answer does not
 * depend on catalogue order. Null without a real UTR.
 */
export function closestProgramAbove(
  utr: number | null | undefined,
  schools: readonly (Pick<SchoolLite, "slug" | "shortName"> & FitTeam)[]
): ClosestProgram | null {
  if (!hasRealUtr(utr)) return null;
  let best: ClosestProgram | null = null;
  for (const school of schools) {
    if (!Number.isFinite(school.avgRosterUTR) || school.avgRosterUTR <= 0) continue;
    const gap = fitGap(utr, school);
    if (gap <= GOOD_MATCH_GAP_UTR) continue;
    if (!best || gap < best.gap || (gap === best.gap && school.shortName.localeCompare(best.name) < 0)) {
      best = { slug: school.slug, name: school.shortName, gap, relation: teamGapPhrase(utr, school) };
    }
  }
  return best;
}


/**
 * "None of our 24 women's programs are in range at 9.40 yet. Closest:
 * Florida, 0.80 below the team average of 10.20." Null without a real UTR —
 * the no-UTR screens keep their own honest prompt and never get this
 * sentence.
 *
 * `utr` is the rating `closest` was measured from.
 */
export function nothingInRangeSentence(input: {
  /** The programs the labels were judged over — the real catalogue count. */
  programCount: number;
  /** "women's" / "men's" when that list is one gender's programs. */
  programLabel?: string | null;
  utr: number | null | undefined;
  closest: ClosestProgram | null;
}): string | null {
  const { programCount, programLabel, utr, closest } = input;
  if (!hasRealUtr(utr)) return null;
  const noun = programLabel ? `${programLabel} ${pluralNoun(programCount, "program", "programs")}` : pluralNoun(programCount, "program", "programs");
  const none = `None of our ${programCount} ${noun} ${programCount === 1 ? "is" : "are"} in range at ${formatPlayerUtr(utr)} yet.`;
  if (!closest) return none;
  return `${none} Closest: ${closest.name}, ${closest.relation}.`;
}

/** "See my 3 schools in range" / "See my 1 school in range" — in range =
 * Good match + Safe bet. Only for a count of at least one — zero gets the
 * zero state instead. */
export function inRangeButtonLabel(inRange: number): string {
  return inRange === 1 ? "See my 1 school in range" : `See my ${inRange} schools in range`;
}

export const SEE_ALL_PROGRAMS = { label: "See all programs", href: "/schools" } as const;

/** What the card says when the typed number is not a UTR at all. */
export const UTR_RANGE_NOTE = "UTRs run from 1.00 to 16.50. Enter one in that range to see your counts.";

export type HeroFitCta = (
  /** No usable UTR typed: no counts, a plain button, and a prompt. */
  | { kind: "no-utr"; showCounts: false; label: string; note: string }
  /** At least one Good match or Safe bet in the counts shown. */
  | { kind: "button"; showCounts: true; label: string }
  /** Nothing in range in the counts shown: the zero sentence and a link to
   *  every program. The tiles show only when some count is non-zero (never
   *  0 / 0 / 0). */
  | { kind: "zero"; showCounts: boolean; sentence: string; link: typeof SEE_ALL_PROGRAMS }
) & {
  /** "By summer 2028, est.: 8 in range." under the tiles when they are the
   *  summer estimate, so the tiles say which date they are. Null otherwise. */
  projectedNote: string | null;
};

/**
 * What the homepage calculator shows under its inputs (A-001, A-002): the
 * Safe bet / Good match / Stretch tiles or not, the button or the zero state,
 * and the line naming the tiles' date.
 *
 * `counts` are the counts the fit report the button opens shows first
 * (report.counts): the summer estimate while one is projected, today's once
 * the summer has begun. `projectedYear` is that summer's year when the counts
 * are the estimate, else null. The tiles, the button and the line all read
 * the same counts (Niran, 2026-11-30, D5): until then the tiles were today's
 * counts under a line giving the summer's, "Stretch 37 · Good match 18 · Safe
 * bet 56" over "By summer 2027, est.: 98 in range".
 */
export function heroFitCta(input: {
  counts: BandCounts | null | undefined;
  projectedYear?: number | null;
  utr: number | null | undefined;
  schools: readonly (Pick<SchoolLite, "slug" | "shortName"> & FitTeam)[];
  programLabel?: string | null;
}): HeroFitCta {
  const { counts, utr, schools, projectedYear } = input;
  if (hasRealUtr(utr) && !isUsableUtr(utr)) {
    return { kind: "no-utr", showCounts: false, label: "See my schools", note: UTR_RANGE_NOTE, projectedNote: null };
  }
  if (!counts || !hasRealUtr(utr)) {
    return { kind: "no-utr", showCounts: false, label: "See my schools", note: "Add a UTR to see your counts.", projectedNote: null };
  }
  const inRange = inRangeCount(counts);
  const showCounts = counts.reach + counts.target + counts.likely > 0;
  const projectedNote =
    projectedYear != null && showCounts ? `By ${projectionTargetLabel(projectedYear)}, est.: ${inRange} in range.` : null;
  if (inRange > 0) return { kind: "button", showCounts: true, label: inRangeButtonLabel(inRange), projectedNote };
  const sentence = nothingInRangeSentence({
    programCount: schools.length,
    programLabel: input.programLabel,
    utr,
    closest: closestProgramAbove(utr, schools),
  }) as string;
  return {
    kind: "zero",
    showCounts,
    sentence,
    link: SEE_ALL_PROGRAMS,
    projectedNote,
  };
}

/**
 * Where the headline's pace comes from, said in its parenthesis:
 *  - the player's own logged pace, under the cap → "your pace so far", or
 *    "your player's pace so far" on a parent's screen (the pace is the
 *    player's, never the reader's);
 *  - their own pace was faster and is capped at 1.5 → "our planning limit";
 *  - no logged pace, the default growth assumption → "our default assumption".
 */
export function headlinePaceSource(
  utr: Pick<RecruitingTimeUtr, "source" | "pace">,
  audience: "player" | "parent"
): string {
  if (utr.source === "logged-pace") {
    if (utr.pace && utr.pace.perYear > PLANNING_PACE_CAP_PER_YEAR) return "our planning limit";
    return audience === "parent" ? "your player's pace so far" : "your pace so far";
  }
  return "our default assumption";
}

/**
 * The fit report's headline (A-006): today first, then what the planning
 * pace could make it by the summer before senior year.
 *
 *   "Today, 2 programs are in range. If you gain about 1.00 UTR a year (our
 *    default assumption), that could be 6 by summer 2028."
 *
 * Both counts are labelled with their date, so neither is read as the other
 * whichever view the tabs below show. `{pace}` is report.utr
 * .planningPacePerYear — min(own pace, PLANNING_PACE_CAP_PER_YEAR), or the
 * default assumption — and the parenthesis says which (headlinePaceSource).
 * The projected count is report.recruitingInRange, the same projection the
 * bands use; nothing is projected here.
 *
 * Only the first sentence when there is no projection (the summer has
 * begun), when the planning pace is flat or falling (the projection holds at
 * today), or when the projected count is 0 too (the zero state below says
 * what is closest instead of "that could be 0").
 */
export function fitReportHeadline(
  report: Pick<FitReport, "todayInRange" | "recruitingInRange" | "utr">,
  audience: "player" | "parent"
): string {
  const n = report.todayInRange;
  const m = report.recruitingInRange;
  // "No program is in range today", never "0 programs" (final-check A4).
  const today =
    n === 0 ? "Today, no program is in range." : `Today, ${plural(n, "program", "programs")} ${n === 1 ? "is" : "are"} in range.`;
  if (!headlineProjects(report)) return today;
  const pace = report.utr.planningPacePerYear as number;
  const perYear = formatPacePerYear(pace, { signed: false }).replace(/ a year$/, "");
  const who = audience === "parent" ? "your player gains" : "you gain";
  return `${today} If ${who} about ${perYear} UTR a year (${headlinePaceSource(report.utr, audience)}), that could be ${m} by ${projectionTargetLabel(report.utr.year)}.`;
}

/** Whether fitReportHeadline adds its "that could be {m} by summer …" half. */
function headlineProjects(report: Pick<FitReport, "recruitingInRange" | "utr">): boolean {
  const pace = report.utr.planningPacePerYear;
  return report.utr.isProjected && pace != null && pace > 0 && report.recruitingInRange > 0;
}

/**
 * The fit report's lead (final-check A4). fitReportHeadline, except when
 * nothing is in range today AND the headline would add no projection
 * (nothing by the summer either, or no projection at all): then the
 * homepage hero's zero sentence — the catalogue count, the closest
 * program and its gap to the team average (nothingInRangeSentence, the
 * same helper heroFitCta uses). It used to read "Today, 0 programs are in
 * range." over "By summer 2027: 0 Target and 0 Likely." and "0 today → 0".
 * `zero.utr` is TODAY's rating, as nothingInRangeSentence requires.
 */
export function fitReportLead(
  report: Pick<FitReport, "todayInRange" | "recruitingInRange" | "utr">,
  audience: "player" | "parent",
  zero: Parameters<typeof nothingInRangeSentence>[0]
): string {
  if (report.todayInRange === 0 && !headlineProjects(report)) {
    const sentence = nothingInRangeSentence(zero);
    if (sentence) return sentence;
  }
  return fitReportHeadline(report, audience);
}

export type FitTabBand = "reach" | "target" | "likely" | "out-of-range";

/**
 * The band tab the fit report opens on: the first non-empty one, in-range
 * bands first — Target, Likely, Reach, then Out of range — so it never opens
 * on an empty Target tab when every program is Out of range (A4).
 */
export function defaultFitTab(counts: Pick<BandCounts, "reach" | "target" | "likely" | "outOfRange">): FitTabBand {
  if (counts.target > 0) return "target";
  if (counts.likely > 0) return "likely";
  if (counts.reach > 0) return "reach";
  if (counts.outOfRange > 0) return "out-of-range";
  return "target";
}

/** What an empty label tab says, in words (A4) — the label's rule (the gap
 *  to the team average, lib/school-fit.ts) and that no program in the list
 *  has it at this rating. */
export function emptyBandSentence(band: FitTabBand): string {
  const good = GOOD_MATCH_GAP_UTR.toFixed(1);
  const stretch = STRETCH_GAP_UTR.toFixed(1);
  switch (band) {
    case "target":
      return `No program is a Good match: no team average is above this rating by ${good} or less.`;
    case "likely":
      return "No program is a Safe bet: this rating is below every team average.";
    case "reach":
      return `No program is a Stretch: no team average is above this rating by more than ${good} and up to ${stretch}.`;
    case "out-of-range":
      return `No program is a Long shot: no team average is more than ${stretch} above this rating.`;
  }
}

/**
 * The RANGE BAR's tooltip words, and only that: which side of the team's
 * drawn middle the marker sits on — "below the team middle (9.xx)". It
 * describes the picture; it decides and explains no label (the label's own
 * sentence is teamGapPhrase, the gap to the team average).
 *
 * "middle" is a checked roster's median (lib/catalog/merge.ts); "average"
 * the legacy estimate's. The line prints as a whole number, never the exact
 * distance to it (a median is one player's rating; Niran, 2026-11-27), or to
 * one decimal and labelled "est." for an unchecked team's estimate.
 */
function teamLineRelation(
  rating: number,
  line: number,
  which: "average" | "middle",
  estimated = false
): string {
  const estimatedLine = estimated ? line : null;
  const shown = estimatedLine != null ? `est. ${formatTeamEstimate(estimatedLine)}` : formatTeamUtr(line);
  // An estimate is compared as printed (one decimal), like the label's own
  // rule (teamFitNumber), so the tooltip's side never contradicts the label.
  const compared = estimatedLine != null ? Number(formatTeamEstimate(estimatedLine)) : line;
  return `${rating >= compared - 1e-9 ? "at or above" : "below"} the team ${which} (${shown})`;
}

// ---------------------------------------------------------------------
// WHICH RATING A NUMBER IS (final-check A1/A2, 2026-11-21)
//
// The same school showed "You 8.20 · 2.3 below the team average" on Plan and
// "8.7 · 1.8 below average" on its own page and on the Schools list: one was
// today's rating, the other the summer estimate, and neither said so. Every
// rating printed next to a team line now carries its basis, in one
// vocabulary, from here:
//   - "today"                        — the rating the player logged
//   - "by summer 2027, estimate"     — the fit report's projection
//   - "by summer 2027, your plan"    — the Plan UTR the player set
//     (2026-11-27; it replaced the "what if" slider's "what-if" basis)
// The year is always the report's own (report.utr.year) — never a
// hardcoded one.
// ---------------------------------------------------------------------

export type RatingBasis =
  | { kind: "today" }
  | { kind: "estimate"; year: number }
  /** The Plan UTR the player set, for the summer before senior year. */
  | { kind: "plan"; year: number };

/** The basis of a fit report's rating: the player's plan when the report
 *  was judged on it (utr.source "plan"), the estimate when it is
 *  projected, today's rating otherwise. */
export function basisOfReportUtr(utr: Pick<RecruitingTimeUtr, "isProjected" | "year" | "source">): RatingBasis {
  if (utr.source === "plan") return { kind: "plan", year: utr.year };
  return utr.isProjected ? { kind: "estimate", year: utr.year } : { kind: "today" };
}

/** "today" · "by summer 2027, estimate" · "by summer 2027, your plan". */
export function ratingBasisLabel(basis: RatingBasis): string {
  if (basis.kind === "today") return "today";
  if (basis.kind === "estimate") return `by ${projectionTargetLabel(basis.year)}, estimate`;
  return `by ${projectionTargetLabel(basis.year)}, your plan`;
}

/** A rating printed the way its basis is: a logged rating or a plan at two
 *  decimals, an estimate at one (lib/utils.ts, C10). */
function formatRatingForBasis(value: number, basis: RatingBasis): string {
  return basis.kind === "estimate" ? formatUtrEstimate(value) : formatPlayerUtr(value);
}

/** "You 8.20 today" · "Bailey 8.7 by summer 2027, estimate". Null without a
 *  real rating — the caller shows "Not tracked" or its own prompt. */
export function ratingWithBasis(value: number | null | undefined, basis: RatingBasis, who = "You"): string | null {
  if (!hasRealUtr(value)) return null;
  // It starts a sentence or a caption: "Your player 8.7 …", never "your player".
  return `${capitalizeFirst(who)} ${formatRatingForBasis(value, basis)} ${ratingBasisLabel(basis)}`;
}

function capitalizeFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * "You 8.20 today: 1.77 below the team average of 9.97" — the gap fit is
 * judged on (teamGapPhrase), said with the rating it was measured from.
 * Null without a real rating.
 */
export function teamGapSentence(
  value: number | null | undefined,
  basis: RatingBasis,
  school: FitTeam,
  opts: { who?: string } = {}
): string | null {
  const head = ratingWithBasis(value, basis, opts.who ?? "You");
  if (head == null || !hasRealUtr(value)) return null;
  return `${head}: ${teamGapPhrase(value, school)}`;
}

// ---------------------------------------------------------------------
// THE RATING EACH FIT SCREEN JUDGES AND PRINTS (verifier MEDIUM 1)
//
// The A1/A2 wiring used to be assembled on each screen — `whatIfBasis(…) ??
// basisOfReportUtr(…)` in two places, `teamGapSentence(todayUtr, …)` in
// another — and a source regex was all that held it. Nine mutations of that
// wiring survived, the original A1 bug among them. Every screen now asks
// these pure functions, and lib/final-check-a.test.ts tests them with the
// plan / estimate / today / sentinel cases.
// ---------------------------------------------------------------------

/** The rating the labels on a screen were judged on, and which one it is. */
export interface JudgingRating {
  utr: number;
  basis: RatingBasis;
}

/**
 * THE judging rating for a fit screen: the fit report's value, labelled
 * with its basis — the player's plan, the estimate, or today. The report
 * says which itself (utr.source), so no screen assembles the label. Null
 * without a report or a real rating.
 */
export function judgingRatingFor(input: {
  report: { utr: Pick<RecruitingTimeUtr, "value" | "isProjected" | "year" | "source"> } | null | undefined;
}): JudgingRating | null {
  const utr = input.report?.utr;
  if (!utr || !hasRealUtr(utr.value)) return null;
  return { utr: utr.value, basis: basisOfReportUtr(utr) };
}

/** Today's real rating or null — the ONLY number "today" may print. */
export function todayRatingFor(currentUtr: number | null | undefined): number | null {
  return hasRealUtr(currentUtr) ? currentUtr : null;
}

/**
 * The line under the fit sentence on /schools' expanded row and on the
 * school page (its "UTR" row): today's gap,
 * when the label was judged on a different rating (the plan or the
 * estimate) — "You 8.20 today: 1.77 below the team average of 9.97". The
 * judging rating's own gap is the fit sentence above it
 * (fitComparisonSentence), so it is not repeated here. Empty when the label
 * was judged on today's rating.
 */
export function whyBandGapLines(
  judging: JudgingRating | null,
  todayUtr: number | null,
  school: FitTeam,
  who = "You"
): string[] {
  if (todayUtr == null || !hasRealUtr(todayUtr) || !judging || judging.basis.kind === "today") return [];
  const today = teamGapSentence(todayUtr, { kind: "today" }, school, { who });
  return today ? [today] : [];
}

/** One target row's gap on /plan: the judging rating against the team
 *  average, labelled with which rating it is. */
export function targetRowGapSentence(
  judging: JudgingRating | null,
  school: FitTeam,
  band: string | null | undefined
): string {
  const sentence = judging && band && band !== "unverified" ? teamGapSentence(judging.utr, judging.basis, school) : null;
  return sentence ? `${sentence}.` : "Log a UTR to see your gap.";
}

/** "Team 9.xx–11.xx" ("Team 8.xx" when floor and top share a whole number), plus " · average 10.34" for a checked roster with a
 *  mean (utrRange.mean, 056): the one team number printed exactly (Niran,
 *  2026-11-29). Floor and top stay whole numbers. */
export function teamRangeCaption(range: { min: number; max: number }, mean: number | null | undefined = null): string {
  const avg = mean != null ? ` · average ${formatTeamAverage(mean)}` : "";
  return `Team ${formatTeamUtrRange(range.min, range.max)}${avg}`;
}

/** The Schools list's one line under a team's bar (Niran, 2026-11-29): a
 *  checked roster's exact average, "Team avg 13.07"; an unchecked team's
 *  own estimate to one decimal, labelled, "Team est. 10.5" (it is no
 *  player's rating, so it is not banded like one); a checked roster with no
 *  stored mean keeps its median as a whole number, "Team 12.xx". The full
 *  range and the player's own rating moved to the bar's hover tooltip and
 *  the school's page. */
export function schoolsListTeamLine(school: Pick<SchoolLite, "avgRosterUTR" | "utrRange">): string {
  if (!school.utrRange) return `Team est. ${formatTeamEstimate(school.avgRosterUTR)}`;
  const mean = school.utrRange.mean;
  return mean != null ? `Team avg ${formatTeamAverage(mean)}` : `Team ${formatTeamUtr(school.avgRosterUTR)}`;
}

/** "You 8.7 by summer 2027, estimate · team 9.xx–11.xx · average 10.34" —
 *  a range bar's caption. */
export function rangeCaption(
  judging: JudgingRating,
  who: string,
  range: { min: number; max: number },
  mean: number | null | undefined = null
): string {
  const avg = mean != null ? ` · average ${formatTeamAverage(mean)}` : "";
  return `${ratingWithBasis(judging.utr, judging.basis, who)} · team ${formatTeamUtrRange(range.min, range.max)}${avg}`;
}

/** "your 8.5 by summer 2027, estimate" — the rating /plan's Closest schools
 *  measures from, mid-sentence. Null without one. */
export function closestSchoolsMeasuredFrom(judging: JudgingRating | null): string | null {
  if (!judging) return null;
  return `your ${formatRatingForBasis(judging.utr, judging.basis)} ${ratingBasisLabel(judging.basis)}`;
}

/** The range bar tooltip's second line: "You 8.7 by summer 2027, estimate ·
 *  below the team middle (9.xx)". The bar's own words (teamLineRelation). */
export function rangeBarYouLine(input: {
  youLabel: string;
  you: number;
  youIsEstimate: boolean;
  youBasis: string | null | undefined;
  median: number;
  /** A checked roster's middle is a median, not an average. */
  checked?: boolean;
  /** A checked roster's exact average (utrRange.mean). When present the
   *  line compares with it, the number the label is judged on, as printed
   *  ("below the team average (11.42)"); the middle is only a whole number
   *  since 2026-12-05, and a side judged against an exact middle would
   *  give that middle away a hundredth at a time. */
  mean?: number | null;
}): string {
  const basis = input.youBasis ? ` ${input.youBasis}` : "";
  const head = `${input.youLabel} ${formatUtrFor(input.you, input.youIsEstimate)}${basis}`;
  if (input.checked && input.mean != null) {
    const at = Math.round(Number(input.you.toFixed(2)) * 100) >= Math.round(Number(input.mean.toFixed(2)) * 100);
    return `${head} · ${at ? "at or above" : "below"} the team average (${formatTeamAverage(input.mean)})`;
  }
  return `${head} · ${teamLineRelation(input.you, input.median, input.checked ? "middle" : "average", !input.checked)}`;
}

// ---------------------------------------------------------------------
// THE FIT, SAID AS THE COMPARISON IT IS
//
// Every fit explanation states the comparison that decided the label — the
// rating fit was judged on, its gap to the team average on the school's
// row — and then the label (Niran, 2026-11-30): "0.47 below the team average
// of 9.97. Good match." The label name is the pill's own
// (SCHOOL_FIT_BAND_LABEL), so they never differ. Never the word "band".
// ---------------------------------------------------------------------

/** "Your plan UTR (11.50 by summer 2027)" · "Your estimated UTR (9.40 by
 *  summer 2027)" · "Your UTR (9.40)" — and "Avery's …" for a parent. */
function judgingSubject(judging: JudgingRating, who = "You"): string {
  const whose = who === "You" ? "Your" : `${who}'s`;
  const value = formatRatingForBasis(judging.utr, judging.basis);
  if (judging.basis.kind === "plan") return `${whose} plan UTR (${value} by ${projectionTargetLabel(judging.basis.year)})`;
  if (judging.basis.kind === "estimate") return `${whose} estimated UTR (${value} by ${projectionTargetLabel(judging.basis.year)})`;
  return `${whose} UTR (${value})`;
}

/** The label as a sentence names it: the pill's words, with the pill's
 *  "est." mark on a team whose roster isn't checked — "Good match (est.)". */
export function fitLabelText(band: "likely" | "target" | "reach" | "out-of-range", estimated: boolean): string {
  return estimated ? `${SCHOOL_FIT_LABELS[band]} (est.)` : SCHOOL_FIT_LABELS[band];
}

/**
 * "Your plan UTR (9.50 by summer 2027) is 0.47 below the team average of
 * 9.97. Good match."
 *
 * Null without a judging rating or a label (no rating logged): the caller
 * shows its own honest prompt. `band` must be the report's label for this
 * school, so the sentence can never disagree with the pill beside it; the
 * gap is the one that label was decided by (teamGapPhrase).
 *
 * An unchecked team's number is our estimate: "0.50 below the estimated
 * team average of 10.5. Good match (est.)." plus FIT_ESTIMATE_SENTENCE.
 */
export function fitComparisonSentence(
  judging: JudgingRating | null,
  school: FitTeam,
  band: "likely" | "target" | "reach" | "out-of-range" | "unverified" | null | undefined,
  who = "You"
): string | null {
  if (!judging || !band || band === "unverified") return null;
  const estimated = school.utrRange == null;
  const sentence = `${judgingSubject(judging, who)} is ${teamGapPhrase(judging.utr, school)}. ${fitLabelText(band, estimated)}.`;
  return estimated ? `${sentence} ${FIT_ESTIMATE_SENTENCE}` : sentence;
}

/** Said after every label on a team whose roster is not checked. */
export const FIT_ESTIMATE_SENTENCE = "This label is based on our estimate of the team's average: its roster hasn't been checked.";

/**
 * The next step beside a /plan target row: the label above and the rating
 * it starts at — " · Good match at est. 10.0", " · Safe bet at 9.97". `line`
 * is NextBandChange.line (exact for a checked average, "est." for ours).
 *
 * No pace verdict (D2, 2026-11-30: the label decides realism). It said
 * "won't realistically close by Jun 1, 2028" beside a Good match (Niran's
 * sweep, 2026-11-29), then "Good match by …: realistic / not realistic at the
 * pace we plan with", graded from today's rating, so a Long shot could read
 * "realistic" and a Stretch "not realistic" (independent verifier, PR #104).
 */
export function nextTierSuffix(next: { targetBand: "likely" | "target" | "reach" | "out-of-range"; line: string }): string {
  return ` · ${SCHOOL_FIT_LABELS[next.targetBand]} at ${next.line}`;
}

// ---------------------------------------------------------------------
// "BELOW EVERYONE ON THIS ROSTER TODAY" (Niran, 2026-11-30)
//
// A Good match is up to 0.5 below the team average. On 33 of the 202 checked
// teams the lowest reliable rostered player is within 0.5 of the average, so
// a player rated below every reliable player on the roster can still be a
// Good match. The label stays; the expanded Schools row and the school page
// add this one line. Whether it applies is decided in the database
// (migration 057, lib/db/roster.ts loadRosterLowestIfBelow): no client holds
// a roster player's exact rating.
// ---------------------------------------------------------------------

/**
 * Whether a screen should ask at all: a checked team (it has a roster), a
 * Good match label, and a rating the label was judged on. Anything else can
 * never get the line, so it never makes the request.
 */
export function belowRosterApplies(
  school: Pick<SchoolLite, "utrRange" | "programSlug">,
  band: string | null | undefined,
  judging: JudgingRating | null
): boolean {
  return Boolean(school.utrRange && school.programSlug && band === "target" && judging && hasRealUtr(judging.utr));
}

/**
 * "Below everyone on this roster today (lowest 9.xx)." `lowestWhole` is the
 * lowest reliable rostered player's whole number, as the database returned
 * it; the banded number only, like every roster rating. Null when the
 * database said the line does not apply.
 */
export function belowRosterLine(lowestWhole: number | null | undefined): string | null {
  if (lowestWhole == null || !Number.isInteger(lowestWhole) || lowestWhole < 1) return null;
  return `Below everyone on this roster today (lowest ${formatTeamUtr(lowestWhole)}).`;
}
