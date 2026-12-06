// Gives a school a fit label for a given player — the one place this math
// happens (see lib/time.ts for the equivalent pattern around grade math).
// Shared by the homepage's live fit-calculator preview, onboarding's fit
// report, the Schools browser, School Profile, compare, Plan, Today and the
// parent screens; all of them always agree.
//
// ---------------------------------------------------------------------
// THE RULE (Niran, 2026-11-30) — read this before changing the thresholds
// ---------------------------------------------------------------------
// One number for the player, one number for the team, and the gap between
// them. The team number is THE ONE PRINTED ON THE SCHOOL'S ROW
// (`teamFitNumber`): a checked roster's exact average (`utrRange.mean`,
// "Team avg 9.97"), an unchecked team's estimate (`avgRosterUTR`,
// "Team est. 10.5"). The gap is team number − player number:
//   0 or less (at or above the team number)   = Safe bet
//   more than 0, up to GOOD_MATCH_GAP_UTR 0.5 = Good match
//   more than 0.5, up to STRETCH_GAP_UTR 1.5  = Stretch
//   more than 1.5                             = Long shot
// (internal keys likely / target / reach / out-of-range). The same rule for
// every team, checked or estimated, and for every rating fit is judged on.
// Which rating that is — the Plan UTR, the estimate for the summer before
// senior year, or today's rating — is lib/fit.ts's decision, not this
// file's. Nothing is projected here and no history is read.
//
// Both numbers are compared AS PRINTED (the player's to two decimals, a
// checked average to two, an estimate to one), in whole hundredths. So two
// teams whose rows show the same number always get the same label, a higher
// team number never gets a better label, and the gap a sentence states
// ("0.47 below the team average of 9.97") is the subtraction a reader can do
// from the two numbers on screen.
//
// What this replaced: until 2026-11-30 the label was decided by the team's
// floor and middle (`minCompetitiveUTR`, and `avgRosterUTR` as a median)
// while the row showed the average. An estimated team's guessed floor sat
// far below its shown estimate, so "est. 10.5" and "avg 10.5" gave the same
// player different labels. The floor, middle and top are still real data —
// the range bar draws them — but they decide no label.
import type { SchoolLite, PlayerGender } from "@/lib/types";
import type { FitBand } from "@/components/seeded/ui/fit-badge";
import type { UtrDataPoint } from "@/lib/utr-projection";
import { getSummerBeforeGradeYear, formatDate, localDateKey } from "@/lib/time";
import { academicTier } from "@/lib/school-academics";
import { regionForState } from "@/lib/school-regions";
import { formatPlayerUtr, formatTeamAverage, formatTeamEstimate, formatTeamUtr } from "@/lib/utils";
import { seniorSummerPhase, seniorSummerVerb } from "@/lib/senior-summer";

export type SchoolFitBand = Exclude<FitBand, "unverified">;

/**
 * A player's logged UTR history plus the context to read it. It no longer
 * decides any label (D2, 2026-11-30): lib/fit.ts's buildFitReport reads its
 * `utrHistory` for the summer estimate's pace (recruitingTimeUtr), and the
 * explanation's Pace row reads it. Omit it when there is no persisted
 * history (the homepage calculator, onboarding's step-1 fit report).
 */
export interface SchoolFitProjectionInput {
  /** Real logged UTR history, e.g. loadUtrEntries() rows mapped to
   * {date, utr}. */
  utrHistory: UtrDataPoint[];
  /** Used to compute "the summer before senior year" (lib/time.ts). */
  graduationYear: number;
  /** The player's gender, for the per-gender realistic ceiling
   * (lib/config/recruiting.ts). */
  gender?: PlayerGender;
  /** Injectable for tests; defaults to `new Date()`. */
  now?: Date;
}

/** "Summer" = June 1, the same convention plan-trajectory-chart.tsx already
 * uses for roadmap checkpoints (`new Date(calendarYear, 5, 1)`) — kept
 * identical so a player's roadmap and their fit band never disagree about
 * what "the summer before senior year" means. Exported so the what-if
 * slider (lib/what-if-utr.ts) anchors to the exact same date instead of
 * forking a second "senior summer" calculation. */
export function summerBeforeSeniorYear(graduationYear: number): Date {
  const year = getSummerBeforeGradeYear(graduationYear, 12);
  return new Date(year, 5, 1);
}

/**
 * The rating a band is judged against.
 *
 * THIS IS A BRANDED TYPE AND THAT IS THE POINT. The brand symbol is private
 * to this module, so no other file can build one with an object literal.
 * `classifySchoolFit(8.7, school)` — a component deciding for itself which
 * rating judges fit — does not compile any more. The only way to obtain a
 * basis is `fitBasis()`, and the only caller of that is lib/fit.ts, which
 * owns the question of WHICH rating applies (the Plan UTR, the estimate for
 * the summer before senior year, or today's rating).
 *
 * Why it needed enforcing in the type system rather than a lint: the fit
 * report, the tab counts, the row bands and the trajectory panel each
 * picked their own answer, and the screen told a family four different
 * stories at once — "0 programs in range", "Reach 37", "20 by junior year".
 * Every one of those numbers was individually correct.
 *
 * It carries the rating and nothing else: the label depends only on this
 * rating and the team number printed on the school's row (teamFitNumber).
 */
declare const FIT_BASIS_BRAND: unique symbol;

export interface FitBasis {
  readonly [FIT_BASIS_BRAND]: true;
  readonly utr: number;
}

/**
 * Mints a basis. **lib/fit.ts only** — it is the module that decides which
 * rating is the right one. Guarded by lib/fit-single-source.test.ts, which
 * fails the build if anything else calls it. (The brand stops an accidental
 * direct call from compiling; the test stops a deliberate one.)
 */
export function fitBasis(utr: number): FitBasis {
  return { utr } as unknown as FitBasis;
}

/** How far below the team number a rating may sit and still be a Good
 *  match, in UTR. Inclusive: exactly 0.5 below is a Good match. */
export const GOOD_MATCH_GAP_UTR = 0.5;

/** How far below the team number a rating may sit and still be a Stretch.
 *  Inclusive: exactly 1.5 below is a Stretch; more is a Long shot. */
export const STRETCH_GAP_UTR = 1.5;

/** What a team must carry to be given a label: the two fields its row's
 *  number is read from. A checked roster has `utrRange`; an unchecked team
 *  has only Seeded's estimate in `avgRosterUTR`. */
export interface FitTeam {
  avgRosterUTR: number;
  utrRange?: { mean: number | null };
}

export interface TeamFitNumber {
  /** The number fit is judged against, exactly as the row prints it. */
  value: number;
  /**
   * "average": a checked roster's exact mean (utrRange.mean), two decimals.
   * "estimate": an unchecked team's estimate (avgRosterUTR), one decimal.
   * "middle": a checked roster stored without a mean (a range from before
   *   migration 056). The catalog merge refuses such a range
   *   (lib/catalog/merge.ts rule 5), so no screen reaches this; it is here
   *   so a team that arrives another way is still judged on a real number
   *   (its median) and no sentence prints an exact distance to it — that
   *   would give one player's rating away.
   */
  kind: "average" | "estimate" | "middle";
  /** The number as a sentence may print it: "9.97", "10.5", "12.xx". */
  text: string;
}

/**
 * THE team number a label is judged against: the one on the school's row
 * (lib/fit-copy.ts schoolsListTeamLine prints the same three cases). Read
 * through the row's own formatter, so what is compared is what is shown.
 */
export function teamFitNumber(school: FitTeam): TeamFitNumber {
  if (!school.utrRange) {
    const text = formatTeamEstimate(school.avgRosterUTR);
    return { value: Number(text), kind: "estimate", text };
  }
  const mean = school.utrRange.mean;
  if (mean != null) {
    const text = formatTeamAverage(mean);
    return { value: Number(text), kind: "average", text };
  }
  return { value: school.avgRosterUTR, kind: "middle", text: formatTeamUtr(school.avgRosterUTR) };
}

/** A rating in whole hundredths, read from the two decimals it prints at
 *  (formatPlayerUtr), so the comparison can never differ from the screen
 *  and 10.6 − 9.6 is exactly 100, not 99.99999999999996. */
function hundredths(value: number): number {
  return Math.round(Number(value.toFixed(2)) * 100);
}

/**
 * The gap fit is judged on: team number − rating, in UTR, to two decimals.
 * Positive = the rating is below the team number; zero or negative = at or
 * above it. Every screen that prints or sorts by a gap reads it here.
 */
export function fitGap(utr: number, school: FitTeam): number {
  return (hundredths(teamFitNumber(school).value) - hundredths(utr)) / 100;
}

/** The label for a gap (fitGap). The four thresholds, in one place. */
export function fitBandForGap(gap: number): SchoolFitBand {
  const g = Math.round(gap * 100);
  if (g <= 0) return "likely";
  if (g <= Math.round(GOOD_MATCH_GAP_UTR * 100)) return "target";
  if (g <= Math.round(STRETCH_GAP_UTR * 100)) return "reach";
  return "out-of-range";
}

/**
 * THE fit rule. The label depends only on the basis rating and the team
 * number printed on the school's row — nothing is projected, no history is
 * read, and no floor or middle enters it (lib/fit-band-consistency.test.ts
 * and lib/fit-gap-rule.test.ts pin that).
 */
export function classifySchoolFit(basis: FitBasis, school: FitTeam): SchoolFitBand {
  return fitBandForGap(fitGap(basis.utr, school));
}

export interface FitCounts {
  reach: number;
  target: number;
  likely: number;
  outOfRange: number;
}

export function countSchoolFits(basis: FitBasis, schools: FitTeam[]): FitCounts {
  const counts: FitCounts = { reach: 0, target: 0, likely: 0, outOfRange: 0 };
  for (const school of schools) {
    const fit = classifySchoolFit(basis, school);
    if (fit === "out-of-range") counts.outOfRange++;
    else counts[fit]++;
  }
  return counts;
}

/** The displayed "team range" for a RangeBar row — derived from the same two
 * real fields, mirroring the gap below the average to above it (there's no
 * stored upper bound, so this is the most defensible symmetric estimate
 * from data we actually have, not an invented constant). Not a recorded
 * team maximum — every caller captions it as a plain numeric range, never
 * as a verified high. */
export function schoolUtrRange(
  school: Pick<SchoolLite, "minCompetitiveUTR" | "avgRosterUTR" | "utrRange">
): { min: number; max: number } {
  // A checked roster has a real top rating; use it rather than drawing one.
  // Whole numbers only (2026-12-05): its floor and top print as "12.xx".
  if (school.utrRange) return { min: Math.floor(school.utrRange.low), max: Math.floor(school.utrRange.high) };
  const spread = school.avgRosterUTR - school.minCompetitiveUTR;
  return { min: school.minCompetitiveUTR, max: school.avgRosterUTR + spread };
}

/** Everything a RangeBar draws for one school's team, in one place. */
export interface SchoolRangeBar {
  /** Filled range, 0–100 from the left. */
  rangeStartPct: number;
  rangeEndPct: number;
  /** The tick: the team AVERAGE a checked team's label is judged on (its
   *  exact mean), or an unchecked team's estimate. */
  tickPct: number;
  /** The tooltip's numbers: whole numbers for a checked roster, the
   *  estimates for an unchecked team. */
  low: number;
  middle: number;
  high: number;
}

/**
 * The range bar for a school (Niran, 2026-12-05). A checked roster's bar
 * runs between WHOLE-number edges — its floor rounded down to the top's
 * whole number plus one ("11 to 14" for 11.xx–13.xx) — so no bar position
 * carries an exact floor or top, which can be one player's rating. The
 * tick marks the exact team average, the one exact team number (and the
 * one the label is judged on). An unchecked team's bar is drawn from
 * Seeded's own estimates, as before: they are no player's rating.
 */
export function schoolRangeBar(
  school: Pick<SchoolLite, "minCompetitiveUTR" | "avgRosterUTR" | "utrRange">
): SchoolRangeBar {
  const r = school.utrRange;
  if (r) {
    const low = Math.floor(r.low);
    const middle = Math.floor(r.middle);
    const high = Math.floor(r.high);
    return {
      rangeStartPct: utrToPct(low),
      rangeEndPct: utrToPct(high + 1),
      // A checked range always has a mean (merge rule 5); the whole middle
      // stands in only for a hand-built school without one.
      tickPct: utrToPct(r.mean ?? middle),
      low,
      middle,
      high,
    };
  }
  const range = schoolUtrRange(school);
  return {
    rangeStartPct: utrToPct(range.min),
    rangeEndPct: utrToPct(range.max),
    tickPct: utrToPct(school.avgRosterUTR),
    low: range.min,
    middle: school.avgRosterUTR,
    high: range.max,
  };
}

// Fixed reference scale so every RangeBar on a page is visually comparable
// to every other one (not auto-scaled per row) — covers the full catalog's
// real range (~8.1–14.3) with margin on both ends.
const SCHOOL_UTR_SCALE = { min: 6, max: 15 };

export function utrToPct(utr: number): number {
  const { min, max } = SCHOOL_UTR_SCALE;
  return Math.min(100, Math.max(0, ((utr - min) / (max - min)) * 100));
}

// ---------------------------------------------------------------------
// FULL EXPLANATION OBJECT — "why this band" for a given player + school
// ---------------------------------------------------------------------
// Everything below builds on classifySchoolFit above (same label, same team
// number) to answer "why" in plain language,
// with real numbers wherever one exists and an honest "not tracked" where
// one doesn't. Shown on the Schools table's expanded row, School Profile's
// "Why this band" card, and Plan's target-schools list — all three read
// from this one function so they can never disagree.

/** Most players' realistic year-over-year UTR improvement — used only as a
 * plain-language yardstick for the "UTR/year needed" read (point 5 of the
 * redesign spec). Not a hard cap like the realistic UTR ceiling
 * (lib/config/recruiting.ts); a player can genuinely beat it. It decides no
 * label: classifySchoolFit reads only the rating and the team number. */
export const REALISTIC_UTR_IMPROVEMENT_PER_YEAR = { min: 0.5, max: 1.5 };

/**
 * THE sentence that states the planning cap, said one way on every screen
 * that compares a pace with it (A-008, 2026-11-21). It replaced "most players
 * improve 0.5–1.5 a year": Seeded has no measurement of how fast juniors
 * improve, so 1.5 is stated as what it is — our planning rule. Lives here
 * (not lib/fit.ts) because this module's next-band message says it and
 * lib/fit.ts imports this module; lib/fit.ts re-exports it, and
 * lib/honest-zero-state.test.ts pins its number to PLANNING_PACE_CAP_PER_YEAR.
 */
export const PLANNING_RULE_SENTENCE = `We plan with at most ${REALISTIC_UTR_IMPROVEMENT_PER_YEAR.max} UTR a year. That's our planning rule, not a measured average.`;

const MS_PER_YEAR = 365.25 * 24 * 60 * 60 * 1000;

export type PaceRead =
  | "faster-than-realistic"
  | "within-realistic-range"
  | "slower-than-realistic"
  | "no-time-left";

/** The one place a raw UTR/year rate gets classified against
 * REALISTIC_UTR_IMPROVEMENT_PER_YEAR — computeGoalPace (whole-roadmap)
 * below. No school's "what would move it" reads a pace any more (D2,
 * 2026-11-30): the label decides realism. */
function paceReadFor(requiredPaceUtrPerYear: number): Exclude<PaceRead, "no-time-left"> {
  if (requiredPaceUtrPerYear > REALISTIC_UTR_IMPROVEMENT_PER_YEAR.max) return "faster-than-realistic";
  if (requiredPaceUtrPerYear < REALISTIC_UTR_IMPROVEMENT_PER_YEAR.min) return "slower-than-realistic";
  return "within-realistic-range";
}

/** The four tier names a player reads (Niran, 2026-11-27 — they replaced
 *  Likely / Target / Reach / Out of range, and the word "band" left every
 *  screen). The one copy: the fit pill (components/seeded/ui/fit-badge.tsx)
 *  spreads these into its own labels. The internal keys keep their old
 *  names; only what a person reads changed. */
export const SCHOOL_FIT_BAND_LABEL: Record<SchoolFitBand, string> = {
  likely: "Safe bet",
  target: "Good match",
  reach: "Stretch",
  "out-of-range": "Long shot",
};

// Honest statements for the two factors this app has never tracked real
// data for — see the file banner above and the redesign spec. Shown
// verbatim rather than built from a template per-school, since there is
// nothing school-specific to plug in.
// Since 2026-11-29 the Schools list shows a leaving COUNT for checked
// rosters (lib/catalog/programs.ts leavingFor), so "aren't tracked yet" was
// no longer true. Openings themselves are still unknown, and none of it
// moves fit.
const PLAYERS_LEAVING_NOTE =
  "Who is leaving a roster is a count where we have one, not open places, and it isn't part of your fit.";
const ACADEMICS_NOTE =
  "There's no real per-player academic admit range tracked yet — this isn't part of your fit.";

/** The same evergreen, non-personalized timing guidance /schools/[slug]'s
 * existing Timing driver row already shows — general recruiting-calendar
 * advice, not school-specific data, so it's safe to repeat here verbatim. */
function timingNote(division: SchoolLite["division"]): string {
  return division === "D1"
    ? "D1 coaches often build boards early — junior year is a good time for a first email."
    : "D3 coaches can respond any time — junior fall to junior spring is a typical first-contact window.";
}

/**
 * The projected rating for this player at the summer before senior year —
 * which is NOT computed here. It is the fit report's (lib/fit.ts
 * `recruitingTimeUtr`), passed in as `estimate`, so the school page's Pace
 * row and the ProjectionNote under it print one number for one date. This
 * used to run its own regression and printed "8.5 by Jun 1, 2028" above the
 * report's "7.5 for summer 2028" (C8, 2026-11-18).
 */
export type SchoolFitPace =
  | { status: "no-player-utr" }
  | { status: "no-estimate" }
  | {
      status: "ready";
      projectedUTR: number;
      /** "YYYY-MM-DD", the summer before senior year. */
      byDate: string;
      /** False once that summer has begun: the value is today's rating. */
      isProjected: boolean;
    };

/** What it would take to move up exactly one band — null once the player is
 * already in the top band (Likely has no higher band to move into). */
export interface NextBandChange {
  targetBand: SchoolFitBand;
  /** The rating that would make this `targetBand`: the team number for a
   * Safe bet, 0.5 below it for a Good match, 1.5 below it for a Stretch. */
  utrNeeded: number;
  /** utrNeeded - playerUtr. Always > 0 — band logic guarantees the player
   * is below this boundary whenever a NextBandChange exists. */
  gap: number;
  /** ISO "summer before senior year" date — the date the roadmap and the
   * estimate are built around. */
  byDate: string;
  /** `utrNeeded` as a screen prints it: exact for a checked roster's
   *  average ("9.47"), one decimal and labelled for an unchecked team's
   *  estimate ("est. 10.0"), a whole number for a checked roster stored
   *  without an average ("11.xx"). */
  line: string;
  /** One sentence: the line, the date, and the tier it would make. No pace
   *  verdict (D2, 2026-11-30): the label says whether a school is a
   *  realistic shot, and nothing beside it may grade a pace against that. */
  message: string;
}

export interface SchoolFitExplanation {
  /** Same classifySchoolFit output, plus "unverified" for the one case
   * classifySchoolFit itself never returns: no real player UTR to compare
   * against anything. */
  band: FitBand;
  /** Point 2: one plain sentence with real numbers — or an honest
   * "haven't logged a UTR yet" sentence instead of guessing one. */
  summary: string;
  /** Point 3: today's rating against the team number on the row (fitGap):
   * positive = below it, zero or negative = at or above. Null only when
   * there's no real player UTR to subtract. */
  gap: number | null;
  /** Point 4. */
  pace: SchoolFitPace;
  /** Points 5 + 6. Null when the player is already Likely (nothing higher
   * to move into) or there's no real player UTR yet. */
  nextBand: NextBandChange | null;
  /** Point 7: true exactly when the label is a Long shot (D2, 2026-11-30:
   * the label decides realism, never a pace read). A Stretch is "close" and
   * never gets alternatives. */
  unreachable: boolean;
  /** Up to 3 real catalog schools with similar academics or region that
   * the player IS realistically positioned for today — populated only
   * when `unreachable` is true, per point 7. */
  alternatives: SchoolLite[];
  /** Point 6's honest "not tracked" statements for the two factors this
   * app has no real data for. */
  playersLeaving: string;
  academics: string;
  /** General, non-personalized timing guidance (not school-fit math). */
  timing: string;
}

/**
 * Where a rating sits against the team number, in words, with the gap:
 * "0.47 below the team average of 9.97", "0.30 above the team average of
 * 9.97", "at the team average of 9.97"; for an unchecked team "0.50 below
 * the estimated team average of 10.5". THE phrase every fit explanation
 * states (Niran, 2026-11-30), and the same subtraction classifySchoolFit
 * makes (fitGap), so the label beside it always agrees.
 *
 * A checked roster stored without an average shows its median as a whole
 * number, so that one case says only the side: "below the middle of the
 * team's roster (12.xx)".
 */
export function teamGapPhrase(utr: number, school: FitTeam): string {
  const team = teamFitNumber(school);
  const gap = fitGap(utr, school);
  if (team.kind === "middle") {
    return `${gap > 0 ? "below" : "at or above"} the middle of the team's roster (${team.text})`;
  }
  const noun = team.kind === "estimate" ? "the estimated team average" : "the team average";
  if (gap === 0) return `at ${noun} of ${team.text}`;
  return `${Math.abs(gap).toFixed(2)} ${gap > 0 ? "below" : "above"} ${noun} of ${team.text}`;
}

/** How far below the team number each label starts, in UTR: the rating
 *  that would make a school that label is the team number minus this. */
const LABEL_STARTS_BELOW: Record<Exclude<SchoolFitBand, "out-of-range">, number> = {
  likely: 0,
  target: GOOD_MATCH_GAP_UTR,
  reach: STRETCH_GAP_UTR,
};

/** The label one step better, or null for a Safe bet. */
const NEXT_LABEL_UP: Record<SchoolFitBand, Exclude<SchoolFitBand, "out-of-range"> | null> = {
  likely: null,
  target: "likely",
  reach: "target",
  "out-of-range": "reach",
};

/**
 * The lowest rating that gets `band` at this team — the team number for a
 * Safe bet, 0.5 below it for a Good match, 1.5 below for a Stretch — and
 * how a screen prints it (same precision as the team number itself).
 */
export function labelStartsAt(
  band: Exclude<SchoolFitBand, "out-of-range">,
  school: FitTeam
): { utr: number; text: string } {
  const team = teamFitNumber(school);
  const utr = (hundredths(team.value) - Math.round(LABEL_STARTS_BELOW[band] * 100)) / 100;
  const text =
    team.kind === "average" ? formatTeamAverage(utr) : team.kind === "estimate" ? `est. ${formatTeamEstimate(utr)}` : formatTeamUtr(utr);
  return { utr, text };
}

/**
 * "What would move it": the rating that would make this school the next
 * label up, the date, and that label — for every basis, with no pace
 * verdict (D2, 2026-11-30: the label already says whether a school is a
 * realistic shot; this only names what would change it). One step at a
 * time: a Long shot's next label is Stretch, a Stretch's Good match, a Good
 * match's Safe bet.
 *
 * A Plan UTR keeps its own words ("A plan UTR at or above …"). Once the
 * summer before senior year has begun there is no date left to name, and
 * the sentence says so.
 */
function computeNextBandChange(
  band: SchoolFitBand,
  /** The rating the gap is measured from: the plan when the label was
   *  judged on one, else today's rating. */
  fromUtr: number,
  school: FitTeam,
  now: Date,
  milestone: Date,
  /** Whose label — a parent reads "would make this a Good match for Avery". */
  who: string | null,
  onPlan: boolean
): NextBandChange | null {
  const targetBand = NEXT_LABEL_UP[band];
  if (targetBand == null) return null; // already a Safe bet — nothing better to move into
  // A roster judged on its median (no stored average) has no line a screen
  // may print: "9.xx" names neither the rating needed nor one the reader can
  // tell from their own (independent verifier, 2026-11-30). No next step.
  if (teamFitNumber(school).kind === "middle") return null;

  const { utr: utrNeeded, text: line } = labelStartsAt(targetBand, school);
  const gap = (hundredths(utrNeeded) - hundredths(fromUtr)) / 100;
  // Already past the line that would move the label (it was judged on a
  // rating below this one): there is nothing to name.
  if (gap <= 0) return null;
  const byDate = localDateKey(milestone);
  const label = SCHOOL_FIT_BAND_LABEL[targetBand];

  if (onPlan) {
    return { targetBand, utrNeeded, gap, byDate, line, message: `A plan UTR at or above ${line} would make this a ${label}${who ? ` for ${who}` : ""}.` };
  }
  if (milestone.getTime() <= now.getTime()) {
    return {
      targetBand,
      utrNeeded,
      gap,
      byDate,
      line,
      message: `The summer before senior year ${seniorSummerVerb(seniorSummerPhase(milestone.getFullYear(), now))}, so there's no runway left to close the gap to ${label}.`,
    };
  }
  return { targetBand, utrNeeded, gap, byDate, line, message: `Reaching ${line} by ${formatDate(milestone)} would make this a ${label} for ${who ?? "you"}.` };
}

/**
 * Up to `limit` real catalog schools — never invented — with similar
 * academics (same lib/school-academics.ts tier) or region (same
 * lib/school-regions.ts region) as `school`, that the player is
 * realistically positioned for RIGHT NOW (Good match or Safe bet — no
 * future pace required). Ranked: matches both academics and region first, then
 * either alone, closest US News ranking as the tiebreaker.
 */
export function findAlternativeSchools(
  school: Pick<SchoolLite, "slug" | "gender" | "state" | "usNewsRanking">,
  catalog: SchoolLite[],
  playerUtr: number,
  limit = 3
): SchoolLite[] {
  const targetTier = academicTier(school.usNewsRanking);
  const targetRegion = regionForState(school.state);

  return catalog
    .filter((s) => s.slug !== school.slug && s.gender === school.gender)
    .filter((s) => {
      const band = classifySchoolFit(fitBasis(playerUtr), s);
      return band === "likely" || band === "target";
    })
    .map((s) => {
      // Two schools with no rank are not "similar academics".
      const sameTier = targetTier !== "notTracked" && academicTier(s.usNewsRanking) === targetTier;
      const sameRegion = targetRegion != null && regionForState(s.state) === targetRegion;
      const score = (sameTier ? 2 : 0) + (sameRegion ? 1 : 0);
      const rankDiff =
        s.usNewsRanking === null || school.usNewsRanking === null
          ? Number.POSITIVE_INFINITY
          : Math.abs(s.usNewsRanking - school.usNewsRanking);
      return { school: s, score, rankDiff };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || a.rankDiff - b.rankDiff || a.school.name.localeCompare(b.school.name))
    .slice(0, limit)
    .map((row) => row.school);
}

/** Grad-year context for the full explanation, plus the full school
 * catalog (needed only for the point-7 alternatives lookup). No history: the
 * label is the report's, and nothing here reads a logged pace (D2,
 * 2026-11-30). */
export interface SchoolFitExplanationInput {
  graduationYear: number;
  now?: Date;
  /** Full school catalog (any gender — filtered internally to match
   * `school`'s own gender). Omit to skip alternatives entirely (empty
   * array) rather than searching a partial/wrong catalog. */
  catalog?: SchoolLite[];
  /**
   * The band the fit report (lib/fit.ts buildFitReport) already gave this
   * school. Pass it. Without it this function classifies on TODAY's rating,
   * which is a different question from the one /schools answers for a
   * player before junior year — /schools/[slug] said Reach while the
   * /schools row for the same school said Target. The report is the one
   * place that decides which rating judges fit.
   */
  band?: SchoolFitBand;
  /** Whose fit this is, when the reader is not the player (a parent). The
   * summary then says "Bailey is 8.7" instead of addressing the parent as
   * "You're 8.7". */
  subjectName?: string | null;
  /** True when the subject's rating is hidden from the reader by the Family
   * plan (migration 044 returns it NULL to a free family). The no-rating
   * summary then says so instead of claiming nobody logged one. */
  ratingHidden?: boolean;
  /** The fit report's rating at the summer before senior year
   * (`report.utr`). The Pace row prints exactly this. */
  estimate?: { value: number; isProjected: boolean } | null;
  /** The band was judged on the player's Plan UTR: "What would move it"
   *  names the plan that would ("A plan UTR at or above …"). Like every
   *  basis it reads no pace; a plan Long shot gets alternatives like any
   *  Long shot (D2, 2026-11-30). The plan itself; null or absent when the
   *  band was judged on the estimate or today. */
  planUtr?: number | null;
}

/**
 * The full "why this band" explanation for one player + school — band,
 * summary sentence, real gaps, real pace projection, what would move the
 * player up a band, and (only when nothing realistic can) real alternative
 * schools. Every number traces back to the team number on the school's row
 * (teamFitNumber) and the player's real currentUTR — nothing here is
 * invented.
 *
 * `playerUtr` is `number | null` (not just `number`, unlike
 * classifySchoolFit) so a caller can honestly represent "no real UTR
 * logged yet" — the same `currentUTR <= 0` convention already used by the
 * pre-auth tournament-fit calculator — without ever having to invent a
 * placeholder value to pass in.
 *
 * `playerUtr` is TODAY's real rating, and nothing else: the summary prints
 * it as "You're 8.20 today". A what-if slider value or a projection is NOT a
 * valid argument — /schools passed the what-if value here and told a 8.20
 * player "You're 8.99 today" (final-check A1, 2026-11-21). Pass the band the
 * what-if or the estimate produced as `input.band`, and print the
 * hypothetical with its own label (lib/fit-copy.ts teamGapSentence).
 */
export function explainSchoolFit(
  playerUtr: number | null,
  school: SchoolLite,
  input: SchoolFitExplanationInput
): SchoolFitExplanation {
  const timing = timingNote(school.division);

  const who = input.subjectName?.trim() || null;
  if (playerUtr == null || playerUtr <= 0) {
    return {
      band: "unverified",
      summary: who && input.ratingHidden
        ? `${who}'s rating shows with the Family plan, so there's nothing to compare to ${school.shortName}'s roster here.`
        : who
        ? `${who} hasn't logged a UTR yet, so there's nothing real to compare to ${school.shortName}'s roster.`
        : `You haven't logged a UTR yet, so there's nothing real to compare to ${school.shortName}'s roster.`,
      gap: null,
      pace: { status: "no-player-utr" },
      nextBand: null,
      unreachable: false,
      alternatives: [],
      playersLeaving: PLAYERS_LEAVING_NOTE,
      academics: ACADEMICS_NOTE,
      timing,
    };
  }

  const now = input.now ?? new Date();
  const band = input.band ?? classifySchoolFit(fitBasis(playerUtr), school);

  // Today's rating against the team number on the row, with the gap: "You're
  // 9.50 today, 0.47 below the team average of 9.97." The player's own
  // rating at two decimals, never rounded (C10).
  const gap = fitGap(playerUtr, school);
  const youAre = who ? `${who} is` : "You're";
  const summary = `${youAre} ${formatPlayerUtr(playerUtr)} today, ${teamGapPhrase(playerUtr, school)}.`;

  const milestone = summerBeforeSeniorYear(input.graduationYear);
  // ONE projection: the fit report's (see SchoolFitPace). Nothing here
  // projects a rating of its own any more.
  const estimate = input.estimate;
  const pace: SchoolFitPace = !estimate
    ? { status: "no-estimate" }
    : {
        status: "ready",
        projectedUTR: estimate.value,
        byDate: localDateKey(milestone),
        isProjected: estimate.isProjected,
      };

  const plan = input.planUtr ?? null;
  const nextBand = computeNextBandChange(band, plan ?? playerUtr, school, now, milestone, who, plan != null);
  // The label decides realism (D2, 2026-11-30): a Long shot is out of reach
  // and gets alternatives; a Stretch is close and never does.
  const unreachable = band === "out-of-range";
  const alternatives = unreachable ? findAlternativeSchools(school, input.catalog ?? [], playerUtr) : [];

  return {
    band,
    summary,
    gap,
    pace,
    nextBand,
    unreachable,
    alternatives,
    playersLeaving: PLAYERS_LEAVING_NOTE,
    academics: ACADEMICS_NOTE,
    timing,
  };
}

// ---------------------------------------------------------------------
// GOAL PACE — whole-roadmap version of computeNextBandChange's per-school
// pace check, used by /plan's goal-pace warning (the goal is the plan the
// player set — this just asks "is the
// REQUIRED pace to close player -> goal by senior summer realistic?" using
// the exact same REALISTIC_UTR_IMPROVEMENT_PER_YEAR yardstick and
// summerBeforeSeniorYear milestone every other pace read in this file uses.
// ---------------------------------------------------------------------

export interface GoalPace {
  /** goalUTR - currentUTR, never negative (a goal already met needs 0/yr). */
  gap: number;
  /** ISO "summer before senior year" date. */
  byDate: string;
  /** Null once byDate has already passed — no runway left to divide by. */
  requiredPaceUtrPerYear: number | null;
  paceRead: PaceRead;
}

/**
 * Real pace required to close the gap between a player's actual current
 * UTR and their real roadmap goal (buildRoadmap's goalUTR) by the summer
 * before senior year. Never fabricates a pace from a hypothetical UTR —
 * callers that want the what-if slider's number should pass it in as
 * `currentUTR` explicitly rather than this function inventing a second
 * convention.
 */
export function computeGoalPace(
  currentUTR: number,
  goalUTR: number,
  graduationYear: number,
  now: Date = new Date()
): GoalPace {
  const milestone = summerBeforeSeniorYear(graduationYear);
  const byDate = localDateKey(milestone);
  const gap = Math.max(0, Math.round((goalUTR - currentUTR) * 100) / 100);

  const yearsRemaining = (milestone.getTime() - now.getTime()) / MS_PER_YEAR;
  if (yearsRemaining <= 0) {
    return { gap, byDate, requiredPaceUtrPerYear: null, paceRead: gap > 0 ? "no-time-left" : "within-realistic-range" };
  }

  const requiredPaceUtrPerYear = Math.round((gap / yearsRemaining) * 100) / 100;
  return { gap, byDate, requiredPaceUtrPerYear, paceRead: paceReadFor(requiredPaceUtrPerYear) };
}

// The rule for showing the unrealistic-pace warning moved to lib/fit.ts
// (planGoalNeedsPaceWarning) on 2026-11-19: it needs the plan goal (a goal
// the player set) and the planning cap, both of which live there.

// ---------------------------------------------------------------------
// "CLOSEST SCHOOLS TO YOU" — real catalog schools ranked by the gap fit is
// judged on, for /plan's "Closest schools to you" section. The ranking
// itself is lib/fit.ts closestSchoolsFromReport, read off the fit report.
// ---------------------------------------------------------------------

export interface ClosestSchoolResult {
  school: SchoolLite;
  /** fitGap: team number − the judging rating. Signed: negative means the
   * player is already above the team number. */
  gap: number;
  /** The fit report's label for the school — never classified again. */
  band: SchoolFitBand;
}
