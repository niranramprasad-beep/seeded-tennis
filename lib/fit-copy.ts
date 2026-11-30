import type { SchoolLite } from "@/lib/types";
import type { BandCounts, FitReport, RecruitingTimeUtr } from "@/lib/fit";
import { PLANNING_PACE_CAP_PER_YEAR, formatPacePerYear, isUsableUtr, projectionTargetLabel } from "@/lib/fit";
import { PLAN_STRETCH_GAP_UTR, SCHOOL_FIT_BAND_LABEL as SCHOOL_FIT_LABELS, schoolUtrRange } from "@/lib/school-fit";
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
  /** The program's estimated range floor minus the player's UTR, > 0. */
  gap: number;
}

/**
 * The program whose ESTIMATED range starts nearest above `utr`: the smallest
 * positive gap from the rating to the floor of the range the fit code uses
 * (schoolUtrRange().min, i.e. minCompetitiveUTR). Programs with no usable
 * range are skipped — a range is never invented to fill one in — and a
 * program whose floor is at or below the rating is already in range, so it
 * is not "closest". Ties go to the name first alphabetically, so the answer
 * does not depend on catalogue order. Null without a real UTR.
 */
export function closestProgramAbove(
  utr: number | null | undefined,
  schools: readonly Pick<SchoolLite, "slug" | "shortName" | "minCompetitiveUTR" | "avgRosterUTR">[]
): ClosestProgram | null {
  if (!hasRealUtr(utr)) return null;
  let best: ClosestProgram | null = null;
  for (const school of schools) {
    if (!Number.isFinite(school.minCompetitiveUTR) || !Number.isFinite(school.avgRosterUTR)) continue;
    if (school.minCompetitiveUTR <= 0 || school.avgRosterUTR <= 0) continue;
    const floor = schoolUtrRange(school).min;
    const gap = Math.round((floor - utr) * 100) / 100;
    if (gap <= 0) continue;
    if (!best || gap < best.gap || (gap === best.gap && school.shortName.localeCompare(best.name) < 0)) {
      best = { slug: school.slug, name: school.shortName, gap };
    }
  }
  return best;
}


/**
 * "None of our 24 women's programs are in range at 9.40 yet. Closest:
 * Florida, about +1.2 away (estimate)." Null without a real UTR — the no-UTR
 * screens keep their own honest prompt and never get this sentence.
 *
 * `utr` is TODAY's rating, and the screens using this count today's bands.
 */
export function nothingInRangeSentence(input: {
  /** The programs the bands were judged over — the real catalogue count. */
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
  // The team's floor as a whole number, never the exact distance to it: that
  // plus the reader's own UTR gives the floor back (2026-11-27).
  return `${none} Closest: ${closest.name}, floor ${formatTeamUtr(utr + closest.gap)}.`;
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
  schools: readonly Pick<SchoolLite, "slug" | "shortName" | "minCompetitiveUTR" | "avgRosterUTR">[];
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
 * program and its gap, labelled an estimate (nothingInRangeSentence, the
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

/** What an empty band tab says, in words (A4) — what the band means and
 *  that no program in the list is in it at this rating. */
export function emptyBandSentence(band: FitTabBand): string {
  switch (band) {
    case "target":
      return "No program has this rating between its floor and its middle.";
    case "likely":
      return "No program has this rating at or above its middle.";
    case "reach":
      return "No program is a Stretch: none has a floor above this rating that the pace we plan with reaches by the summer before senior year.";
    case "out-of-range":
      return "No program is a Long shot: every floor above this rating is one the pace we plan with reaches by the summer before senior year.";
  }
}

/**
 * Where a rating sits against a team line, in words (A-007):
 * "0.3 below the team average", "0.04 above the team floor", "at the team
 * average".
 *
 * Takes the two numbers, not a signed gap, so no call site can flip the
 * sign. "at" ONLY when they are equal — the same `>=` comparison
 * classifySchoolFit makes, so the band chip beside it ("Below the floor",
 * "Between floor and average", "At or above team average") always agrees:
 * rating < line ⇔ "below". (Equality allows 1e-9 of floating-point noise, far
 * under any rating's precision — a drawn average is (min + max) / 2.)
 */
/** "middle" is a checked roster's median (lib/catalog/merge.ts); "average"
 *  the legacy estimate's. */
export function teamLineRelation(
  rating: number,
  line: number,
  which: "average" | "floor" | "middle",
  /** The line is an unchecked team's estimate: printed to one decimal and
   *  labelled ("est. 9.4"), never banded like a player's rating, so the
   *  row's gap line and its sentence print the same number (Niran,
   *  2026-11-29; found 2026-11-29, "est. 9.4" above "9.xx"). */
  estimated = false
): string {
  // The side of the line, and the line as a whole number — never the exact
  // distance, which plus the reader's own UTR gives the team number back
  // (Niran, 2026-11-27: team numbers are whole numbers on screen). `>=`
  // is classifySchoolFit's own comparison, so the tier chip always agrees.
  const estimatedLine = estimated ? line : null;
  const shown = estimatedLine != null ? `est. ${formatTeamEstimate(estimatedLine)}` : formatTeamUtr(line);
  return `${rating >= line - 1e-9 ? "at or above" : "below"} the team ${which} (${shown})`;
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
 * "You 8.20 today: 2.3 below the team average" — a gap sentence that says
 * which rating it measured. `lines` picks which team lines, in order. Null
 * without a real rating.
 */
export function teamGapSentence(
  value: number | null | undefined,
  basis: RatingBasis,
  school: Pick<SchoolLite, "minCompetitiveUTR" | "avgRosterUTR" | "utrRange">,
  opts: { who?: string; lines?: readonly ("floor" | "average")[] } = {}
): string | null {
  const head = ratingWithBasis(value, basis, opts.who ?? "You");
  if (head == null || !hasRealUtr(value)) return null;
  const lines = opts.lines ?? (["floor", "average"] as const);
  const parts = lines.map((which) =>
    which === "floor"
      ? teamLineRelation(value, school.minCompetitiveUTR, "floor", !school.utrRange)
      : teamLineRelation(value, school.avgRosterUTR, school.utrRange ? "middle" : "average", !school.utrRange)
  );
  return `${head}: ${parts.join(" · ")}`;
}

// ---------------------------------------------------------------------
// THE RATING EACH FIT SCREEN JUDGES AND PRINTS (verifier MEDIUM 1)
//
// The A1/A2 wiring used to be assembled on each screen — `whatIfBasis(…) ??
// basisOfReportUtr(…)` in two places, `teamGapSentence(todayUtr, …)` in
// another — and a source regex was all that held it. Nine mutations of that
// wiring survived, the original A1 bug among them. Every screen now asks
// these pure functions, and lib/final-check-a.test.ts tests them with the
// what-if / estimate / today / sentinel cases.
// ---------------------------------------------------------------------

/** The rating the bands on a screen were judged on, and which one it is. */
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
 * The gap lines under "Your chances here" (/schools' expanded row): the
 * judging rating's gap, then today's gap when the judging rating is not
 * today's.
 */
export function whyBandGapLines(
  judging: JudgingRating | null,
  todayUtr: number | null,
  school: Pick<SchoolLite, "minCompetitiveUTR" | "avgRosterUTR" | "utrRange">,
  who = "You"
): string[] {
  const lines: string[] = [];
  if (judging) {
    const head = teamGapSentence(judging.utr, judging.basis, school, { who });
    if (head) lines.push(head);
  }
  if (todayUtr != null && hasRealUtr(todayUtr) && judging?.basis.kind !== "today") {
    const today = teamGapSentence(todayUtr, { kind: "today" }, school, { who });
    if (today) lines.push(today);
  }
  return lines;
}

/** One target row's gap on /plan: the team line the tier turns on,
 *  measured from the judging rating and labelled with it. */
export function targetRowGapSentence(
  judging: JudgingRating | null,
  school: Pick<SchoolLite, "minCompetitiveUTR" | "avgRosterUTR" | "utrRange">,
  band: string | null | undefined
): string {
  const sentence =
    judging && band && band !== "unverified"
      ? teamGapSentence(judging.utr, judging.basis, school, {
          lines: band === "likely" || band === "target" ? ["average"] : ["floor"],
        })
      : null;
  return sentence ? `${sentence}.` : "Log a UTR to see your gap.";
}

/** The school page's UTR row: the judging gap, today's rating when the
 *  judging one is not today's, and the chip's basis suffix. */
export function schoolPageUtrRow(
  judging: JudgingRating,
  todayUtr: number | null,
  school: Pick<SchoolLite, "minCompetitiveUTR" | "avgRosterUTR" | "utrRange">,
  who = "You"
): { description: string; chipSuffix: string } {
  const head = teamGapSentence(judging.utr, judging.basis, school, { who });
  const today =
    judging.basis.kind !== "today" && todayUtr != null ? ratingWithBasis(todayUtr, { kind: "today" }, who) : null;
  return {
    description: `${head ?? ""}.${today ? ` ${today}.` : ""}`,
    chipSuffix: judging.basis.kind === "today" ? "" : ` ${ratingBasisLabel(judging.basis)}`,
  };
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
 *  1.8 below the team average". */
export function rangeBarYouLine(input: {
  youLabel: string;
  you: number;
  youIsEstimate: boolean;
  youBasis: string | null | undefined;
  median: number;
  /** A checked roster's middle is a median, not an average. */
  checked?: boolean;
}): string {
  const basis = input.youBasis ? ` ${input.youBasis}` : "";
  return `${input.youLabel} ${formatUtrFor(input.you, input.youIsEstimate)}${basis} · ${teamLineRelation(input.you, input.median, input.checked ? "middle" : "average", !input.checked)}`;
}

// ---------------------------------------------------------------------
// THE FIT, SAID AS THE COMPARISON IT IS (2026-11-27)
//
// Every fit explanation leads with the real comparison — the rating fit
// was judged on against that team's actual UTR range — and says plainly
// whether that is a realistic shot. It replaced "Why this band" and the
// word "band" on every screen (Niran, 2026-11-27). The tier name in the
// sentence is the pill's own (SCHOOL_FIT_BAND_LABEL), so they never differ.
// ---------------------------------------------------------------------

/** "Your plan UTR (11.50 by summer 2027)" · "Your estimated UTR (9.4 by
 *  summer 2027)" · "Your UTR (9.40)" — and "Avery's …" for a parent. */
function judgingSubject(judging: JudgingRating, who = "You"): string {
  const whose = who === "You" ? "Your" : `${who}'s`;
  const value = formatRatingForBasis(judging.utr, judging.basis);
  if (judging.basis.kind === "plan") return `${whose} plan UTR (${value} by ${projectionTargetLabel(judging.basis.year)})`;
  if (judging.basis.kind === "estimate") return `${whose} estimated UTR (${value} by ${projectionTargetLabel(judging.basis.year)})`;
  return `${whose} UTR (${value})`;
}

/**
 * "Your plan UTR (11.50 by summer 2027) is inside Duke's UTR range
 * (10.4–12.1). Good match: a realistic shot."
 *
 * Null without a judging rating or a tier (no rating logged): the caller
 * shows its own honest prompt. `band` must be the report's tier for this
 * school, so the sentence can never disagree with the pill beside it.
 *
 * Only a hand-checked team has a real range top; for every other team the
 * sentence names the estimated floor and middle it has, never the drawn top
 * (verifier MEDIUM 6), each to one decimal and labelled "est." because they
 * are Seeded's estimates, not players' ratings (Niran, 2026-11-29). Stretch makes no promise about pace: with fewer than
 * three ratings logged, classifySchoolFit decides it on the planning cap,
 * not on a pace of the player's own (verifier HIGH 2; Niran, 2026-11-29).
 */
export function fitComparisonSentence(
  judging: JudgingRating | null,
  school: Pick<SchoolLite, "shortName" | "minCompetitiveUTR" | "avgRosterUTR" | "utrRange">,
  band: "likely" | "target" | "reach" | "out-of-range" | "unverified" | null | undefined,
  who = "You"
): string | null {
  if (!judging || !band || band === "unverified") return null;
  // The line the label turns on, printed so the label and the row agree
  // (Niran, 2026-11-29): the middle for Safe bet, the floor for the other
  // three. A checked roster's line is banded ("9.xx"); an unchecked team's is
  // our estimate, to one decimal and labelled.
  const checked = school.utrRange != null;
  const floor = checked
    ? `the floor of ${school.shortName}'s roster (${formatTeamUtr(school.minCompetitiveUTR)})`
    : `${school.shortName}'s floor (est. ${formatTeamEstimate(school.minCompetitiveUTR)})`;
  const middle = checked
    ? `the middle of ${school.shortName}'s roster (${formatTeamUtr(school.avgRosterUTR)})`
    : `${school.shortName}'s middle (est. ${formatTeamEstimate(school.avgRosterUTR)})`;
  // A label on an unchecked team says it rests on an estimate.
  const estimateNote = checked ? "" : ` ${FIT_ESTIMATE_SENTENCE}`;
  const subject = judgingSubject(judging, who);
  const isPlan = judging.basis.kind === "plan";
  const gap = PLAN_STRETCH_GAP_UTR.toFixed(1);
  let sentence: string;
  switch (band) {
    case "likely":
      sentence = `${subject} is at or above ${middle}. ${SCHOOL_FIT_LABELS.likely}: a realistic shot.`;
      break;
    case "target":
      sentence = `${subject} is at or above ${floor}. ${SCHOOL_FIT_LABELS.target}: a realistic shot.`;
      break;
    // A Plan UTR is judged on its own distance to the floor (Niran,
    // 2026-11-29), so its sentences say that distance's bound, never a pace.
    case "reach":
      sentence = isPlan
        ? `${subject} is below ${floor} by ${gap} or less. ${SCHOOL_FIT_LABELS.reach}: close, not a realistic shot yet.`
        : // Judged on today's rating once the summer before senior year has
          // begun: that date is gone, so the sentence doesn't name it.
          judging.basis.kind === "today"
          ? `${subject} is below ${floor}. ${SCHOOL_FIT_LABELS.reach}: not a realistic shot yet. It would take a climb to the floor.`
          : `${subject} is below ${floor}. ${SCHOOL_FIT_LABELS.reach}: not a realistic shot yet. It would take a climb to the floor by the summer before senior year.`;
      break;
    case "out-of-range":
      sentence = isPlan
        ? `${subject} is more than ${gap} below ${floor}. ${SCHOOL_FIT_LABELS["out-of-range"]}: not a realistic shot on this plan.`
        : judging.basis.kind === "today"
          ? `${subject} is below ${floor}. ${SCHOOL_FIT_LABELS["out-of-range"]}: not a realistic shot at the pace we plan with.`
          : `${subject} is below ${floor}. ${SCHOOL_FIT_LABELS["out-of-range"]}: not a realistic shot by the summer before senior year at the pace we plan with.`;
      break;
  }
  return `${sentence}${estimateNote}`;
}

/** Said after every label on a team whose roster is not checked. */
export const FIT_ESTIMATE_SENTENCE = "This label is based on our estimate of the team's range: its roster hasn't been checked.";

/**
 * The pace read beside a target row, naming the tier it is about. It said
 * "won't realistically close by Jun 1, 2028" beside a Good match, which read
 * as if the Good match itself were out of reach; the gap it measured was the
 * one to the NEXT tier (Niran's sweep, 2026-11-29).
 */
export function nextTierSuffix(next: "likely" | "target" | "reach" | "out-of-range", unreachable: boolean, byDate: string): string {
  return ` · ${SCHOOL_FIT_LABELS[next]} by ${byDate}: ${unreachable ? "not realistic" : "realistic"} at the pace we plan with`;
}
