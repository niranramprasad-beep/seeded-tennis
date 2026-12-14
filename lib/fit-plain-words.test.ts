import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { buildFitReport, goalMoreTeamsInRange, goalMoreTeamsLine } from "./fit";
import { RECRUITING_UTR_LABEL, recruitingUtrLine } from "./fit-copy";
import { FIT_RATING_ONLY_NOTE, SCHOOL_FIT_BAND_LABEL, SCHOOL_FIT_BAND_MEANING, fitBandMeaning } from "./school-fit";
import { parseSchoolsFitQuery } from "./fit-inputs";

// One fit method in plain words (Niran, 2026-12-14):
//   1. "Safe bet" is "Strong fit", everywhere.
//   2. Each label has one meaning, shown beside it or one tap away.
//   3. The player's number is "Recruiting UTR", printed one way.
//   4. The Plan goal changes no label; it adds one line under the chart.
//   5. One small line wherever fit shows: fit is about rating only.

const read = (p: string) => readFileSync(p, "utf8");

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) sourceFiles(p, out);
    else if (/\.(ts|tsx)$/.test(entry)) out.push(p);
  }
  return out;
}

describe("the top label is 'Strong fit'", () => {
  it("is the label", () => {
    expect(SCHOOL_FIT_BAND_LABEL.likely).toBe("Strong fit");
  });

  it("no screen, email or test still says the old words", () => {
    // Built from parts so this file does not match itself.
    const old = new RegExp(["Safe", "bet"].join("[ -]?"), "i");
    const hits = ["app", "components", "lib"]
      .flatMap((d) => sourceFiles(d))
      // The one place the old words live on: the link slug old bookmarks
      // and shared links still carry (lib/fit-inputs.ts and its test).
      .filter((f) => !/lib\/(fit-inputs(\.test)?|fit-plain-words\.test)\.ts$/.test(f))
      .filter((f) => old.test(read(f)));
    expect(hits).toEqual([]);
    // The live docs too. CLAUDE.md and the roadmap each say once that the
    // label was renamed and that the old link still opens (two mentions);
    // dated history (DECISIONS, ROADMAP_HISTORY) keeps what it recorded.
    const allowed: Record<string, number> = {
      "CLAUDE.md": 2,
      "docs/MASTER_ROADMAP.md": 2,
      "README.md": 0,
      "docs/LAYOUT_RULES.md": 0,
      "docs/PRODUCT_SPEC.md": 0,
      "docs/REVIEWER_GUIDE.md": 0,
    };
    for (const [doc, max] of Object.entries(allowed)) {
      const mentions = read(doc).match(new RegExp(old.source, "gi"))?.length ?? 0;
      expect(mentions, doc).toBeLessThanOrEqual(max);
    }
  });

  it("an old link to the filter still opens it", () => {
    expect(parseSchoolsFitQuery("?fit=strong-fit", [])?.band).toBe("likely");
    expect(parseSchoolsFitQuery("?fit=safe-bet", [])).toEqual(parseSchoolsFitQuery("?fit=strong-fit", []));
  });
});

describe("copy written for a site with almost no Division 2 or 3 teams is gone", () => {
  it("no screen says those teams are still to come", () => {
    const promise = /Division 2 and 3 teams[^.]*(are being added|are coming)|where most juniors play/i;
    const hits = ["app", "components", "lib"]
      .flatMap((d) => sourceFiles(d))
      .filter((f) => !/\.test\.tsx?$/.test(f) && promise.test(read(f).replace(/\/\/.*$/gm, "")));
    expect(hits).toEqual([]);
  });

  it("the Schools list opens on the teams nearest the player, not the weakest team in the country", () => {
    const schools = read("components/seeded/schools/seeded-schools-browser.tsx");
    expect(schools).toMatch(/useState<SeededSchoolSort>\("gap"\)/);
    expect(schools).not.toMatch(/setSort\(linked\.band \? "fit" : "gap"\)/);
  });
});

describe("each label says what it means", () => {
  it("the four meanings, word for word", () => {
    expect(SCHOOL_FIT_BAND_MEANING).toEqual({
      likely: "You'd likely play in the starting six.",
      target: "You'd compete for the last lineup spots.",
      reach: "You'd need a jump in level, or a team with roster room.",
      "out-of-range": "Not realistic on your current path.",
    });
  });

  it("a parent's screen says them about the player", () => {
    expect(fitBandMeaning("likely", "Avery")).toBe("Avery would likely play in the starting six.");
    expect(fitBandMeaning("target", "your player")).toBe("Your player would compete for the last lineup spots.");
    expect(fitBandMeaning("reach", "Avery")).toBe("Avery would need a jump in level, or a team with roster room.");
    expect(fitBandMeaning("out-of-range", "your player")).toBe("Not realistic on your player's current path.");
    expect(fitBandMeaning("likely")).toBe(SCHOOL_FIT_BAND_MEANING.likely);
  });

  it("the rating-only line, word for word, from one constant", () => {
    expect(FIT_RATING_ONLY_NOTE).toBe("Fit is about rating only. Coaches also weigh grades, results and character.");
    const literal = /Fit is about rating only/;
    const copies = ["app", "components", "lib"]
      .flatMap((d) => sourceFiles(d))
      .filter((f) => !/\.test\.tsx?$/.test(f) && literal.test(read(f)));
    expect(copies).toEqual(["lib/school-fit.ts"]);
  });

  it("every screen that shows labels shows the meanings and the rating-only line", () => {
    // The shared note carries the Recruiting UTR line, the rating-only line
    // and "What the labels mean" (FitKey).
    const note = read("components/seeded/ui/projection-note.tsx");
    expect(note).toMatch(/recruitingUtrLine\(utr, today\)/);
    expect(note).toMatch(/<FitKey /);
    const key = read("components/seeded/ui/fit-key.tsx");
    expect(key).toMatch(/FIT_RATING_ONLY_NOTE/);
    expect(key).toMatch(/What the labels mean/);
    expect(key).toMatch(/FIT_BAND_ORDER\.map/);
    for (const screen of [
      "components/seeded/schools/seeded-schools-browser.tsx",
      "components/seeded/schools/seeded-school-detail.tsx",
      "components/seeded/dashboard/seeded-dashboard-layout.tsx",
      "components/seeded/roadmap/seeded-roadmap-layout.tsx",
      "components/seeded/family/dashboard/dashboard-body.tsx",
    ]) {
      expect(read(screen), screen).toMatch(/<ProjectionNote[\s\S]{0,200}today=\{/);
    }
    // The three public surfaces draw them themselves.
    expect(read("components/seeded/home/fit-hero.tsx")).toMatch(/<FitMeaning band=\{b\.band\}/);
    expect(read("components/seeded/home/fit-hero.tsx")).toMatch(/\{FIT_RATING_ONLY_NOTE\}/);
    expect(read("components/seeded/onboarding/seeded-pre-auth-onboarding.tsx")).toMatch(/<FitMeaning band=\{tab\}/);
    expect(read("components/seeded/onboarding/seeded-pre-auth-onboarding.tsx")).toMatch(/<FitKey /);
    expect(read("components/seeded/methodology/seeded-methodology-view.tsx")).toMatch(/SCHOOL_FIT_BAND_MEANING\[band\]/);
    expect(read("components/seeded/methodology/seeded-methodology-view.tsx")).toMatch(/\{FIT_RATING_ONLY_NOTE\}/);
  });
});

describe("the player's number is 'Recruiting UTR', printed one way", () => {
  it("the line: the recruiting number, then today's in brackets", () => {
    expect(RECRUITING_UTR_LABEL).toBe("Recruiting UTR");
    expect(recruitingUtrLine({ value: 10.9, isProjected: true }, 10)).toBe("Recruiting UTR 10.9 (10.00 today)");
    // The player's own rating stays exact (lib/player-utr-format.test.ts).
    expect(recruitingUtrLine({ value: 9.7, isProjected: true }, 9.37)).toBe("Recruiting UTR 9.7 (9.37 today)");
    // Nothing projected: the number is today's, and the line keeps its shape.
    expect(recruitingUtrLine({ value: 10.04, isProjected: false }, 10.04)).toBe("Recruiting UTR 10.04 (10.04 today)");
    // No real rating for today (the 0 sentinel): no brackets, never "0.00".
    expect(recruitingUtrLine({ value: 8.4, isProjected: true }, 0)).toBe("Recruiting UTR 8.4");
    expect(recruitingUtrLine({ value: 8.4, isProjected: true }, null)).toBe("Recruiting UTR 8.4");
  });

  it("no screen calls it the 'expected UTR' any more", () => {
    const hits = ["app", "components"]
      .flatMap((d) => sourceFiles(d))
      .filter((f) => /expected UTR/i.test(read(f).replace(/\/\/.*$|\{\/\*[\s\S]*?\*\/\}|\/\*[\s\S]*?\*\//gm, "")));
    expect(hits).toEqual([]);
  });
});

describe("the Plan goal changes no label; it adds one line", () => {
  const team = (slug: string, avg: number) => ({ slug, avgRosterUTR: avg, utrRange: { low: avg - 1, middle: avg, high: avg + 1, mean: avg } });
  const schools = [team("a", 7.0), team("b", 8.0), team("c", 8.4), team("d", 9.0), team("e", 11.0)];
  const input = { currentUtr: 7.0, graduationYear: 2030, gender: "male" as const, schools, cap: null, today: new Date("2026-12-14T12:00:00") };

  it("the labels are the same with and without a goal", () => {
    const without = buildFitReport(input)!;
    const withGoal = buildFitReport({ ...input, goalUtr: 11 })!;
    expect(withGoal.rows.map((r) => r.band)).toEqual(without.rows.map((r) => r.band));
    expect(withGoal.counts).toEqual(without.counts);
  });

  it("counts the teams the goal would bring into range, and says so in one line", () => {
    // 7.0 today projects to 9.5; a goal of 11.0 would reach the 11.0 team.
    const report = buildFitReport({ ...input, goalUtr: 11 })!;
    expect(report.utr.value).toBe(9.5);
    const inRange = (b: string | null) => b === "likely" || b === "target";
    const expected = report.rows.filter((r) => inRange(r.goalBand) && !inRange(r.recruitingBand)).length;
    expect(expected).toBeGreaterThan(0);
    expect(goalMoreTeamsInRange(report)).toBe(expected);
    expect(goalMoreTeamsLine(report)).toBe(`If you reach 11.0: ${expected} more ${expected === 1 ? "team" : "teams"} in range.`);
    // Limited to the player's own team type when the screen passes one.
    expect(goalMoreTeamsInRange(report, new Set(["zzz"]))).toBe(0);
    expect(goalMoreTeamsLine(report, new Set(["zzz"]))).toBe("If you reach 11.0: no more teams in range.");
  });

  it("no line without a goal, or with a goal at or below the Recruiting UTR", () => {
    expect(goalMoreTeamsLine(buildFitReport(input))).toBeNull();
    expect(goalMoreTeamsLine(null)).toBeNull();
    const low = buildFitReport({ ...input, goalUtr: 7.2 })!;
    expect(low.utr.value).toBeGreaterThan(7.2);
    expect(goalMoreTeamsLine(low)).toBeNull();
  });

  it("the roadmap prints it in the goal card, for the saved goal only", () => {
    // Niran, 2026-12-14 (Plan momentum, Part 5): the line is the fit
    // report's, worked out for the SAVED goal. While another goal is being
    // tried the card says the count waits for the save.
    const plan = read("components/seeded/roadmap/seeded-roadmap-layout.tsx");
    const chart = plan.indexOf("<PlanPath");
    const card = plan.indexOf("<GoalCard");
    expect(chart).toBeGreaterThan(0);
    expect(card).toBeGreaterThan(chart);
    expect(plan).toMatch(/teamsLine=\{previewing \? GOAL_PREVIEW_TEAMS_NOTE : moreTeamsLine\}/);
    // The report is never handed the previewed goal.
    expect(plan).toMatch(/const fitReport = useFitReport\(\{ player, schools: reportSchools \}\);/);
    expect(plan).toMatch(/recruitingUtrLine\(fitReport\.utr, realUtr\)/);
  });
});
