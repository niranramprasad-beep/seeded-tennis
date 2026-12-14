import { describe, expect, it } from "vitest";
import { mergeCatalog, shortSchoolName } from "./merge";
import type { ImportedProgram, TeamRange } from "./programs";
import type { School } from "@/lib/types";
import { classifySchoolFit, fitBasis, teamFitNumber } from "@/lib/school-fit";
import { teamRangeNote, schoolRangeNote, utrSourceLabel, UTR_RANGE_SOURCE_LABEL } from "@/lib/db/schools";

const NOW = new Date(2026, 10, 22);

const legacy: School = {
  id: "vanderbilt-m",
  slug: "vanderbilt-m",
  name: "Vanderbilt University",
  shortName: "Vanderbilt",
  city: "Nashville",
  state: "TN",
  conference: "SEC",
  division: "D1",
  gender: "men",
  primaryColor: "#000",
  secondaryColor: "#000",
  textColor: "#fff",
  avgRosterUTR: 12.6,
  minCompetitiveUTR: 11.4,
  usNewsRanking: 18,
};

function range(over: Partial<TeamRange> = {}): TeamRange {
  return {
    low: 12.94,
    middle: 13.34,
    high: 13.86,
    mean: 13.07,
    sourceType: "hand_curated",
    source: "College Tennis UTR Database (official 2026-27 roster checked against each player's UTR profile; reliable singles ratings only)",
    sourceUrl: "https://app.utrsports.net/college/979",
    sourceDate: "2026-11-22",
    createdAt: "2026-11-22T23:50:00Z",
    ...over,
  };
}

function program(over: Partial<ImportedProgram> = {}): ImportedProgram {
  return {
    id: "p1",
    slug: "vanderbilt-university-men",
    school: "Vanderbilt University",
    gender: "men",
    division: "D1",
    conference: "SEC",
    rosterUrl: "https://vucommodores.com/sports/mten/roster?view=table",
    seasonShown: "2026-27",
    seasonStartYear: 2026,
    playersListed: 8,
    unknownClassCount: 0,
    sourceDate: "2026-11-22",
    sourceUrl: null,
    classCounts: [],
    ranges: [range()],
    details: null,
    ...over,
  };
}

describe("mergeCatalog — the spreadsheet sync", () => {
  it("rule 2: a legacy school takes the sheet's floor (Q1) and middle (median), keeping its slug and facts", () => {
    const { schools, mergedProgramSlugs } = mergeCatalog([legacy], [program()], NOW);
    expect(schools).toHaveLength(1);
    const s = schools[0];
    expect(s.slug).toBe("vanderbilt-m"); // saved targets keep working
    expect(s.usNewsRanking).toBe(18);
    expect(s.city).toBe("Nashville");
    // Whole numbers only for the floor, middle and top; the exact average is
    // the school's "average roster UTR" (rule 4, Niran 2026-12-05).
    expect(s.minCompetitiveUTR).toBe(12);
    expect(s.avgRosterUTR).toBe(13.07);
    // The average travels with the range: it is the number on the school's
    // row and the one its label is judged on (rule 4).
    expect(s.utrRange).toMatchObject({ low: 12, middle: 13, high: 13, mean: 13.07, sourceDate: "2026-11-22" });
    expect(s.utrRange!.source).toMatch(/^Hand-curated from public sources: College Tennis UTR Database/);
    expect(mergedProgramSlugs.has("vanderbilt-university-men")).toBe(true);
    // The legacy array itself is not mutated.
    expect(legacy.minCompetitiveUTR).toBe(11.4);
    expect(legacy.utrRange).toBeUndefined();
  });

  it("rule 3: any other rated program joins with its own slug, no invented US News rank, location only from Program Info", () => {
    const bama = program({
      id: "p2",
      slug: "university-of-alabama-men",
      school: "University of Alabama",
      ranges: [range({ low: 12.5, middle: 12.63, high: 13.26, mean: 12.81 })],
    });
    const { schools } = mergeCatalog([legacy], [bama], NOW);
    expect(schools).toHaveLength(2);
    const added = schools[1];
    expect(added.slug).toBe("university-of-alabama-men");
    expect(added.shortName).toBe("Alabama");
    expect(added.usNewsRanking).toBeNull();
    expect(added.city).toBeNull();
    expect(added.state).toBeNull();
    expect(added.minCompetitiveUTR).toBe(12);
    expect(added.avgRosterUTR).toBe(12.81);
    expect(added.utrRange).toMatchObject({ low: 12, middle: 12, high: 13 });
    expect(added.utrRange!.mean).toBe(12.81);

    const withInfo = mergeCatalog(
      [legacy],
      [
        {
          ...bama,
          details: {
            city: "Tuscaloosa",
            state: "AL",
            costOfAttendanceUsd: 33924,
            coaYear: "2025-26",
            coaSourceUrl: "https://collegescorecard.ed.gov/school/?100751",
            acceptanceRate: 0.7665,
            undergradEnrollment: 33227,
            scorecardSourceUrl: "https://collegescorecard.ed.gov/school/?100751",
            coachesPageUrl: null,
            questionnaireUrl: null,
            readDate: "2026-11-22",
          },
        },
      ],
      NOW
    ).schools[1];
    expect(withInfo.city).toBe("Tuscaloosa");
    expect(withInfo.state).toBe("AL");
    expect(withInfo.details).toMatchObject({ costOfAttendanceUsd: 33924, acceptanceRate: 0.7665 });
    expect(withInfo.details).not.toHaveProperty("city");
  });

  it("rule 1: an unrated, invalid or stale range changes nothing and adds nothing", () => {
    for (const ranges of [
      [],
      [range({ low: 14, middle: 13 })], // low above middle
      [range({ sourceDate: "2025-01-01" })], // over a year old
      [range({ source: "x" })], // no real source
      // A real, sourced range — but not the sheet's method. The UI's
      // "Roster checked … lower quartile" wording would be false for it
      // (independent review, 2026-11-22, HIGH).
      [range({ sourceType: "coach_submitted", source: "Submitted by the head coach by email" })],
      [range({ sourceType: "hand_curated", source: "Entered by an admin from a news article" })],
    ]) {
      const { schools, mergedProgramSlugs } = mergeCatalog([legacy], [program({ ranges }), program({ slug: "new-men", school: "New University", ranges })], NOW);
      expect(schools).toEqual([legacy]);
      expect(mergedProgramSlugs.size).toBe(0);
    }
  });

  // Until 2026-11-30 this read "the band uses exactly the merged floor and
  // middle". The merge still STORES the sheet's floor and median (rule 2),
  // but neither decides a label any more (Niran, 2026-11-30): a school is
  // labelled from the one number on its row — a checked roster's exact
  // average, an unchecked team's estimate — and the gap to it.
  it("rule 4: a merged school is labelled from its average (utrRange.mean), not its median or its floor", () => {
    const s = mergeCatalog([legacy], [program()], NOW).schools[0];
    const label = (utr: number, school: Parameters<typeof classifySchoolFit>[1]) => classifySchoolFit(fitBasis(utr), school);
    // Floor 12.94, median 13.34, average 13.07.
    expect(teamFitNumber(s)).toEqual({ value: 13.07, kind: "average", text: "13.07", noun: "the team average" });

    // The median and the average straddle each threshold here, so every
    // line fails if the median (avgRosterUTR) is read instead of the mean:
    //   rating   to the average   to the median
    //   13.07    0.00 Strong fit    0.27 Good match
    //   12.70    0.37 Good match  0.64 Stretch
    //   11.70    1.37 Stretch     1.64 Long shot
    expect(label(13.07, s)).toBe("likely");
    expect(label(12.7, s)).toBe("target");
    expect(label(11.7, s)).toBe("reach");
    // The four labels at their edges, all measured from 13.07.
    expect(label(13.06, s)).toBe("target");
    expect(label(12.57, s)).toBe("target"); // exactly 0.50 below
    expect(label(12.56, s)).toBe("reach");
    expect(label(11.57, s)).toBe("reach"); // exactly 1.50 below
    expect(label(11.56, s)).toBe("out-of-range");
    // The floor decides nothing: 12.60 is BELOW this roster's floor (12.94),
    // which used to make it a Stretch; it is 0.47 below the average.
    expect(label(12.6, s)).toBe("target");

    // Moving only the average moves the label; the floor and median do not.
    const withMean = (mean: number) => mergeCatalog([legacy], [program({ ranges: [range({ mean })] })], NOW).schools[0];
    expect(label(13.0, withMean(13.0))).toBe("likely");
    expect(label(13.0, withMean(13.5))).toBe("target");
    expect(label(13.0, withMean(13.51))).toBe("reach");
    const sameMean = mergeCatalog([legacy], [program({ ranges: [range({ low: 12.2, middle: 13.8 })] })], NOW).schools[0];
    for (const utr of [13.07, 12.7, 12.57, 12.56, 11.57, 11.56]) expect(label(utr, sameMean)).toBe(label(utr, s));
  });

  it("rule 4: an unchecked legacy school is labelled from its estimate (avgRosterUTR), not its guessed floor", () => {
    const label = (utr: number) => classifySchoolFit(fitBasis(utr), legacy);
    // No utrRange: the row shows "Team est. 12.6", and that is the number.
    expect(teamFitNumber(legacy)).toEqual({ value: 12.6, kind: "estimate", text: "12.6", noun: "the estimated team average" });
    expect(label(12.6)).toBe("likely");
    expect(label(12.1)).toBe("target"); // exactly 0.50 below
    expect(label(12.09)).toBe("reach");
    expect(label(11.1)).toBe("reach"); // exactly 1.50 below
    expect(label(11.09)).toBe("out-of-range");
    // 12.0 is above the legacy floor (11.4), which the old rule called a
    // Good match. It is 0.60 below the estimate: a Stretch.
    expect(label(12.0)).toBe("reach");

    // The same team once the sheet's roster is merged in is judged on the
    // roster's average instead, and the estimate is gone from its row.
    const s = mergeCatalog([legacy], [program()], NOW).schools[0];
    expect(classifySchoolFit(fitBasis(12.6), s)).toBe("target"); // 0.47 below 13.07
    expect(classifySchoolFit(fitBasis(12.0), s)).toBe("reach"); // 1.07 below
  });

  it("rule 5: a sheet range stored without an average does not merge; the school keeps its estimate", () => {
    // A range from before migration 056 (none on production or staging). Its
    // row could only show its median as "13.xx", and two "13.xx" rows could
    // get two labels, so it stays out and the legacy estimate stands
    // (independent verifier, 2026-11-30).
    const merged = mergeCatalog([legacy], [program({ ranges: [range({ mean: null })] })], NOW);
    const s = merged.schools[0];
    expect(merged.mergedProgramSlugs.size).toBe(0);
    expect(s.utrRange).toBeUndefined();
    expect(s.avgRosterUTR).toBe(legacy.avgRosterUTR);
    expect(teamFitNumber(s).kind).toBe("estimate");
    // A sheet-only program with no average is not added either.
    const added = mergeCatalog([], [program({ slug: "new-school-men", school: "New School", ranges: [range({ mean: null })] })], NOW);
    expect(added.schools).toHaveLength(0);
  });

  it("one team, one row: two programs for one legacy school, or two added copies of one team, collapse", () => {
    const again = program({ id: "p9", slug: "vanderbilt-men-2" });
    const merged = mergeCatalog([legacy], [program(), again], NOW);
    expect(merged.schools).toHaveLength(1);
    expect(merged.mergedProgramSlugs.has("vanderbilt-men-2")).toBe(false);
    const a = program({ id: "a1", slug: "example-state-university-men", school: "Example State University", conference: "Big Ten" });
    const b = program({ id: "a2", slug: "example-state-university-men-2", school: "Example State University", conference: "Big Ten" });
    expect(mergeCatalog([legacy], [a, b], NOW).schools).toHaveLength(2);
    // Since 2026-12-14 the name is compared in full and with its division:
    // "Trinity College" and "Trinity University" share a name KEY and are two
    // schools, and there is an "Anderson University" in two divisions.
    const college = program({ id: "t1", slug: "trinity-college-men", school: "Trinity College", conference: "NESCAC", division: "D3" });
    const university = program({ id: "t2", slug: "trinity-university-men", school: "Trinity University", conference: "SCAC", division: "D3" });
    const d2 = program({ id: "n1", slug: "anderson-university-d2-men", school: "Anderson University", conference: "SAC", division: "D2" });
    const d3 = program({ id: "n2", slug: "anderson-university-d3-men", school: "Anderson University", conference: "HCAC", division: "D3" });
    expect(mergeCatalog([legacy], [college, university, d2, d3], NOW).schools).toHaveLength(5);
  });

  it("never adds a program outside D1/D2/D3 or one whose slug would shadow a legacy page", () => {
    const naia = program({ slug: "x-men", school: "X College", division: "NAIA" });
    const clash = program({ slug: "vanderbilt-m", school: "Some Other School", conference: "Big Ten" });
    expect(mergeCatalog([legacy], [naia, clash], NOW).schools).toHaveLength(1);
  });
});

describe("shortSchoolName", () => {
  it.each([
    ["University of Alabama", "Alabama"],
    ["Auburn University", "Auburn"],
    ["University of Texas (Austin)", "Texas"],
    ["University of Miami (Florida)", "Miami"],
    ["Texas A&M University", "Texas A&M"],
    ["Georgia Tech", "Georgia Tech"],
    ["Boston College", "Boston College"],
    ["Miami University (Ohio)", "Miami"],
  ])("%s -> %s", (name, short) => expect(shortSchoolName(name)).toBe(short));
});

describe("source labels follow each school", () => {
  const checked = mergeCatalog([legacy], [program()], NOW).schools[0];

  it("a checked school names its source and date; an estimate still says so", () => {
    expect(utrSourceLabel(legacy)).toBe(UTR_RANGE_SOURCE_LABEL);
    expect(utrSourceLabel(checked)).toMatch(/College Tennis UTR Database.*Nov 22, 2026$/);
    expect(schoolRangeNote(legacy)).toBe("The team range is our estimate, not a published roster.");
    expect(schoolRangeNote(checked)).toMatch(/lower quartile.*median/);
  });

  it("the list note is worded for the mix on screen", () => {
    expect(teamRangeNote([legacy])).toBe("Team UTR ranges are our estimates, not published rosters.");
    expect(teamRangeNote([checked])).toMatch(/^Team UTR ranges come from a hand check/);
    // Only a list that marks each row may point at the mark.
    expect(teamRangeNote([checked, legacy], { rowsMarked: true })).toMatch(/marked “Checked”.*the rest are our estimates/);
    expect(teamRangeNote([checked, legacy])).not.toMatch(/marked/);
    expect(teamRangeNote([checked, legacy])).toMatch(/each school's page says which, with the date/);
  });
});

describe("mergeCatalog carries the roster's leaving count for the Openings column (Niran, 2026-11-29)", () => {
  it("a merged legacy row and an added sheet row both get School.leaving; no class data leaves it off", () => {
    const counts = [
      { classYear: 2027, players: 2 },
      { classYear: 2029, players: 6 },
    ];
    const merged = mergeCatalog([legacy], [program({ classCounts: counts })], NOW).schools[0];
    expect(merged.leaving).toMatchObject({ count: 2, season: "2026-27", sourceDate: "2026-11-22" });
    const added = mergeCatalog([], [program({ classCounts: counts })], NOW).schools[0];
    expect(added.leaving?.count).toBe(2);
    expect(mergeCatalog([legacy], [program()], NOW).schools[0].leaving).toBeUndefined();
    // Unread class labels: a floor when someone is counted, nothing when nobody is.
    expect(mergeCatalog([legacy], [program({ classCounts: counts, unknownClassCount: 1 })], NOW).schools[0].leaving).toMatchObject({ count: 2, atLeast: true });
    expect(
      mergeCatalog([legacy], [program({ classCounts: [{ classYear: 2029, players: 6 }], unknownClassCount: 2 })], NOW).schools[0].leaving
    ).toBeUndefined();
  });
});
