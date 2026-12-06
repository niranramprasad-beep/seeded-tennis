import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { academicTier, ACADEMIC_TIER_LABEL, schoolsListAcademicsCell } from "./school-academics";

describe("academicTier", () => {
  it("buckets by usNewsRanking thresholds", () => {
    expect(academicTier(1)).toBe("top25");
    expect(academicTier(25)).toBe("top25");
    expect(academicTier(26)).toBe("top50");
    expect(academicTier(50)).toBe("top50");
    expect(academicTier(51)).toBe("top100");
    expect(academicTier(100)).toBe("top100");
    expect(academicTier(101)).toBe("unranked");
    expect(academicTier(150)).toBe("unranked");
  });

  it("has a label for every tier", () => {
    for (const tier of Object.keys(ACADEMIC_TIER_LABEL) as (keyof typeof ACADEMIC_TIER_LABEL)[]) {
      expect(ACADEMIC_TIER_LABEL[tier]).toBeTruthy();
    }
  });
});

// Niran, 2026-11-29: an untracked cell was left blank; the same day's layout
// rules (docs/LAYOUT_RULES.md §4) made it the one quiet dash, <EmptyCell />,
// never "Not tracked" spelled out in the table.
describe("the Schools list shows a quiet dash for an untracked Academics or Checked cell", () => {
  it("schoolsListAcademicsCell prints the tier, or nothing when there is no rank", () => {
    expect(schoolsListAcademicsCell(null)).toBe("");
    expect(schoolsListAcademicsCell(18)).toBe("Top 25");
    expect(schoolsListAcademicsCell(120)).toBe("Over 100");
  });

  it("the table row uses the blank-aware helper and prints no Data chip without a checked roster", () => {
    const src = readFileSync("components/seeded/schools/seeded-schools-browser.tsx", "utf8");
    expect(src).toContain("schoolsListAcademicsCell(s.usNewsRanking)");
    expect(src).not.toMatch(/ACADEMIC_TIER_LABEL\[academicTier\(/);
    // The Checked cell prints a date only for a checked roster, else the dash.
    // (Window 400 → 450 on 2026-12-05: the date cell's class now carries
    // NUM_CLASS, a few characters longer. The rule is unchanged.)
    expect(src).toMatch(/s\.utrRange \? \([\s\S]{0,450}formatIsoDate\(s\.utrRange\.sourceDate\)[\s\S]{0,200}<EmptyCell label="Not checked" \/>/);
    // Neither cell is a blank hole any more.
    expect(src).not.toMatch(/No checked roster: an empty cell|No class data: a blank cell/);
  });
});
