import { describe, expect, it } from "vitest";
import { sortSchoolsForSeeded } from "./school-sort";
import { fitBandForGap, fitGap } from "./school-fit";
import type { SchoolLite } from "./types";

// Both fit sorts order by the ONE gap fit is judged on (Niran, 2026-11-30):
// the team number on the school's row minus the rating. Until then they
// measured to "the relevant boundary" — the median once a Strong fit, the floor
// below it (gapToRelevantBoundary, removed) — and "fit" ordered by label
// first. No floor or median enters either order now.

function school(overrides: Partial<SchoolLite> & { slug: string }): SchoolLite {
  return {
    id: overrides.slug,
    name: overrides.slug,
    shortName: overrides.slug,
    city: "Testville",
    state: "VA",
    conference: "Test Conf",
    division: "D1",
    gender: "men",
    primaryColor: "#000",
    secondaryColor: "#000",
    textColor: "#fff",
    avgRosterUTR: 11,
    minCompetitiveUTR: 10,
    usNewsRanking: 50,
    ...overrides,
  };
}

/** A checked roster: the row prints `mean`; `median` and the floor are data
 *  for the range bar only. Made-up numbers. */
function checked(slug: string, mean: number, median: number, floor: number): SchoolLite {
  return school({
    slug,
    avgRosterUTR: median,
    minCompetitiveUTR: floor,
    utrRange: { low: floor, middle: median, high: median + 1, mean, source: "test", sourceUrl: null, sourceDate: "2026-11-25" },
  });
}

const slugs = (list: SchoolLite[]) => list.map((s) => s.slug);

describe("the gap both fit sorts order by (fitGap: team number − rating)", () => {
  it("is negative above the team number, zero at it, positive below", () => {
    const s = school({ slug: "a" }); // est. 11.0
    expect(fitGap(12, s)).toBe(-1);
    expect(fitGap(11, s)).toBe(0);
    expect(fitGap(10.5, s)).toBe(0.5);
    expect(fitGap(9, s)).toBe(2);
  });

  it("reads no floor: a rating between the floor and the team number is measured to the team number", () => {
    // The old boundary rule measured 10.5 against the 11.0 median (0.5) but
    // 9.0 against the 10.0 floor (1.0). It is 2.0 below the number on the row.
    expect(fitGap(9, school({ slug: "a", minCompetitiveUTR: 10 }))).toBe(2);
    expect(fitGap(9, school({ slug: "a", minCompetitiveUTR: 4 }))).toBe(2);
  });
});

describe("sortSchoolsForSeeded", () => {
  const schools = [
    school({ slug: "far-reach", avgRosterUTR: 14, usNewsRanking: 10 }), // gap 4
    school({ slug: "likely", avgRosterUTR: 9, usNewsRanking: 90 }), // gap −1
    school({ slug: "close-target", avgRosterUTR: 10.2, usNewsRanking: 40 }), // gap 0.2
  ];
  const utr = 10;

  it("'default' returns the input array unchanged (same reference)", () => {
    expect(sortSchoolsForSeeded(schools, "default", utr)).toBe(schools);
  });

  it("'gap' sorts by the size of the gap to the team number, closest first", () => {
    const sorted = slugs(sortSchoolsForSeeded(schools, "gap", utr));
    // close-target: 0.2 below its team number; likely: 1 above;
    // far-reach: 4 below.
    expect(sorted).toEqual(["close-target", "likely", "far-reach"]);
  });

  it("'fit' sorts by the signed gap, smallest first: the team the rating clears by the most, down to the one furthest above it", () => {
    const sorted = slugs(sortSchoolsForSeeded(schools, "fit", utr));
    expect(sorted).toEqual(["likely", "close-target", "far-reach"]);
  });

  it("'academics' sorts by US News ranking ascending", () => {
    const sorted = slugs(sortSchoolsForSeeded(schools, "academics", utr));
    expect(sorted).toEqual(["far-reach", "close-target", "likely"]);
  });

  it("'academics' puts a school with no rank last, then orders by name", () => {
    const list = [
      school({ slug: "no-rank-b", usNewsRanking: null }),
      school({ slug: "ranked", usNewsRanking: 70 }),
      school({ slug: "no-rank-a", usNewsRanking: null }),
    ];
    expect(slugs(sortSchoolsForSeeded(list, "academics", utr))).toEqual(["ranked", "no-rank-a", "no-rank-b"]);
  });

  it("'fit' needs no label from a report: it orders by the gap itself", () => {
    // It used to take the report's band for each row and fall back to
    // classifying. The label is a function of the same gap, so the order is
    // the gap's.
    const below = [
      school({ slug: "far", avgRosterUTR: 16 }), // 11 below: Long shot
      school({ slug: "near", avgRosterUTR: 6.5 }), // exactly 1.5 below: Stretch
    ];
    expect(slugs(sortSchoolsForSeeded(below, "fit", 5))).toEqual(["near", "far"]);
    expect(sortSchoolsForSeeded.length).toBe(3);
  });

  describe("on both sides of the rating", () => {
    const spread = [
      school({ slug: "far", avgRosterUTR: 13 }), // gap 3
      school({ slug: "way-clear", avgRosterUTR: 7 }), // gap −3
      school({ slug: "short", avgRosterUTR: 11.2 }), // gap 1.2
      school({ slug: "just-short", avgRosterUTR: 10.3 }), // gap 0.3
      school({ slug: "just-clear", avgRosterUTR: 9.8 }), // gap −0.2
      school({ slug: "level", avgRosterUTR: 10 }), // gap 0
    ];

    it("'fit' runs from the biggest margin above the team number to the biggest gap below it", () => {
      const sorted = sortSchoolsForSeeded(spread, "fit", utr);
      expect(slugs(sorted)).toEqual(["way-clear", "just-clear", "level", "just-short", "short", "far"]);
      const gaps = sorted.map((s) => fitGap(utr, s));
      expect(gaps).toEqual([-3, -0.2, 0, 0.3, 1.2, 3]);
    });

    it("'fit' therefore runs Strong fit, Good match, Stretch, Long shot", () => {
      const RANK = { likely: 0, target: 1, reach: 2, "out-of-range": 3 } as const;
      const labels = sortSchoolsForSeeded(spread, "fit", utr).map((s) => fitBandForGap(fitGap(utr, s)));
      expect(labels).toEqual(["likely", "likely", "likely", "target", "reach", "out-of-range"]);
      const ranks = labels.map((l) => RANK[l]);
      expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    });

    it("'gap' ignores the side: nearest team first, above or below", () => {
      const sorted = sortSchoolsForSeeded(spread, "gap", utr);
      // far (3 below) and way-clear (3 above) tie; the input order is kept.
      expect(slugs(sorted)).toEqual(["level", "just-clear", "just-short", "short", "far", "way-clear"]);
      expect(sorted.map((s) => Math.abs(fitGap(utr, s)))).toEqual([0, 0.2, 0.3, 1.2, 3, 3]);
    });

    it("ties keep the input order in both fit sorts", () => {
      const twins = [school({ slug: "second", avgRosterUTR: 10.4 }), school({ slug: "first", avgRosterUTR: 10.4 })];
      for (const sort of ["fit", "gap"] as const) {
        expect(slugs(sortSchoolsForSeeded(twins, sort, utr))).toEqual(["second", "first"]);
        expect(slugs(sortSchoolsForSeeded([...twins].reverse(), sort, utr))).toEqual(["first", "second"]);
      }
    });

    it("does not reorder the array it was given", () => {
      const before = slugs(spread);
      for (const sort of ["fit", "gap", "academics"] as const) sortSchoolsForSeeded(spread, sort, utr);
      expect(slugs(spread)).toEqual(before);
    });
  });

  describe("which team number", () => {
    it("a checked team is placed by its average, not its median or floor", () => {
      // "avg 10.10" (median 11.0, floor 9.9) against "est. 10.4".
      const list = [school({ slug: "estimated", avgRosterUTR: 10.4, minCompetitiveUTR: 9.0 }), checked("checked", 10.1, 11.0, 9.9)];
      // By its median the checked team would be 1.0 away and sort second.
      for (const sort of ["fit", "gap"] as const) {
        expect(slugs(sortSchoolsForSeeded(list, sort, utr)), sort).toEqual(["checked", "estimated"]);
      }
    });

    it("the floor never moves a row, in either fit sort", () => {
      const base = [
        school({ slug: "a", avgRosterUTR: 12.1 }),
        school({ slug: "b", avgRosterUTR: 9.6 }),
        checked("c", 10.75, 11.4, 10.0),
        school({ slug: "d", avgRosterUTR: 10.9 }),
      ];
      // The same teams with every floor (and the checked team's median) moved.
      const moved = [
        school({ slug: "a", avgRosterUTR: 12.1, minCompetitiveUTR: 6 }),
        school({ slug: "b", avgRosterUTR: 9.6, minCompetitiveUTR: 9.59 }),
        checked("c", 10.75, 9.2, 8.0),
        school({ slug: "d", avgRosterUTR: 10.9, minCompetitiveUTR: 10.89 }),
      ];
      for (const sort of ["fit", "gap"] as const) {
        for (const rating of [8, 9.6, 10, 10.8, 12.5]) {
          expect(slugs(sortSchoolsForSeeded(moved, sort, rating)), `${sort} at ${rating}`).toEqual(slugs(sortSchoolsForSeeded(base, sort, rating)));
        }
      }
    });

    it("two teams whose rows show the same number sort as equals (input order)", () => {
      const pair = [checked("checked", 10.5, 11.3, 10.2), school({ slug: "estimated", avgRosterUTR: 10.5, minCompetitiveUTR: 9.0 })];
      for (const sort of ["fit", "gap"] as const) {
        expect(slugs(sortSchoolsForSeeded(pair, sort, utr))).toEqual(["checked", "estimated"]);
        expect(slugs(sortSchoolsForSeeded([...pair].reverse(), sort, utr))).toEqual(["estimated", "checked"]);
      }
    });
  });
});
