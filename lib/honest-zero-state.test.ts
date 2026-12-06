import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  PLANNING_PACE_CAP_PER_YEAR,
  PLANNING_RULE_SENTENCE,
  buildFitReport,
  paceUpsideSentence,
  type BandCounts,
  type RecruitingTimeUtr,
} from "./fit";
import {
  UTR_RANGE_NOTE,
  closestProgramAbove,
  fitReportHeadline,
  headlinePaceSource,
  heroFitCta,
  inRangeButtonLabel,
  nothingInRangeSentence,
  rangeBarYouLine,
} from "./fit-copy";
import { classifySchoolFit, explainSchoolFit, fitBasis, teamGapPhrase } from "./school-fit";
import { DEFAULT_GROWTH_LABEL, growthAssumptionLabel } from "./config/growth";
import { getSchoolsLite } from "./db/schools";
import { codeOnly, readableSource } from "./testing/source-text";
import type { SchoolLite } from "./types";

// The honest zero state (owner's audit, 2026-11-21): A-001, A-002, A-006,
// A-007, A-008, A-022, plus the independent verifier's follow-ups the same
// day. The copy builders live in lib/fit-copy.ts as pure functions so this
// file reads exactly what a screen prints.
//
// Niran, 2026-11-30: "in range" and "closest" are read from ONE gap, the team
// number on the school's row (a checked roster's exact average, or our
// estimate) minus the rating. No floor or middle decides either any more;
// the zero sentence states the gap to the team average.

function school(slug: string, floor: number, avg: number, shortName = slug): SchoolLite {
  return {
    id: slug,
    slug,
    name: shortName,
    shortName,
    city: "",
    state: "CA",
    conference: "",
    division: "D1",
    gender: "women",
    primaryColor: "",
    secondaryColor: "",
    textColor: "",
    avgRosterUTR: avg,
    minCompetitiveUTR: floor,
    usNewsRanking: 1,
  };
}

/** A hand-checked roster with a stored average. Its floor, median and top are
 *  one player's rating each; only the average may print exactly. */
function checkedSchool(slug: string, mean: number | null, line: { low: number; middle: number; high: number }, shortName = slug): SchoolLite {
  return {
    ...school(slug, line.low, line.middle, shortName),
    utrRange: { ...line, mean, source: "x", sourceUrl: null, sourceDate: "2026-11-25" },
  } as SchoolLite;
}

const counts = (reach: number, target: number, likely: number, outOfRange = 0): BandCounts => ({
  reach,
  target,
  likely,
  outOfRange,
});

describe("closestProgramAbove — the nearest program not yet in range, by the gap to its team number (Niran, 2026-11-30)", () => {
  // Unchecked teams: the team number is the estimate (the third argument).
  const catalog = [school("far", 12, 13), school("near", 9.0, 10.2), school("mid", 10, 11)];

  it("picks the smallest gap to the team number on the row, and says it as the sentence will", () => {
    expect(closestProgramAbove(9.4, catalog)).toEqual({
      slug: "near",
      name: "near",
      gap: 0.8,
      relation: "0.80 below the estimated team average of 10.2",
    });
  });

  it("a floor decides nothing: the nearest FLOOR above the rating is not the closest program", () => {
    // "floor-near" has the nearest floor (9.5, just above 9.40) but its team
    // number is 10.6, further away than "near" (10.2).
    expect(closestProgramAbove(9.4, [...catalog, school("floor-near", 9.5, 10.6)])?.slug).toBe("near");
    // A team with no usable floor still has a team number, and is judged on it.
    expect(closestProgramAbove(9.4, [...catalog, school("no-floor", Number.NaN, 10.1)])?.slug).toBe("no-floor");
  });

  it("a checked roster is measured to its average, not its median", () => {
    // Median 10.0 (0.60 away) but an average of 10.4 (1.00 away): "near" wins.
    const medianNear = checkedSchool("median-near", 10.4, { low: 9.5, middle: 10.0, high: 11.9 });
    expect(closestProgramAbove(9.4, [...catalog, medianNear])?.slug).toBe("near");
    // An average of 10.1 (0.70 away) is the closest, and its gap prints exactly.
    const avgNear = checkedSchool("avg-near", 10.1, { low: 9.5, middle: 10.6, high: 11.9 });
    expect(closestProgramAbove(9.4, [...catalog, avgNear])).toEqual({
      slug: "avg-near",
      name: "avg-near",
      gap: 0.7,
      relation: "0.70 below the team average of 10.10",
    });
  });

  it("skips programs with no usable team number — never invents one", () => {
    const broken = [school("nan", 9, Number.NaN), school("zero", 0, 0), school("near", 9.0, 10.2)];
    expect(closestProgramAbove(9.4, broken)?.slug).toBe("near");
    expect(closestProgramAbove(9.4, [school("nan", Number.NaN, Number.NaN)])).toBeNull();
  });

  it("skips programs already in range (a Good match or Safe bet: no more than 0.5 below the team number)", () => {
    // 9.70 is exactly 0.50 below "near" (10.2): a Good match, so not "closest".
    expect(closestProgramAbove(9.7, catalog)?.slug).toBe("mid");
    expect(closestProgramAbove(9.69, catalog)).toMatchObject({ slug: "near", gap: 0.51 });
    expect(closestProgramAbove(10.2, catalog)?.slug).toBe("mid");
    expect(closestProgramAbove(13, catalog)).toBeNull();
    // Whatever it returns is a Stretch or a Long shot by the one rule.
    for (let i = 700; i <= 1300; i++) {
      const utr = i / 100;
      const closest = closestProgramAbove(utr, catalog);
      if (!closest) {
        for (const s of catalog) expect(["target", "likely"], `${utr} ${s.slug}`).toContain(classifySchoolFit(fitBasis(utr), s));
        continue;
      }
      const picked = catalog.find((s) => s.slug === closest.slug)!;
      expect(["reach", "out-of-range"], `${utr}`).toContain(classifySchoolFit(fitBasis(utr), picked));
      expect(closest.relation, `${utr}`).toBe(teamGapPhrase(utr, picked));
    }
  });

  it("ties go to the name first alphabetically, whatever the catalogue order", () => {
    const tied = [school("b", 10, 11, "Bravo"), school("a", 10, 11, "Alpha")];
    expect(closestProgramAbove(9, tied)?.name).toBe("Alpha");
    expect(closestProgramAbove(9, [...tied].reverse())?.name).toBe("Alpha");
  });

  it("returns nothing without a real UTR (null, the 0 sentinel, NaN)", () => {
    for (const utr of [null, undefined, 0, -1, Number.NaN]) {
      expect(closestProgramAbove(utr, catalog)).toBeNull();
    }
  });
});

describe("nothingInRangeSentence", () => {
  it("states the catalogue count, today's UTR at two decimals and the closest program's gap to its team average", () => {
    expect(
      nothingInRangeSentence({
        programCount: 24,
        utr: 9.4,
        closest: { slug: "f", name: "Florida", gap: 0.8, relation: "0.80 below the team average of 10.20" },
      })
    ).toBe("None of our 24 programs are in range at 9.40 yet. Closest: Florida, 0.80 below the team average of 10.20.");
  });

  it("names the gender when the list is one gender's programs", () => {
    expect(
      nothingInRangeSentence({
        programCount: 31,
        programLabel: "women's",
        utr: 5,
        closest: { slug: "m", name: "Middlebury", gap: 3.1, relation: "3.10 below the estimated team average of 8.1" },
      })
    ).toBe("None of our 31 women's programs are in range at 5.00 yet. Closest: Middlebury, 3.10 below the estimated team average of 8.1.");
    expect(nothingInRangeSentence({ programCount: 37, programLabel: "men's", utr: 5, closest: null })).toBe(
      "None of our 37 men's programs are in range at 5.00 yet."
    );
  });

  it("the exact gap is to the team AVERAGE only: never the floor, the median or the top, nor a gap that gives one back (2026-11-27 / 2026-11-30)", () => {
    // Floor 9.6, median 10.3, top 11.8: each is one player's rating. The
    // average, 10.2, is nobody's.
    const florida = checkedSchool("f", 10.2, { low: 9.6, middle: 10.3, high: 11.8 }, "Florida");
    const sentence = nothingInRangeSentence({ programCount: 24, utr: 9.4, closest: closestProgramAbove(9.4, [florida]) })!;
    expect(sentence).toBe("None of our 24 programs are in range at 9.40 yet. Closest: Florida, 0.80 below the team average of 10.20.");
    // Not the three lines, and not the reader's distance to any of them.
    expect(sentence).not.toMatch(/(?<![\d.])(9\.6|10\.3|11\.8|0\.20?|0\.90?|2\.40?)(?!\d)|floor|middle|median/);

    // A checked roster stored without an average shows its median as a whole
    // number, so the sentence says which side and no distance.
    const old = checkedSchool("o", null, { low: 9.6, middle: 10.3, high: 11.8 }, "Old U");
    const banded = nothingInRangeSentence({ programCount: 24, utr: 9.4, closest: closestProgramAbove(9.4, [old]) })!;
    expect(banded).toBe("None of our 24 programs are in range at 9.40 yet. Closest: Old U, below the middle of the team's roster (10.xx).");
    expect(banded.replace("at 9.40 yet", "")).not.toMatch(/\d\.\d/);
  });

  it("no output at all without a real UTR", () => {
    for (const utr of [null, undefined, 0]) {
      expect(nothingInRangeSentence({ programCount: 24, utr, closest: null })).toBeNull();
    }
  });
});

describe("heroFitCta — the homepage card never shows 0 / 0 / 0 or 'See my — schools'", () => {
  const catalog = [school("near", 10.2, 11, "Florida"), school("far", 12, 13, "Stanford")];

  it("an exhaustive sweep of small counts never yields a zero or a dash where the count goes", () => {
    for (let r = 0; r <= 3; r++)
      for (let t = 0; t <= 3; t++)
        for (let l = 0; l <= 3; l++)
          for (const utr of [9.4, 0, null, 25]) {
            const cta = heroFitCta({ counts: counts(r, t, l), utr, schools: catalog });
            if (cta.showCounts) expect(r + t + l, "tiles shown with 0 / 0 / 0").toBeGreaterThan(0);
            const text = cta.kind === "zero" ? cta.sentence : cta.label;
            expect(text).not.toMatch(/See my (?:0|—|-|–)(?:\s|$)|\b0 \/ 0 \/ 0\b|\bNaN\b|undefined/);
            if (cta.kind === "button") {
              expect(cta.label).toBe(inRangeButtonLabel(t + l));
              expect(t + l).toBeGreaterThan(0);
            }
          }
  });

  it("the button counts Good match + Safe bet only — never Stretch", () => {
    expect(heroFitCta({ counts: counts(9, 2, 1), utr: 9.4, schools: catalog })).toEqual({
      kind: "button",
      showCounts: true,
      label: "See my 3 schools in range",
      projectedNote: null,
    });
  });

  it("singular: 'See my 1 school in range'", () => {
    expect(inRangeButtonLabel(1)).toBe("See my 1 school in range");
    expect(inRangeButtonLabel(2)).toBe("See my 2 schools in range");
    expect(heroFitCta({ counts: counts(0, 0, 1), utr: 9.4, schools: catalog })).toMatchObject({
      label: "See my 1 school in range",
    });
  });

  it("all zero: no tiles, the zero sentence and 'See all programs' to /schools", () => {
    expect(heroFitCta({ counts: counts(0, 0, 0, 2), utr: 9.4, schools: catalog, programLabel: "women's" })).toEqual({
      kind: "zero",
      showCounts: false,
      sentence: "None of our 2 women's programs are in range at 9.40 yet. Closest: Florida, 1.60 below the estimated team average of 11.0.",
      link: { label: "See all programs", href: "/schools" },
      projectedNote: null,
    });
  });

  it("Stretch only: the tiles stay (they are not all zero) but the button becomes the zero state", () => {
    const cta = heroFitCta({ counts: counts(2, 0, 0), utr: 9.4, schools: catalog });
    expect(cta.kind).toBe("zero");
    expect(cta.showCounts).toBe(true);
  });

  it("no real UTR: no tiles, no zero sentence, a plain button and a prompt", () => {
    for (const utr of [0, null, undefined, Number.NaN]) {
      expect(heroFitCta({ counts: counts(0, 0, 0), utr, schools: catalog })).toEqual({
        kind: "no-utr",
        showCounts: false,
        label: "See my schools",
        note: "Add a UTR to see your counts.",
        projectedNote: null,
      });
    }
    expect(heroFitCta({ counts: null, utr: 9.4, schools: catalog }).kind).toBe("no-utr");
  });

  it("a number that is not a UTR (above 16.5, below 1) says what a UTR is, not 'Add a UTR'", () => {
    for (const utr of [25, 16.51, 0.5]) {
      const cta = heroFitCta({ counts: counts(0, 3, 5), utr, schools: catalog });
      expect(cta).toMatchObject({ kind: "no-utr", showCounts: false, note: UTR_RANGE_NOTE });
    }
    expect(UTR_RANGE_NOTE).toBe("UTRs run from 1.00 to 16.50. Enter one in that range to see your counts.");
    expect(heroFitCta({ counts: counts(0, 3, 5), utr: 16.5, schools: catalog }).kind).toBe("button");
  });

  it("the tiles, the button and the line under them read one set of counts (Niran, 2026-11-30, D5)", () => {
    // Summer estimate: the line names the date and the same in-range count as the button.
    expect(heroFitCta({ counts: counts(1, 2, 6), projectedYear: 2028, utr: 9.4, schools: catalog })).toMatchObject({
      label: "See my 8 schools in range",
      projectedNote: "By summer 2028, est.: 8 in range.",
    });
    // Today's counts (the summer has begun): no line.
    expect(heroFitCta({ counts: counts(1, 2, 0), projectedYear: null, utr: 9.4, schools: catalog }).projectedNote).toBeNull();
    // Only Stretch by the summer: the tiles show, the line says 0 in range, the zero state leads.
    const zero = heroFitCta({ counts: counts(3, 0, 0), projectedYear: 2028, utr: 7.5, schools: catalog });
    expect(zero.kind).toBe("zero");
    expect(zero.projectedNote).toBe("By summer 2028, est.: 0 in range.");
    // No tiles, no line.
    expect(heroFitCta({ counts: counts(0, 0, 0, 2), projectedYear: 2028, utr: 7.5, schools: catalog }).projectedNote).toBeNull();
  });

  it("the card's counts are the fit report's first view, so the button promises what /onboarding opens on", async () => {
    const NOW = new Date(2026, 10, 21, 12);
    const women = (await getSchoolsLite()).filter((s) => s.gender === "women");
    for (const utr of [7.5, 8, 9.4]) {
      // The homepage's inputs: the typed rating, no history.
      const report = buildFitReport({ currentUtr: utr, graduationYear: 2029, gender: "female", schools: women, now: NOW })!;
      expect(report.view).toBe("recruiting");
      const cta = heroFitCta({ counts: report.counts, projectedYear: report.utr.year, utr, schools: women, programLabel: "women's" });
      if (report.recruitingInRange === 0) expect(cta.kind).toBe("zero");
      else {
        expect(cta).toMatchObject({ kind: "button", label: inRangeButtonLabel(report.recruitingInRange) });
        expect(cta.projectedNote).toBe(`By summer ${report.utr.year}, est.: ${report.recruitingInRange} in range.`);
      }
    }
  });
});

describe("the screens render through these functions", () => {
  it("the homepage card: the fall projection through landingFit, no today row, no hand-built count text", () => {
    // Niran, 2026-12-05: the card judges a projection to the fall of college
    // (lib/landing-fit.ts). 2026-12-06: the "Today" row of four counts is
    // gone; today's rating is one line of context. Before 2026-12-05 it
    // showed the fit report's first-view counts, and a 6.0 in the class of
    // 2029 saw only the zero sentence.
    const f = "components/seeded/home/seeded-home-view.tsx";
    const src = codeOnly(f);
    expect(src).toMatch(/landingFit\(\{/);
    expect(src).toMatch(/currentUtr: isUsableUtr\(utrNum\) \? utrNum : null/);
    expect(src).toMatch(/<CountTiles counts=\{counts\} \/>/);
    expect(src.match(/<CountTiles /g)).toHaveLength(1);
    expect(src).toMatch(/landingContextLine\(currentUtr, projection\)/);
    expect(src).not.toMatch(/landingTodayHeading|today\.counts/);
    expect(src).toMatch(/\{LANDING_PROJECTION_NOTE\}/);
    expect(src).toMatch(/\{coverageNote && /);
    // The button names no count: the report it opens judges another date.
    expect(src).toMatch(/\{heroButtonLabel\("Get my full fit report", touched\)\}/);
    expect(src).not.toMatch(/See my \{/);
    expect(src).not.toMatch(/buildFitReport|classifySchoolFit/);
  });

  it("the fit report: headline from fitReportHeadline, zero state from nothingInRangeSentence", () => {
    const src = codeOnly("components/seeded/onboarding/seeded-pre-auth-onboarding.tsx");
    const headline = src.slice(src.indexOf("<h1"), src.indexOf("</h1>"));
    // final-check A4: the lead is fitReportHeadline, or — when nothing is in
    // range today or by the summer — the homepage's zero sentence.
    expect(headline).toMatch(/\blead\b/);
    expect(src).toMatch(/fitReportLead\(report, parent \? "parent" : "player", zeroInput\)/);
    expect(src).toMatch(/nothingInRangeSentence\(\{/);
    expect(src).toMatch(/closestProgramAbove\(today, filtered\)/);
    expect(src).toMatch(/programCount: filtered\.length/);
    expect(src).toMatch(/programLabel: GENDER_LABEL\[gender\]\.toLowerCase\(\)/);
  });

  it("the home subhead and meta description say what the team average is and give a counted N", () => {
    // Since the spreadsheet sync (2026-11-22) a team's number is a
    // hand-checked roster's for some teams and our estimate for the rest; the
    // copy must say both. Since Niran, 2026-11-30 that number is the team
    // AVERAGE (the one fit is judged on), no longer "the range".
    const home = readableSource("components/seeded/home/seeded-home-view.tsx");
    // Landing overhaul (2026-11-22): the desktop subhead uses the mobile
    // wording, so both lines carry the roster qualifier and a counted N —
    // never "real rosters" or a typed number.
    const SUBHEAD = (count: string) =>
      new RegExp(
        `Your UTR against the team average for \\{${count}\\} college teams . a hand-checked roster's where we\\s+have one, our estimate where we don.t . each one a Safe bet, Good match, Stretch or Long shot\\.`
      );
    expect(home).toMatch(SUBHEAD("teamCount"));
    expect(home).toMatch(SUBHEAD("schools\\.length"));
    expect(home).not.toMatch(/against the range for|real rosters|\d+ college teams/);
    expect(home).toMatch(/Takes about 90 seconds\./);
    const page = readFileSync("app/page.tsx", "utf8");
    expect(page).toMatch(/getCatalogCounts\(\)/);
    expect(page).toContain(
      "compares your UTR with the team average for ${total} college teams (a hand-checked roster's where we have one, our estimate elsewhere), says whether each is a Safe bet, Good match, Stretch or Long shot"
    );
    expect(page).not.toMatch(/compares you to real programs|with the range for|real rosters/);
  });

  it("'How fit works' says the team average, both of its sources, and no floor or middle", () => {
    // Said "Each team has an estimated UTR range" until 2026-11-24, two days
    // after 63 teams got a range from their checked official roster; and "a
    // UTR range" until Niran, 2026-11-30, when the team average became the
    // one number fit is judged on.
    const home = readableSource("components/seeded/home/seeded-home-view.tsx");
    expect(home).not.toMatch(/Each team has an estimated UTR range|Each team has a UTR range/);
    // Rosters don't publish UTRs: the average comes from a hand check of the
    // roster against each player's UTR profile (review, 2026-11-24).
    expect(home).toMatch(/Each team has an average UTR: from a hand check of its official roster against players'\s+UTR\s+profiles where we've done one \(shown with the date\), otherwise our estimate, labelled as one\./);
    expect(home).toMatch(/We compare you with that average . at your projected rating for the\s+summer before senior year, labelled as an estimate\./);
    // The list from its first item to its last names nothing else as deciding fit.
    const list = home.slice(home.indexOf("Each team has an average UTR"), home.indexOf("We never show a percent chance"));
    expect(list.length).toBeGreaterThan(100);
    expect(list).not.toMatch(/\b(floor|middle|median|quartile|range)\b/i);
    expect(list).toMatch(/Each program is a Safe bet, Good match, Stretch or Long shot\./);
  });

  it("the home product shot's email line is the gap to the team average, as /today words it", () => {
    // An attribute, so read from the code: readableSource drops JSX tags.
    const home = codeOnly("components/seeded/home/seeded-home-view.tsx");
    expect(home).toContain('body="Your UTR today (9.90) is 0.40 below the estimated team average of 10.3."');
    expect(home).not.toMatch(/competitive range/);
    // The same words the helper gives for those two numbers.
    expect(teamGapPhrase(9.9, { avgRosterUTR: 10.3 })).toBe("0.40 below the estimated team average of 10.3");
  });

  it("the trust strip under the hero does not call every rating an estimate", () => {
    // Said "Every team rating is an estimate." until 2026-11-26, directly
    // under a hero that says 63 teams' ranges come from a checked roster
    // (bug hunt BUG-003: the 11-24 fix corrected 'How fit works' and missed
    // this line). The strip now states the same rule, in the words the home
    // meta description, /how-it-works and the calculator note already use.
    const home = readableSource("components/seeded/home/seeded-home-view.tsx");
    expect(home).not.toMatch(/Every team rating is an estimate/);
    expect(home).toMatch(/A hand-checked roster where we have one, our estimate elsewhere\./);
  });
});

describe("fitReportHeadline — today first (A-006), and says where the pace came from", () => {
  // Fixed date: Class of 2029's summer before senior year is June 1 2028.
  const NOW = new Date(2026, 10, 21, 12);
  const YEAR_AGO = new Date(2025, 10, 21, 12);
  const catalog = [
    school("in-today", 8.5, 9.0), // a Safe bet today (9.40 is above the 9.0 estimate)
    school("by-summer", 10.0, 11.0), // a Long shot today (1.60 below 11.0), in range at the projection
    school("never", 13.0, 14.0), // a Long shot at either
  ];
  const build = (currentUtr: number, graduationYear = 2029, yearAgoUtr?: number) =>
    buildFitReport({
      currentUtr,
      graduationYear,
      gender: "female",
      schools: catalog,
      now: NOW,
      projectionInput: yearAgoUtr
        ? { utrHistory: [{ date: YEAR_AGO, utr: yearAgoUtr }], graduationYear, gender: "female", now: NOW }
        : undefined,
    })!;

  it("no logged pace: '(our default assumption)'", () => {
    const report = build(9.4);
    expect(report.utr.source).toBe("typical-growth");
    expect(report.todayInRange).toBe(1);
    expect(report.recruitingInRange).toBe(2);
    expect(report.utr.planningPacePerYear).toBe(1);
    expect(fitReportHeadline(report, "player")).toBe(
      "Today, 1 program is in range. If you gain about 1.00 UTR a year (our default assumption), that could be 2 by summer 2028."
    );
    expect(fitReportHeadline(report, "parent")).toBe(
      "Today, 1 program is in range. If your player gains about 1.00 UTR a year (our default assumption), that could be 2 by summer 2028."
    );
  });

  it("their own logged pace under the cap: '(your pace so far)'", () => {
    const report = build(9.4, 2029, 8.2); // +1.20 a year
    expect(report.utr.source).toBe("logged-pace");
    expect(report.utr.planningPacePerYear).toBeCloseTo(1.2, 10);
    expect(headlinePaceSource(report.utr, "player")).toBe("your pace so far");
    expect(fitReportHeadline(report, "player")).toBe(
      `Today, 1 program is in range. If you gain about 1.20 UTR a year (your pace so far), that could be ${report.recruitingInRange} by summer 2028.`
    );
  });

  it("a parent reads the PLAYER's pace, never 'your pace so far' (round-2 verifier)", () => {
    const report = build(9.4, 2029, 8.2);
    expect(headlinePaceSource(report.utr, "parent")).toBe("your player's pace so far");
    expect(fitReportHeadline(report, "parent")).toBe(
      `Today, 1 program is in range. If your player gains about 1.20 UTR a year (your player's pace so far), that could be ${report.recruitingInRange} by summer 2028.`
    );
    expect(fitReportHeadline(report, "parent")).not.toMatch(/\(your pace so far\)/);
    // The cap and the default are Seeded's, whoever reads them.
    expect(headlinePaceSource(build(9.4, 2029, 7.0).utr, "parent")).toBe("our planning limit");
    expect(headlinePaceSource(build(9.4).utr, "parent")).toBe("our default assumption");
  });

  it("their own pace above the cap, planned at 1.5: '(our planning limit)'", () => {
    const report = build(9.4, 2029, 7.0); // +2.40 a year, planned at 1.5
    expect(report.utr.planningPacePerYear).toBe(PLANNING_PACE_CAP_PER_YEAR);
    expect(headlinePaceSource(report.utr, "player")).toBe("our planning limit");
    expect(fitReportHeadline(report, "player")).toBe(
      `Today, 1 program is in range. If you gain about 1.50 UTR a year (our planning limit), that could be ${report.recruitingInRange} by summer 2028.`
    );
  });

  it("never says '(our assumption)' about a measured pace", () => {
    for (const r of [build(9.4), build(9.4, 2029, 8.2), build(9.4, 2029, 7.0)]) {
      expect(fitReportHeadline(r, "player")).not.toMatch(/\(our assumption\)/);
    }
  });

  it("only today's sentence when nothing is projected, the pace is flat, or the projection is 0 too", () => {
    const summerBegun = build(9.4, 2027); // June 1 2026 has passed
    expect(summerBegun.utr.isProjected).toBe(false);
    expect(fitReportHeadline(summerBegun, "player")).toBe("Today, 1 program is in range.");
    const base = { todayInRange: 0, recruitingInRange: 0, utr: { isProjected: true, planningPacePerYear: 1, year: 2028, source: "typical-growth" } as RecruitingTimeUtr };
    expect(fitReportHeadline(base, "player")).toBe("Today, no program is in range.");
    const falling = { ...base, recruitingInRange: 2, utr: { ...base.utr, planningPacePerYear: -0.2 } };
    expect(fitReportHeadline(falling, "player")).toBe("Today, no program is in range.");
  });
});

describe("rangeBarYouLine — the range bar's tooltip: which side of the drawn line, never an exact gap to it (A-007, 2026-11-27)", () => {
  // The bar's words (teamLineRelation) are private to lib/fit-copy.ts since
  // Niran, 2026-11-30 and reach a screen only through rangeBarYouLine. They
  // describe the picture: the drawn middle of a checked roster (a median,
  // banded) or an unchecked team's estimated average ("est.", one decimal).
  // They explain no label; the label's sentence is the gap to the team
  // average (teamGapPhrase).
  const line = (you: number, median: number, checked: boolean) =>
    rangeBarYouLine({ youLabel: "You", you, youIsEstimate: false, youBasis: null, median, checked });
  /** What follows the rating: the bar's words about the team's line. */
  const side = (you: number, median: number, checked: boolean) => line(you, median, checked).split(" · ")[1];

  it("takes (rating, line): below / at or above, a checked middle banded, an estimate labelled", () => {
    expect(line(9.7, 10.0, true)).toBe("You 9.70 · below the team middle (10.xx)");
    expect(side(10.3, 10.0, true)).toBe("at or above the team middle (10.xx)");
    expect(side(10, 10, true)).toBe("at or above the team middle (10.xx)");
    expect(line(9.7, 10.0, false)).toBe("You 9.70 · below the team average (est. 10.0)");
    expect(side(10.3, 10.0, false)).toBe("at or above the team average (est. 10.0)");
    expect(side(10, 10, false)).toBe("at or above the team average (est. 10.0)");
  });

  it("the verifier's cases: 8.06 vs a line of 8.1 and 9.96 vs 10.0 are below", () => {
    expect(side(8.06, 8.1, true)).toBe("below the team middle (8.xx)");
    expect(side(9.96, 10.0, false)).toBe("below the team average (est. 10.0)");
    expect(side(8.14, 8.1, true)).toBe("at or above the team middle (8.xx)");
  });

  it("no digits beyond the whole number of a checked team's line ever print; an estimate prints one decimal, labelled", () => {
    for (const [r, l] of [[8.06, 8.1], [12.37, 11.55], [9.999, 10.0]] as const) {
      expect(side(r, l, true)).not.toMatch(/\d\.\d/);
      expect(side(r, l, true)).toMatch(/^(below|at or above) the team middle \(\d+\.xx\)$/);
      expect(side(r, l, false)).toMatch(/^(below|at or above) the team average \(est\. \d+\.\d\)$/);
    }
  });

  it("a drawn average with floating-point noise ((min + max) / 2) still reads 'at or above'", () => {
    const min = 8.1;
    const max = 10.0 + (10.0 - 8.1);
    expect(side(10.0, (min + max) / 2, false)).toBe("at or above the team average (est. 10.0)");
  });

  it("names no fit label and no distance: the bar describes the picture, the fit sentence explains the label", () => {
    for (let i = 790; i <= 1020; i++) {
      for (const checked of [true, false]) {
        const text = side(i / 100, 10.0, checked);
        expect(text, `${i}`).not.toMatch(/Safe bet|Good match|Stretch|Long shot|\d\.\d{2} (below|above)|\bby\b/);
      }
    }
  });

  it("for an unchecked team the bar's line IS the team number, so its side agrees with the label across every rating 7.90–10.20", () => {
    // One school: our estimate 10.0 (its row reads "Team est. 10.0", and the
    // bar is handed that same number as its line). Class of 2027: the summer
    // has begun, so the label is judged at today's rating.
    const s = school("one", 8.1, 10.0);
    const seen = new Set<string>();
    for (let i = 790; i <= 1020; i++) {
      const utr = i / 100;
      const report = buildFitReport({ currentUtr: utr, graduationYear: 2027, gender: "female", schools: [s], now: new Date(2026, 10, 21, 12) })!;
      const band = report.bandBySlug.get("one")!;
      seen.add(band);
      const text = side(utr, s.avgRosterUTR, false);
      // At or above the estimate ⇔ a Safe bet; below it ⇔ any other label.
      if (band === "likely") expect(text, `${utr}`).toBe("at or above the team average (est. 10.0)");
      else expect(text, `${utr}`).toBe("below the team average (est. 10.0)");
      // And the fit sentence's own phrase points the same way.
      expect(/ below /.test(teamGapPhrase(utr, s)), `${utr}`).toBe(text.startsWith("below"));
      expect(text).not.toMatch(/\b0\.00?\b/);
    }
    expect([...seen].sort()).toEqual(["likely", "out-of-range", "reach", "target"]);
  });

  it("the one call passes (rating, line) — the side is decided in one place, and no screen calls it", () => {
    // Each allowed call, exactly. A swapped pair or a hand-computed gap is a
    // different string and fails here (verifier: flipping the old signed
    // argument at range-bar.tsx / seeded-school-detail.tsx left every test
    // green).
    const ALLOWED: Record<string, string[]> = {
      // Verifier M1: the tooltip line is lib/fit-copy.ts rangeBarYouLine.
      "components/seeded/ui/range-bar.tsx": [],
      // These print every gap through lib/fit-copy.ts and lib/school-fit.ts
      // (teamGapSentence / teamGapPhrase: the gap to the team average, with
      // the rating's basis) — no bare call is left (final-check A2; Niran,
      // 2026-11-30 for Closest schools, which used to say the side of a
      // middle).
      "components/seeded/schools/seeded-school-detail.tsx": [],
      "components/seeded/schools/seeded-schools-browser.tsx": [],
      "components/seeded/roadmap/target-schools-list.tsx": [],
      "components/seeded/roadmap/closest-schools.tsx": [],
      // "middle" for a checked roster's median (the spreadsheet sync,
      // 2026-11-22). An unchecked team's line prints as its estimate,
      // "est. 9.4" (2026-11-29). The floor and the label sentences left this
      // function on 2026-11-30: it serves the range bar tooltip alone.
      "lib/fit-copy.ts": ['teamLineRelation(input.you, input.median, input.checked ? "middle" : "average", !input.checked)'],
    };
    for (const [file, calls] of Object.entries(ALLOWED)) {
      // The declaration (the signature with its parameters) is not a call.
      const found = (codeOnly(file).match(/teamLineRelation\([^)]*\)/g) ?? []).filter((c) => !/^teamLineRelation\(\s*rating: number/.test(c));
      expect(found.sort(), file).toEqual([...calls].sort());
    }
    expect(codeOnly("lib/fit-copy.ts")).not.toMatch(/export function teamLineRelation/);
    expect(codeOnly("components/seeded/roadmap/closest-schools.tsx")).toMatch(/teamGapPhrase\(judging\.utr, school\)/);
  });
});

describe("the planning rule replaces the growth claim (A-008)", () => {
  it("states the cap the estimate actually plans with", () => {
    expect(PLANNING_RULE_SENTENCE).toBe(
      `We plan with at most ${PLANNING_PACE_CAP_PER_YEAR} UTR a year. That's our planning rule, not a measured average.`
    );
  });

  it("the upside sentence: one 'but we plan with' clause, then the required sentence", () => {
    const s = paceUpsideSentence({ value: 8.1, upside: { value: 8.9, perYear: 2 } } as never);
    expect(s).toBe(
      "At your current pace you'd reach 8.90, but we plan with 8.10. We plan with at most 1.5 UTR a year. That's our planning rule, not a measured average."
    );
    expect(s).not.toMatch(/most players|instead: we plan/i);
    // The required sentence appears whole, exactly once.
    expect(s!.split(PLANNING_RULE_SENTENCE).length - 1).toBe(1);
    expect(paceUpsideSentence({ value: 8.1, upside: { value: 8.9, perYear: 2 } } as never, "Avery")).toBe(
      `At Avery's current pace Avery would reach 8.90, but we plan with 8.10. ${PLANNING_RULE_SENTENCE}`
    );
  });

  it("the default growth assumption is ours, not 'typical'", () => {
    expect(DEFAULT_GROWTH_LABEL).toBe("1.0 UTR a year");
    expect(growthAssumptionLabel("normal")).toBe("Uses our default assumption of 1.0 UTR a year.");
  });

  it("the next-step line names the line and the date, never a pace verdict (D2, 2026-11-30)", () => {
    // It used to grade the climb from today against our 1.5-a-year rule
    // ("a stretch: right at our 1.5-a-year planning limit", "more than our
    // planning limit"). The label decides realism now; this only says what
    // would change it: the rating the next label starts at, read from the
    // team average (Niran, 2026-11-30). A checked roster averaging 11.00:
    // a Good match starts at 10.50, a Stretch at 9.50.
    const NOW = new Date(2025, 5, 1, 12);
    const averaged = checkedSchool("s", 11.0, { low: 10.0, middle: 11.2, high: 12.0 });
    const cases: [number, string][] = [
      [10.49, "Reaching 10.50 by Jun 1, 2026 would make this a Good match for you."], // a Stretch, 0.51 below
      [9.5, "Reaching 10.50 by Jun 1, 2026 would make this a Good match for you."], // a Stretch, 1.50 below
      [9.49, "Reaching 9.50 by Jun 1, 2026 would make this a Stretch for you."], // a Long shot, 1.51 below
      [8.44, "Reaching 9.50 by Jun 1, 2026 would make this a Stretch for you."],
      [10.6, "Reaching 11.00 by Jun 1, 2026 would make this a Safe bet for you."], // a Good match
    ];
    for (const [utr, message] of cases) {
      const ex = explainSchoolFit(utr, averaged, { graduationYear: 2027, now: NOW });
      expect(ex.nextBand!.message, `${utr}`).toBe(message);
      expect(ex.nextBand!.message).not.toContain(PLANNING_RULE_SENTENCE);
      expect(ex.nextBand!.message).not.toMatch(/\bpace\b|planning limit|a year|realistic|\bstretch\b/);
      // The floor, the median and the top are one player's rating each: never printed.
      expect(ex.nextBand!.message).not.toMatch(/10\.0\b|11\.2|12\.0/);
    }
    // A checked roster stored without an average is judged on its median, and
    // names no next step at all: "Reaching 10.xx" said neither the rating
    // needed nor one the reader could tell from their own 9.50, and an exact
    // line would give the median away (independent verifier, 2026-11-30).
    const noAverage = checkedSchool("m", null, { low: 10.0, middle: 11.0, high: 12.0 });
    for (const utr of [9.5, 8.48, 10.6]) {
      expect(explainSchoolFit(utr, noAverage, { graduationYear: 2027, now: NOW }).nextBand, `${utr}`).toBeNull();
    }
    // An unchecked team: our estimate, labelled.
    expect(explainSchoolFit(9.5, school("e", 10.0, 11.0), { graduationYear: 2027, now: NOW }).nextBand!.message).toBe(
      "Reaching est. 10.5 by Jun 1, 2026 would make this a Good match for you."
    );
  });
});
