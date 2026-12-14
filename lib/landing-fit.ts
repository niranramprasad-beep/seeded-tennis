import type { SchoolLite } from "@/lib/types";
import { recruitingUtrLine } from "@/lib/fit-copy";
import { buildFitReport, isUsableUtr, type BandCounts } from "@/lib/fit";
import { GOOD_MATCH_GAP_UTR, SCHOOL_FIT_BAND_LABEL, STRETCH_GAP_UTR, teamFitNumber, type FitTeam, type SchoolFitBand } from "@/lib/school-fit";
import { hasRealUtr, pluralNoun } from "@/lib/utils";

// The public landing page's fit checker: the hero whose headline is the
// calculator, and the scale under it (components/seeded/home/fit-hero.tsx;
// Niran, 2026-12-12). Its projection is THE public projection rule
// (lib/projection-rule.ts, Niran, 2026-12-06): the same function, cap and
// target date as the /onboarding quiz, so one player gets one answer. The
// signed-in app's estimate and Plan UTR are untouched.
//
// The answer comes from the ONE fit rule (classifySchoolFit, through
// buildFitReport's today view) run on the projection as printed: same
// thresholds, same team numbers, same "est." marks.

import {
  formatOwnUtr,
  formatProjection,
  projectUtr,
  projectionCaps,
  type Projection,
  type ProjectionGender,
} from "@/lib/projection-rule";

/**
 * What the home page sends the browser for each team: the fields the hero
 * counts and draws with, and nothing else (2026-12-14). The full catalog row
 * is about 800 bytes a team; with 1,350 teams that was over a megabyte of
 * page for four counts and a number line.
 */
export type HeroTeam = Pick<SchoolLite, "slug" | "gender" | "division"> & FitTeam;

/** The catalog cut down to HeroTeam rows. Runs on the server. */
export function heroTeams(schools: readonly SchoolLite[]): HeroTeam[] {
  return schools.map((s) => ({
    slug: s.slug,
    gender: s.gender,
    division: s.division,
    avgRosterUTR: s.avgRosterUTR,
    ...(s.utrRange ? { utrRange: { mean: s.utrRange.mean, ...(s.utrRange.lineup ? { lineup: true } : {}) } } : {}),
  }));
}

/** A program gender, as the catalogue spells it. */
export type LandingGender = ProjectionGender;

/** The rule's caps: the highest whole-number team top per gender, plus one. */
export const landingProjectionCaps = projectionCaps;

export type LandingProjection = Projection;

/** The rule's projection (lib/projection-rule.ts projectUtr). */
export function projectLandingUtr(input: {
  currentUtr: number | null | undefined;
  graduationYear: number;
  gender: LandingGender;
  today: Date;
  cap: number | null;
}): LandingProjection | null {
  if (!hasRealUtr(input.currentUtr) || !isUsableUtr(input.currentUtr)) return null;
  return projectUtr(input);
}

export interface LandingFitResult {
  /** The visitor's rating today, exact. */
  currentUtr: number;
  projection: LandingProjection;
  /** The four counts, judged on the projected rating only. */
  counts: BandCounts;
  /** Every team of this gender. */
  total: number;
}

/**
 * The answer for one gender's programs, judged on the projected rating
 * only. Null without a usable rating.
 */
export function landingFit(input: {
  currentUtr: number | null | undefined;
  graduationYear: number;
  gender: "female" | "male";
  schools: HeroTeam[];
  today: Date;
  /** landingProjectionCaps for this gender, from the server. */
  cap: number | null;
}): LandingFitResult | null {
  const { currentUtr, graduationYear, gender, schools, today, cap } = input;
  const projection = projectLandingUtr({
    currentUtr,
    graduationYear,
    gender: gender === "male" ? "men" : "women",
    today,
    cap,
  });
  if (!projection) return null;
  const report = buildFitReport({
    currentUtr: projection.shown,
    graduationYear,
    gender,
    schools,
    view: "today",
    now: today,
  });
  if (!report) return null;
  return { currentUtr: currentUtr as number, projection, counts: report.todayCounts, total: schools.length };
}

/* ------------------------------------------------------ the typed UTR */

const HERO_UTR_MIN = 1;
const HERO_UTR_MAX = 16.5;

export type HeroUtr =
  | { state: "empty" }
  | { state: "invalid" }
  /** `utr` is what fit is judged on; `clamped` when the typed number was
   *  outside 1.0 to 16.5 and the nearest end is used instead. */
  | { state: "ok"; utr: number; text: string; clamped: boolean };

/** The headline input, read. A plain decimal only ("9.4", "9", ".5",
 *  "9,4"); anything else is not a number. Outside 1.0 to 16.5 the nearest
 *  end is used, and the caller says so. */
export function parseHeroUtr(text: string): HeroUtr {
  const t = text.trim().replace(",", ".");
  if (!t) return { state: "empty" };
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(t)) return { state: "invalid" };
  const typed = Math.round(Number(t) * 100) / 100;
  if (!Number.isFinite(typed)) return { state: "invalid" };
  const utr = Math.min(HERO_UTR_MAX, Math.max(HERO_UTR_MIN, typed));
  return { state: "ok", utr, text: formatOwnUtr(utr), clamped: utr !== typed };
}

/** The line that says a number was out of range. */
export function heroClampLine(utr: number): string {
  return `UTR runs from ${formatOwnUtr(HERO_UTR_MIN)} to ${formatOwnUtr(HERO_UTR_MAX)}, so this uses ${formatOwnUtr(utr)}.`;
}

/** Shown in place of the answer while the input is empty or not a number. */
export const HERO_EMPTY_LINE = "Type your UTR, for example 8.5.";

/* ------------------------------------------------------- the sentence */

/** What the headline can name. "in-range" is Strong fit and Good match
 *  together: every team the rating is at or within 0.5 of (Niran,
 *  2026-12-12, second brief). */
export type HeroGroup = "in-range" | "reach" | "out-of-range";

/** The order the headline looks for a group in: in range first, then a
 *  Stretch, then a Long shot. */
export const HERO_HEADLINE_ORDER = ["in-range", "reach", "out-of-range"] as const satisfies readonly HeroGroup[];

const COUNT_KEY = { likely: "likely", target: "target", reach: "reach", "out-of-range": "outOfRange" } as const;

/** One fit's count. */
function bandCount(counts: BandCounts, band: SchoolFitBand): number {
  return counts[COUNT_KEY[band]];
}

/** One headline group's count. In range = Strong fits + Good matches. */
function groupCount(counts: BandCounts, group: HeroGroup): number {
  return group === "in-range" ? counts.likely + counts.target : bandCount(counts, group);
}

export interface HeroAnswer extends LandingFitResult {
  /** The rating as the sentence prints it ("9.4"). */
  utrText: string;
  clamped: boolean;
  gender: LandingGender;
  /** The projection as printed ("9.7"). */
  projectedText: string;
  /** The group the headline names: the first of HERO_HEADLINE_ORDER with a
   *  team in it. Null only when this gender has no teams at all. */
  group: HeroGroup | null;
  /** How many teams are in that group. */
  count: number;
}

/** Everything the hero and the scale show for one set of inputs. `parsed`
 *  says why there is no answer when there is none. */
export function heroAnswer(input: {
  utrText: string;
  graduationYear: number;
  gender: LandingGender;
  /** This gender's teams only. */
  schools: HeroTeam[];
  today: Date;
  cap: number | null;
}): { parsed: HeroUtr; answer: HeroAnswer | null } {
  const parsed = parseHeroUtr(input.utrText);
  if (parsed.state !== "ok") return { parsed, answer: null };
  const fit = landingFit({
    currentUtr: parsed.utr,
    graduationYear: input.graduationYear,
    gender: input.gender === "men" ? "male" : "female",
    schools: input.schools,
    today: input.today,
    cap: input.cap,
  });
  if (!fit) return { parsed, answer: null };
  const group = HERO_HEADLINE_ORDER.find((g) => groupCount(fit.counts, g) > 0) ?? null;
  return {
    parsed,
    answer: {
      ...fit,
      utrText: parsed.text,
      clamped: parsed.clamped,
      gender: input.gender,
      projectedText: formatProjection(fit.projection),
      group,
      count: group ? groupCount(fit.counts, group) : 0,
    },
  };
}

/** "A" or "An" before a number as it is read aloud: "an 8.5", "an 11",
 *  "a 9.4". Follows what is typed in the input. */
export function utrArticle(utrText: string): "A" | "An" {
  const whole = utrText.trim().replace(",", ".").split(".")[0];
  return /^8/.test(whole) || whole === "11" || whole === "18" ? "An" : "A";
}

export interface HeroSentence {
  article: "A" | "An";
  /** The words between the input and the count (or the rest of the
   *  sentence when there is no count). */
  middle: string;
  /** The count, in ball yellow. Null when the sentence names none. */
  count: string | null;
  /** The words after the count. */
  tail: string;
}

/** The headline when every team is a Long shot: the rating is below every
 *  team's number, said plainly. "Division 1" only while it is true of this
 *  team type's list (more than DIVISION_ONE_MOSTLY of it). */
export function heroBelowLine(mostlyDivisionOne: boolean): string {
  return mostlyDivisionOne ? "UTR is below the Division 1 teams we track." : "UTR is below the teams we track.";
}

/** The headline, in the parts the hero draws around its input.
 *  `mostlyDivisionOne` is divisionMix's call on this team type's list. */
export function heroSentence(answer: HeroAnswer | null, typedText = "", mostlyDivisionOne = false): HeroSentence {
  if (!answer || !answer.group) {
    return { article: "A", middle: "UTR is in range at ... college teams.", count: null, tail: "" };
  }
  const article = utrArticle(typedText || answer.utrText);
  // Only Long shots: no count, no label thrown at every team, and no
  // promise about later. The button under it opens the closest teams.
  if (answer.group === "out-of-range") {
    return { article, middle: heroBelowLine(mostlyDivisionOne), count: null, tail: "" };
  }
  return {
    article,
    middle: answer.group === "in-range" ? "UTR is in range at" : `UTR is a ${SCHOOL_FIT_BAND_LABEL.reach} at`,
    count: String(answer.count),
    tail: `college ${pluralNoun(answer.count, "team", "teams")}.`,
  };
}

/** The headline as one plain sentence: what a screen reader hears, and
 *  what the tests pin. `utrText` is what the input shows. */
export function heroSentenceText(sentence: HeroSentence, utrText: string): string {
  const shown = utrText.trim();
  return [sentence.article, shown, sentence.middle, sentence.count, sentence.tail].filter(Boolean).join(" ");
}

const TEAMS_WORD: Record<LandingGender, string> = { women: "women's", men: "men's" };

/** "124 women's teams". */
function heroTotalText(total: number, gender: LandingGender): string {
  return `${total} ${TEAMS_WORD[gender]} ${pluralNoun(total, "team", "teams")}`;
}

/** The one line under the headline, the player's number said the way every
 *  page says it (Niran, 2026-12-14): "Recruiting UTR 9.7 (9.40 today).
 *  Projected for the summer before senior year. An estimate, not a
 *  promise." Once that summer has passed there is nothing to project, and
 *  the line says so. */
export function heroBasisLine(answer: HeroAnswer): string {
  const line = recruitingUtrLine({ value: answer.projection.shown, isProjected: answer.projection.isProjected }, answer.currentUtr);
  if (answer.projection.targetPassed) return `${line}. The summer before senior year has passed, so it is your UTR today.`;
  if (!answer.projection.isProjected) return `${line}. Nothing is projected on top of your UTR today.`;
  return `${line}. Projected for the summer before senior year. An estimate, not a promise.`;
}

/** The marker's words on the scale: "You 9.7", the rating fit is judged
 *  on. Off the line it says which side: "You 7.9, below this range". */
export function heroMarkerLabel(answer: HeroAnswer, off: "below" | "above" | null = null): string {
  const you = `You ${answer.projection.targetPassed ? answer.utrText : answer.projectedText}`;
  return off ? `${you}, ${off} this range` : you;
}

/** The marker, said in full for a screen reader. */
export function heroMarkerSentence(answer: HeroAnswer): string {
  return answer.projection.targetPassed ? `You are at ${answer.utrText} today` : `You are projected at ${answer.projectedText}`;
}

/** The white button's words. The count is the headline's. */
export function heroButtonLabel(answer: HeroAnswer | null, total: number): string {
  if (!answer || !answer.group) return `See all ${total} ${pluralNoun(total, "team", "teams")}`;
  if (answer.group === "out-of-range") return "See the closest teams";
  return `See the ${answer.count} ${pluralNoun(answer.count, "team", "teams")}`;
}

/** "73 Strong fit teams, open the list": the accessible name of a fit's
 *  link under the scale. */
export function heroBandLinkLabel(count: number, band: SchoolFitBand): string {
  return `${count} ${SCHOOL_FIT_BAND_LABEL[band]} ${pluralNoun(count, "team", "teams")}, open the list`;
}

/** The four counts in one sentence, for a screen reader, in the scale's
 *  left-to-right order. */
export function heroCountsSentence(answer: HeroAnswer): string {
  const parts = HERO_SCALE_ORDER.map(
    (b) => `${bandCount(answer.counts, b)} ${SCHOOL_FIT_BAND_LABEL[b]}`
  );
  return `Of ${heroTotalText(answer.total, answer.gender)}: ${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}.`;
}

/* ---------------------------------------------------------- the scale */

/** Left to right on the number line: teams at or below the player first. */
export const HERO_SCALE_ORDER = ["likely", "target", "reach", "out-of-range"] as const satisfies readonly SchoolFitBand[];

export interface HeroScaleBand {
  band: SchoolFitBand;
  /** Where the band starts and how wide it is, as fractions of the line.
   *  Zero wide when the band falls outside the line. */
  start: number;
  width: number;
  count: number;
}

export interface HeroScale {
  /** The line's ends: the lowest team number rounded down, the highest
   *  rounded up. Whole numbers. */
  min: number;
  max: number;
  /** Every whole UTR on the line. */
  ticks: number[];
  /** The four bands, in HERO_SCALE_ORDER. Empty without an answer. */
  bands: HeroScaleBand[];
  /** The player's projected rating as a fraction of the line, held at the
   *  nearest end when it is off the line. Null without an answer. */
  marker: number | null;
  /** Which end the rating is past, when it is off the line: the marker
   *  then points off that end instead of standing on a number that is not
   *  the player's. */
  markerOff: "below" | "above" | null;
}

/** A team-number line for one gender's teams. Null when there are none. */
export function heroScale(schools: readonly HeroTeam[], answer: HeroAnswer | null): HeroScale | null {
  if (schools.length === 0) return null;
  let low = Infinity;
  let high = -Infinity;
  for (const s of schools) {
    const n = teamFitNumber(s).value;
    if (!Number.isFinite(n)) continue;
    low = Math.min(low, n);
    high = Math.max(high, n);
  }
  if (!Number.isFinite(low)) return null;
  const min = Math.floor(low);
  const max = Math.max(Math.ceil(high), min + 1);
  const span = max - min;
  const ticks = Array.from({ length: span + 1 }, (_, i) => min + i);
  if (!answer) return { min, max, ticks, bands: [], marker: null, markerOff: null };

  // The fit rule's own thresholds, measured up from the rating fit is
  // judged on (the projection as printed).
  const you = answer.projection.shown;
  const at = (utr: number) => (Math.min(max, Math.max(min, utr)) - min) / span;
  const raw = [min, you, you + GOOD_MATCH_GAP_UTR, you + STRETCH_GAP_UTR, max];
  const edges = raw.map(at);
  const bands: HeroScaleBand[] = HERO_SCALE_ORDER.map((band, i) => ({
    band,
    start: edges[i],
    width: Math.max(0, edges[i + 1] - edges[i]),
    count: bandCount(answer.counts, band),
  }));
  // A Good match or Stretch band with no team in it that runs off an end
  // of the line is not drawn: a sliver of colour at the edge would say
  // "some teams are a Stretch" when none is. Its visible part goes to the
  // band beside it, toward the middle of the line (Niran, 2026-12-13).
  for (const i of [1, 2]) {
    if (bands[i].count === 0 && bands[i].width > 0 && raw[i] < min) {
      bands[i + 1] = { ...bands[i + 1], start: bands[i].start, width: bands[i + 1].width + bands[i].width };
      bands[i] = { ...bands[i], width: 0 };
    }
  }
  for (const i of [2, 1]) {
    if (bands[i].count === 0 && bands[i].width > 0 && raw[i + 1] > max) {
      bands[i - 1] = { ...bands[i - 1], width: bands[i - 1].width + bands[i].width };
      bands[i] = { ...bands[i], start: bands[i].start + bands[i].width, width: 0 };
    }
  }
  return { min, max, ticks, bands, marker: at(you), markerOff: you < min ? "below" : you > max ? "above" : null };
}

/* ------------------------------------------------- the division line */

/** How many of a team list are Division 1. */
interface DivisionMix {
  total: number;
  d1: number;
  d2: number;
  d3: number;
  /** d1 / total, 0 to 1. Zero when there are no teams. */
  d1Share: number;
}

export function divisionMix(schools: readonly Pick<SchoolLite, "division">[]): DivisionMix {
  const count = (d: SchoolLite["division"]) => schools.filter((s) => s.division === d).length;
  const [d1, d2, d3] = [count("D1"), count("D2"), count("D3")];
  return { total: schools.length, d1, d2, d3, d1Share: schools.length === 0 ? 0 : d1 / schools.length };
}

/** Said under the scale only while it is true: more than this share of the
 *  chosen team type's teams are Division 1. */
export const DIVISION_ONE_MOSTLY = 0.6;
// Until 2026-12-14 this went on to say more Division 2 and 3 teams were
// coming. They are here now (UTR's lineup averages for all three
// divisions), so the line only states the mix, and only while it is true.
export const HERO_DIVISION_LINE = "Most of the teams we track are Division 1.";

/** The scale's one caption, or null when the teams are not mostly Division 1. */
export function heroDivisionLine(schools: readonly Pick<SchoolLite, "division">[]): string | null {
  return divisionMix(schools).d1Share > DIVISION_ONE_MOSTLY ? HERO_DIVISION_LINE : null;
}
