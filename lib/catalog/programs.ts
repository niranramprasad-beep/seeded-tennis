// Imported programs (migration 048): the shape the UI reads, and the rules
// for what may be said about them. Pure; the loader is lib/db/programs.ts.
//
// Three rules, each enforced here so no component has to remember them:
//
// 1. A program with no usable team range has NO level. It reads "Level not
//    rated yet" and bandableRange() returns null, so it can never be handed
//    to classifySchoolFit — never a Good match, never a Strong fit, never a
//    label at all: no invented team number.
// 2. A range is shown only with its source and date, and a range older than
//    RANGE_STALE_AFTER_DAYS is shown greyed and kept out of bands
//    (DATA_QUALITY.md: stale = show, don't compute).
// 3. The final-year count always carries the roster season it came from and
//    the date the roster was read. A 2025-26 roster says so plainly — its
//    final-year players have already finished.

import type { SchoolDetails, SchoolLeaving, SchoolLite } from "@/lib/types";
import { formatTeamAverage, formatTeamUtr, formatTeamUtrRange } from "@/lib/utils";
import { currentSeasonStartYear, finalYearClass } from "./class-year";
import type { CatalogDivision, CatalogGender } from "./roster-import";

export type RangeSourceType = "licensed_feed" | "coach_submitted" | "hand_curated";

export const RANGE_SOURCE_TYPES: readonly RangeSourceType[] = ["licensed_feed", "coach_submitted", "hand_curated"];

export const RANGE_SOURCE_TYPE_LABEL: Record<RangeSourceType, string> = {
  licensed_feed: "Licensed data feed",
  coach_submitted: "Submitted by the program's coach",
  hand_curated: "Hand-curated from public sources",
};

/** CATALOG_EXPANSION.md: "A range older than about 12 months shows as stale." */
const RANGE_STALE_AFTER_DAYS = 365;

export const LEVEL_NOT_RATED = "Level not rated yet";

export interface TeamRange {
  low: number;
  middle: number;
  high: number;
  /** Mean of the same reliable ratings (team_ranges.mean, 056); null on
   * history rows and on ranges not written by the sheet importer. */
  mean: number | null;
  sourceType: RangeSourceType;
  source: string;
  sourceUrl: string | null;
  /** yyyy-mm-dd */
  sourceDate: string;
  /** ISO timestamp, tie-break between two ranges with the same sourceDate. */
  createdAt: string;
}

export interface ImportedProgram {
  id: string;
  slug: string;
  school: string;
  gender: CatalogGender;
  division: CatalogDivision;
  conference: string;
  rosterUrl: string | null;
  seasonShown: string;
  seasonStartYear: number;
  playersListed: number;
  unknownClassCount: number;
  /** yyyy-mm-dd the roster was read. */
  sourceDate: string;
  sourceUrl: string | null;
  classCounts: { classYear: number; players: number }[];
  /** Every range on record, any order. currentRange() picks. */
  ranges: TeamRange[];
  /** program_details (migration 053), or null when there is no row (or 053
   * is not on this database yet). */
  details?: ProgramDetails | null;
}

export interface ProgramDetails extends SchoolDetails {
  city: string | null;
  state: string | null;
}

/* ---------------------------------------------------------------- dates */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-11-19" -> "Nov 19, 2026". String parts only: no Date, no time
 * zone, so New York and Auckland print the same day. */
export function formatIsoDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`;
}

/** Whole days from a yyyy-mm-dd date to a local "today". UTC arithmetic on
 * the calendar parts only, so DST and the machine's zone cannot move it. */
export function daysSince(iso: string, now: Date): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return Number.POSITIVE_INFINITY;
  const then = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.floor((today - then) / 86_400_000);
}

/* --------------------------------------------------------------- ranges */

/** The range entered most recently (entry time, then source date).
 *
 * Ranges cannot be edited or deleted from any client — a correction is a new
 * row. Ordering by entry time is what makes that work: a range saved with a
 * wrong (too late) source date is corrected by entering the right one, which
 * then becomes current. Ordering by source date first (the first version)
 * made such a mistake uncorrectable from the admin page (independent review,
 * 2026-11-20). The source date is still shown beside the number and still
 * drives staleness. */
export function currentRange(program: Pick<ImportedProgram, "ranges">): TeamRange | null {
  if (program.ranges.length === 0) return null;
  return [...program.ranges].sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt) || b.sourceDate.localeCompare(a.sourceDate)
  )[0];
}

function rangeIsStale(range: TeamRange, now: Date): boolean {
  return daysSince(range.sourceDate, now) > RANGE_STALE_AFTER_DAYS;
}

function validRange(r: TeamRange): boolean {
  return (
    [r.low, r.middle, r.high].every((v) => Number.isFinite(v) && v >= 1 && v <= 16.5) &&
    // The average is what fit is judged on: absent is allowed (a range from
    // before 056), a number that is not a UTR is not.
    (r.mean == null || (Number.isFinite(r.mean) && r.mean >= 1 && r.mean <= 16.5)) &&
    r.low <= r.middle &&
    r.middle <= r.high &&
    r.source.trim().length >= 3 &&
    /^\d{4}-\d{2}-\d{2}$/.test(r.sourceDate)
  );
}

/**
 * THE GATE. The only way an imported program reaches fit math. Returns what
 * classifySchoolFit reads — the team's average (`utrRange.mean`, the number
 * on its row; the median stands in for a range stored without one) — from a
 * current, sourced, non-stale range, or null, and the caller must leave the
 * program out of every label and every count.
 */
export function bandableRange(
  program: Pick<ImportedProgram, "ranges">,
  now: Date
): (Pick<SchoolLite, "minCompetitiveUTR" | "avgRosterUTR"> & { utrRange: { mean: number | null } }) | null {
  const range = bandableTeamRange(program, now);
  return range ? { minCompetitiveUTR: range.low, avgRosterUTR: range.middle, utrRange: { mean: range.mean } } : null;
}

/** The same gate as bandableRange(), returning the whole range (with its
 * source and date) for the catalog merge (lib/catalog/merge.ts). */
export function bandableTeamRange(program: Pick<ImportedProgram, "ranges">, now: Date): TeamRange | null {
  const range = currentRange(program);
  if (!range || !validRange(range) || rangeIsStale(range, now)) return null;
  return range;
}

export interface RangeDisplay {
  /** "Level not rated yet", or "Team UTR 5.xx–7.xx · middle 6.xx · average 6.41". */
  headline: string;
  /** "Hand-curated from public sources: <source>, Nov 19, 2026" or null. */
  sourceLine: string | null;
  sourceUrl: string | null;
  stale: boolean;
  rated: boolean;
}

export function rangeDisplay(program: Pick<ImportedProgram, "ranges">, now: Date): RangeDisplay {
  const range = currentRange(program);
  if (!range || !validRange(range)) {
    return { headline: LEVEL_NOT_RATED, sourceLine: null, sourceUrl: null, stale: false, rated: false };
  }
  const stale = rangeIsStale(range, now);
  return {
    // Whole numbers only (Niran, 2026-12-05): a floor, middle or top can be
    // one player's rating. The exact average is the one exact team number.
    headline:
      `Team UTR ${formatTeamUtrRange(range.low, range.high)} · middle ${formatTeamUtr(range.middle)}` +
      (range.mean != null ? ` · average ${formatTeamAverage(range.mean)}` : ""),
    sourceLine:
      `${RANGE_SOURCE_TYPE_LABEL[range.sourceType]}: ${range.source}, ${formatIsoDate(range.sourceDate)}` +
      (stale ? " — over a year old, so not used for fit" : ""),
    sourceUrl: range.sourceUrl,
    stale,
    rated: !stale,
  };
}

/* ---------------------------------------------------------- final year */

export function finalYearCountFor(program: Pick<ImportedProgram, "classCounts" | "seasonStartYear">): number {
  const finalClass = finalYearClass(program.seasonStartYear);
  return program.classCounts.find((c) => c.classYear === finalClass)?.players ?? 0;
}

/** True when the roster is from an earlier season than the one under way. */
function rosterIsFromEarlierSeason(program: Pick<ImportedProgram, "seasonStartYear">, now: Date): boolean {
  return program.seasonStartYear < currentSeasonStartYear(now);
}

/**
 * The Schools list's Openings value: how many players are in their final
 * season on the CURRENT season's roster. Null (the empty-cell dash) when
 * there is no count we can stand behind:
 *   - no players listed, or no class rows at all;
 *   - every class label unreadable;
 *   - a roster from an earlier season, whose seniors have already finished;
 *   - nobody counted as leaving while some class labels were unreadable.
 *     "0 leaving" would then be a claim: an unread label may be a senior
 *     (6 of 202 production teams, 2026-11-29).
 * When some players ARE counted and some labels were unreadable, the count
 * is a floor, and the cell says so: "2+ leaving" (`atLeast`).
 */
export function leavingFor(program: ImportedProgram, now: Date): SchoolLeaving | null {
  if (program.playersListed === 0 || program.classCounts.length === 0) return null;
  if (program.unknownClassCount >= program.playersListed) return null;
  if (rosterIsFromEarlierSeason(program, now)) return null;
  const count = finalYearCountFor(program);
  const atLeast = program.unknownClassCount > 0;
  if (count === 0 && atLeast) return null;
  return {
    count,
    atLeast,
    season: program.seasonShown,
    sourceDate: program.sourceDate,
    unknownClassCount: program.unknownClassCount,
    playersListed: program.playersListed,
  };
}

/** "2 leaving", or "2+ leaving" when unread class labels make it a floor. */
export function leavingLabel(leaving: SchoolLeaving): string {
  return `${leaving.count}${leaving.atLeast ? "+" : ""} leaving`;
}

/** The cell's hover title: what the number counts, where and when it was read. */
export function leavingTitle(leaving: SchoolLeaving): string {
  const who = leaving.count === 1 ? "player" : "players";
  const lead = leaving.atLeast ? "At least " : "";
  const base = `${lead}${leaving.count} ${who} in their final season on the ${leaving.season} roster, checked ${formatIsoDate(leaving.sourceDate)}. A count of who is leaving, not a promise of a spot.`;
  return leaving.atLeast
    ? `${base} ${leaving.unknownClassCount} of ${leaving.playersListed} listed players had a class year we could not read, so the real number may be higher.`
    : base;
}

export interface FinalYearDisplay {
  /** "4 seniors on the 2025-26 roster, checked Nov 19, 2026" or "Not tracked". */
  text: string;
  /** Extra plain-language caveats (earlier season, unreadable class labels). */
  notes: string[];
  tracked: boolean;
}

/**
 * The final-year line. "Seniors" here means every player in their final
 * season on that roster — seniors, graduate students and 5th-years — which
 * the /schools section's intro says. Never "open spots", never a forecast.
 */
export function finalYearDisplay(program: ImportedProgram, now: Date): FinalYearDisplay {
  if (program.playersListed === 0) {
    return { text: "Not tracked", notes: ["The roster listed no players when it was read."], tracked: false };
  }
  if (program.unknownClassCount >= program.playersListed) {
    // Every class label was unreadable (one real roster prints no class
    // column at all). "0 seniors" would be a claim; this is unknown.
    const notes = ["The roster page listed no class years we could read, so seniors can't be counted."];
    if (rosterIsFromEarlierSeason(program, now)) {
      notes.push(`This is the ${program.seasonShown} roster, not the current season's.`);
    }
    return { text: "Not tracked", notes, tracked: false };
  }
  const n = finalYearCountFor(program);
  const who = n === 1 ? "senior" : "seniors";
  const text = `${n} ${who} on the ${program.seasonShown} roster, checked ${formatIsoDate(program.sourceDate)}`;
  const notes: string[] = [];
  if (rosterIsFromEarlierSeason(program, now)) {
    notes.push(
      `This is the ${program.seasonShown} roster, not the current season's. Its seniors have already finished.`
    );
  }
  if (program.unknownClassCount > 0) {
    const k = program.unknownClassCount;
    notes.push(
      `${k} of ${program.playersListed} listed player${program.playersListed === 1 ? "" : "s"} had a class year we could not read, so the count may be low.`
    );
  }
  return { text, notes, tracked: true };
}
