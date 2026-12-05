// A checked team's floor, middle and top never leave the server exactly
// (Niran, 2026-12-05). A top or a floor can be one college player's rating,
// so the catalog every page is built from carries them as whole numbers
// only, the range bar is drawn between whole-number edges, and the tick
// marks the exact AVERAGE, the one exact team number (public by design).
//
// The numbers below are made up: no real team's range is in this file.

import { describe, expect, it } from "vitest";
import { mergeCatalog } from "@/lib/catalog/merge";
import { rangeDisplay, type ImportedProgram, type TeamRange } from "@/lib/catalog/programs";
import { UTR_DATABASE_SOURCE_PREFIX } from "@/lib/catalog/utr-database";
import { rangeBarYouLine } from "@/lib/fit-copy";
import { classifySchoolFit, fitBasis, schoolRangeBar, utrToPct } from "@/lib/school-fit";

const NOW = new Date("2026-12-05T12:00:00Z");
const EXACT = { low: 11.37, middle: 12.18, high: 13.62, mean: 12.29 };

function range(over: Partial<TeamRange> = {}): TeamRange {
  return {
    ...EXACT,
    sourceType: "hand_curated",
    source: `${UTR_DATABASE_SOURCE_PREFIX} (made-up test range)`,
    sourceUrl: null,
    sourceDate: "2026-11-28",
    createdAt: "2026-11-28T00:00:00Z",
    ...over,
  };
}

function program(over: Partial<ImportedProgram> = {}): ImportedProgram {
  return {
    id: "p-test",
    slug: "test-university-women",
    school: "Test University",
    gender: "women",
    division: "D1",
    conference: "Test Conference",
    rosterUrl: null,
    seasonShown: "2026-27",
    seasonStartYear: 2026,
    playersListed: 9,
    unknownClassCount: 0,
    sourceDate: "2026-11-28",
    sourceUrl: null,
    classCounts: [],
    ranges: [range()],
    details: null,
    ...over,
  };
}

describe("exact team floors, middles and tops never reach a page (2026-12-05)", () => {
  const school = mergeCatalog([], [program()], NOW).schools[0];

  it("the merged school carries whole numbers and the exact average only", () => {
    const payload = JSON.stringify(school);
    for (const exact of ["11.37", "12.18", "13.62"]) expect(payload).not.toContain(exact);
    expect(payload).toContain("12.29");
    expect(school.utrRange).toMatchObject({ low: 11, middle: 12, high: 13, mean: 12.29 });
    expect(school.minCompetitiveUTR).toBe(11);
    expect(school.avgRosterUTR).toBe(12.29);
  });

  it("the label is unchanged: it is judged on the average alone", () => {
    for (const utr of [11.78, 11.79, 11.8, 12.28, 12.29, 10.79, 10.8]) {
      const exactTeam = { ...school, utrRange: { ...school.utrRange!, ...EXACT } };
      expect(classifySchoolFit(fitBasis(utr), school)).toBe(classifySchoolFit(fitBasis(utr), exactTeam));
    }
  });

  it("the bar runs between whole-number edges and its tick marks the average", () => {
    const bar = schoolRangeBar(school);
    expect(bar.rangeStartPct).toBe(utrToPct(11));
    expect(bar.rangeEndPct).toBe(utrToPct(14));
    expect(bar.tickPct).toBe(utrToPct(12.29));
    expect([bar.low, bar.middle, bar.high]).toEqual([11, 12, 13]);
  });

  it("the bar floors even when handed exact numbers", () => {
    const exactTeam = { ...school, utrRange: { ...school.utrRange!, ...EXACT } };
    const bar = schoolRangeBar(exactTeam);
    expect([bar.rangeStartPct, bar.rangeEndPct]).toEqual([utrToPct(11), utrToPct(14)]);
    expect([bar.low, bar.middle, bar.high]).toEqual([11, 12, 13]);
  });

  it("the tooltip's side is judged against the average, never an exact middle", () => {
    const line = (you: number) =>
      rangeBarYouLine({ youLabel: "You", you, youIsEstimate: false, youBasis: null, median: 12, checked: true, mean: 12.29 });
    expect(line(12.28)).toMatch(/below the team average \(12\.29\)$/);
    expect(line(12.29)).toMatch(/at or above the team average \(12\.29\)$/);
    // Either side of the exact middle (12.18) reads the same.
    expect(line(12.17)).toBe(line(12.19).replace("12.19", "12.17"));
  });

  it("the preview headline prints whole numbers and the average", () => {
    const d = rangeDisplay(program(), NOW);
    expect(d.headline).toBe("Team UTR 11.xx–13.xx · middle 12.xx · average 12.29");
  });
});
