import type { SchoolLite } from "@/lib/types";
import { buildFitReport, isUsableUtr, type BandCounts } from "@/lib/fit";
import { GOOD_MATCH_GAP_UTR, SCHOOL_FIT_BAND_LABEL, STRETCH_GAP_UTR, teamFitNumber, type SchoolFitBand } from "@/lib/school-fit";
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
  schools: SchoolLite[];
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

/** The order the headline looks for a group in: the best that is not
 *  empty (Niran, 2026-12-12). */
export const HERO_HEADLINE_ORDER = ["target", "likely", "reach", "out-of-range"] as const satisfies readonly SchoolFitBand[];

const COUNT_KEY = { likely: "likely", target: "target", reach: "reach", "out-of-range": "outOfRange" } as const;

/** One group's count. */
function bandCount(counts: BandCounts, band: SchoolFitBand): number {
  return counts[COUNT_KEY[band]];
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
  band: SchoolFitBand | null;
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
  schools: SchoolLite[];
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
  const band = HERO_HEADLINE_ORDER.find((b) => bandCount(fit.counts, b) > 0) ?? null;
  return {
    parsed,
    answer: {
      ...fit,
      utrText: parsed.text,
      clamped: parsed.clamped,
      gender: input.gender,
      projectedText: formatProjection(fit.projection),
      band,
      count: band ? bandCount(fit.counts, band) : 0,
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

/** The headline, in the parts the hero draws around its input. */
export function heroSentence(answer: HeroAnswer | null, typedText = ""): HeroSentence {
  if (!answer || !answer.band) {
    return { article: "A", middle: "UTR is a ... at ... college teams.", count: null, tail: "" };
  }
  const article = utrArticle(typedText || answer.utrText);
  const label = SCHOOL_FIT_BAND_LABEL[answer.band];
  // Only Long shots: no count, and no promise about later either.
  if (answer.band === "out-of-range") {
    return { article, middle: `UTR is a ${label} at every team we track, for now.`, count: null, tail: "" };
  }
  return {
    article,
    middle: `UTR is a ${label} at`,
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

/** The groups the second line may name beside the headline's: the ones a
 *  player is within reach of. Long shots are not listed; they are part of
 *  the total, and the scale under the hero counts them. */
const HERO_OTHER_ORDER = ["target", "likely", "reach"] as const satisfies readonly SchoolFitBand[];

/**
 * "Plus 73 Safe bets and 23 Stretches, out of 124 women's teams.": the
 * other groups with a team in them, never one with zero, then the total for
 * this team type. With no other group: "Out of 124 women's teams."
 */
export function heroOthersLine(
  answer: HeroAnswer,
  label: Record<SchoolFitBand, { one: string; many: string }>
): string {
  const total = heroTotalText(answer.total, answer.gender);
  const others = HERO_OTHER_ORDER.filter((b) => b !== answer.band && bandCount(answer.counts, b) > 0).map((b) => {
    const n = bandCount(answer.counts, b);
    return `${n} ${pluralNoun(n, label[b].one, label[b].many)}`;
  });
  if (others.length === 0) return `Out of ${total}.`;
  const list = others.length === 1 ? others[0] : `${others.slice(0, -1).join(", ")} and ${others[others.length - 1]}`;
  return `Plus ${list}, out of ${total}.`;
}

/** "Based on a projected 9.7 by the summer before senior year. An
 *  estimate, not a promise." Once that summer has passed there is nothing
 *  to project, and the line says which rating is used. */
export function heroBasisLine(answer: HeroAnswer): string {
  if (answer.projection.targetPassed) {
    return `Based on your UTR today (${answer.utrText}): the summer before senior year has passed.`;
  }
  return `Based on a projected ${answer.projectedText} by the summer before senior year. An estimate, not a promise.`;
}

/** The marker's words on the scale: "You: 9.7 projected". */
export function heroMarkerLabel(answer: HeroAnswer): string {
  return answer.projection.targetPassed ? `You: ${answer.utrText} today` : `You: ${answer.projectedText} projected`;
}

/** The white button's words. The count is the headline's. */
export function heroButtonLabel(answer: HeroAnswer | null, total: number): string {
  if (!answer || !answer.band) return `See all ${total} ${pluralNoun(total, "team", "teams")}`;
  if (answer.band === "out-of-range") return "See the closest teams";
  return `See the ${answer.count} ${pluralNoun(answer.count, "team", "teams")}`;
}

/** "73 Safe bet teams, open the list": a band's accessible name. */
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
export function heroScale(schools: readonly SchoolLite[], answer: HeroAnswer | null): HeroScale | null {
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
  const edges = [at(min), at(you), at(you + GOOD_MATCH_GAP_UTR), at(you + STRETCH_GAP_UTR), at(max)];
  const bands = HERO_SCALE_ORDER.map((band, i) => ({
    band,
    start: edges[i],
    width: Math.max(0, edges[i + 1] - edges[i]),
    count: bandCount(answer.counts, band),
  }));
  return { min, max, ticks, bands, marker: at(you), markerOff: you < min ? "below" : you > max ? "above" : null };
}

export interface ScaleLabelSlot {
  /** 0: directly under its band. 1: the row below, on a leader line. */
  row: 0 | 1;
  /** The label's centre, as a fraction of the line. */
  x: number;
  /** The band's own centre, where the leader starts. */
  anchor: number;
}

/** The narrowest line the labels are laid out for (the page container at
 *  1024 wide). Wider lines only give them more room. */
export const SCALE_LAYOUT_PX = { line: 976, label: 116, gap: 12 } as const;

/**
 * Where each band's label goes (desktop). A band wide enough for its label
 * keeps it directly underneath. A narrower band's label drops to a second
 * row on a leader line; labels in that row are spread apart so none
 * overlaps and none runs off either end. A band of zero width has no label
 * (null). Pure, in fractions, so the server and the browser agree.
 */
export function scaleLabelLayout(
  bands: readonly Pick<HeroScaleBand, "start" | "width">[],
  px: { line: number; label: number; gap: number } = SCALE_LAYOUT_PX
): (ScaleLabelSlot | null)[] {
  const half = px.label / 2 / px.line;
  const step = (px.label + px.gap) / px.line;
  const slots: (ScaleLabelSlot | null)[] = bands.map((b) => {
    if (b.width <= 0) return null;
    const anchor = b.start + b.width / 2;
    const fits = b.width * px.line >= px.label + px.gap;
    return { row: fits ? 0 : 1, x: fits ? anchor : Math.min(1 - half, Math.max(half, anchor)), anchor };
  });
  const dropped = slots.filter((s): s is ScaleLabelSlot => s !== null && s.row === 1);
  for (let i = 1; i < dropped.length; i++) dropped[i].x = Math.max(dropped[i].x, dropped[i - 1].x + step);
  if (dropped.length > 0) {
    const last = dropped[dropped.length - 1];
    last.x = Math.min(last.x, 1 - half);
    for (let i = dropped.length - 2; i >= 0; i--) dropped[i].x = Math.min(dropped[i].x, dropped[i + 1].x - step);
  }
  return slots;
}
