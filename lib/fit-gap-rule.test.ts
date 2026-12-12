import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { buildFitReport } from "./fit";
import { buildUtrChart, utrChartCaption, type ChartInput } from "./parent-dashboard";
import { fitComparisonSentence, schoolsListTeamLine, type JudgingRating } from "./fit-copy";
import {
  classifySchoolFit,
  fitBasis,
  fitGap,
  GOOD_MATCH_GAP_UTR,
  SCHOOL_FIT_BAND_LABEL,
  STRETCH_GAP_UTR,
  teamFitNumber,
  type SchoolFitBand,
} from "./school-fit";
import { sortSchoolsForSeeded } from "./school-sort";
import { mensD1Schools } from "./db/schools-data-mens";
import { womensD1Schools } from "./db/schools-data-womens";
import { extraSchools } from "./db/schools-data-extra";
import type { School } from "./types";

// THE FIT RULE'S TWO PROMISES (Niran, 2026-11-30).
//
// The label is the gap between the player's number and the team number
// SHOWN ON THE SCHOOL'S ROW — a checked roster's exact average, an unchecked
// team's estimate. So:
//
//   1. two teams whose rows show the same number always get the same label;
//   2. a team showing a higher number never gets a better label.
//
// Until 2026-11-30 neither held. The label was decided by a team's floor and
// middle while the row showed its average, and an estimated team's guessed
// floor sat far below its shown estimate: "Team est. 10.5" and "Team avg
// 10.50" gave the same player different labels. These tests run both
// promises over generated teams whose floors, medians and tops vary freely
// (they must not matter), over the real legacy catalog, and through
// buildFitReport on a plan, an estimate and today's rating.

const RANK: Record<SchoolFitBand, number> = { likely: 3, target: 2, reach: 1, "out-of-range": 0 };

/** Deterministic pseudo-random numbers, so a failure reproduces. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

const round = (v: number, d: number) => Number(v.toFixed(d));

function school(slug: string, fields: Partial<School>): School {
  return {
    id: slug,
    slug,
    name: slug,
    shortName: slug,
    city: null,
    state: null,
    conference: "Test",
    division: "D1",
    gender: "women",
    primaryColor: "#000",
    secondaryColor: "#000",
    textColor: "#fff",
    avgRosterUTR: 10,
    minCompetitiveUTR: 9,
    usNewsRanking: null,
    ...fields,
  };
}

/** A checked roster: the row shows its mean. Floor, median and top are
 *  drawn independently of the mean, the way one low or high outlier moves a
 *  real roster (four production teams have a mean below their floor). */
function checkedTeam(slug: string, mean: number, r: () => number): School {
  const low = round(mean - 1.2 + r() * 1.6, 2);
  const middle = round(Math.max(low, mean - 0.6 + r() * 1.2), 2);
  const high = round(Math.max(middle, mean + r() * 2), 2);
  return school(slug, {
    minCompetitiveUTR: low,
    avgRosterUTR: middle,
    utrRange: { low, middle, high, mean, source: "test", sourceUrl: null, sourceDate: "2026-11-29" },
  });
}

/** An unchecked team: the row shows Seeded's estimate; its guessed floor
 *  sits anywhere from 0.3 to 2.5 below it. */
function estimatedTeam(slug: string, estimate: number, r: () => number): School {
  return school(slug, { avgRosterUTR: estimate, minCompetitiveUTR: round(estimate - 0.3 - r() * 2.2, 1) });
}

/** The number on the row, read back off the row's own text. */
function shownNumber(s: School): number {
  const line = schoolsListTeamLine(s);
  const m = /^Team (?:avg|est\.) (\d+\.\d+)$/.exec(line);
  if (!m) throw new Error(`unexpected team line: ${line}`);
  return Number(m[1]);
}

function generatedTeams(seed: number, n: number): School[] {
  const r = rng(seed);
  const teams: School[] = [];
  for (let i = 0; i < n; i++) {
    // Shown numbers on a 0.1 grid so checked and estimated teams collide
    // often ("avg 10.50" and "est. 10.5"), plus off-grid checked means.
    const onGrid = round(7 + Math.floor(r() * 60) / 10, 1);
    teams.push(estimatedTeam(`e${i}`, onGrid, r));
    teams.push(checkedTeam(`c${i}`, onGrid, r));
    teams.push(checkedTeam(`m${i}`, round(7 + r() * 6, 2), r));
  }
  return teams;
}

const LEGACY: School[] = [...mensD1Schools, ...womensD1Schools, ...extraSchools];

/** Promise 1 and 2 over one labelled list. */
function expectConsistent(teams: School[], labelOf: (s: School) => SchoolFitBand, context: string) {
  const byShown = new Map<number, { label: SchoolFitBand; slug: string }>();
  for (const t of teams) {
    const shown = shownNumber(t);
    const label = labelOf(t);
    const seen = byShown.get(shown);
    if (seen) {
      expect(label, `${context}: ${t.slug} and ${seen.slug} both show ${shown}`).toBe(seen.label);
    } else {
      byShown.set(shown, { label, slug: t.slug });
    }
  }
  const ordered = [...byShown.entries()].sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < ordered.length; i++) {
    const [lowerShown, lower] = ordered[i - 1];
    const [higherShown, higher] = ordered[i];
    expect(
      RANK[higher.label],
      `${context}: ${higher.slug} shows ${higherShown} (${higher.label}), above ${lower.slug} at ${lowerShown} (${lower.label})`
    ).toBeLessThanOrEqual(RANK[lower.label]);
  }
}

const RATINGS = [5, 6.5, 7, 7.95, 8.5, 9, 9.47, 9.5, 9.51, 10, 10.49, 10.5, 10.51, 11, 12, 13.2];

describe("the rule, written out", () => {
  const team = (mean: number) => checkedTeam("t", mean, rng(1));
  it("the four labels turn on the gap to the team number: 0, 0.5 and 1.5", () => {
    expect(GOOD_MATCH_GAP_UTR).toBe(0.5);
    expect(STRETCH_GAP_UTR).toBe(1.5);
    const t = team(9.97);
    const cases: [number, SchoolFitBand][] = [
      [11, "likely"],
      [9.97, "likely"], // at the team number
      [9.96, "target"],
      [9.5, "target"], // Niran's example: 0.47 below 9.97
      [9.47, "target"], // exactly 0.5 below
      [9.46, "reach"],
      [8.47, "reach"], // exactly 1.5 below
      [8.46, "out-of-range"],
      [5, "out-of-range"],
    ];
    for (const [utr, label] of cases) {
      expect(classifySchoolFit(fitBasis(utr), t), `${utr} vs 9.97`).toBe(label);
    }
  });

  it("the boundaries are exact in floating point", () => {
    // 10.6 − 9.1 is 1.4999999999999996 and 10.3 − 9.8 is 0.5000000000000004.
    expect(classifySchoolFit(fitBasis(9.1), team(10.6))).toBe("reach");
    expect(classifySchoolFit(fitBasis(9.8), team(10.3))).toBe("target");
    expect(fitGap(9.1, team(10.6))).toBe(1.5);
    expect(fitGap(9.8, team(10.3))).toBe(0.5);
  });

  it("a checked team is judged on its average, an unchecked team on its estimate — the number on the row", () => {
    const r = rng(7);
    const checked = checkedTeam("c", 10.5, r);
    const estimated = estimatedTeam("e", 10.5, r);
    expect(teamFitNumber(checked)).toMatchObject({ value: 10.5, kind: "average", text: "10.50" });
    expect(teamFitNumber(estimated)).toMatchObject({ value: 10.5, kind: "estimate", text: "10.5" });
    expect(schoolsListTeamLine(checked)).toBe("Team avg 10.50");
    expect(schoolsListTeamLine(estimated)).toBe("Team est. 10.5");
  });

  it("Niran's case: 'est. 10.5' and 'avg 10.5' get the same label for the same player, at every rating", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const r = rng(seed);
      const checked = checkedTeam("c", 10.5, r);
      const estimated = estimatedTeam("e", 10.5, r);
      for (let utr = 7; utr <= 12; utr = round(utr + 0.01, 2)) {
        expect(classifySchoolFit(fitBasis(utr), estimated), `seed ${seed}, rating ${utr}`).toBe(
          classifySchoolFit(fitBasis(utr), checked)
        );
      }
    }
  });

  it("a team's floor, median and top never move its label", () => {
    const r = rng(11);
    for (let i = 0; i < 200; i++) {
      const mean = round(8 + r() * 5, 2);
      const a = checkedTeam("a", mean, r);
      const b = checkedTeam("b", mean, r); // same mean, different floor / median / top
      const est = round(8 + Math.floor(r() * 50) / 10, 1);
      const c = estimatedTeam("c", est, r);
      const d = estimatedTeam("d", est, r); // same estimate, different guessed floor
      for (const utr of RATINGS) {
        expect(classifySchoolFit(fitBasis(utr), a)).toBe(classifySchoolFit(fitBasis(utr), b));
        expect(classifySchoolFit(fitBasis(utr), c)).toBe(classifySchoolFit(fitBasis(utr), d));
      }
    }
  });

  it("the classifier reads no floor: lib/school-fit.ts's rule never names minCompetitiveUTR", () => {
    const src = readFileSync("lib/school-fit.ts", "utf8");
    const from = src.indexOf("export function teamFitNumber");
    const to = src.indexOf("export interface FitCounts");
    expect(from).toBeGreaterThan(0);
    expect(to).toBeGreaterThan(from);
    const rule = src.slice(from, to);
    expect(rule).toContain("export function classifySchoolFit");
    expect(rule).not.toMatch(/minCompetitiveUTR|\.low\b|\.middle\b|\.high\b/);
  });
});

describe("same shown number, same label; a higher number, never a better label", () => {
  for (const seed of [3, 17, 42, 2026]) {
    it(`generated checked and estimated teams (seed ${seed}), every rating`, () => {
      const teams = generatedTeams(seed, 120);
      for (const utr of RATINGS) {
        expectConsistent(teams, (s) => classifySchoolFit(fitBasis(utr), s), `rating ${utr}`);
      }
    });
  }

  it("the real legacy catalog (every estimate), every rating", () => {
    expect(LEGACY.length).toBeGreaterThan(50);
    for (const utr of RATINGS) {
      expectConsistent(LEGACY, (s) => classifySchoolFit(fitBasis(utr), s), `rating ${utr}`);
    }
  });

  it("the real catalog mixed with checked teams showing the same numbers", () => {
    const r = rng(99);
    const twins = LEGACY.map((s, i) => checkedTeam(`twin-${i}`, round(s.avgRosterUTR, 1), r));
    for (const utr of RATINGS) {
      expectConsistent([...LEGACY, ...twins], (s) => classifySchoolFit(fitBasis(utr), s), `rating ${utr}`);
    }
  });

  // Through the report every screen reads, on each rating it can judge on.
  const NOW = new Date(2026, 10, 30);
  const teams = generatedTeams(8, 80);
  const bases: { name: string; input: Partial<Parameters<typeof buildFitReport>[0]>; source: string }[] = [
    // A saved goal no longer decides the main label (2026-12-12): it judges
    // only the second, smaller line (goalBand), by the same rule.
    { name: "a saved goal (main label on the expected UTR)", input: { currentUtr: 7.4, goalUtr: 9.5 }, source: "goal" },
    { name: "the summer estimate (no plan)", input: { currentUtr: 8.2 }, source: "estimate" },
    { name: "today's rating (today view)", input: { currentUtr: 9.47, view: "today" }, source: "today" },
  ];
  for (const basis of bases) {
    it(`buildFitReport on ${basis.name}`, () => {
      const report = buildFitReport({ graduationYear: 2029, gender: "female", schools: teams, now: NOW, currentUtr: null, ...basis.input });
      expect(report).not.toBeNull();
      if (basis.source === "goal") {
        expect(report!.utr.source).toBe("expected");
        expect(report!.goal).toBe(9.5);
        expectConsistent(teams, (s) => report!.rows.find((r) => r.slug === s.slug)!.goalBand!, `${basis.name}, goal line`);
        for (const t of teams) {
          expect(report!.rows.find((r) => r.slug === t.slug)!.goalBand, t.slug).toBe(classifySchoolFit(fitBasis(9.5), t));
        }
      }
      const judged = basis.input.view === "today" ? (basis.input.currentUtr as number) : report!.utr.value;
      expectConsistent(teams, (s) => report!.bandBySlug.get(s.slug)!, basis.name);
      // And the report's label IS the rule on the rating it judged.
      for (const t of teams) {
        expect(report!.bandBySlug.get(t.slug), t.slug).toBe(classifySchoolFit(fitBasis(judged), t));
      }
    });
  }
});

describe("'Fit (best first)' sorts by the gap, smallest first", () => {
  const teams = generatedTeams(5, 60);
  for (const utr of [8.2, 9.5, 10.75]) {
    it(`at ${utr}: gaps never decrease down the list, so labels run Safe bet → Long shot`, () => {
      const sorted = sortSchoolsForSeeded(teams, "fit", utr);
      expect(sorted).toHaveLength(teams.length);
      for (let i = 1; i < sorted.length; i++) {
        expect(fitGap(utr, sorted[i]), sorted[i].slug).toBeGreaterThanOrEqual(fitGap(utr, sorted[i - 1]));
        expect(RANK[classifySchoolFit(fitBasis(utr), sorted[i])]).toBeLessThanOrEqual(
          RANK[classifySchoolFit(fitBasis(utr), sorted[i - 1])]
        );
      }
    });
  }
  it("'Gap (closest first)' sorts by the size of the gap", () => {
    const sorted = sortSchoolsForSeeded(teams, "gap", 9.5);
    for (let i = 1; i < sorted.length; i++) {
      expect(Math.abs(fitGap(9.5, sorted[i]))).toBeGreaterThanOrEqual(Math.abs(fitGap(9.5, sorted[i - 1])));
    }
  });
});

describe("every explanation states the gap to the team average, then the label", () => {
  const plan: JudgingRating = { utr: 9.5, basis: { kind: "estimate", year: 2027 } };
  it("Niran's example", () => {
    const t = checkedTeam("t", 9.97, rng(2));
    expect(fitComparisonSentence(plan, t, classifySchoolFit(fitBasis(9.5), t))).toBe(
      "Your expected UTR (9.5 by summer 2027) is 0.47 below the team average of 9.97. Good match."
    );
  });
  it("an estimated team keeps the est. mark on the label", () => {
    const t = estimatedTeam("t", 10.5, rng(2));
    const sentence = fitComparisonSentence(plan, t, classifySchoolFit(fitBasis(9.5), t))!;
    expect(sentence).toContain("is 1.00 below the estimated team average of 10.5. Stretch (est.).");
  });
  it("over generated teams: the gap printed is team number − rating, and the label is the rule's", () => {
    for (const t of generatedTeams(13, 40)) {
      for (const utr of RATINGS) {
        const band = classifySchoolFit(fitBasis(utr), t);
        const judging: JudgingRating = { utr, basis: { kind: "today" } };
        const sentence = fitComparisonSentence(judging, t, band)!;
        const gap = fitGap(utr, t);
        const number = teamFitNumber(t).text;
        const side = gap === 0 ? `at ` : `${Math.abs(gap).toFixed(2)} ${gap > 0 ? "below" : "above"} `;
        expect(sentence, `${t.slug} at ${utr}`).toContain(`is ${side}the ${t.utrRange ? "" : "estimated "}team average of ${number}. `);
        expect(sentence).toContain(`${SCHOOL_FIT_BAND_LABEL[band]}${t.utrRange ? "" : " (est.)"}.`);
        expect(sentence).not.toMatch(/floor|middle|median|quartile/i);
        // The subtraction a reader can do from the two printed numbers.
        expect(Math.round((Number(number) - Number(utr.toFixed(2))) * 100) / 100).toBe(gap);
      }
    }
  });
});

// ---------------------------------------------------------------------
// THE SCREENS' WIRING (independent verifier, 2026-11-30). The rule can be
// right and a screen still show it wrong: every mutation below passed the
// whole suite before these checks existed — a pill without its "est." mark,
// a player screen judging on the estimate while a Plan UTR is saved, a
// sentence built from a different rating than the pill beside it.
// ---------------------------------------------------------------------

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sourceFiles(path, out);
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(path);
  }
  return out;
}

describe("the screens' wiring", () => {
  const files = [...sourceFiles("components"), ...sourceFiles("app")].map((path) => ({ path, src: readFileSync(path, "utf8") }));

  it("every fit pill on a real screen says whether its team is estimated", () => {
    // The methodology legend and the design-system preview draw the four
    // labels with no team behind them.
    const exempt = /components\/seeded\/methodology\/|components\/dev\/|components\/seeded\/ui\/fit-badge\.tsx$/;
    let pills = 0;
    for (const { path, src } of files) {
      if (exempt.test(path)) continue;
      for (const m of src.matchAll(/<FitBadge\b[^>]*>/g)) {
        pills++;
        expect(m[0], `${path}: ${m[0]}`).toMatch(/\bestimated=\{/);
      }
    }
    // Today, the school page, the Schools list, compare, Plan's targets,
    // Plan's closest schools and the parent dashboard.
    expect(pills).toBeGreaterThanOrEqual(7);
  });

  it("no screen picks its own rating: useFitReport gets no view, and judgeOn only where no school is judged", () => {
    let calls = 0;
    for (const { path, src } of [...files, ...sourceFiles("lib").map((p) => ({ path: p, src: readFileSync(p, "utf8") }))]) {
      for (const m of src.matchAll(/useFitReport\(\{[\s\S]*?\}\);/g)) {
        if (path.endsWith("lib/hooks/use-fit-report.ts")) continue;
        calls++;
        // As a property (`view: …` or shorthand `view,`), not the word in a comment.
        expect(m[0], `${path}: a screen must not choose the view`).not.toMatch(/^\s*view\s*[:,]|[{,]\s*view\s*[:,}]/m);
        // "estimate" is for the one reader that needs the estimate itself
        // (it offers it as a plan) and judges no school with it.
        if (/judgeOn/.test(m[0])) expect(m[0], path).toMatch(/schools: NO_SCHOOLS, judgeOn: "estimate"/);
      }
    }
    expect(calls).toBeGreaterThanOrEqual(6);
  });

  it("Schools: the row sentence and the compare sentence are built from the rating the pills were judged on", () => {
    const src = readFileSync("components/seeded/schools/seeded-schools-browser.tsx", "utf8");
    const calls = [...src.matchAll(/fitComparisonSentence\(([^)]*)\)/g)].map((m) => m[1]);
    expect(calls).toEqual(["judging, s, fit, judgingWho", "judging, s, fit, judgingWho"]);
    expect(src).toMatch(/const judging = judgingRatingFor\(\{ report \}\);/);
    expect(src).toMatch(/sortSchoolsForSeeded\(filtered, safeSort, judgingUtr \?\? effectiveUtr\)/);
    expect(src).toMatch(/const judgingUtr: number \| null = report\?\.utr\.value \?\? null;/);
  });

  it("Plan: the report covers every target, and a target row shows the report's label or none", () => {
    const layout = readFileSync("components/seeded/roadmap/seeded-roadmap-layout.tsx", "utf8");
    expect(layout).toMatch(/return \[\.\.\.pickerSchools, \.\.\.targetSchools\.filter\(\(s\) => !seen\.has\(s\.slug\)\)\];/);
    expect(layout).toMatch(/useFitReport\(\{ player, schools: reportSchools \}\)/);
    const list = readFileSync("components/seeded/roadmap/target-schools-list.tsx", "utf8");
    // Never a label classified in the row on today's rating beside a gap
    // measured from the plan ("Long shot" over "0.47 below … 9.97").
    expect(list).toMatch(/const band = reportBand \?\? "unverified";/);
    expect(list).not.toMatch(/\?\? explanation\.band/);
  });

  it("the pre-auth report's label line keeps the est. mark", () => {
    const src = readFileSync("components/seeded/onboarding/seeded-pre-auth-onboarding.tsx", "utf8");
    expect(src).toContain("fitLabelText(row.todayBand, !s.utrRange)");
    expect(src).toContain("fitLabelText(row.recruitingBand, !s.utrRange)");
  });
});

describe("the parent chart's caption never promises a label the pills don't show", () => {
  // Class of 2028 on 2026-11-30, no cap: today's 9.04 is expected 9.4 by
  // summer 2027 on the shared rule (lib/projection-rule.ts, rounded to 0.1).
  // The caption reads the same rounded number the pills are judged on.
  const NOW = new Date(2026, 10, 30);
  const input = (targetStart: number): ChartInput & { childFirst: string } => ({
    entries: [],
    currentUtr: 9.04,
    graduationYear: 2028,
    gender: "female",
    targetStart,
    targetStartText: targetStart.toFixed(2),
    now: NOW,
    childFirst: "Avery",
  });
  it("a line the rounded expected number stops short of is 'still short', matching the Stretch pill", () => {
    const team = checkedTeam("t", 9.92, rng(4)); // a Good match starts at 9.42
    const model = buildUtrChart(input(9.42))!;
    expect(model.projection!.value).toBe(9.4);
    expect(classifySchoolFit(fitBasis(model.projection!.value), team)).toBe("reach");
    expect(utrChartCaption(model, input(9.42))).toBe(
      "On Avery's expected path, Avery is still short of 9.42, where a Good match starts on the target list, by summer 2027."
    );
  });
  it("a line the expected number reaches says by when", () => {
    const team = checkedTeam("t", 9.9, rng(4)); // a Good match starts at 9.40
    const model = buildUtrChart(input(9.4))!;
    expect(classifySchoolFit(fitBasis(model.projection!.value), team)).toBe("target");
    expect(utrChartCaption(model, input(9.4))).toBe(
      "On Avery's expected path, Avery could be a Good match for a first target school by summer 2027."
    );
  });
});
