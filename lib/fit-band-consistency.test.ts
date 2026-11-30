import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { classifySchoolFit, countSchoolFits, explainSchoolFit, fitBasis, STRETCH_GAP_UTR } from "./school-fit";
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
// Since D2 (Niran, 2026-11-30) there is no projection to disagree about: the
// label depends only on the rating it is judged on and the team's floor and
// middle — at or above the middle Safe bet, at or above the floor Good
// match, 1.0 or less below the floor Stretch, more Long shot. The old
// invariant ("never pass undefined as the projection") is replaced by the
// one below that pins that: nothing but the rating and the two team lines
// can move a label.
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

const ELITE = school({ slug: "elite", minCompetitiveUTR: 12.3, avgRosterUTR: 13.6 });
const MID = school({ slug: "mid", minCompetitiveUTR: 5.5, avgRosterUTR: 6.4 });
const BELOW = school({ slug: "below", minCompetitiveUTR: 4.0, avgRosterUTR: 5.0 });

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

/** The rule, written out independently of classifySchoolFit. */
function expectedBand(rating: number, t: { minCompetitiveUTR: number; avgRosterUTR: number }) {
  if (rating >= t.avgRosterUTR) return "likely";
  if (rating >= t.minCompetitiveUTR) return "target";
  return t.minCompetitiveUTR - rating <= 1.0 + 1e-9 ? "reach" : "out-of-range";
}

describe("one player + one school = one band, on every screen", () => {
  // Each entry is "how a screen asks the question". Every screen that shows a
  // band ultimately calls one of these three with the same inputs.
  const askers = {
    // Schools browser rows, Outreach cards, Today, Family
    classify: (p: number, s: SchoolLite) => classifySchoolFit(fitBasis(p), s),
    // School detail "Why this band", Plan target list, expanded Schools row
    explain: (p: number, s: SchoolLite) =>
      explainSchoolFit(p, s, { graduationYear: PLAYER.graduationYear, now: NOW, catalog: [ELITE, MID, BELOW] }).band,
    // The Schools browser's filter-chip counters
    count: (p: number, s: SchoolLite) => {
      const c = countSchoolFits(fitBasis(p), [s]);
      if (c.outOfRange) return "out-of-range";
      if (c.reach) return "reach";
      if (c.target) return "target";
      return "likely";
    },
  };

  for (const s of [ELITE, MID, BELOW]) {
    it(`agrees across classify / explain / count for "${s.slug}"`, () => {
      const bands = Object.values(askers).map((ask) => ask(PLAYER.currentUTR, s));
      expect(new Set(bands).size).toBe(1);
    });
  }

  it("calls a program far above the player a Long shot, not a Stretch", () => {
    // 5.81 against a 12.3 floor: 6.5 below, far more than 1.0.
    expect(classifySchoolFit(fitBasis(PLAYER.currentUTR), ELITE)).toBe("out-of-range");
  });
});

describe("the label depends only on the basis rating and the team's floor and middle (D2)", () => {
  it("the gap is 1.0", () => {
    expect(STRETCH_GAP_UTR).toBe(1.0);
  });

  it("classifySchoolFit is the rule written out, over a grid of ratings and teams", () => {
    for (let floor = 6; floor <= 13; floor += 0.25) {
      for (const spread of [0, 0.4, 1.3]) {
        const t = { minCompetitiveUTR: floor, avgRosterUTR: floor + spread };
        for (let r = 3; r <= 15; r += 0.05) {
          const rating = Math.round(r * 100) / 100;
          expect(classifySchoolFit(fitBasis(rating), t), `${rating} vs ${floor}/${floor + spread}`).toBe(expectedBand(rating, t));
        }
      }
    }
  });

  it("a basis is the rating and nothing else: fitBasis takes one argument", () => {
    // It used to take the logged history (and a plan flag) that split Stretch
    // from Long shot. A second argument coming back is that split coming back.
    expect(fitBasis.length).toBe(1);
    expect(Object.keys(fitBasis(9))).toEqual(["utr"]);
  });

  it("classifySchoolFit reads no history, projection or pace", () => {
    const src = readFileSync("lib/school-fit.ts", "utf8");
    const start = src.indexOf("export function classifySchoolFit(");
    const body = src.slice(start, src.indexOf("\n}\n", start));
    expect(body.length).toBeGreaterThan(0);
    expect(body).not.toMatch(/history|projection|predict|pace|Date|now\b/i);
  });

  it("the report's labels are that rule on the rating each view carries, whatever the history", () => {
    const catalog = [ELITE, MID, BELOW, school({ slug: "near", minCompetitiveUTR: 6.5, avgRosterUTR: 7.4 })];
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
    }
  });
});

describe("a higher rating never gets a worse label; a higher floor never a better one", () => {
  const catalog = [ELITE, MID, BELOW];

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
// 0", and a 3.0 visitor told Stanford was a Reach. Since D2 the gap rule
// answers them with no projection at all.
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

  it("marks a gap far more than 1.0 as a Long shot, in both views", () => {
    const r = report(3.0, [elite]);
    expect(r.rows[0].todayBand).toBe("out-of-range");
    expect(r.rows[0].recruitingBand).toBe("out-of-range");
  });

  it("a Stretch where the summer estimate lands within 1.0 of the floor", () => {
    // 6.0 today, no logged pace: the typical-growth estimate for June 2027.
    const closeable = school({ slug: "closeable", minCompetitiveUTR: 8.0, avgRosterUTR: 9.0 });
    const r = report(6.0, [closeable]);
    expect(r.rows[0].todayBand).toBe("out-of-range"); // 2.0 below today
    expect(r.rows[0].recruitingBand).toBe(expectedBand(r.utr.value, closeable));
    expect(r.utr.value).toBeGreaterThanOrEqual(7.0);
    expect(r.rows[0].recruitingBand).toBe("reach");
  });

  it("does not downgrade a school the visitor already qualifies for", () => {
    expect(report(13.9, [elite]).rows[0].todayBand).toBe("likely");
    expect(report(12.5, [elite]).rows[0].todayBand).toBe("target");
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
  // 2.8 above today's rating; the capped estimate for June 2027 lands within
  // 1.0 of it.
  const STRETCH = school({ slug: "stretch", minCompetitiveUTR: 8.6, avgRosterUTR: 9.6 });
  const catalog = [ELITE, MID, BELOW, STRETCH];
  const P = { currentUtr: 5.8, graduationYear: 2028, gender: "male" as const, now: NOW };

  it("today's rating and the capped estimate each get the gap rule", () => {
    const today = buildFitReport({ ...P, schools: catalog, view: "today", projectionInput: HOT })!;
    expect(today.bandBySlug.get("stretch")).toBe("out-of-range");
    const recruiting = buildFitReport({ ...P, schools: catalog, projectionInput: HOT })!;
    expect(recruiting.utr.value).toBeLessThanOrEqual(5.8 + 1.5 * 1.5 + 1e-9); // the cap, not the raw ~2.6 a year
    expect(recruiting.bandBySlug.get("stretch")).toBe(expectedBand(recruiting.utr.value, STRETCH));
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
    const sorted = sortSchoolsForSeeded(catalog, "fit", report.utr.value, (s) => report.bandBySlug.get(s.slug) ?? null);
    const got = sorted.map((s) => ORDER.indexOf(report.bandBySlug.get(s.slug)!));
    expect(got).toEqual([...got].sort((a, b) => a - b));
  });
});
