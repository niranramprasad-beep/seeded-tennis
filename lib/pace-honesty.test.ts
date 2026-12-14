import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { FIT_ENGINE_FILES } from "./fit/engine-files";

// PR D, D1 decision 3: ONE pace number, said one way. The owner's audit found
// the same player's pace as "+1.45 last 6 months" (/plan), "My pace … +1.5/yr"
// (the what-if panel) and "needs 2.25 a year" (the goal warning). Now every
// pace goes through formatPacePerYear ("+1.45 a year", lib/utils.ts,
// re-exported by lib/fit.ts) and the number comes from lib/fit.ts.
//
// This is a lint over the screens that show a pace, not a proof: it strips
// comments and looks for the phrasings that were removed.

function code(path: string): string {
  return readFileSync(path, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, "")
    .split("\n")
    .filter((l) => !l.trim().startsWith("//"))
    .join("\n");
}

function walk(dir: string, acc: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    const full = join(dir, e);
    if (statSync(full).isDirectory()) walk(full, acc);
    else if (/\.tsx?$/.test(e) && !e.includes(".test.")) acc.push(full);
  }
  return acc;
}

// /plan, /schools, /today, the school page, onboarding, the plan UTR
// control, and the two lib modules that build pace sentences.
const PACE_SCREENS = [
  ...walk("components/seeded/roadmap"),
  ...walk("components/seeded/schools"),
  ...walk("components/seeded/dashboard"),
  ...walk("components/seeded/onboarding"),
  "components/seeded/ui/plan-utr-control.tsx",
  "components/seeded/ui/projection-note.tsx",
  // lib/fit.ts — since the 2026-11-21 split, the barrel and lib/fit/*.ts.
  ...FIT_ENGINE_FILES,
  "lib/school-fit.ts",
];

describe("one pace phrasing", () => {
  it.each([
    ["last 6 months", /last 6 months/],
    ["a pace per month", /a month\b/],
    ["/yr", /\/yr\b/],
    ["/year", /\d\}?\/year\b/],
    ["a one-decimal pace", /(requiredPaceUtrPerYear|perYear|pacePerYear)\??\.toFixed\(/],
    ["a hand-rolled 'a year' pace", /\.toFixed\(2\)\}? a year/],
  ])("no '%s' on a pace screen", (_label, pattern) => {
    const hits = PACE_SCREENS.filter((f) => pattern.test(code(f)));
    expect(hits).toEqual([]);
  });

  // The realism note (lib/fit/goal.ts) and the school page's pace sentence
  // were removed on 2026-12-12: the roadmap's pace check (lib/pace-check.ts)
  // and the school page's expected UTR replaced them.
  // 2026-12-13 (Niran): /plan's "your pace" tile ("+0.38 a year") became a
  // small note of what happened, "Your last 12 months: +0.38"
  // (lib/plan-last-months.ts). It reads the same logged-pace window
  // (loggedPaceFor) and states the real months, so it is not a second pace.
  it("/plan's last-months note reads lib/fit.ts's one pace window", () => {
    const src = code("components/seeded/roadmap/seeded-roadmap-layout.tsx");
    expect(src).toMatch(/lastMonthsNote\(/);
    expect(src).not.toMatch(/utrDeltaOverMonths/);
    expect(code("lib/plan-last-months.ts")).toMatch(/loggedPaceFor\(/);
  });

  it("/plan's closest schools come from the report, never a classification of their own", () => {
    const src = code("components/seeded/roadmap/seeded-roadmap-layout.tsx");
    expect(src).toMatch(/closestSchoolsFromReport\(fitReport/);
    expect(src).not.toMatch(/closestSchoolsByUtrGap/);
  });

  it("/schools sorts by the gap the report's labels were decided by, not a classification of its own (Niran, 2026-11-30)", () => {
    // The sort is handed the rating the report judged on and nothing else:
    // lib/school-sort.ts orders by fitGap (the team number on the row minus
    // that rating), the same gap every label is read from, so the order
    // cannot disagree with the pills. It used to take the report's labels
    // (`bandFor`) and then order by distance to a floor or a middle.
    const browser = code("components/seeded/schools/seeded-schools-browser.tsx");
    expect(browser).toMatch(/sortSchoolsForSeeded\(filtered, safeSort, judgingUtr \?\? effectiveUtr\);/);
    expect(browser).toMatch(/const judgingUtr: number \| null = report\?\.utr\.value \?\? null;/);
    expect(browser.match(/sortSchoolsForSeeded\(/g)).toHaveLength(1);
    const sort = code("lib/school-sort.ts");
    expect(sort).toMatch(/export function sortSchoolsForSeeded<T extends SchoolLite>\(schools: T\[\], sort: SeededSchoolSort, utr: number\): T\[\]/);
    expect(sort).toMatch(/gap: fitGap\(utr, school\)/);
    expect(sort).not.toMatch(/classifySchoolFit|fitBasis|minCompetitiveUTR|avgRosterUTR|bandFor/);
  });

  it("the fit sorts order by that one gap: best first is smallest gap first, and never puts a worse label above a better one", async () => {
    const { sortSchoolsForSeeded } = await import("./school-sort");
    const { classifySchoolFit, fitBasis, fitGap } = await import("./school-fit");
    type S = Parameters<typeof sortSchoolsForSeeded>[0][number];
    // Clearly-fake teams. "low-floor" has the lowest floor but the highest
    // team number; a floor-first sort would have put it near the top.
    const mk = (slug: string, team: number, checked: boolean, floor = team - 1): S =>
      ({
        id: slug, slug, name: slug, shortName: slug, usNewsRanking: null,
        minCompetitiveUTR: floor,
        avgRosterUTR: checked ? team + 0.3 : team,
        ...(checked ? { utrRange: { low: floor, middle: team + 0.3, high: team + 1.5, mean: team, source: "x", sourceUrl: null, sourceDate: "2026-11-25" } } : {}),
      }) as unknown as S;
    const schools = [mk("low-floor", 12.4, false, 7), mk("c-9.97", 9.97, true), mk("e-10.5", 10.5, false), mk("e-9.0", 9, false), mk("c-11.2", 11.2, true), mk("e-9.6", 9.6, false)];
    const utr = 9.5;
    const best = sortSchoolsForSeeded(schools, "fit", utr);
    expect(best.map((s) => s.slug)).toEqual(["e-9.0", "e-9.6", "c-9.97", "e-10.5", "c-11.2", "low-floor"]);
    const gaps = best.map((s) => fitGap(utr, s));
    expect(gaps).toEqual([...gaps].sort((a, b) => a - b));
    // The labels run Strong fit, Good match, Stretch, Long shot down the list.
    const ORDER = ["likely", "target", "reach", "out-of-range"];
    const ranks = best.map((s) => ORDER.indexOf(classifySchoolFit(fitBasis(utr), s)));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    expect(new Set(ranks).size).toBe(4);
    // "Gap (closest first)": the size of the same gap, either side.
    const closest = sortSchoolsForSeeded(schools, "gap", utr);
    expect(closest.map((s) => s.slug)).toEqual(["e-9.6", "c-9.97", "e-9.0", "e-10.5", "c-11.2", "low-floor"]);
    // "default" hands the list back untouched.
    expect(sortSchoolsForSeeded(schools, "default", utr)).toBe(schools);
  });

  it("/plan and /today no longer draw or say the 1.5-a-year upside (2026-11-27)", () => {
    for (const f of [
      "components/seeded/roadmap/seeded-roadmap-layout.tsx",
      "components/seeded/dashboard/seeded-dashboard-layout.tsx",
      "components/seeded/dashboard/utr-vs-plan-chart.tsx",
    ]) {
      const src = code(f);
      expect(src, f).not.toMatch(/<PaceUpsideNote|upsideProjectionPath\(/);
    }
  });

  it("the checklist's hide button says what it does", () => {
    const src = code("components/seeded/roadmap/recruiting-checklist.tsx");
    expect(src).toMatch(/aria-label=\{[^}]*"Hide this step"/);
    expect(src).toMatch(/title=\{[^}]*"Hide this step"/);
  });
});
