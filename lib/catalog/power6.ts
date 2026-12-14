// UTR Power 6 team numbers (2026-12-14).
//
// Power 6 is UTR's own number for a college team: the sum of the six highest
// UTRs on the team. Divided by six it is the team's LINEUP AVERAGE, the
// average rating of the six players most likely to play. It is a team number,
// no one player's rating, so it prints exactly like the roster average does.
//
// Storage. The database's `team_ranges.source_type` CHECK allows three values
// and "utr_power6" is not one of them; a schema change was off the table for
// this import, so a Power 6 row is stored as `hand_curated` and told apart by
// the text its `source` starts with. `mean` holds the lineup average,
// `source_url` the team's UTR page, `source_date` the day it was read.
//
// Two shapes of row:
//  - a team whose official roster was already hand-checked keeps that check's
//    floor, middle and top, copied onto the new row;
//  - a team with a Power 6 number and nothing else stores the lineup average
//    in all three (the columns are NOT NULL). That is a NUMBER-ONLY team: it
//    has no real floor or top, and no screen may draw or print one for it.

import type { ImportedProgram, TeamRange } from "./programs";

/** What every Power 6 row's `source` starts with. */
export const UTR_POWER6_SOURCE_PREFIX = "UTR Power 6";
/** What the catalog carries as a lineup row's source (its sentence is LINEUP_AVERAGE_NOTE). */
export const UTR_POWER6_SOURCE_LABEL = "UTR Power 6 lineup average";

/** The label and hint for a lineup average, the one copy of each. */
export const LINEUP_AVERAGE_LABEL = "Lineup average";
export const LINEUP_AVERAGE_HINT = "The average UTR of the team's six best players.";

/** Shown where a roster would be, for a team that has only a number. */
export const ROSTER_COMING_SOON = "Roster coming soon";

/** What `programs.conference` holds for a team UTR lists with no conference
 *  (the column cannot be empty). The catalog turns it into "" so a screen's
 *  "D3 · NESCAC · MA" line simply leaves it out. */
export const CONFERENCE_NOT_TRACKED = "Not tracked";

export function catalogConference(conference: string): string {
  return conference.trim() === CONFERENCE_NOT_TRACKED ? "" : conference;
}

export function isPower6Range(range: Pick<TeamRange, "source" | "sourceType">): boolean {
  return range.sourceType === "hand_curated" && range.source.startsWith(UTR_POWER6_SOURCE_PREFIX);
}

/** A Power 6 team with no checked roster behind it: no roster link and no
 *  players read. Its stored floor, middle and top are placeholders. */
export function isNumberOnlyProgram(p: Pick<ImportedProgram, "rosterUrl" | "playersListed">): boolean {
  return !p.rosterUrl && p.playersListed === 0;
}

/**
 * The teams the projection caps may read (lib/projection-rule.ts takes the
 * highest roster top per gender). A number-only team has no top, only a
 * placeholder, so it is left out: the caps stay what the checked rosters say.
 */
export function teamsWithRosterRange<T extends { utrRange?: { numberOnly?: boolean } | null }>(schools: readonly T[]): T[] {
  return schools.filter((s) => !s.utrRange?.numberOnly);
}
