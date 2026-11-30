import { describe, expect, it } from "vitest";
import {
  classifySchoolFit,
  computeGoalPace,
  countSchoolFits,
  explainSchoolFit,
  findAlternativeSchools,
  fitBandForGap,
  fitGap,
  GOOD_MATCH_GAP_UTR,
  labelStartsAt,
  REALISTIC_UTR_IMPROVEMENT_PER_YEAR,
  STRETCH_GAP_UTR,
  teamFitNumber,
  teamGapPhrase,
  fitBasis } from "./school-fit";
import { buildFitReport, closestSchoolsFromReport } from "./fit";
import type { SchoolLite, SchoolUtrRange } from "./types";

// THE RULE (Niran, 2026-11-30): one gap decides every label — the team number
// printed on the school's row minus the rating. 0 or less is a Safe bet, up
// to 0.5 a Good match, up to 1.5 a Stretch, more a Long shot. Until that day
// the team's floor and middle decided it, with a 1.0 gap below the floor.

/** An unchecked team: Seeded's estimate, printed "Team est. 11.0". */
const SCHOOL = { avgRosterUTR: 11 };

function d(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00`);
}

function schoolLite(overrides: Partial<SchoolLite> & { slug: string }): SchoolLite {
  return {
    id: overrides.slug,
    name: overrides.shortName ?? overrides.slug,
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

/** A checked roster's range (made-up numbers). `mean` is the average the row
 *  prints; the floor, median and top are deliberately far from it so a test
 *  that passes cannot have been judged on any of them. */
function range(mean: number | null, over: Partial<SchoolUtrRange> = {}): SchoolUtrRange {
  return { low: 9.2, middle: 10.4, high: 11.6, mean, source: "test", sourceUrl: null, sourceDate: "2026-11-25", ...over };
}

/** A checked team whose row prints "Team avg 9.97". Its median is 10.4 and
 *  its floor 9.2. */
const CHECKED = schoolLite({
  slug: "checked",
  shortName: "Checked",
  avgRosterUTR: 10.4,
  minCompetitiveUTR: 9.2,
  utrRange: range(9.97),
});

describe("teamFitNumber — the number on the school's row", () => {
  it("an unchecked team: the estimate, at one decimal", () => {
    expect(teamFitNumber({ avgRosterUTR: 10.5 })).toEqual({ value: 10.5, kind: "estimate", text: "10.5" });
    // Compared as printed: 10.54 shows "10.5", so it IS 10.5.
    expect(teamFitNumber({ avgRosterUTR: 10.54 })).toEqual({ value: 10.5, kind: "estimate", text: "10.5" });
  });

  it("a checked team: the exact average, at two decimals — not its median", () => {
    expect(teamFitNumber({ avgRosterUTR: 10.4, utrRange: { mean: 9.97 } })).toEqual({ value: 9.97, kind: "average", text: "9.97" });
    expect(teamFitNumber({ avgRosterUTR: 10.4, utrRange: { mean: 9.974 } })).toEqual({ value: 9.97, kind: "average", text: "9.97" });
    expect(teamFitNumber(CHECKED).value).toBe(9.97);
  });

  it("a checked team stored without an average: its median, shown as a whole number", () => {
    expect(teamFitNumber({ avgRosterUTR: 12.4, utrRange: { mean: null } })).toEqual({ value: 12.4, kind: "middle", text: "12.xx" });
  });
});

describe("fitGap — team number minus rating, in whole hundredths", () => {
  it("positive below the team number, negative above it", () => {
    expect(fitGap(9.5, CHECKED)).toBe(0.47);
    expect(fitGap(9.97, CHECKED)).toBe(0);
    expect(fitGap(10.3, CHECKED)).toBe(-0.33);
    expect(fitGap(10, { avgRosterUTR: 10.5 })).toBe(0.5);
  });

  it("is exact where floating point is not (8.3 − 6.8 is 1.5000000000000009)", () => {
    expect(8.3 - 6.8).toBeGreaterThan(1.5);
    expect(8.3 - 7.8).toBeGreaterThan(0.5);
    expect(8.2 - 6.7).toBeLessThan(1.5);
    expect(fitGap(6.8, { avgRosterUTR: 8.3 })).toBe(1.5);
    expect(fitGap(7.8, { avgRosterUTR: 8.3 })).toBe(0.5);
    expect(fitGap(6.7, { avgRosterUTR: 8.2 })).toBe(1.5);
    expect(fitGap(9.1, { avgRosterUTR: 10.6 })).toBe(1.5);
    expect(fitGap(10.1, { avgRosterUTR: 10.6 })).toBe(0.5);
  });

  it("compares both numbers as printed", () => {
    // "est. 10.5" against "10.00": 0.50, whatever the stored 10.54 says.
    expect(fitGap(10, { avgRosterUTR: 10.54 })).toBe(0.5);
    // "avg 9.97" against "9.47": 0.50.
    expect(fitGap(9.47, { avgRosterUTR: 10.4, utrRange: { mean: 9.974 } })).toBe(0.5);
  });
});

describe("fitBandForGap — the four thresholds", () => {
  it("the gaps are 0.5 and 1.5", () => {
    expect(GOOD_MATCH_GAP_UTR).toBe(0.5);
    expect(STRETCH_GAP_UTR).toBe(1.5);
  });

  it("0 or less Safe bet, up to 0.5 Good match, up to 1.5 Stretch, more Long shot", () => {
    expect(fitBandForGap(-2)).toBe("likely");
    expect(fitBandForGap(-0.01)).toBe("likely");
    expect(fitBandForGap(0)).toBe("likely");
    expect(fitBandForGap(0.01)).toBe("target");
    expect(fitBandForGap(0.5)).toBe("target");
    expect(fitBandForGap(0.51)).toBe("reach");
    expect(fitBandForGap(1.5)).toBe("reach");
    expect(fitBandForGap(1.51)).toBe("out-of-range");
    expect(fitBandForGap(7)).toBe("out-of-range");
  });
});

describe("classifySchoolFit — at or above the team number, and up to 0.5 below it", () => {
  it("classifies a UTR above the team number as a Safe bet", () => {
    expect(classifySchoolFit(fitBasis(11.5), SCHOOL)).toBe("likely");
  });

  it("classifies a UTR exactly at the team number as a Safe bet (gap 0)", () => {
    expect(classifySchoolFit(fitBasis(11), SCHOOL)).toBe("likely");
  });

  it("classifies a UTR 0.01 below the team number as a Good match", () => {
    expect(classifySchoolFit(fitBasis(10.99), SCHOOL)).toBe("target");
  });

  it("classifies a UTR exactly 0.5 below the team number as a Good match (inclusive)", () => {
    expect(classifySchoolFit(fitBasis(10.75), SCHOOL)).toBe("target");
    expect(classifySchoolFit(fitBasis(10.5), SCHOOL)).toBe("target");
  });
});

describe("classifySchoolFit — more than 0.5 below the team number: Stretch to 1.5, then Long shot (Niran, 2026-11-30)", () => {
  // SCHOOL's row shows est. 11.0. One rule for every basis: more than 0.5 and
  // up to 1.5 below it is a Stretch ("reach"), more than 1.5 a Long shot.
  it("more than 0.5 and up to 1.5 below is a Stretch", () => {
    expect(classifySchoolFit(fitBasis(10.49), SCHOOL)).toBe("reach"); // 0.51 below
    expect(classifySchoolFit(fitBasis(10), SCHOOL)).toBe("reach");
    expect(classifySchoolFit(fitBasis(9.5), SCHOOL)).toBe("reach"); // exactly 1.5 below: inclusive
  });

  it("more than 1.5 below is a Long shot", () => {
    expect(classifySchoolFit(fitBasis(9.49), SCHOOL)).toBe("out-of-range"); // 1.51 below
    expect(classifySchoolFit(fitBasis(7), SCHOOL)).toBe("out-of-range");
    expect(classifySchoolFit(fitBasis(3), SCHOOL)).toBe("out-of-range");
  });

  it("10.6 against 9.1 is exactly 1.5 below: a Stretch; 10.1 is exactly 0.5 below: a Good match", () => {
    const school = { avgRosterUTR: 10.6 };
    expect(classifySchoolFit(fitBasis(9.1), school)).toBe("reach");
    expect(classifySchoolFit(fitBasis(9.09), school)).toBe("out-of-range");
    expect(classifySchoolFit(fitBasis(10.1), school)).toBe("target");
    expect(classifySchoolFit(fitBasis(10.09), school)).toBe("reach");
  });

  it("exactly 1.5 and exactly 0.5 below survive floating point (8.3 − 6.8 is 1.5000000000000009)", () => {
    // A raw subtraction puts 6.8 a hair MORE than 1.5 below 8.3 (a Long shot)
    // and 7.8 a hair more than 0.5 below it (a Stretch). Both are on the line.
    const school = { avgRosterUTR: 8.3 };
    expect(classifySchoolFit(fitBasis(6.8), school)).toBe("reach");
    expect(classifySchoolFit(fitBasis(6.79), school)).toBe("out-of-range");
    expect(classifySchoolFit(fitBasis(7.8), school)).toBe("target");
    expect(classifySchoolFit(fitBasis(7.79), school)).toBe("reach");
    // ...and the other way: 8.2 − 6.7 is 1.4999999999999991, still exactly 1.5.
    expect(classifySchoolFit(fitBasis(6.7), { avgRosterUTR: 8.2 })).toBe("reach");
    expect(classifySchoolFit(fitBasis(6.69), { avgRosterUTR: 8.2 })).toBe("out-of-range");
  });
});

describe("classifySchoolFit — which team number", () => {
  it("a checked team is judged on its average (utrRange.mean), not its median or floor", () => {
    // Row: "Team avg 9.97". Median 10.4, floor 9.2.
    expect(classifySchoolFit(fitBasis(9.97), CHECKED)).toBe("likely"); // at the average; below the median
    expect(classifySchoolFit(fitBasis(9.5), CHECKED)).toBe("target"); // 0.47 below the average; 0.9 below the median
    expect(classifySchoolFit(fitBasis(9.46), CHECKED)).toBe("reach"); // 0.51 below the average; above the floor
    expect(classifySchoolFit(fitBasis(8.47), CHECKED)).toBe("reach"); // exactly 1.5 below the average
    expect(classifySchoolFit(fitBasis(8.46), CHECKED)).toBe("out-of-range");
  });

  it("an estimated team is judged on its estimate (avgRosterUTR), not its floor", () => {
    const estimated = schoolLite({ slug: "estimated", avgRosterUTR: 10.5, minCompetitiveUTR: 9.0 });
    expect(classifySchoolFit(fitBasis(10.5), estimated)).toBe("likely");
    expect(classifySchoolFit(fitBasis(10), estimated)).toBe("target");
    // Above the 9.0 floor, where the old rule said Good match: 1.0 below the
    // number on the row is a Stretch.
    expect(classifySchoolFit(fitBasis(9.5), estimated)).toBe("reach");
    expect(classifySchoolFit(fitBasis(8.99), estimated)).toBe("out-of-range");
  });

  it("\"est. 10.5\" and \"avg 10.50\" give the same player the same label", () => {
    // The disagreement the rule was changed to end: an estimated team's
    // guessed floor sat far below its shown number, a checked team's did not.
    const estimated = schoolLite({ slug: "e", avgRosterUTR: 10.5, minCompetitiveUTR: 9.0 });
    const checked = schoolLite({ slug: "c", avgRosterUTR: 11.3, minCompetitiveUTR: 10.2, utrRange: range(10.5) });
    for (let r = 8; r <= 11.5; r += 0.01) {
      const rating = Math.round(r * 100) / 100;
      expect(classifySchoolFit(fitBasis(rating), checked), String(rating)).toBe(classifySchoolFit(fitBasis(rating), estimated));
    }
  });

  it("the floor never moves a label", () => {
    for (const floor of [3, 8.9, 9.5, 10.9, 11, 14]) {
      for (const rating of [8, 9.49, 9.5, 10.49, 10.5, 10.99, 11, 12]) {
        const moved = schoolLite({ slug: "moved", avgRosterUTR: 11, minCompetitiveUTR: floor });
        expect(classifySchoolFit(fitBasis(rating), moved), `${rating}, floor ${floor}`).toBe(classifySchoolFit(fitBasis(rating), SCHOOL));
      }
    }
  });

  it("a checked team stored without an average is judged on its median", () => {
    const noMean = schoolLite({ slug: "no-mean", avgRosterUTR: 12.4, minCompetitiveUTR: 11.0, utrRange: range(null, { middle: 12.4 }) });
    expect(classifySchoolFit(fitBasis(12.4), noMean)).toBe("likely");
    expect(classifySchoolFit(fitBasis(11.9), noMean)).toBe("target");
    expect(classifySchoolFit(fitBasis(10.9), noMean)).toBe("reach");
    expect(classifySchoolFit(fitBasis(10.89), noMean)).toBe("out-of-range");
  });
});

describe("countSchoolFits", () => {
  const schools = [
    { avgRosterUTR: 10 }, // Stretch for a 9.0 player (1.0 below)
    { avgRosterUTR: 9.5 }, // Good match for a 9.0 player (exactly 0.5 below)
    { avgRosterUTR: 8 }, // Safe bet for a 9.0 player (above the team number)
    { avgRosterUTR: 12 }, // Long shot for a 9.0 player (3.0 below)
  ];

  it("buckets every tier by the rating and the team number", () => {
    expect(countSchoolFits(fitBasis(9), schools)).toEqual({ reach: 1, target: 1, likely: 1, outOfRange: 1 });
  });

  it("counts a checked team on its average", () => {
    // "avg 9.97" on the row: 9.00 is 0.97 below it, a Stretch; 9.50 is 0.47
    // below it, a Good match (and 0.9 below its 10.4 median).
    expect(countSchoolFits(fitBasis(9), [...schools, CHECKED])).toEqual({ reach: 2, target: 1, likely: 1, outOfRange: 1 });
    expect(countSchoolFits(fitBasis(9.5), [CHECKED])).toEqual({ reach: 0, target: 1, likely: 0, outOfRange: 0 });
  });
});

describe("teamGapPhrase — where a rating sits against the team number, in words", () => {
  it("a checked team: the gap and the exact average", () => {
    expect(teamGapPhrase(9.5, CHECKED)).toBe("0.47 below the team average of 9.97");
    expect(teamGapPhrase(10.27, CHECKED)).toBe("0.30 above the team average of 9.97");
    expect(teamGapPhrase(9.97, CHECKED)).toBe("at the team average of 9.97");
  });

  it("an unchecked team: the same words, labelled an estimate", () => {
    expect(teamGapPhrase(10, { avgRosterUTR: 10.5 })).toBe("0.50 below the estimated team average of 10.5");
    expect(teamGapPhrase(11.25, { avgRosterUTR: 10.5 })).toBe("0.75 above the estimated team average of 10.5");
    expect(teamGapPhrase(10.5, { avgRosterUTR: 10.5 })).toBe("at the estimated team average of 10.5");
  });

  it("a checked team without an average: the side only, never an exact distance to a whole-number line", () => {
    const noMean = { avgRosterUTR: 12.4, utrRange: { mean: null } };
    expect(teamGapPhrase(11, noMean)).toBe("below the middle of the team's roster (12.xx)");
    expect(teamGapPhrase(12.4, noMean)).toBe("at or above the middle of the team's roster (12.xx)");
    expect(teamGapPhrase(13, noMean)).toBe("at or above the middle of the team's roster (12.xx)");
  });

  it("the gap it states is the subtraction a reader can do, and the one the label is judged on", () => {
    for (const rating of [8.46, 8.47, 9.46, 9.47, 9.5, 9.96, 9.97, 10.5]) {
      const gap = fitGap(rating, CHECKED);
      if (gap > 0) expect(teamGapPhrase(rating, CHECKED)).toBe(`${(9.97 - rating).toFixed(2)} below the team average of 9.97`);
      expect(classifySchoolFit(fitBasis(rating), CHECKED)).toBe(fitBandForGap(gap));
    }
  });
});

describe("labelStartsAt — the lowest rating that gets a label", () => {
  it("the team number for a Safe bet, 0.5 below for a Good match, 1.5 below for a Stretch", () => {
    expect(labelStartsAt("likely", CHECKED)).toEqual({ utr: 9.97, text: "9.97" });
    expect(labelStartsAt("target", CHECKED)).toEqual({ utr: 9.47, text: "9.47" });
    expect(labelStartsAt("reach", CHECKED)).toEqual({ utr: 8.47, text: "8.47" });
  });

  it("prints an estimate at one decimal, labelled", () => {
    const estimated = { avgRosterUTR: 10.5 };
    expect(labelStartsAt("likely", estimated)).toEqual({ utr: 10.5, text: "est. 10.5" });
    expect(labelStartsAt("target", estimated)).toEqual({ utr: 10, text: "est. 10.0" });
    expect(labelStartsAt("reach", estimated)).toEqual({ utr: 9, text: "est. 9.0" });
  });

  it("prints a whole number for a checked team without an average", () => {
    const noMean = { avgRosterUTR: 12.4, utrRange: { mean: null } };
    expect(labelStartsAt("likely", noMean)).toEqual({ utr: 12.4, text: "12.xx" });
    expect(labelStartsAt("target", noMean)).toEqual({ utr: 11.9, text: "11.xx" });
  });

  it("is the line the label turns on: at it the label, 0.01 below it the next one down", () => {
    const DOWN = { likely: "target", target: "reach", reach: "out-of-range" } as const;
    for (const team of [CHECKED, { avgRosterUTR: 10.5 }, { avgRosterUTR: 10.6 }, { avgRosterUTR: 12.4, utrRange: { mean: null } }]) {
      for (const band of ["likely", "target", "reach"] as const) {
        const { utr } = labelStartsAt(band, team);
        expect(classifySchoolFit(fitBasis(utr), team)).toBe(band);
        expect(classifySchoolFit(fitBasis(Math.round(utr * 100 - 1) / 100), team)).toBe(DOWN[band]);
      }
    }
  });
});

describe("explainSchoolFit — no real player UTR", () => {
  const school = schoolLite({ slug: "stanford", shortName: "Stanford", avgRosterUTR: 13.6 });

  it("returns band 'unverified' and never fabricates a gap when playerUtr is null", () => {
    const explanation = explainSchoolFit(null, school, { graduationYear: 2028 });
    expect(explanation.band).toBe("unverified");
    expect(explanation.gap).toBeNull();
    expect(explanation.pace).toEqual({ status: "no-player-utr" });
    expect(explanation.nextBand).toBeNull();
    expect(explanation.unreachable).toBe(false);
    expect(explanation.alternatives).toEqual([]);
    expect(explanation.summary).toContain("haven't logged a UTR yet");
  });

  it("treats a non-positive UTR (the <=0 convention used elsewhere in the app) the same way", () => {
    const explanation = explainSchoolFit(0, school, { graduationYear: 2028 });
    expect(explanation.band).toBe("unverified");
    expect(explanation.gap).toBeNull();
  });

  it("still returns the honest 'not tracked' statements and evergreen timing note", () => {
    const explanation = explainSchoolFit(null, school, { graduationYear: 2028 });
    // A leaving count exists for checked rosters since 2026-11-29, so the
    // note no longer says "aren't tracked yet": it says the count is not
    // open places and not part of fit.
    expect(explanation.playersLeaving).toMatch(/isn't part of your fit/i);
    expect(explanation.playersLeaving).not.toMatch(/tracked yet/i);
    expect(explanation.academics).toMatch(/tracked yet/i);
    expect(explanation.timing).toMatch(/D1 coaches/);
  });
});

describe("explainSchoolFit — summary sentence, real numbers only", () => {
  const school = schoolLite({ slug: "stanford", shortName: "Stanford", avgRosterUTR: 13.6 });

  it("states today's rating and its gap to the estimated team average for an unchecked team", () => {
    const explanation = explainSchoolFit(5.8, school, { graduationYear: 2028 });
    // "today": the band may be judged at a projected estimate (the fit
    // report's choice), so the sentence says which rating it is quoting.
    expect(explanation.summary).toBe("You're 5.80 today, 7.80 below the estimated team average of 13.6.");
    expect(explanation.gap).toBe(7.8);
  });

  it("switches to 'above' once the player clears the team number, with a negative gap", () => {
    const explanation = explainSchoolFit(14, school, { graduationYear: 2028 });
    expect(explanation.summary).toBe("You're 14.00 today, 0.40 above the estimated team average of 13.6.");
    expect(explanation.gap).toBe(-0.4);
  });

  it("a checked team: the exact average and the exact gap to it", () => {
    const below = explainSchoolFit(9.5, CHECKED, { graduationYear: 2028 });
    expect(below.summary).toBe("You're 9.50 today, 0.47 below the team average of 9.97.");
    expect(below.gap).toBe(0.47);
    expect(below.band).toBe("target");
    const at = explainSchoolFit(9.97, CHECKED, { graduationYear: 2028 });
    expect(at.summary).toBe("You're 9.97 today, at the team average of 9.97.");
    expect(at.gap).toBe(0);
    expect(at.band).toBe("likely");
  });

  it("never mentions a floor or a middle for a team with an average or an estimate", () => {
    for (const s of [school, CHECKED]) {
      for (const utr of [5.8, 9.5, 9.97, 14]) {
        expect(explainSchoolFit(utr, s, { graduationYear: 2028 }).summary).not.toMatch(/floor|middle|median/i);
      }
    }
  });

  it("a checked team without an average: the side of its middle, and no exact number of it", () => {
    const noMean = schoolLite({ slug: "no-mean", avgRosterUTR: 12.4, minCompetitiveUTR: 11.0, utrRange: range(null, { middle: 12.4 }) });
    const explanation = explainSchoolFit(11, noMean, { graduationYear: 2028 });
    expect(explanation.summary).toBe("You're 11.00 today, below the middle of the team's roster (12.xx).");
    expect(explanation.summary).not.toContain("12.4");
    expect(explanation.summary).not.toContain("1.40");
  });

  it("the gap in the summary is today's, even when the label was judged on another rating", () => {
    // The report judged the label on an estimate; the sentence still quotes
    // today's 9.00 and today's 0.97.
    const explanation = explainSchoolFit(9, CHECKED, { graduationYear: 2028, band: "likely" });
    expect(explanation.band).toBe("likely");
    expect(explanation.summary).toBe("You're 9.00 today, 0.97 below the team average of 9.97.");
    expect(explanation.gap).toBe(0.97);
  });
});

describe("explainSchoolFit — a Safe bet has nothing higher to move into", () => {
  const school = schoolLite({ slug: "likely-school", avgRosterUTR: 11 });

  it("returns a null nextBand and unreachable: false", () => {
    for (const utr of [11.5, 11]) {
      const explanation = explainSchoolFit(utr, school, { graduationYear: 2028 });
      expect(explanation.band).toBe("likely");
      expect(explanation.nextBand).toBeNull();
      expect(explanation.unreachable).toBe(false);
      expect(explanation.alternatives).toEqual([]);
    }
  });
});

describe("explainSchoolFit — pace projection (point 4)", () => {
  const school = schoolLite({ slug: "pace-school", avgRosterUTR: 11 });

  // C8 (2026-11-18): the Pace row used to print its OWN regression
  // projection ("8.5 by Jun 1, 2028") above the report's "7.5 for summer
  // 2028". It now prints the estimate it is handed — the fit report's — and
  // never projects a number itself.
  it("has nothing to print without the report's estimate — it never projects on its own", () => {
    const explanation = explainSchoolFit(10.5, school, { graduationYear: 2028 });
    expect(explanation.pace).toEqual({ status: "no-estimate" });
  });

  it("prints exactly the estimate it is given, at the summer before senior year", () => {
    const explanation = explainSchoolFit(9, school, {
      graduationYear: 2027,
      now: d("2025-11-08"),
      estimate: { value: 9.6, isProjected: true },
    });
    expect(explanation.pace.status).toBe("ready");
    if (explanation.pace.status !== "ready") throw new Error("unreachable");
    expect(explanation.pace.projectedUTR).toBe(9.6);
    expect(explanation.pace.byDate).toBe("2026-06-01");
    expect(explanation.pace.isProjected).toBe(true);
  });

  it("makes no claim about whether a pace reaches the team number — no pace decides a label (D2, 2026-11-30)", () => {
    // It used to say "your logged ratings reach / don't reach this team's
    // floor", read off a Stretch / Long shot that a projection decided. The
    // label is now the rating's gap to the team number, so the Pace row
    // carries the estimate and nothing about any team line.
    const est = { value: 9.6, isProjected: true };
    for (const band of ["reach", "out-of-range", "target"] as const) {
      const e = explainSchoolFit(9, school, { graduationYear: 2027, band, estimate: est });
      expect(e.pace).toEqual({ status: "ready", projectedUTR: 9.6, byDate: "2026-06-01", isProjected: true });
    }
  });
});

describe("explainSchoolFit — what would move it (point 5+6): one label up, the line and the date, no pace verdict (D2)", () => {
  // The words a pace verdict used: "within …", "more than our planning
  // limit", "a stretch" (the common noun, lower case — the tier name
  // "Stretch" is always capitalised and is a legitimate thing to name).
  const VERDICT = /within|planning limit|realistic|there's room|planning rule|\bpace\b/i;
  const A_STRETCH_AS_A_VERDICT = /a stretch/;
  const noVerdict = (message: string) => {
    expect(message).not.toMatch(VERDICT);
    expect(message).not.toMatch(A_STRETCH_AS_A_VERDICT);
  };

  it("a Good match names the team number and the date: reaching it is a Safe bet", () => {
    const school = schoolLite({ slug: "target-school", avgRosterUTR: 11 });
    const explanation = explainSchoolFit(10.5, school, { graduationYear: 2028, now: d("2025-11-08") });
    expect(explanation.band).toBe("target");
    const nextBand = explanation.nextBand!;
    expect(nextBand.targetBand).toBe("likely");
    expect(nextBand.utrNeeded).toBe(11);
    expect(nextBand.gap).toBe(0.5);
    expect(nextBand.byDate).toBe("2027-06-01");
    expect(nextBand.line).toBe("est. 11.0");
    expect(nextBand.message).toBe("Reaching est. 11.0 by Jun 1, 2027 would make this a Safe bet for you.");
    noVerdict(nextBand.message);
    expect(explanation.unreachable).toBe(false);
    expect(explanation.alternatives).toEqual([]);
  });

  it("a Stretch names 0.5 below the team number: reaching it is a Good match, never straight to Safe bet", () => {
    const school = schoolLite({ slug: "stretch-school", avgRosterUTR: 11 });
    const explanation = explainSchoolFit(10, school, { graduationYear: 2028, now: d("2025-11-08") });
    expect(explanation.band).toBe("reach");
    const nextBand = explanation.nextBand!;
    expect(nextBand.targetBand).toBe("target");
    expect(nextBand.utrNeeded).toBe(10.5);
    expect(nextBand.gap).toBe(0.5);
    expect(nextBand.line).toBe("est. 10.5");
    expect(nextBand.message).toBe("Reaching est. 10.5 by Jun 1, 2027 would make this a Good match for you.");
    noVerdict(nextBand.message);
  });

  it("a Long shot names 1.5 below the team number (a Stretch), makes no pace claim, and is the one tier marked unreachable", () => {
    const school = schoolLite({ slug: "long-shot-school", avgRosterUTR: 11 });
    // 8.0 is 3.0 below the 11.0 on the row: more than 1.5 → Long shot.
    for (const graduationYear of [2027, 2030]) {
      const explanation = explainSchoolFit(8, school, { graduationYear, now: d("2025-11-08") });
      expect(explanation.band).toBe("out-of-range");
      expect(explanation.nextBand!.targetBand).toBe("reach");
      expect(explanation.nextBand!.utrNeeded).toBe(9.5);
      expect(explanation.nextBand!.gap).toBe(1.5);
      expect(explanation.nextBand!.line).toBe("est. 9.5");
      expect(explanation.nextBand!.message).toMatch(/^Reaching est\. 9\.5 by Jun 1, 20\d\d would make this a Stretch for you\.$/);
      noVerdict(explanation.nextBand!.message);
      expect(explanation.unreachable).toBe(true);
    }
  });

  it("a checked team's line prints exactly, from its average", () => {
    // Row: "Team avg 9.97" (median 10.4, floor 9.2 — neither is named).
    const stretch = explainSchoolFit(9.2, CHECKED, { graduationYear: 2028, now: d("2025-11-08") });
    expect(stretch.band).toBe("reach");
    expect(stretch.nextBand).toMatchObject({ targetBand: "target", utrNeeded: 9.47, gap: 0.27, line: "9.47" });
    expect(stretch.nextBand!.message).toBe("Reaching 9.47 by Jun 1, 2027 would make this a Good match for you.");

    const longShot = explainSchoolFit(8, CHECKED, { graduationYear: 2028, now: d("2025-11-08") });
    expect(longShot.band).toBe("out-of-range");
    expect(longShot.nextBand).toMatchObject({ targetBand: "reach", utrNeeded: 8.47, gap: 0.47, line: "8.47" });
    expect(longShot.nextBand!.message).toBe("Reaching 8.47 by Jun 1, 2027 would make this a Stretch for you.");

    const goodMatch = explainSchoolFit(9.5, CHECKED, { graduationYear: 2028, now: d("2025-11-08") });
    expect(goodMatch.band).toBe("target");
    expect(goodMatch.nextBand).toMatchObject({ targetBand: "likely", utrNeeded: 9.97, gap: 0.47, line: "9.97" });
    expect(goodMatch.nextBand!.message).toBe("Reaching 9.97 by Jun 1, 2027 would make this a Safe bet for you.");
  });

  it("a Stretch is never unreachable, however short the runway", () => {
    const school = schoolLite({ slug: "stretch-school", avgRosterUTR: 11 });
    // 9.5 is exactly 1.5 below the team number with ~0.56 years left: ~1.8 a
    // year from today to the next label, which used to read "more than our
    // planning limit" + alternatives.
    const explanation = explainSchoolFit(9.5, school, { graduationYear: 2027, now: d("2025-11-08") });
    expect(explanation.band).toBe("reach");
    expect(explanation.nextBand!.message).toBe("Reaching est. 10.5 by Jun 1, 2026 would make this a Good match for you.");
    noVerdict(explanation.nextBand!.message);
    expect(explanation.unreachable).toBe(false);
  });

  it("once the summer before senior year has passed, says there is no runway left; only a Long shot is unreachable", () => {
    const school = schoolLite({ slug: "no-runway-school", avgRosterUTR: 11 });
    // Class of 2026 -> summer before senior year (June 1, 2025) is already behind "now".
    const ls = explainSchoolFit(8, school, { graduationYear: 2026, now: d("2025-11-08") });
    // B20: the tense follows the date — Nov 2025 is after summer 2025.
    expect(ls.nextBand!.message).toContain("The summer before senior year has passed");
    expect(ls.nextBand!.message).toContain("no runway left to close the gap to Stretch");
    expect(ls.unreachable).toBe(true);
    const st = explainSchoolFit(9.5, school, { graduationYear: 2026, now: d("2025-11-08") });
    expect(st.band).toBe("reach");
    expect(st.nextBand!.message).toContain("no runway left to close the gap to Good match");
    expect(st.unreachable).toBe(false);
  });
});

describe("explainSchoolFit — point 7, alternatives for a Long shot", () => {
  it("suggests up to 3 real alternatives from the real catalog when unreachable", () => {
    const target = schoolLite({
      slug: "big-state",
      shortName: "Big State",
      gender: "men",
      state: "CA",
      usNewsRanking: 3, // top25
      avgRosterUTR: 11,
    });
    const bothMatch = schoolLite({
      slug: "both-match",
      gender: "men",
      state: "CA", // same region
      usNewsRanking: 5, // same tier (top25)
      avgRosterUTR: 7, // Safe bet for an 8.0 player
    });
    const tierMatch = schoolLite({
      slug: "tier-match",
      gender: "men",
      state: "NY", // different region
      usNewsRanking: 10, // same tier (top25)
      avgRosterUTR: 7,
    });
    const regionMatch = schoolLite({
      slug: "region-match",
      gender: "men",
      state: "CA", // same region
      usNewsRanking: 120, // different tier (unranked)
      avgRosterUTR: 7,
    });
    const noMatch = schoolLite({
      slug: "no-match",
      gender: "men",
      state: "NY",
      usNewsRanking: 130,
      avgRosterUTR: 7,
    });
    const wrongGender = schoolLite({
      slug: "wrong-gender",
      gender: "women",
      state: "CA",
      usNewsRanking: 5,
      avgRosterUTR: 7,
    });
    const notRealistic = schoolLite({
      slug: "not-realistic",
      gender: "men",
      state: "CA",
      usNewsRanking: 5,
      avgRosterUTR: 13, // a Long shot for an 8.0 player — not realistic today
    });
    const catalog = [target, bothMatch, tierMatch, regionMatch, noMatch, wrongGender, notRealistic];

    // 8.0 is 3.0 below the 11.0 on the row: a Long shot, so alternatives (D2).
    const explanation = explainSchoolFit(8, target, {
      graduationYear: 2027,
      now: d("2025-11-08"),
      catalog,
    });

    expect(explanation.unreachable).toBe(true);
    expect(explanation.alternatives.map((s) => s.slug)).toEqual(["both-match", "tier-match", "region-match"]);
  });

  it("returns no alternatives for a Stretch, even if a catalog is supplied", () => {
    const target = schoolLite({ slug: "reachable-school", avgRosterUTR: 11 });
    const catalog = [target, schoolLite({ slug: "other", avgRosterUTR: 7 })];
    // 9.5 is exactly 1.5 below: the last Stretch before a Long shot.
    const explanation = explainSchoolFit(9.5, target, { graduationYear: 2028, now: d("2025-11-08"), catalog });
    expect(explanation.band).toBe("reach");
    expect(explanation.unreachable).toBe(false);
    expect(explanation.alternatives).toEqual([]);
    // ...and 0.01 lower it is a Long shot with alternatives.
    const lower = explainSchoolFit(9.49, target, { graduationYear: 2028, now: d("2025-11-08"), catalog });
    expect(lower.unreachable).toBe(true);
    expect(lower.alternatives.map((s) => s.slug)).toEqual(["other"]);
  });

  it("returns no alternatives when unreachable but no catalog was supplied", () => {
    const target = schoolLite({ slug: "unreachable-no-catalog", avgRosterUTR: 11 });
    const explanation = explainSchoolFit(8, target, { graduationYear: 2027, now: d("2025-11-08") });
    expect(explanation.unreachable).toBe(true);
    expect(explanation.alternatives).toEqual([]);
  });
});

describe("findAlternativeSchools", () => {
  const target = schoolLite({ slug: "target", gender: "men", state: "CA", usNewsRanking: 3 });

  it("excludes the school itself and any school of the wrong gender", () => {
    const catalog = [
      target,
      schoolLite({ slug: "same-school-again", gender: "men", state: "CA", usNewsRanking: 5, avgRosterUTR: 7 }),
      schoolLite({ slug: "wrong-gender", gender: "women", state: "CA", usNewsRanking: 5, avgRosterUTR: 7 }),
    ];
    // same-school-again is a realistic Safe bet and shares tier+region,
    // so it's a legitimate alternative; "target" itself and wrong-gender
    // should never appear.
    const alts = findAlternativeSchools(target, [target, ...catalog.slice(1)], 8);
    expect(alts.map((s) => s.slug)).toEqual(["same-school-again"]);
  });

  it("requires the player to be a Good match or Safe bet today — never a Stretch or a Long shot", () => {
    const longShot = schoolLite({ slug: "long-shot", gender: "men", state: "CA", usNewsRanking: 5, avgRosterUTR: 13 });
    // 0.51 below the 8.51 on its row: a Stretch by one hundredth.
    const stretch = schoolLite({ slug: "stretch", gender: "men", state: "CA", usNewsRanking: 5, avgRosterUTR: 9.5, utrRange: range(8.51, { middle: 9.5 }) });
    expect(findAlternativeSchools(target, [target, longShot, stretch], 8)).toEqual([]);
    // Exactly 0.5 below: a Good match, so it is offered.
    const goodMatch = schoolLite({ slug: "good-match", gender: "men", state: "CA", usNewsRanking: 5, avgRosterUTR: 8.5 });
    expect(findAlternativeSchools(target, [target, longShot, stretch, goodMatch], 8).map((s) => s.slug)).toEqual(["good-match"]);
  });

  it("judges a checked alternative on its average, not its median", () => {
    // Median 10.4 (0.9 above a 9.5 player: a Stretch if it were read), average 9.97: a Good match.
    const checked = schoolLite({ slug: "checked-alt", gender: "men", state: "CA", usNewsRanking: 5, avgRosterUTR: 10.4, utrRange: range(9.97) });
    expect(findAlternativeSchools(target, [target, checked], 9.5).map((s) => s.slug)).toEqual(["checked-alt"]);
  });

  it("requires at least a tier or region match — a school with neither is excluded even if realistic", () => {
    const noOverlap = schoolLite({
      slug: "no-overlap",
      gender: "men",
      state: "NY", // different region from target's CA
      usNewsRanking: 130, // different tier from target's top25
      avgRosterUTR: 7,
    });
    const alts = findAlternativeSchools(target, [target, noOverlap], 8);
    expect(alts).toEqual([]);
  });

  it("breaks a tie between two same-score matches by closest US News ranking, then by name", () => {
    const closer = schoolLite({
      slug: "closer",
      shortName: "Zeta",
      gender: "men",
      state: "CA",
      usNewsRanking: 4, // |4-3| = 1
      avgRosterUTR: 7,
    });
    const farther = schoolLite({
      slug: "farther",
      shortName: "Alpha",
      gender: "men",
      state: "CA",
      usNewsRanking: 20, // |20-3| = 17
      avgRosterUTR: 7,
    });
    const alts = findAlternativeSchools(target, [target, farther, closer], 8);
    expect(alts.map((s) => s.slug)).toEqual(["closer", "farther"]);
  });

  it("caps results at the given limit", () => {
    const many = Array.from({ length: 5 }, (_, i) =>
      schoolLite({
        slug: `alt-${i}`,
        gender: "men",
        state: "CA",
        usNewsRanking: 5,
        avgRosterUTR: 7,
      })
    );
    const alts = findAlternativeSchools(target, [target, ...many], 8, 2);
    expect(alts).toHaveLength(2);
  });

  it("returns an empty list against an empty catalog", () => {
    expect(findAlternativeSchools(target, [], 8)).toEqual([]);
  });
});

describe("computeGoalPace — whole-roadmap pace warning math (point 2)", () => {
  it("reads 'within-realistic-range' for the same gap/runway as the per-school version", () => {
    // Class of 2028 -> summer before senior year June 1, 2027, ~1.56 years
    // out from "now" below. gap (10 - 9) = 1 -> ~0.64/yr.
    const pace = computeGoalPace(9, 10, 2028, d("2025-11-08"));
    expect(pace.byDate).toBe("2027-06-01");
    expect(pace.gap).toBe(1);
    expect(pace.paceRead).toBe("within-realistic-range");
    expect(pace.requiredPaceUtrPerYear).toBeGreaterThanOrEqual(REALISTIC_UTR_IMPROVEMENT_PER_YEAR.min);
    expect(pace.requiredPaceUtrPerYear).toBeLessThanOrEqual(REALISTIC_UTR_IMPROVEMENT_PER_YEAR.max);
  });

  it("reads 'slower-than-realistic' when there's plenty of runway for the gap", () => {
    // Class of 2029 -> ~2.56 years out; gap 1 -> ~0.39/yr, below the 0.5 floor.
    const pace = computeGoalPace(9, 10, 2029, d("2025-11-08"));
    expect(pace.paceRead).toBe("slower-than-realistic");
    expect(pace.requiredPaceUtrPerYear).toBeLessThan(REALISTIC_UTR_IMPROVEMENT_PER_YEAR.min);
  });

  it("reads 'faster-than-realistic' when the gap is too big for the runway — the warning-banner case", () => {
    // Class of 2027 -> ~0.56 years out; gap 2 -> ~3.6/yr, well past 1.5.
    const pace = computeGoalPace(8, 10, 2027, d("2025-11-08"));
    expect(pace.paceRead).toBe("faster-than-realistic");
    expect(pace.requiredPaceUtrPerYear).toBeGreaterThan(REALISTIC_UTR_IMPROVEMENT_PER_YEAR.max);
  });

  it("reads 'no-time-left' with a null pace once the milestone has already passed and the goal isn't met", () => {
    // Class of 2026 -> summer before senior year (June 1, 2025) already behind "now".
    const pace = computeGoalPace(8, 10, 2026, d("2025-11-08"));
    expect(pace.byDate).toBe("2025-06-01");
    expect(pace.requiredPaceUtrPerYear).toBeNull();
    expect(pace.paceRead).toBe("no-time-left");
  });

  it("never reports a warning pace once the goal is already met, even with no runway left", () => {
    const pace = computeGoalPace(11, 10, 2026, d("2025-11-08"));
    expect(pace.gap).toBe(0);
    expect(pace.requiredPaceUtrPerYear).toBeNull();
    expect(pace.paceRead).toBe("within-realistic-range");
  });

  it("floors the gap at 0 when currentUTR is already above the goal, with real runway left", () => {
    const pace = computeGoalPace(11, 10, 2029, d("2025-11-08"));
    expect(pace.gap).toBe(0);
    expect(pace.requiredPaceUtrPerYear).toBe(0);
    // 0/yr is below the realistic pace band's minimum, not "within range" — "there's room," never a warning.
    expect(pace.paceRead).toBe("slower-than-realistic");
  });
});

// closestSchoolsByUtrGap (ranked by |avgRosterUTR − rating|, tie-broken on the
// floor, and classified on its own) is gone (Niran, 2026-11-30). Its
// successor reads the fit report: the report's rating, the report's labels,
// and the one gap fit is judged on.
describe("closestSchoolsFromReport — 'closest schools to you' (point 4)", () => {
  const near = schoolLite({ slug: "near", shortName: "Near", avgRosterUTR: 9 }); // gap 0
  const slightlyOff = schoolLite({ slug: "slightly-off", shortName: "SlightlyOff", avgRosterUTR: 9.5 }); // gap 0.5
  const twoAbove = schoolLite({ slug: "two-above", shortName: "Zeta", avgRosterUTR: 11 }); // gap 2
  const twoBelow = schoolLite({ slug: "two-below", shortName: "Alpha", avgRosterUTR: 7 }); // gap −2
  const all = [twoAbove, twoBelow, slightlyOff, near];

  // A senior: no projection, so the report's rating is today's 9.00.
  const reportFor = (schools: SchoolLite[], over: { currentUtr?: number; planUtr?: number; graduationYear?: number } = {}) =>
    buildFitReport({ currentUtr: 9, graduationYear: 2026, gender: "male", schools, now: d("2025-11-08"), ...over })!;

  it("ranks real schools by the smallest gap to the team number, on either side, first", () => {
    const report = reportFor(all);
    expect(report.utr.value).toBe(9);
    const results = closestSchoolsFromReport(report, all);
    expect(results.map((r) => r.school.slug)).toEqual(["near", "slightly-off", "two-below", "two-above"]);
    expect(results.map((r) => Math.abs(r.gap))).toEqual([0, 0.5, 2, 2]);
  });

  it("breaks a tied gap by school name — no floor enters it", () => {
    // Both 2.00 from the rating. The old tie-break read each team's floor;
    // moving the floors must change nothing.
    for (const [floorAbove, floorBelow] of [[10, 6], [4, 6.9], [10.9, 1]]) {
      const a = { ...twoAbove, minCompetitiveUTR: floorAbove };
      const b = { ...twoBelow, minCompetitiveUTR: floorBelow };
      for (const catalog of [[a, b], [b, a]]) {
        const results = closestSchoolsFromReport(reportFor(catalog), catalog);
        expect(results.map((r) => r.school.name)).toEqual(["Alpha", "Zeta"]);
      }
    }
  });

  it("includes the real signed gap (fitGap) and the report's own label", () => {
    const report = reportFor(all);
    for (const result of closestSchoolsFromReport(report, all)) {
      expect(result.gap).toBe(fitGap(9, result.school));
      expect(result.band).toBe(report.bandBySlug.get(result.school.slug));
      expect(result.band).toBe(classifySchoolFit(fitBasis(9), result.school));
    }
    const bySlug = new Map(closestSchoolsFromReport(report, all).map((r) => [r.school.slug, r]));
    expect(bySlug.get("slightly-off")).toMatchObject({ gap: 0.5, band: "target" });
    expect(bySlug.get("two-below")).toMatchObject({ gap: -2, band: "likely" });
    expect(bySlug.get("two-above")).toMatchObject({ gap: 2, band: "out-of-range" });
  });

  it("measures a checked team from its average, not its median", () => {
    // Average 9.97 (0.97 away), median 10.4 (1.4 away). An estimated team at
    // 10.2 is 1.2 away: further than the average, nearer than the median.
    const estimated = schoolLite({ slug: "estimated", shortName: "Estimated", avgRosterUTR: 10.2 });
    const catalog = [estimated, CHECKED];
    const results = closestSchoolsFromReport(reportFor(catalog), catalog);
    expect(results.map((r) => [r.school.slug, r.gap])).toEqual([["checked", 0.97], ["estimated", 1.2]]);
  });

  it("measures from the rating that judged the labels (the report's), not today's", () => {
    // Today 8.00, plan 9.50, class of 2029: the plan judges fit.
    const report = reportFor(all, { currentUtr: 8, planUtr: 9.5, graduationYear: 2029 });
    expect(report.utr.value).toBe(9.5);
    const results = closestSchoolsFromReport(report, all);
    expect(results.map((r) => [r.school.slug, r.gap])).toEqual([
      ["slightly-off", 0],
      ["near", -0.5],
      ["two-above", 1.5],
      ["two-below", -2.5],
    ]);
  });

  it("leaves out a school the report has no label for", () => {
    const report = reportFor([near, twoAbove]);
    expect(closestSchoolsFromReport(report, all).map((r) => r.school.slug)).toEqual(["near", "two-above"]);
  });

  it("respects the limit", () => {
    const results = closestSchoolsFromReport(reportFor(all), all, 2);
    expect(results.map((r) => r.school.slug)).toEqual(["near", "slightly-off"]);
  });

  it("returns an empty list against an empty catalog or without a report", () => {
    expect(closestSchoolsFromReport(reportFor(all), [])).toEqual([]);
    expect(closestSchoolsFromReport(null, all)).toEqual([]);
    expect(closestSchoolsFromReport(undefined, all)).toEqual([]);
  });
});

describe("explainSchoolFit — the school page agrees with the /schools row", () => {
  const school = {
    slug: "stanford", name: "Stanford University", shortName: "Stanford", gender: "male",
    division: "D1", conference: "ACC", state: "CA", city: "Stanford",
    minCompetitiveUTR: 12.3, avgRosterUTR: 13.6, usNewsRanking: 6,
  } as unknown as SchoolLite;

  it("uses the fit report's band when given one, instead of re-judging on today's rating", () => {
    // 8.7 today is 4.9 below the 13.6 on the row; by the summer before senior year the report may say Good match.
    const own = explainSchoolFit(8.7, school, { graduationYear: 2031 });
    const fromReport = explainSchoolFit(8.7, school, { graduationYear: 2031, band: "target" });
    expect(own.band).toBe("out-of-range");
    expect(fromReport.band).toBe("target");
    // What would move it follows the label it was handed, one step up.
    expect(fromReport.nextBand!.targetBand).toBe("likely");
    expect(own.nextBand!.targetBand).toBe("reach");
  });

  it("names the player for a parent instead of addressing the parent as 'you'", () => {
    const e = explainSchoolFit(8.7, school, { graduationYear: 2031, subjectName: "Avery" });
    expect(e.summary).toBe("Avery is 8.70 today, 4.90 below the estimated team average of 13.6.");
    expect(e.summary).not.toMatch(/\bYou\b/);
    expect(e.nextBand!.message).toMatch(/^Reaching est\. 12\.1 by Jun 1, 2030 would make this a Stretch for Avery\.$/);
    const none = explainSchoolFit(null, school, { graduationYear: 2031, subjectName: "Avery" });
    expect(none.summary).toMatch(/^Avery hasn't logged a UTR/);
  });
});
