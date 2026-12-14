// The spreadsheet sync (Herdy's 2026-11-21 action item): one school catalog
// built from the legacy TypeScript list AND the owner's sheet, imported into
// programs / team_ranges / program_details (migrations 048, 053).
//
// Before this, /schools banded every school on the legacy list's UNVERIFIED
// estimates and showed the sheet's real numbers in a separate preview section
// with no band — and for the 22 teams on both, it hid the real numbers and
// showed the estimate. Measured 2026-11-22: UNC women's estimate was
// 10.9/12.1, the sheet's quartile range 9.77/10.43; Vanderbilt men 11.4/12.6
// vs 12.94/13.34. Players were being banded against the wrong numbers.
//
// Rules, each tested in merge.test.ts:
//   1. Only a program bandableTeamRange() accepts (current, sourced, valid,
//      not stale) AND whose current range came from the sheet's importer
//      (hand_curated, source starting UTR_DATABASE_SOURCE_PREFIX) changes
//      anything: every sentence the UI says about a merged range ("Roster
//      checked", floor = lower quartile, middle = median) describes that
//      method. A coach-submitted or admin-entered range does not merge
//      (independent review, 2026-11-22, HIGH). Anything else stays out of
//      the catalog and out of every band; the preview section lists it.
//   2. A legacy school that is the same team (legacyMatchFor) keeps its slug,
//      name, location and US News rank — saved targets keep working — and
//      takes the sheet's floor and middle, with `utrRange` carrying the source.
//   3. Any other rated program joins the catalog under its own slug, with
//      the location from Program Info or null ("Not tracked"), and no US
//      News rank (null: the sheet has none, and none is invented).
//   6. (2026-12-14) A range from UTR's own Power 6 team number merges too
//      (lib/catalog/power6.ts): `utrRange.lineup` marks its mean as a lineup
//      average, and `utrRange.numberOnly` a team with that number and no
//      checked roster, whose floor, middle and top are placeholders no screen
//      draws. A legacy school also matches on its full name alone, and takes
//      the program's division when UTR lists it under a new one.
//   4. Nothing is guessed: the floor is the range's low (lower quartile),
//      the middle its middle (median), and `utrRange.mean` its mean — the
//      number the row shows and classifySchoolFit judges (2026-11-30), the
//      same one bandableRange() hands it. One fit path. Since 2026-12-05
//      the floor, middle and top are WHOLE numbers (floored) and
//      `avgRosterUTR` is the exact mean (the school's "average roster
//      UTR"): nothing exact but the average reaches a page (Niran).
//   5. A range stored without an average (from before migration 056) does
//      not merge: the fit label is judged on the average the row shows, and
//      a row that could only show its median as "12.xx" would break "same
//      shown number, same label" (independent verifier, 2026-11-30). The
//      school keeps its estimate, or stays out of the catalog. None exists
//      on production or staging; every current sheet range carries a mean.

import type { Division, School } from "@/lib/types";
import { legacyMatchFor } from "./legacy-match";
import { catalogConference, isNumberOnlyProgram, isPower6Range, UTR_POWER6_SOURCE_LABEL } from "./power6";
import { bandableTeamRange, leavingFor, RANGE_SOURCE_TYPE_LABEL, type ImportedProgram, type TeamRange } from "./programs";
import { slugify } from "./roster-import";
import { UTR_DATABASE_SOURCE_PREFIX } from "./utr-database";

/** Presentation only, never shown as a fact about a school: no component
 * reads these today (2026-11-22), and they keep the School shape whole. */
const NEUTRAL_COLORS = { primaryColor: "#4B5563", secondaryColor: "#E5E7EB", textColor: "#FFFFFF" } as const;

const CATALOG_DIVISIONS: readonly Division[] = ["D1", "D2", "D3"];

/** "University of Alabama" -> "Alabama", "Auburn University" -> "Auburn",
 * "University of Texas (Austin)" -> "Texas". A shortening of the school's
 * own name, never a nickname. The parenthetical goes first and the result
 * is trimmed before the prefix/suffix strip ("Miami University (Ohio)" ->
 * "Miami"). */
export function shortSchoolName(name: string): string {
  const base = name.replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
  const s = base.replace(/^University of\s+/i, "").replace(/\s+University$/i, "").trim();
  return s || name;
}

/** The sheet importer's range, and only that (rule 1) — and only with its
 * average (rule 5). */
function sheetRange(p: ImportedProgram, now: Date): TeamRange | null {
  const range = bandableTeamRange(p, now);
  if (!range || range.sourceType !== "hand_curated") return null;
  // Two sources feed the catalog: the sheet's hand-checked rosters and UTR's
  // own Power 6 team numbers (lib/catalog/power6.ts, 2026-12-14).
  if (!range.source.startsWith(UTR_DATABASE_SOURCE_PREFIX) && !isPower6Range(range)) return null;
  if (range.mean == null) return null; // rule 5
  return range;
}

/** A checked roster's floor, middle and top as WHOLE numbers only (Niran,
 * 2026-12-05): no page, payload or bar position may carry the exact value,
 * because a top or a floor can be one college player's rating. The exact
 * average (a mean of several ratings) is the one team number kept exactly.
 * Floored here as well as in the database (migration 058's
 * team_ranges_public()), so a caller that hands in exact numbers still
 * ships none. */
export function wholeTeamNumber(v: number): number {
  return Math.floor(v);
}

function utrRangeOf(range: TeamRange, p: ImportedProgram): NonNullable<School["utrRange"]> {
  const lineup = isPower6Range(range);
  return {
    ...(lineup ? { lineup: true } : {}),
    // A Power 6 number with no checked roster behind it: the stored floor,
    // middle and top are placeholders, so the range says so.
    ...(lineup && isNumberOnlyProgram(p) ? { numberOnly: true } : {}),
    low: wholeTeamNumber(range.low),
    middle: wholeTeamNumber(range.middle),
    high: wholeTeamNumber(range.high),
    mean: range.mean,
    // No screen prints this text; a lineup row's stored sentence is the same
    // 150 characters on 1,357 teams, so the catalog carries its short name.
    source: lineup ? UTR_POWER6_SOURCE_LABEL : `${RANGE_SOURCE_TYPE_LABEL[range.sourceType]}: ${range.source}`,
    sourceUrl: range.sourceUrl,
    sourceDate: range.sourceDate,
  };
}

function detailsOf(p: ImportedProgram): School["details"] {
  if (!p.details) return undefined;
  const { city: _city, state: _state, ...rest } = p.details;
  return rest;
}

export interface MergeResult {
  schools: School[];
  /** Imported slugs now in `schools` (merged into a legacy row or added). */
  mergedProgramSlugs: Set<string>;
}

export function mergeCatalog(legacy: readonly School[], imported: readonly ImportedProgram[], now: Date): MergeResult {
  const bySlug = new Map(legacy.map((s) => [s.slug, { ...s }]));
  const added: School[] = [];
  const merged = new Set<string>();
  // One team, one row: a legacy row takes at most one program, and two
  // imported programs for the same school + gender add only one row (the
  // first; programs arrive ordered by school name).
  const legacyTaken = new Set<string>();
  const addedKeys = new Set<string>();

  for (const p of imported) {
    const range = sheetRange(p, now);
    if (!range) continue; // rule 1
    const match = legacyMatchFor(p, legacy);
    if (match) {
      if (legacyTaken.has(match.slug)) continue;
      legacyTaken.add(match.slug);
      // rule 2
      const row = bySlug.get(match.slug)!;
      // Whole floor; the team's exact average (rule 5: never null here).
      row.minCompetitiveUTR = wholeTeamNumber(range.low);
      row.avgRosterUTR = range.mean!;
      row.utrRange = utrRangeOf(range, p);
      // UTR lists a school that changed division under its new one; the
      // hand-typed row follows it, with the conference that goes with it.
      if (row.division !== p.division && CATALOG_DIVISIONS.includes(p.division as Division)) {
        row.division = p.division as Division;
        row.conference = catalogConference(p.conference);
      }
      row.details = detailsOf(p) ?? row.details;
      row.rosterUrl = p.rosterUrl;
      row.programSlug = p.slug;
      row.leaving = leavingFor(p, now) ?? undefined;
      merged.add(p.slug);
      continue;
    }
    if (!CATALOG_DIVISIONS.includes(p.division as Division)) continue;
    if (bySlug.has(p.slug)) continue; // a slug clash would shadow a legacy page; never expected
    // One row per program. Two programs can share a name (there is an
    // "Anderson University" in Division 2 and another in Division 3), so the
    // division is part of the key; the name is compared in full, because a
    // name KEY folds "Trinity College" and "Trinity University" together.
    const key = `${slugify(p.school)}|${p.gender}|${p.division}`;
    if (addedKeys.has(key)) continue;
    addedKeys.add(key);
    // rule 3
    added.push({
      id: p.slug,
      slug: p.slug,
      name: p.school,
      shortName: shortSchoolName(p.school),
      city: p.details?.city ?? null,
      state: p.details?.state ?? null,
      conference: catalogConference(p.conference),
      division: p.division as Division,
      gender: p.gender,
      ...NEUTRAL_COLORS,
      avgRosterUTR: range.mean!,
      minCompetitiveUTR: wholeTeamNumber(range.low),
      usNewsRanking: null,
      utrRange: utrRangeOf(range, p),
      details: detailsOf(p),
      rosterUrl: p.rosterUrl,
      programSlug: p.slug,
      ...(leavingFor(p, now) ? { leaving: leavingFor(p, now)! } : {}),
    });
    merged.add(p.slug);
  }

  const schools = [...legacy.map((s) => bySlug.get(s.slug)!), ...added];
  // Two schools can shorten to one name ("Westminster College (PA)" and
  // "Westminster College (Missouri)", "University of Miami (Florida)" and
  // "Miami University (Ohio)"). A list with two identical rows is a list a
  // reader cannot trust, so an added school whose short name is not unique
  // for its gender keeps its full name.
  const shortNameCount = new Map<string, number>();
  const shortKey = (s: School) => `${s.gender}|${s.shortName.toLowerCase()}`;
  for (const s of schools) shortNameCount.set(shortKey(s), (shortNameCount.get(shortKey(s)) ?? 0) + 1);
  for (const s of added) {
    if ((shortNameCount.get(shortKey(s)) ?? 0) > 1) s.shortName = s.name;
  }

  return { schools, mergedProgramSlugs: merged };
}
