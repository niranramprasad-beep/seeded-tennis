import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ACADEMIC_CHOICES,
  activeFilterLabels,
  leftOutNote,
  maxRankForAcademic,
} from "@/components/seeded/schools/schools-filters-panel";
import { schoolMatchesQuery } from "@/lib/school-search";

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

describe("second pass: on the layout rules, nothing hidden silently, a search box that does what it says", () => {
  const PANEL = "components/seeded/schools/schools-filters-panel.tsx";

  it("the options are the one choose-one pill (LAYOUT_RULES §5b), not a local copy of its classes", () => {
    const src = readFileSync(PANEL, "utf8");
    expect(src).toContain("cn(CHOICE_BASE, value === o.value ? CHOICE_ON : CHOICE_OFF)");
    // The panel's action is the primary button, like every other drawer.
    expect(src).toMatch(/<SeededButton type="button" onClick=\{\(\) => setOpen\(false\)\}>/);
    // Spacing on the scale: no 10px (mt-2.5) or 14px (px-3.5) steps.
    expect(src).not.toMatch(/\b(mt|mb|px|py|gap)-(2\.5|3\.5)\b/);
  });

  it("says how many programs a ranking or region filter leaves out, and nothing when none are", () => {
    expect(leftOutNote(70, "rank")).toBe("70 programs have no rank on record, so a ranking filter leaves them out.");
    expect(leftOutNote(1, "location")).toBe("1 program has no location on record, so a region filter leaves it out.");
    expect(leftOutNote(0, "rank")).toBeNull();
    const src = readFileSync(BROWSER, "utf8");
    expect(src).toContain("unrankedCount={unrankedCount}");
    expect(src).toContain("noLocationCount={noLocationCount}");
  });

  it("phones show the count on the button; the removable pills start at sm", () => {
    const src = readFileSync(PANEL, "utf8");
    expect(src).toMatch(/aria-label=\{`Remove filter: \$\{f\.label\}`\}\s+className="hidden [^"]*sm:inline-flex"/);
  });

  it("search matches the school, its city, its state and its conference, as the box says", () => {
    const duke = { name: "Duke University", shortName: "Duke", city: "Durham", state: "NC", conference: "ACC" };
    for (const q of ["duke", "Durham", "acc", "nc", "duke acc", "  DURHAM  "]) expect(schoolMatchesQuery(duke, q), q).toBe(true);
    for (const q of ["sec", "duke sec", "stanford"]) expect(schoolMatchesQuery(duke, q), q).toBe(false);
    expect(schoolMatchesQuery(duke, "")).toBe(true);
    // A program with no location on record still matches by name and conference.
    const sheet = { name: "Bellarmine University", shortName: "Bellarmine", city: null, state: null, conference: "ASUN" };
    expect(schoolMatchesQuery(sheet, "asun")).toBe(true);
    expect(schoolMatchesQuery(sheet, "louisville")).toBe(false);
    expect(readFileSync("components/schools/schools-browser.tsx", "utf8")).toContain("schoolMatchesQuery(s, query)");
  });
});
