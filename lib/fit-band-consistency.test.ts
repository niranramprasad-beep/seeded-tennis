import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { classifySchoolFit, countSchoolFits, explainSchoolFit, fitBasis, GOOD_MATCH_GAP_UTR, STRETCH_GAP_UTR, teamFitNumber, type FitTeam } from "./school-fit";
import { syntheticUtrHistoryFor } from "./what-if-utr";
import { buildFitReport } from "./fit";
import { sortSchoolsForSeeded } from "./school-sort";
import type { SchoolLite } from "./types";

// P1-FIT-1. The same player and the same school produced different bands on
// different screens, because the screens disagreed about what projection to
// pass classifySchoolFit — and with none it answered "reach" for every
// below-floor school. Live, that read "Reach 37 · Out of range 0" on
// /schools while Stanford's own page said Out of range.
//
// Since Niran, 2026-11-30 there is no projection to disagree about, and no
// floor or middle either: the label depends only on the rating it is judged
// on and the team number printed on the school's row (a checked roster's
// average, an unchecked team's estimate). The gap between them decides it —
// 0 or less Safe bet, up to 0.5 Good match, up to 1.5 Stretch, more Long
// shot. The old invariant ("never pass undefined as the projection") is
// replaced by the one below that pins that: nothing but the rating and the
// team number can move a label.
//
// These tests lock the invariant that matters to a user: one player, one
// school, one band — whichever screen they're looking at. They're written
// against the shared functions every screen calls rather than the screens
// themselves, because that sharing IS the fix; a screen that stops calling
// these is the regression to catch in review.

function school(overrides: Partial<SchoolLite> & { slug: string }): SchoolLite {
  return {
    id: overrides.slug,
    name: "Test University",
    shortName: "Test",
    city: "Testville",
    state: "CA",
    conference: "Test Conference",
    division: "D1",
    gender: "men",
    primaryColor: "#000",
    secondaryColor: "#fff",
    textColor: "#fff",
    avgRosterUTR: 13.6,
    minCompetitiveUTR: 12.3,
    usNewsRanking: 3,
    ...overrides,
  };
}

const NOW = new Date("2026-01-01T00:00:00");

// A real junior: 5.81 UTR, graduating 2028, three logged entries on a
// modest upward trend. The audit's live example.
const PLAYER = {
  currentUTR: 5.81,
  graduationYear: 2028,
  gender: "male" as const,
};

const REAL_PROJECTION = {
  utrHistory: [
    { date: new Date("2025-01-15"), utr: 5.1 },
    { date: new Date("2025-06-15"), utr: 5.4 },
    { date: new Date("2025-11-15"), utr: 5.8 },
  ],
  graduationYear: PLAYER.graduationYear,
  gender: PLAYER.gender,
  now: NOW,
};

// Unchecked teams: the row shows the estimate (avgRosterUTR). Each keeps a
// floor (minCompetitiveUTR) only because a school has one; no label reads it.
const ELITE = school({ slug: "elite", minCompetitiveUTR: 12.3, avgRosterUTR: 13.6 });
const MID = school({ slug: "mid", minCompetitiveUTR: 5.5, avgRosterUTR: 6.4 });
const BELOW = school({ slug: "below", minCompetitiveUTR: 4.0, avgRosterUTR: 5.0 });
// A checked roster (made-up numbers): the row shows "Team avg 6.20". Its
// median (7.2) and floor (5.0) sit on either side of the player.
const CHECKED = school({
  slug: "checked",
  minCompetitiveUTR: 5.0,
  avgRosterUTR: 7.2,
  utrRange: { low: 5.0, middle: 7.2, high: 8.4, mean: 6.2, source: "test", sourceUrl: null, sourceDate: "2026-11-25" },
});

const RANK = { "out-of-range": 0, reach: 1, target: 2, likely: 3 } as const;

/** A synthetic straight line from `utr` to utr + 3 by the summer before
 *  senior year: every point marked `synthetic`, never read as a pace. */
function syntheticLine(utr: number, graduationYear: number) {
  return {
    utrHistory: syntheticUtrHistoryFor({ currentUTR: utr, targetUTR: utr + 3, graduationYear, now: NOW }),
    graduationYear,
    gender: "male" as const,
    now: NOW,
  };
}

/** The rule, written out independently of classifySchoolFit: the number on
 *  the row (a checked average at two decimals, an estimate at one) minus the
 *  rating, in whole hundredths. (Every checked fixture here has an average.) */
function expectedBand(rating: number, t: { avgRosterUTR: number; utrRange?: { mean: number | null } }) {
  const shown = t.utrRange?.mean ?? Number(t.avgRosterUTR.toFixed(1));
  const gap = Math.round(shown * 100) - Math.round(rating * 100);
  if (gap <= 0) return "likely";
  if (gap <= 50) return "target";
  return gap <= 150 ? "reach" : "out-of-range";
}

describe("one player + one school = one band, on every screen", () => {
  // Each entry is "how a screen asks the question". Every screen that shows a
  // band ultimately calls one of these three with the same inputs.
  const askers = {
    // Schools browser rows, Outreach cards, Today, Family
    classify: (p: number, s: SchoolLite) => classifySchoolFit(fitBasis(p), s),
    // School detail "Why this band", Plan target list, expanded Schools row
    explain: (p: number, s: SchoolLite) =>
      explainSchoolFit(p, s, { graduationYear: PLAYER.graduationYear, now: NOW, catalog: [ELITE, MID, BELOW, CHECKED] }).band,
    // The Schools browser's filter-chip counters
    count: (p: number, s: SchoolLite) => {
      const c = countSchoolFits(fitBasis(p), [s]);
      if (c.outOfRange) return "out-of-range";
      if (c.reach) return "reach";
      if (c.target) return "target";
      return "likely";
    },
  };

  // 5.81 against 13.6, 6.4, 5.0 and avg 6.20: one of each label.
  const EXPECTED = { elite: "out-of-range", mid: "reach", below: "likely", checked: "target" } as const;

  for (const s of [ELITE, MID, BELOW, CHECKED]) {
    it(`agrees across classify / explain / count for "${s.slug}"`, () => {
      const bands = Object.values(askers).map((ask) => ask(PLAYER.currentUTR, s));
      expect(new Set(bands).size).toBe(1);
      expect(bands[0]).toBe(EXPECTED[s.slug as keyof typeof EXPECTED]);
    });
  }

  it("calls a program far above the player a Long shot, not a Stretch", () => {
    // 5.81 against the 13.6 on the row: 7.79 below, far more than 1.5.
    expect(classifySchoolFit(fitBasis(PLAYER.currentUTR), ELITE)).toBe("out-of-range");
  });
});

describe("the label depends only on the basis rating and the team number on the school's row (Niran, 2026-11-30)", () => {
  it("the gaps are 0.5 (Good match) and 1.5 (Stretch)", () => {
    expect(GOOD_MATCH_GAP_UTR).toBe(0.5);
    expect(STRETCH_GAP_UTR).toBe(1.5);
  });

  /** Estimated and checked teams around one number: an estimate showing
   *  `tenths / 10`, and checked averages 0.01 and 0.07 above it whose median
   *  and floor are nowhere near. */
  const teamsAround = (tenths: number): (FitTeam & { minCompetitiveUTR: number })[] => {
    const n = tenths / 10;
    return [
      { avgRosterUTR: n, minCompetitiveUTR: n - 1.3 },
      ...[0.01, 0.07].map((extra) => ({
        avgRosterUTR: n + 0.9,
        minCompetitiveUTR: n - 0.4,
        utrRange: { mean: Math.round((n + extra) * 100) / 100 },
      })),
    ];
  };

  it("classifySchoolFit is the rule written out, over a grid of ratings and teams", () => {
    const seen = new Set<string>();
    for (let tenths = 60; tenths <= 130; tenths += 3) {
      for (const t of teamsAround(tenths)) {
        expect(teamFitNumber(t).value).toBe(t.utrRange?.mean ?? t.avgRosterUTR);
        // Every 0.05, so the grid lands exactly on gaps of 0, 0.5 and 1.5 for
        // the estimates and on 0.01, 0.51 and 1.51 for the checked averages.
        for (let r = 3; r <= 15; r += 0.05) {
          const rating = Math.round(r * 100) / 100;
          const band = classifySchoolFit(fitBasis(rating), t);
          expect(band, `${rating} vs ${teamFitNumber(t).text}`).toBe(expectedBand(rating, t));
          seen.add(band);
        }
      }
    }
    expect([...seen].sort()).toEqual(["likely", "out-of-range", "reach", "target"]);
  });

  it("neither the floor nor a checked team's median moves a label", () => {
    for (let tenths = 60; tenths <= 130; tenths += 7) {
      for (const t of teamsAround(tenths)) {
        const moved = [
          { ...t, minCompetitiveUTR: t.minCompetitiveUTR + 2.5 },
          { ...t, minCompetitiveUTR: t.minCompetitiveUTR - 3 },
          // The median is `avgRosterUTR` only on a checked team; on an
          // estimated team that field IS the number on the row.
          ...(t.utrRange ? [{ ...t, avgRosterUTR: t.avgRosterUTR - 2 }, { ...t, avgRosterUTR: t.avgRosterUTR + 2 }] : []),
        ];
        for (let r = 3; r <= 15; r += 0.05) {
          const rating = Math.round(r * 100) / 100;
          const band = classifySchoolFit(fitBasis(rating), t);
          for (const m of moved) expect(classifySchoolFit(fitBasis(rating), m), `${rating} vs ${teamFitNumber(t).text}`).toBe(band);
        }
      }
    }
  });

  it("a checked team is judged on its average, an estimated team on its estimate", () => {
    // CHECKED shows "avg 6.20" with a 7.2 median and a 5.0 floor.
    expect(classifySchoolFit(fitBasis(6.2), CHECKED)).toBe("likely"); // below the median
    expect(classifySchoolFit(fitBasis(5.7), CHECKED)).toBe("target"); // exactly 0.5 below the average
    expect(classifySchoolFit(fitBasis(5.69), CHECKED)).toBe("reach"); // above the floor
    expect(classifySchoolFit(fitBasis(4.7), CHECKED)).toBe("reach"); // exactly 1.5 below, under the floor
    expect(classifySchoolFit(fitBasis(4.69), CHECKED)).toBe("out-of-range");
    // MID shows "est. 6.4" with a 5.5 floor.
    expect(classifySchoolFit(fitBasis(6.4), MID)).toBe("likely");
    expect(classifySchoolFit(fitBasis(5.9), MID)).toBe("target");
    expect(classifySchoolFit(fitBasis(5.6), MID)).toBe("reach"); // above the floor: the old rule said Good match
    expect(classifySchoolFit(fitBasis(4.9), MID)).toBe("reach");
    expect(classifySchoolFit(fitBasis(4.89), MID)).toBe("out-of-range");
  });

  it("a basis is the rating and nothing else: fitBasis takes one argument", () => {
    // It used to take the logged history (and a plan flag) that split Stretch
    // from Long shot. A second argument coming back is that split coming back.
    expect(fitBasis.length).toBe(1);
    expect(Object.keys(fitBasis(9))).toEqual(["utr"]);
  });

  /** One function's source, from its `function name(` to its closing brace. */
  const bodyOf = (src: string, name: string) => {
    const start = src.indexOf(`function ${name}(`);
    expect(start, name).toBeGreaterThan(-1);
    const body = src.slice(start, src.indexOf("\n}\n", start));
    expect(body.length, name).toBeGreaterThan(0);
    return body;
  };
  /** Line and block comments removed (the comments explain the old rule). */
  const code = (path: string) =>
    readFileSync(path, "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");

  it("classifySchoolFit and the gap it reads take no history, projection or pace", () => {
    const src = readFileSync("lib/school-fit.ts", "utf8");
    for (const name of ["classifySchoolFit", "fitBandForGap", "fitGap", "hundredths", "teamFitNumber"]) {
      expect(bodyOf(src, name), name).not.toMatch(/history|projection|predict|pace|Date|now\b/i);
    }
  });

  it("no fit function reads a floor, a middle or a top", () => {
    const src = readFileSync("lib/school-fit.ts", "utf8");
    const FLOOR_OR_LINE = /minCompetitiveUTR|\.low\b|\.middle\b|\.high\b/;
    for (const name of [
      "classifySchoolFit",
      "fitBandForGap",
      "fitGap",
      "hundredths",
      "teamFitNumber",
      "countSchoolFits",
      "teamGapPhrase",
      "labelStartsAt",
      "computeNextBandChange",
      "findAlternativeSchools",
      "explainSchoolFit",
    ]) {
      expect(bodyOf(src, name), name).not.toMatch(FLOOR_OR_LINE);
    }
    // The one reader left in the module is the range bar's: every line of
    // code that reads the floor sits inside schoolUtrRange.
    const rangeBar = bodyOf(src, "schoolUtrRange");
    const readers = code("lib/school-fit.ts")
      .split("\n")
      .filter((line) => /\.minCompetitiveUTR\b/.test(line))
      .map((line) => line.trim());
    expect(readers.length).toBeGreaterThan(0);
    for (const line of readers) expect(rangeBar, line).toContain(line);
    // The report and the sort read it nowhere.
    for (const file of ["lib/fit/bands.ts", "lib/school-sort.ts"]) {
      expect(code(file), file).not.toMatch(/minCompetitiveUTR/);
    }
  });

  it("the report's labels are that rule on the rating each view carries, whatever the history", () => {
    const catalog = [ELITE, MID, BELOW, CHECKED, school({ slug: "near", minCompetitiveUTR: 6.5, avgRosterUTR: 7.4 })];
    const histories = [
      undefined,
      REAL_PROJECTION,
      { ...REAL_PROJECTION, utrHistory: REAL_PROJECTION.utrHistory.slice(-1) },
      syntheticLine(PLAYER.currentUTR, 2028),
    ];
    for (const projectionInput of histories) {
      const r = buildFitReport({ currentUtr: PLAYER.currentUTR, graduationYear: 2028, gender: "male", schools: catalog, projectionInput, now: NOW })!;
      for (const s of catalog) {
        const row = r.rows.find((x) => x.slug === s.slug)!;
        expect(row.todayBand).toBe(expectedBand(PLAYER.currentUTR, s));
        expect(row.recruitingBand).toBe(expectedBand(r.utr.value, s));
      }
      // ...and the same report over the same teams with every floor moved.
      const moved = catalog.map((s) => ({ ...s, minCompetitiveUTR: s.minCompetitiveUTR + 1.9 }));
      const again = buildFitReport({ currentUtr: PLAYER.currentUTR, graduationYear: 2028, gender: "male", schools: moved, projectionInput, now: NOW })!;
      expect(again.rows).toEqual(r.rows);
    }
  });
});

describe("a higher rating never gets a worse label; a higher team number never a better one", () => {
  const catalog = [ELITE, MID, BELOW, CHECKED];

  it("a higher rating never produces a worse band", () => {
    for (const s of catalog) {
      let previous = -1;
      for (let utr = 3; utr <= 15; utr += 0.1) {
        const rank = RANK[classifySchoolFit(fitBasis(Math.round(utr * 100) / 100), s)];
        expect(rank).toBeGreaterThanOrEqual(previous);
        previous = rank;
      }
    }
  });

  it("a higher team number never produces a better band, checked or estimated", () => {
    // Team numbers 5.00 to 14.00 in steps of 0.05, alternating an estimate
    // (when the number has one decimal) and a checked average, each with a
    // floor and median that do NOT rise with the number.
    const teams = Array.from({ length: 181 }, (_, i) => {
      const number = Math.round((5 + i * 0.05) * 100) / 100;
      return i % 4 === 0
        ? { avgRosterUTR: number, minCompetitiveUTR: 20 - number }
        : { avgRosterUTR: 20 - number, minCompetitiveUTR: 14 - number / 2, utrRange: { mean: number } };
    });
    for (const utr of [4, 5.81, 6.2, 7.35, 9, 12.3, 14]) {
      let previous = 3;
      const seen = new Set<number>();
      for (const t of teams) {
        const rank = RANK[classifySchoolFit(fitBasis(utr), t)];
        expect(rank, `${utr} vs ${teamFitNumber(t).text}`).toBeLessThanOrEqual(previous);
        previous = rank;
        seen.add(rank);
      }
      if (utr > 6.5 && utr < 12.5) expect(seen.size).toBe(4);
    }
  });

  it("two teams showing the same number get the same band", () => {
    for (let tenths = 50; tenths <= 140; tenths++) {
      const number = tenths / 10;
      const estimated = { avgRosterUTR: number, minCompetitiveUTR: number - 1.5 };
      const checked = { avgRosterUTR: number + 0.8, minCompetitiveUTR: number - 0.3, utrRange: { mean: number } };
      for (const utr of [4, 5.81, 6.2, 7.35, 9, 12.3, 14]) {
        expect(classifySchoolFit(fitBasis(utr), checked), `${utr} vs ${number}`).toBe(classifySchoolFit(fitBasis(utr), estimated));
      }
    }
  });

  it("row bands and the chip counters agree at any rating", () => {
    for (const utr of [4, 5.81, 6.2, 7.3, 9, 12.3, 14]) {
      const counts = countSchoolFits(fitBasis(utr), catalog);
      const rows = catalog.map((s) => classifySchoolFit(fitBasis(utr), s));
      expect(rows.filter((b) => b === "out-of-range").length).toBe(counts.outOfRange);
      expect(rows.filter((b) => b === "reach").length).toBe(counts.reach);
      expect(rows.filter((b) => b === "target").length).toBe(counts.target);
      expect(rows.filter((b) => b === "likely").length).toBe(counts.likely);
    }
  });
});

// ---------------------------------------------------------------- P1-FIT-4
// The pre-auth journey (homepage calculator -> /onboarding fit report) knows
// exactly one thing about the visitor: the UTR they typed. Both screens used
// to call the classifier with no projection, and with none it answered
// "reach" for every school below the team floor: "Reach 37 · Out of range
// 0", and a 3.0 visitor told Stanford was a Reach. Since D2 (and the one-gap
// rule, Niran, 2026-11-30) the gap to the team number answers them with no
// projection at all.
describe("P1-FIT-4 pre-auth fit: the same rule, no projection needed", () => {
  const elite = school({ slug: "elite", minCompetitiveUTR: 12.3, avgRosterUTR: 13.6 });
  // The homepage passes no history at all (its synthetic line was inert and
  // is gone, PR #104).
  const report = (utr: number, schools: SchoolLite[], withLine = false) =>
    buildFitReport({
      currentUtr: utr,
      graduationYear: 2028,
      gender: "male",
      schools,
      projectionInput: withLine ? syntheticLine(utr, 2028) : undefined,
      now: NOW,
    })!;

  it("marks a gap far more than 1.5 as a Long shot, in both views", () => {
    const r = report(3.0, [elite]);
    expect(r.rows[0].todayBand).toBe("out-of-range");
    expect(r.rows[0].recruitingBand).toBe("out-of-range");
  });

  it("a Stretch where the summer estimate lands within 1.5 of the team number", () => {
    // 6.0 today, no logged pace: the typical-growth estimate for June 2027.
    const closeable = school({ slug: "closeable", minCompetitiveUTR: 7.0, avgRosterUTR: 8.5 });
    const r = report(6.0, [closeable]);
    expect(r.rows[0].todayBand).toBe("out-of-range"); // 2.5 below today
    expect(r.rows[0].recruitingBand).toBe(expectedBand(r.utr.value, closeable));
    // Within 1.5 of 8.5, and still more than 0.5 short of it.
    expect(r.utr.value).toBeGreaterThanOrEqual(7.0);
    expect(r.utr.value).toBeLessThan(8.0);
    expect(r.rows[0].recruitingBand).toBe("reach");
  });

  it("does not downgrade a school the visitor already qualifies for", () => {
    expect(report(13.9, [elite]).rows[0].todayBand).toBe("likely");
    expect(report(13.6, [elite]).rows[0].todayBand).toBe("likely"); // at the number on the row
    expect(report(13.1, [elite]).rows[0].todayBand).toBe("target"); // exactly 0.5 below it
  });

  it("stops reporting zero Long shots for a low-UTR visitor", () => {
    const catalog = [
      elite,
      school({ slug: "mid", minCompetitiveUTR: 9.0, avgRosterUTR: 10.0 }),
      school({ slug: "low", minCompetitiveUTR: 4.0, avgRosterUTR: 5.0 }),
    ];
    expect(report(3.0, catalog).counts.outOfRange).toBeGreaterThan(0);
  });

  it("a synthetic line changes no label: with it or without it, the same report", () => {
    // Every point on it is synthetic, never read as a pace, and no history
    // decides a label any more.
    const catalog = [elite, school({ slug: "b", minCompetitiveUTR: 7, avgRosterUTR: 8 })];
    const a = report(5.81, catalog, true);
    const b = report(5.81, catalog, false);
    expect(a.utr.value).toBe(b.utr.value);
    for (const s of catalog) {
      expect(a.rows.find((r) => r.slug === s.slug)).toEqual(b.rows.find((r) => r.slug === s.slug));
    }
  });
});

// ---------------------------------------------------------------- PR D, D1
// Every SCREEN asks through the fit report, and the report plans its estimate
// with the capped pace (lib/fit.ts PLANNING_PACE_CAP_PER_YEAR). For a player
// on a hot streak the cap moves the estimate, and the label is read from the
// estimate — never from the raw trend. Every screen-shaped asker returns one
// band.
describe("one band per school for a hot-streak player, through the report (D1)", () => {
  const HOT = {
    utrHistory: [
      { date: new Date(2025, 0, 1), utr: 3.2 },
      { date: new Date(2025, 5, 1), utr: 4.6 },
      { date: new Date(2025, 11, 1), utr: 5.8 },
    ],
    graduationYear: PLAYER.graduationYear,
    gender: PLAYER.gender,
    now: NOW,
  };
  // 3.2 above today's rating. The capped estimate for June 2027 (7.9) lands
  // 1.1 below it; the raw streak (9.5) would clear it.
  const STRETCH = school({ slug: "stretch", minCompetitiveUTR: 7.8, avgRosterUTR: 9.0 });
  const catalog = [ELITE, MID, BELOW, CHECKED, STRETCH];
  const P = { currentUtr: 5.8, graduationYear: 2028, gender: "male" as const, now: NOW };

  it("today's rating and the capped estimate each get the gap rule", () => {
    const today = buildFitReport({ ...P, schools: catalog, view: "today", projectionInput: HOT })!;
    expect(today.bandBySlug.get("stretch")).toBe("out-of-range");
    const recruiting = buildFitReport({ ...P, schools: catalog, projectionInput: HOT })!;
    expect(recruiting.utr.value).toBeLessThanOrEqual(5.8 + 1.5 * 1.5 + 1e-9); // the cap, not the raw ~2.6 a year
    expect(recruiting.bandBySlug.get("stretch")).toBe(expectedBand(recruiting.utr.value, STRETCH));
    expect(recruiting.bandBySlug.get("stretch")).toBe("reach");
    // The streak's own number is carried as an upside and labels nothing: on
    // it this team would be a Safe bet.
    expect(expectedBand(recruiting.utr.upside!.value, STRETCH)).toBe("likely");
    for (const s of catalog) {
      expect(today.bandBySlug.get(s.slug), s.slug).toBe(expectedBand(5.8, s));
      expect(recruiting.bandBySlug.get(s.slug), s.slug).toBe(expectedBand(recruiting.utr.value, s));
    }
  });

  it("report rows, a one-school report, the school page and the sort agree", () => {
    const report = buildFitReport({ ...P, schools: catalog, projectionInput: HOT })!;
    for (const s of catalog) {
      const one = buildFitReport({ ...P, schools: [s], projectionInput: HOT })!;
      const page = explainSchoolFit(5.8, s, { graduationYear: HOT.graduationYear, now: NOW, band: one.bandBySlug.get(s.slug), estimate: one.utr });
      const bands = new Set([report.bandBySlug.get(s.slug), one.bandBySlug.get(s.slug), page.band]);
      expect(bands.size, s.slug).toBe(1);
    }
    const ORDER = ["likely", "target", "reach", "out-of-range"];
    // The sort takes the rating the report judged on, and nothing else from it.
    const sorted = sortSchoolsForSeeded(catalog, "fit", report.utr.value);
    const got = sorted.map((s) => ORDER.indexOf(report.bandBySlug.get(s.slug)!));
    expect(got).toEqual([...got].sort((a, b) => a - b));
  });
});
