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

describe("the Schools list leaves an untracked Academics or Data cell blank (Niran, 2026-11-29)", () => {
  it("schoolsListAcademicsCell prints the tier, or nothing when there is no rank", () => {
    expect(schoolsListAcademicsCell(null)).toBe("");
    expect(schoolsListAcademicsCell(18)).toBe("Top 25");
    expect(schoolsListAcademicsCell(120)).toBe("Over 100");
  });

  it("the table row uses the blank-aware helper and prints no Data chip without a checked roster", () => {
    const src = readFileSync("components/seeded/schools/seeded-schools-browser.tsx", "utf8");
    expect(src).toContain("schoolsListAcademicsCell(s.usNewsRanking)");
    expect(src).not.toMatch(/ACADEMIC_TIER_LABEL\[academicTier\(/);
    // The Data cell renders the chip only for a checked roster.
    expect(src).toMatch(/s\.utrRange \? \(\s*<DataChip status=\{dataVerificationChip\(s\)\.status\}>/);
  });
});
