// UTR Power 6 lineup averages in the catalog (2026-12-14).
//
// What must stay true: a Power 6 row merges like a sheet row; a team with a
// lineup average and no checked roster is marked NUMBER-ONLY, and nothing
// draws or prints a floor, middle or top for it; a team that already had a
// checked roster keeps that roster's floor and top; the projection caps read
// only real roster tops.

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { School } from "@/lib/types";
import { mergeCatalog } from "./merge";
import type { ImportedProgram, TeamRange } from "./programs";
import {
  CONFERENCE_NOT_TRACKED,
  LINEUP_AVERAGE_HINT,
  LINEUP_AVERAGE_LABEL,
  isNumberOnlyProgram,
  isPower6Range,
  ROSTER_COMING_SOON,
  teamsWithRosterRange,
  UTR_POWER6_SOURCE_LABEL,
  UTR_POWER6_SOURCE_PREFIX,
} from "./power6";
import { alternativeCandidates, classifySchoolFit, findAlternativeSchools, fitBasis, schoolRangeBar, teamFitNumber, teamGapPhrase } from "@/lib/school-fit";
import { fitComparisonSentence, rangeCaption, schoolsListTeamLine, teamRangeCaption } from "@/lib/fit-copy";
import { heroTeams } from "@/lib/landing-fit";
import { projectionCaps } from "@/lib/projection-rule";
import { schoolRangeNote, teamRangeNote } from "@/lib/db/schools";

const NOW = new Date(2026, 11, 14);

function p6Range(over: Partial<TeamRange> = {}): TeamRange {
  return {
    low: 8.13,
    middle: 8.13,
    high: 8.13,
    mean: 8.13,
    sourceType: "hand_curated",
    source: `${UTR_POWER6_SOURCE_PREFIX} lineup average (UTR's team number, the sum of the team's six highest UTRs, divided by six)`,
    sourceUrl: "https://app.utrsports.net/colleges/1234",
    sourceDate: "2026-12-13",
    createdAt: "2026-12-14T06:00:00Z",
    ...over,
  };
}

function numberOnlyProgram(over: Partial<ImportedProgram> = {}): ImportedProgram {
  return {
    id: "n1",
    slug: "example-college-men",
    school: "Example College",
    gender: "men",
    division: "D3",
    conference: "NESCAC",
    rosterUrl: null,
    seasonShown: "2026-27",
    seasonStartYear: 2026,
    playersListed: 0,
    unknownClassCount: 0,
    sourceDate: "2026-12-13",
    sourceUrl: "https://app.utrsports.net/colleges/1234",
    classCounts: [],
    ranges: [p6Range()],
    details: null,
    ...over,
  };
}

/** A team whose roster was hand-checked first: the Power 6 row carries the
 *  roster's floor, middle and top and the lineup average as its mean. */
function rosteredProgram(): ImportedProgram {
  return numberOnlyProgram({
    id: "r1",
    slug: "example-state-university-men",
    school: "Example State University",
    division: "D1",
    conference: "Big Ten",
    rosterUrl: "https://example.edu/sports/mens-tennis/roster",
    playersListed: 9,
    ranges: [p6Range({ low: 11.2, middle: 12.1, high: 13.4, mean: 12.86 })],
  });
}

const only = (programs: ImportedProgram[]): School[] => mergeCatalog([], programs, NOW).schools;

describe("a Power 6 row is told by its source text", () => {
  it("hand_curated + the prefix, nothing else", () => {
    expect(isPower6Range(p6Range())).toBe(true);
    expect(isPower6Range(p6Range({ source: "College Tennis UTR Database (official roster…)" }))).toBe(false);
    expect(isPower6Range(p6Range({ sourceType: "coach_submitted" }))).toBe(false);
  });
  it("number-only = no roster link and no players read", () => {
    expect(isNumberOnlyProgram(numberOnlyProgram())).toBe(true);
    expect(isNumberOnlyProgram(rosteredProgram())).toBe(false);
  });
});

describe("mergeCatalog with Power 6 rows", () => {
  it("a number-only team joins the catalog with its lineup average and the two marks", () => {
    const [s] = only([numberOnlyProgram()]);
    expect(s.slug).toBe("example-college-men");
    expect(s.division).toBe("D3");
    expect(s.avgRosterUTR).toBe(8.13);
    expect(s.utrRange).toMatchObject({ mean: 8.13, lineup: true, numberOnly: true, sourceUrl: "https://app.utrsports.net/colleges/1234" });
    expect(s.leaving).toBeUndefined();
  });

  it("a team with a checked roster keeps its floor and top and is not number-only", () => {
    const [s] = only([rosteredProgram()]);
    expect(s.utrRange).toMatchObject({ low: 11, middle: 12, high: 13, mean: 12.86, lineup: true });
    expect(s.utrRange?.numberOnly).toBeUndefined();
  });

  it("a team UTR lists with no conference has none on screen, not the placeholder", () => {
    const [s] = only([numberOnlyProgram({ conference: CONFERENCE_NOT_TRACKED })]);
    expect(s.conference).toBe("");
  });

  it("two schools that shorten to one name keep their full names; a unique one stays short", () => {
    const rows = only([
      numberOnlyProgram({ id: "a", slug: "westminster-college-pa-men", school: "Westminster College (PA)" }),
      numberOnlyProgram({ id: "b", slug: "westminster-college-missouri-men", school: "Westminster College (Missouri)" }),
      numberOnlyProgram({ id: "c", slug: "university-of-chicago-men", school: "University of Chicago" }),
      // The same short name on the other gender's list is no clash.
      numberOnlyProgram({ id: "d", slug: "university-of-chicago-women", school: "University of Chicago", gender: "women" }),
    ]);
    expect(rows.map((s) => s.shortName)).toEqual([
      "Westminster College (PA)",
      "Westminster College (Missouri)",
      "Chicago",
      "Chicago",
    ]);
  });

  it("a hand-typed legacy school with the same full name becomes the Power 6 team, once, and follows its division", () => {
    const legacy = {
      id: "x-m",
      slug: "x-m",
      name: "Example College",
      shortName: "Example",
      city: "Town",
      state: "FL",
      conference: "Gulf South",
      division: "D2",
      gender: "men",
      primaryColor: "#000000",
      secondaryColor: "#ffffff",
      textColor: "#ffffff",
      avgRosterUTR: 12.5,
      minCompetitiveUTR: 11,
      usNewsRanking: null,
    } as School;
    const merged = mergeCatalog([legacy], [numberOnlyProgram({ division: "D1", conference: "ASUN" })], NOW).schools;
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ slug: "x-m", division: "D1", conference: "ASUN", avgRosterUTR: 8.13 });
    expect(merged[0].utrRange?.lineup).toBe(true);
  });
});

describe("a number-only team on screen", () => {
  const [team] = only([numberOnlyProgram()]);
  const [rostered] = only([rosteredProgram()]);

  it("is judged on its lineup average, exactly, like any checked team", () => {
    expect(teamFitNumber(team)).toEqual({ value: 8.13, kind: "average", text: "8.13", noun: "the lineup average" });
    expect(classifySchoolFit(fitBasis(8.13), team)).toBe("likely");
    expect(classifySchoolFit(fitBasis(7.63), team)).toBe("target");
    expect(classifySchoolFit(fitBasis(6.63), team)).toBe("reach");
    expect(classifySchoolFit(fitBasis(6.62), team)).toBe("out-of-range");
  });

  it("the bar is a tick with no range", () => {
    const bar = schoolRangeBar(team);
    expect(bar.rangeKnown).toBe(false);
    expect(bar.rangeStartPct).toBe(bar.tickPct);
    expect(bar.rangeEndPct).toBe(bar.tickPct);
    expect(schoolRangeBar(rostered).rangeKnown).toBe(true);
  });

  it("no caption prints a range, a zero or 'undefined' for it", () => {
    const range = { min: 8, max: 8 };
    const texts = [
      teamRangeCaption(range, team.utrRange!.mean, team.utrRange),
      rangeCaption({ utr: 7.9, basis: { kind: "today" } } as never, "You", range, team.utrRange!.mean, team.utrRange),
      schoolsListTeamLine(team),
      schoolRangeNote(team),
    ];
    for (const t of texts) {
      expect(t).not.toMatch(/undefined|NaN|8\.xx|–| 0\b/);
      expect(t.toLowerCase()).toContain("lineup av");
    }
    expect(teamRangeCaption(range, 8.13, team.utrRange)).toBe("Lineup average 8.13");
    expect(schoolRangeNote(team)).toContain("has not been checked yet");
  });

  it("a rostered Power 6 team still prints its whole-number range, with the lineup average named", () => {
    expect(teamRangeCaption({ min: 11, max: 13 }, 12.86, rostered.utrRange)).toBe("Team 11.xx–13.xx · lineup average 12.86");
    expect(schoolsListTeamLine(rostered)).toBe("Lineup average 12.86");
    expect(schoolRangeNote(rostered)).toContain("hand-checked official roster");
  });

  it("the list note explains the lineup average once it is on the list", () => {
    expect(teamRangeNote([team, rostered])).toContain("The average UTR of the team's six best players.");
  });

  it("the school page says 'Roster coming soon' and reads no roster for it", () => {
    expect(ROSTER_COMING_SOON).toBe("Roster coming soon");
    const page = readFileSync("app/schools/[slug]/page.tsx", "utf8");
    expect(page).toMatch(/loadProgramRosterPage\(school\.utrRange\?\.numberOnly \? undefined : school\.programSlug\)/);
    const detail = readFileSync("components/seeded/schools/seeded-school-detail.tsx", "utf8");
    expect(detail).toMatch(/school\.utrRange\?\.numberOnly \? \(\s*<RosterComingSoon \/>/);
    const bar = readFileSync("components/seeded/ui/range-bar.tsx", "utf8");
    expect(bar).toMatch(/\{rangeKnown && \(/);
  });
});

describe("the projection caps read only real roster tops", () => {
  it("a number-only team never moves a cap", () => {
    const [rostered] = only([rosteredProgram()]);
    const [high] = only([numberOnlyProgram({ ranges: [p6Range({ low: 14.9, middle: 14.9, high: 14.9, mean: 14.9 })] })]);
    expect(projectionCaps(teamsWithRosterRange([rostered, high]))).toEqual({ men: 14, women: null });
    expect(projectionCaps(teamsWithRosterRange([high]))).toEqual({ men: null, women: null });
  });

  it("every page that computes the caps filters first", () => {
    for (const f of [
      "app/today/page.tsx",
      "app/plan/page.tsx",
      "app/family/page.tsx",
      "app/schools/page.tsx",
      "app/schools/[slug]/page.tsx",
      "app/onboarding/page.tsx",
      "app/page.tsx",
    ]) {
      const src = readFileSync(f, "utf8");
      expect(src, f).toMatch(/[pP]rojectionCaps\(teamsWithRosterRange\(/);
      expect(src, f).not.toMatch(/[pP]rojectionCaps\((?!teamsWithRosterRange)/);
    }
  });
});

describe("about 1,400 teams: the pages stay light", () => {
  const school = (slug: string, state: string | null, mean: number, over: Partial<ImportedProgram> = {}): School => {
    const [s] = only([numberOnlyProgram({ id: slug, slug, school: slug, ranges: [p6Range({ low: mean, middle: mean, high: mean, mean })], ...over })]);
    return { ...s, state };
  };
  const here = school("here-men", "MA", 12.5);
  const catalog = [
    here,
    school("near-men", "CT", 8.0), // same region, a Good match for a 7.5
    school("nearer-men", "RI", 7.6), // same region, closer to a 7.5
    school("far-men", "CA", 7.5), // another region, no rank: not similar
    school("near-women", "CT", 7.5, { gender: "women" }),
  ];

  it("a school page gets only the teams a suggestion can come from, each cut down to what it needs", () => {
    const candidates = alternativeCandidates(here, catalog);
    expect(candidates.map((c) => c.slug)).toEqual(["near-men", "nearer-men"]);
    expect(Object.keys(candidates[0]).sort()).toEqual(
      ["avgRosterUTR", "gender", "name", "shortName", "slug", "state", "usNewsRanking", "utrRange"].sort()
    );
    expect(candidates[0].utrRange).toEqual({ mean: 8, lineup: true });
    const page = readFileSync("app/schools/[slug]/page.tsx", "utf8");
    expect(page).toMatch(/alternativeTeams=\{alternativeCandidates\(school, allSchools\)\}/);
    expect(page).not.toMatch(/allSchools=\{/);
  });

  it("the lean list picks what the whole catalog picks, nearest the player's level first", () => {
    const fromAll = findAlternativeSchools(here, catalog, 7.5).map((s) => s.slug);
    const fromLean = findAlternativeSchools(here, alternativeCandidates(here, catalog), 7.5).map((s) => s.slug);
    expect(fromLean).toEqual(fromAll);
    expect(fromAll).toEqual(["nearer-men", "near-men"]);
  });

  it("a lineup row's source is its short name, not the stored sentence on every team", () => {
    const [s] = only([numberOnlyProgram()]);
    expect(s.utrRange?.source).toBe(UTR_POWER6_SOURCE_LABEL);
  });

  it("the Schools list draws a page of rows at a time and can still reach every team", () => {
    const list = readFileSync("components/seeded/schools/seeded-schools-browser.tsx", "utf8");
    expect(list).toMatch(/export const SCHOOLS_ROWS_PER_PAGE = 60;/);
    expect(list).toMatch(/\{shown\.map\(\(s, index\) =>/);
    expect(list).not.toMatch(/\{visible\.map\(/);
    expect(list).toMatch(/Show more teams/);
    // Counts, filters and the sort still read the whole list.
    expect(list).toMatch(/visible\.slice\(0, shownCount\)/);
  });
});

// Part 3 (2026-12-14): one team number everywhere, called by one name.
describe("the team number is the lineup average, by that name, with no 'est.'", () => {
  const [team] = only([numberOnlyProgram()]);
  const [rostered] = only([rosteredProgram()]);

  it("the one label and the one hint", () => {
    expect(LINEUP_AVERAGE_LABEL).toBe("Lineup average");
    expect(LINEUP_AVERAGE_HINT).toBe("The average UTR of the team's six best players.");
  });

  it("every fit sentence names the lineup average, for a number-only team and a rostered one", () => {
    expect(teamGapPhrase(7.63, team)).toBe("0.50 below the lineup average of 8.13");
    expect(teamGapPhrase(13, rostered)).toBe("0.14 above the lineup average of 12.86");
    expect(teamGapPhrase(12.86, rostered)).toBe("at the lineup average of 12.86");
    const today = { utr: 7.63, basis: { kind: "today" as const } };
    expect(fitComparisonSentence(today, team, "target")).toBe("Your UTR (7.63) is 0.50 below the lineup average of 8.13. Good match.");
  });

  it("a team with a Power 6 number is never marked an estimate", () => {
    for (const t of [team, rostered]) {
      expect(teamFitNumber(t).kind).toBe("average");
      const sentence = fitComparisonSentence({ utr: 9, basis: { kind: "today" } }, t, classifySchoolFit(fitBasis(9), t));
      expect(sentence).not.toMatch(/est\.|estimate/i);
      expect(schoolsListTeamLine(t)).not.toMatch(/est\./);
      expect(schoolRangeNote(t)).not.toMatch(/our estimate/i);
    }
    // Every pill reads `estimated={!utrRange}`: a lineup team has a utrRange.
    expect(team.utrRange).toBeDefined();
  });

  it("the hint is on the school page's note and the Schools list's note and header", () => {
    expect(schoolRangeNote(team)).toContain(`${LINEUP_AVERAGE_LABEL}: ${LINEUP_AVERAGE_HINT}`);
    expect(teamRangeNote([team, rostered])).toContain(`${LINEUP_AVERAGE_LABEL}: ${LINEUP_AVERAGE_HINT}`);
    const list = readFileSync("components/seeded/schools/seeded-schools-browser.tsx", "utf8");
    expect(list).toMatch(/title=\{LINEUP_AVERAGE_HINT\}>\{LINEUP_AVERAGE_LABEL\}<\/span>/);
    expect(list).toMatch(/`\$\{subjectName\} vs lineup average` : "You vs lineup average"/);
    expect(list).not.toMatch(/You vs team UTR|>Team UTR</);
  });

  it("the Schools list has a division switch on screen, and the Filters panel no longer hides one", () => {
    const list = readFileSync("components/seeded/schools/seeded-schools-browser.tsx", "utf8");
    expect(list).toMatch(/<DivisionSwitch value=\{division\} onChange=\{setDivision\} divisions=\{divisions\} \/>/);
    const sw = readFileSync("components/seeded/schools/division-switch.tsx", "utf8");
    expect(sw).toMatch(/aria-label="Division"/);
    expect(sw).toMatch(/aria-pressed=\{active\}/);
    // 44px targets on phones.
    expect(sw).toMatch(/min-h-11 min-w-11/);
    const panel = readFileSync("components/seeded/schools/schools-filters-panel.tsx", "utf8");
    expect(panel).not.toMatch(/legend="Division"/);
    // The switch sits after Compare in the row, so on a phone the team
    // switch, Filters and Compare keep their one line (Niran, 2026-12-13).
    expect(list.indexOf("<DivisionSwitch")).toBeGreaterThan(list.indexOf('"Compare"'));
  });

  it("the home page sends the hero only what it counts with", () => {
    const lean = heroTeams([team, rostered]);
    expect(Object.keys(lean[0]).sort()).toEqual(["avgRosterUTR", "division", "gender", "slug", "utrRange"]);
    expect(lean[0].utrRange).toEqual({ mean: 8.13, lineup: true });
    // Same number, same label, from the lean row.
    for (const t of [team, rostered]) {
      const [l] = heroTeams([t]);
      expect(teamFitNumber(l)).toEqual(teamFitNumber(t));
      for (const utr of [3, 7.63, 8.13, 12, 13]) expect(classifySchoolFit(fitBasis(utr), l)).toBe(classifySchoolFit(fitBasis(utr), t));
    }
    const page = readFileSync("app/page.tsx", "utf8");
    expect(page).toMatch(/<SeededHomeView schools=\{heroTeams\(schools\)\}/);
  });
});
