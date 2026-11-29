import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ACADEMIC_CHOICES,
  activeFilterLabels,
  maxRankForAcademic,
} from "@/components/seeded/schools/schools-filters-panel";

// Niran's run list, fix 5 (2026-11-29): the Schools list's row of three
// dropdowns became a Filters panel, and the player's choices are remembered.

const BROWSER = "components/seeded/schools/seeded-schools-browser.tsx";

describe("the Schools Filters panel", () => {
  it("maps each Academics choice to the rank ceiling the list filters on", () => {
    expect(ACADEMIC_CHOICES.map((c) => maxRankForAcademic(c.value))).toEqual([150, 25, 50, 100]);
  });

  it("shows one removable pill per active choice, none when nothing is filtered", () => {
    expect(activeFilterLabels({ division: "all", region: "all", academic: "all" })).toEqual([]);
    expect(activeFilterLabels({ division: "D1", region: "West", academic: "top50" }).map((f) => f.label)).toEqual([
      "D1",
      "West",
      "Top 50 national",
    ]);
  });

  it("the list has no division/region/academics dropdown left; the panel drives them", () => {
    const src = readFileSync(BROWSER, "utf8");
    expect(src).toContain("<SchoolsFiltersPanel");
    expect(src).not.toMatch(/<option value="all">(All divisions|All regions|Any ranking)<\/option>/);
    // Sort is not a filter and stays where it was.
    expect(src).toMatch(/<select\s+value=\{safeSort\}/);
  });

  it("the choices are remembered: restored on mount and written on every change", () => {
    const src = readFileSync(BROWSER, "utf8");
    expect(src).toContain('const SCHOOLS_FILTERS_STORAGE_KEY = "seeded.schools.filters"');
    expect(src).toMatch(/const payload: StoredSchoolsFilters = \{ division, maxRank, query, region, chip, sortOrder: sort \}/);
    expect(src).toMatch(/setDivision\(stored\.division/);
    expect(src).toMatch(/setRegion\(stored\.region/);
    expect(src).toMatch(/setMaxRank\(stored\.maxRank\)/);
  });
});
