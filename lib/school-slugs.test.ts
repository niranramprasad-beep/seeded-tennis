import { describe, expect, it } from "vitest";
import { movedSchoolSlug, schoolPageSlugs } from "./school-slugs";

// Fictional slugs except the Illinois pair the fix is for.
const schools = [
  { slug: "illinois-m", programSlug: "university-of-illinois-men" },
  { slug: "university-of-illinois-women", programSlug: "university-of-illinois-women" },
  { slug: "alpha-w" },
  { slug: "beta-m", programSlug: "alpha-w" }, // a program slug that is another school's page
];

describe("school page slugs", () => {
  it("prerenders every page slug and each moved program slug once", () => {
    expect(schoolPageSlugs(schools)).toEqual(["illinois-m", "university-of-illinois-women", "alpha-w", "beta-m", "university-of-illinois-men"]);
  });
  it("the old men's Illinois URL moves to illinois-m", () => {
    expect(movedSchoolSlug("university-of-illinois-men", schools)).toBe("illinois-m");
  });
  it("a live page never redirects, and an unknown slug stays a 404", () => {
    expect(movedSchoolSlug("alpha-w", schools)).toBeNull();
    expect(movedSchoolSlug("university-of-illinois-women", schools)).toBeNull();
    expect(movedSchoolSlug("nowhere-m", schools)).toBeNull();
  });
});
