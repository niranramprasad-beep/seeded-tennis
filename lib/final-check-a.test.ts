import { describe, expect, it } from "vitest";
import { codeOnly } from "./testing/source-text";
import {
  closestSchoolsMeasuredFrom,
  judgingRatingFor,
  rangeBarYouLine,
  rangeCaption,
  targetRowGapSentence,
  todayRatingFor,
  whyBandGapLines,
  basisOfReportUtr,
  defaultFitTab,
  emptyBandSentence,
  fitComparisonSentence,
  fitReportHeadline,
  fitReportLead,
  nothingInRangeSentence,
  ratingBasisLabel,
  ratingWithBasis,
  teamGapSentence,
  type RatingBasis,
} from "./fit-copy";
import { CHART_LINE_NAMES, chartLegendItems } from "./chart-legend";
import { GOOD_MATCH_GAP_UTR, STRETCH_GAP_UTR, explainSchoolFit, teamGapPhrase } from "./school-fit";
import type { RecruitingTimeUtr } from "./fit";
import type { SchoolLite } from "./types";

// final-check (2026-11-21), PR A: A1 (a what-if printed as "today"), A2 (one
// school, two gaps, neither labelled), A3 (two chart legends, two meanings
// for "dashes") and A4 (the fit report's wall of zeros). Pure functions first;
// the last block pins the screens to them.
//
// Niran, 2026-11-30: the gap every one of these sentences states is the gap
// fit is judged on, the team number on the school's row (a checked roster's
// exact average, or our estimate) minus the rating. Until then they named the
// side of a floor and a middle.

function school(slug: string, floor: number, avg: number): SchoolLite {
  return {
    id: slug,
    slug,
    name: slug,
    shortName: slug,
    city: "",
    state: "CA",
    conference: "",
    division: "D1",
    gender: "men",
    primaryColor: "",
    secondaryColor: "",
    textColor: "",
    avgRosterUTR: avg,
    minCompetitiveUTR: floor,
    usNewsRanking: 1,
  };
}

/** A hand-checked roster with a stored average (the one team number that
 *  prints exactly); its floor, median and top differ from it on purpose. */
function checkedSchool(slug: string, mean: number): SchoolLite {
  return {
    ...school(slug, 9.1, 10.05),
    utrRange: { low: 9.1, middle: 10.05, high: 11.4, mean, source: "x", sourceUrl: null, sourceDate: "2026-11-25" },
  } as SchoolLite;
}

const NOW = new Date(2026, 10, 21, 12);
const today: RatingBasis = { kind: "today" };
const estimate: RatingBasis = { kind: "estimate", year: 2027 };

describe("A2: every rating beside a team line says which rating it is", () => {
  it("labels: today / by summer {year}, estimate / by summer {year}, your plan", () => {
    expect(ratingBasisLabel(today)).toBe("today");
    expect(ratingBasisLabel(estimate)).toBe("by summer 2027, estimate");
    expect(ratingBasisLabel({ kind: "plan", year: 2027 })).toBe("by summer 2027, your plan");
  });

  it("the year is the report's own, never a hardcoded one", () => {
    const utr = { isProjected: true, year: 2029, source: "logged-pace" } as Pick<RecruitingTimeUtr, "isProjected" | "year" | "source">;
    expect(ratingBasisLabel(basisOfReportUtr(utr))).toBe("by summer 2029, estimate");
    expect(basisOfReportUtr({ isProjected: false, year: 2029, source: "current" })).toEqual({ kind: "today" });
    // A report judged on the Plan UTR says so itself (2026-11-27).
    expect(basisOfReportUtr({ isProjected: false, year: 2029, source: "plan" })).toEqual({ kind: "plan", year: 2029 });
  });

  it("the finding's example: Plan and the school page print the gap to the same team average, each labelled with its rating", () => {
    const s = school("x", 9.5, 10.5);
    // Plan used today's 8.20 unlabelled; the school page the 8.7 estimate.
    expect(teamGapSentence(8.2, today, s)).toBe("You 8.20 today: 2.30 below the estimated team average of 10.5");
    expect(teamGapSentence(8.7, estimate, s)).toBe("You 8.70 by summer 2027, estimate: 1.80 below the estimated team average of 10.5");
    expect(teamGapSentence(8.7, estimate, s, { who: "Bailey" })).toBe(
      "Bailey 8.70 by summer 2027, estimate: 1.80 below the estimated team average of 10.5"
    );
    // A checked roster: the exact average and the exact gap to it.
    const c = checkedSchool("c", 9.97);
    expect(teamGapSentence(8.2, today, c)).toBe("You 8.20 today: 1.77 below the team average of 9.97");
    expect(teamGapSentence(9.5, { kind: "plan", year: 2027 }, c)).toBe("You 9.50 by summer 2027, your plan: 0.47 below the team average of 9.97");
    expect(teamGapSentence(10.27, today, c)).toBe("You 10.27 today: 0.30 above the team average of 9.97");
    expect(teamGapSentence(9.97, today, c)).toBe("You 9.97 today: at the team average of 9.97");
    // One line and one gap: no floor, no middle, no second clause.
    for (const text of [teamGapSentence(8.2, today, s)!, teamGapSentence(8.2, today, c)!]) {
      expect(text).not.toMatch(/floor|middle|median| · /);
    }
  });

  it("no rating, no sentence — never a gap from the 0 sentinel", () => {
    expect(teamGapSentence(0, today, school("x", 9, 10))).toBeNull();
    expect(teamGapSentence(null, estimate, school("x", 9, 10))).toBeNull();
    expect(ratingWithBasis(0, today)).toBeNull();
  });

});

describe("A1: 'today' is only ever the real rating", () => {
  it("explainSchoolFit's summary prints the rating it is given as today — so callers must give it today's", () => {
    const s = school("x", 9.4, 10.2);
    const e = explainSchoolFit(8.2, s, { graduationYear: 2028, now: NOW, band: "target" });
    expect(e.summary).toBe("You're 8.20 today, 2.00 below the estimated team average of 10.2.");
  });

  it("no 'needs about -0.30 a year' when today's rating is already past the next label's line", () => {
    // Our estimate is 10.2, so a Good match starts at est. 9.7. The label was
    // judged on a lower rating (Stretch) while today's 9.80 is already past
    // that line: there is nothing to name.
    const s = school("x", 9.4, 10.2);
    expect(explainSchoolFit(9.8, s, { graduationYear: 2028, now: NOW, band: "reach" }).nextBand).toBeNull();
    expect(explainSchoolFit(9.7, s, { graduationYear: 2028, now: NOW, band: "reach" }).nextBand).toBeNull();
    // A hundredth short of it, the line is named and the gap is positive.
    expect(explainSchoolFit(9.69, s, { graduationYear: 2028, now: NOW, band: "reach" }).nextBand).toMatchObject({
      targetBand: "target",
      utrNeeded: 9.7,
      line: "est. 9.7",
      gap: 0.01,
    });
    // Whatever label is handed in, a next step never has a zero or negative gap.
    for (const band of ["out-of-range", "reach", "target", "likely"] as const) {
      for (let i = 700; i <= 1100; i++) {
        const next = explainSchoolFit(i / 100, s, { graduationYear: 2028, now: NOW, band }).nextBand;
        if (next) expect(next.gap, `${band} ${i}`).toBeGreaterThan(0);
      }
    }
  });

  it("each screen asks the pure helpers, with exactly these arguments (verifier M1)", () => {
    // The logic lives in lib/fit-copy.ts and is tested below; what a screen
    // may still get wrong is WHICH values it hands over. Each call is pinned.
    const browser = codeOnly("components/seeded/schools/seeded-schools-browser.tsx");
    // The expanded row explains TODAY's rating: the viewer's own, or the
    // child's on a parent's screen. Both come through todayRatingFor, so
    // neither can be the judging value or the 0 sentinel.
    expect(browser).toMatch(/explainSchoolFit\(rowTodayUtr, s,/);
    expect(browser).not.toMatch(/explainSchoolFit\((effectiveUtr|judgingUtr|judging\.utr)/);
    expect(browser).toMatch(/const todayUtr: number \| null = todayRatingFor\(effectiveUtr\);/);
    // A signed-out visitor who typed a UTR into the Schools form (Niran,
    // 2026-12-06) is explained on the rating they typed, which is today's.
    expect(browser).toMatch(
      /const rowTodayUtr: number \| null = publicMode\s+\? publicUtr\s+: viewingAsParent\s+\? todayRatingFor\(playerFacts\.currentUtr\)\s+: todayUtr;/
    );
    expect(browser).toMatch(/const judging = judgingRatingFor\(\{ report \}\);/);
    expect(browser).toMatch(/whyBandGapLines\(judging, rowTodayUtr, s, judgingWho\)/);
    expect(browser.match(/whyBandGapLines\(/g)).toHaveLength(1);
    // The expanded row leads with the comparison that decided the label, on
    // the JUDGING rating and the report's label (Niran, 2026-11-30).
    expect(browser).toMatch(/<p>\{fitComparisonSentence\(judging, s, fit, judgingWho\) \?\? explanation\.summary\}<\/p>/);
    // The list prints one line per team (Niran, 2026-11-29); the player's
    // rating stays in the bar's tooltip, built from the pinned youBasis below.
    expect(browser).toMatch(/caption=\{schoolsListTeamLine\(s\)\}/);
    expect(browser).not.toMatch(/rangeCaption\(/);
    expect(browser).toMatch(/youBasis=\{judging \? ratingBasisLabel\(judging\.basis\) : null\}/);

    const layout = codeOnly("components/seeded/roadmap/seeded-roadmap-layout.tsx");
    expect(layout).toMatch(/const judging = judgingRatingFor\(\{ report: fitReport \}\);/);
    expect(layout.match(/judging=\{judging\}/g)).toHaveLength(2);
    expect(layout).toMatch(/todayUtr=\{hasRealUtr\(player\.currentUTR\) \? player\.currentUTR : null\}/);

    const targets = codeOnly("components/seeded/roadmap/target-schools-list.tsx");
    expect(targets).toMatch(/explainSchoolFit\(todayUtr, s,/);
    expect(targets).toMatch(/const gapLabel = targetRowGapSentence\(judging, s, band\);/);
    expect(targets).toMatch(/you=\{judging\?\.utr \?\? null\}/);
    expect(targets).toMatch(/youBasis=\{judging \? ratingBasisLabel\(judging\.basis\) : null\}/);

    const closest = codeOnly("components/seeded/roadmap/closest-schools.tsx");
    expect(closest).toMatch(/const measuredFrom = closestSchoolsMeasuredFrom\(judging\);/);

    const detail = codeOnly("components/seeded/schools/seeded-school-detail.tsx");
    expect(detail).toMatch(/const judgingRating = judgingRatingFor\(\{ report \}\);/);
    // The fit sentence states the judging rating's gap; the UTR row under it
    // is TODAY's gap only, from today's rating, and only when the label was
    // judged on the plan or the estimate (Niran, 2026-11-30: the old row,
    // schoolPageUtrRow, repeated the fit sentence word for word).
    expect(detail).toMatch(/fitComparisonSentence\(judgingRating, school, explanation\.band, subjectWho\) \?\? explanation\.summary/);
    expect(detail).toMatch(/const todayGapLines = whyBandGapLines\(judgingRating, todayRatingFor\(subjectUtr\), school, subjectWho\);/);
    expect(detail).toMatch(/\{todayGapLines\.length > 0 && judging && explanation\.band !== "unverified" && \(\s*<FitDriverRow\s+label="UTR"\s+description=\{`\$\{todayGapLines\.join\("\. "\)\}\.`\}/);
    expect(detail.match(/whyBandGapLines\(/g)).toHaveLength(1);
    expect(detail).not.toMatch(/schoolPageUtrRow|utrRow/);
    expect(codeOnly("lib/fit-copy.ts")).not.toMatch(/schoolPageUtrRow/);
    expect(detail).toMatch(/rangeCaption\(judgingRating, subjectWho, range, school\.utrRange\?\.mean\)/);
    expect(detail).toMatch(/youBasis=\{judgingBasis \? ratingBasisLabel\(judgingBasis\) : null\}/);
    expect(detail).toMatch(/const judgingBasis = judgingRating\?\.basis \?\? null;/);

    const bar = codeOnly("components/seeded/ui/range-bar.tsx");
    expect(bar).toMatch(/rangeBarYouLine\(\{ youLabel, you: you!, youIsEstimate, youBasis, median: median!, checked, mean \}\)/);

    for (const file of [
      "components/seeded/schools/seeded-schools-browser.tsx",
      "components/seeded/schools/seeded-school-detail.tsx",
      "components/seeded/roadmap/target-schools-list.tsx",
    ]) {
      const src = codeOnly(file);
      // No screen assembles a basis or a gap of its own any more.
      expect(src, file).not.toMatch(/teamLineRelation\(|teamGapSentence\(|teamGapPhrase\(|fitGap\(|basisOfReportUtr\(|whatIfBasis\(|projectedYouLabel\(/);
    }
  });
});

describe("verifier M1: the pure helpers every fit screen consumes", () => {
  const s = school("emory", 9.1, 10.3);
  const estimateReport = { utr: { value: 8.5, isProjected: true, year: 2027, source: "logged-pace" as const } };
  const todayReport = { utr: { value: 8.2, isProjected: false, year: 2027, source: "current" as const } };
  const planReport = { utr: { value: 8.99, isProjected: false, year: 2027, source: "plan" as const } };

  it("judgingRatingFor: estimate / today / plan / sentinel — the report says which", () => {
    expect(judgingRatingFor({ report: estimateReport })).toEqual({ utr: 8.5, basis: { kind: "estimate", year: 2027 } });
    expect(judgingRatingFor({ report: todayReport })).toEqual({ utr: 8.2, basis: { kind: "today" } });
    // Judged on the Plan UTR: labelled as the plan, never as today (the A1
    // bug otherwise).
    expect(judgingRatingFor({ report: planReport })).toEqual({ utr: 8.99, basis: { kind: "plan", year: 2027 } });
    // No report, or the 0 sentinel: nothing.
    expect(judgingRatingFor({ report: null })).toBeNull();
    expect(judgingRatingFor({ report: { utr: { value: 0, isProjected: false, year: 2027, source: "current" } } })).toBeNull();
    expect(todayRatingFor(0)).toBeNull();
    expect(todayRatingFor(null)).toBeNull();
    expect(todayRatingFor(8.2)).toBe(8.2);
  });

  it("whyBandGapLines: TODAY's gap from today's rating, only under a label judged on another rating — never the judging value as today", () => {
    const TODAY_LINE = "You 8.20 today: 2.10 below the estimated team average of 10.3";
    const plan = { utr: 8.99, basis: { kind: "plan", year: 2027 } as RatingBasis };
    const est = { utr: 8.5, basis: estimate };
    // Judged on the plan, or on the estimate: one line, today's.
    expect(whyBandGapLines(plan, 8.2, s)).toEqual([TODAY_LINE]);
    expect(whyBandGapLines(est, 8.2, s)).toEqual([TODAY_LINE]);
    // The judging rating's own gap is the fit sentence above the line, so the
    // two never repeat each other and the judging value is never "today".
    expect(fitComparisonSentence(plan, s, "reach")).toMatch(/^Your plan UTR \(8\.99 by summer 2027\) is 1\.31 below the estimated team average of 10\.3\. Stretch \(est\.\)\./);
    expect(fitComparisonSentence(est, s, "out-of-range")).toMatch(/^Your estimated UTR \(8\.50 by summer 2027\) is 1\.80 below the estimated team average of 10\.3\. Long shot \(est\.\)\./);
    for (const judging of [plan, est]) {
      const [line] = whyBandGapLines(judging, 8.2, s);
      expect(line).not.toMatch(/8\.99|8\.50|1\.31|1\.80|plan|estimate:/);
      expect(line).toBe(`You 8.20 today: ${teamGapPhrase(8.2, s)}`);
      // The school page adds the full stop itself.
      expect(line.endsWith(".")).toBe(false);
    }
    // A parent's screen names the player.
    expect(whyBandGapLines(est, 8.2, s, "Bailey")).toEqual(["Bailey 8.20 today: 2.10 below the estimated team average of 10.3"]);
    // A checked roster: the exact gap to its exact average.
    expect(whyBandGapLines(plan, 8.2, checkedSchool("c", 9.97))).toEqual(["You 8.20 today: 1.77 below the team average of 9.97"]);
    // Judged on today: the fit sentence already IS today's gap. Nothing.
    expect(whyBandGapLines({ utr: 8.2, basis: today }, 8.2, s)).toEqual([]);
    // No real rating today (none logged, or the 0 sentinel): nothing, and
    // never a gap measured from the judging value instead.
    expect(whyBandGapLines(est, null, s)).toEqual([]);
    expect(whyBandGapLines(est, todayRatingFor(0), s)).toEqual([]);
    expect(whyBandGapLines(est, 0, s)).toEqual([]);
    expect(whyBandGapLines(plan, null, s)).toEqual([]);
    // No report: nothing.
    expect(whyBandGapLines(null, 8.2, s)).toEqual([]);
    expect(whyBandGapLines(null, null, s)).toEqual([]);
  });

  it("verifier LOW: a parent's caption starts with a capital", () => {
    expect(ratingWithBasis(8.7, estimate, "your player")).toBe("Your player 8.70 by summer 2027, estimate");
    expect(rangeCaption({ utr: 8.7, basis: estimate }, "your player", { min: 9.1, max: 11.5 })).toBe(
      "Your player 8.70 by summer 2027, estimate · team 9.xx–11.xx"
    );
    // A checked roster's exact average follows the banded range (Niran, 2026-11-29).
    expect(rangeCaption({ utr: 8.7, basis: estimate }, "your player", { min: 9.1, max: 11.5 }, 10.34)).toBe(
      "Your player 8.70 by summer 2027, estimate · team 9.xx–11.xx · average 10.34"
    );
  });

  it("targetRowGapSentence: the gap the label was decided by, from the judging rating, labelled", () => {
    expect(targetRowGapSentence({ utr: 8.5, basis: estimate }, s, "out-of-range")).toBe(
      "You 8.50 by summer 2027, estimate: 1.80 below the estimated team average of 10.3."
    );
    expect(targetRowGapSentence({ utr: 9.9, basis: estimate }, s, "target")).toBe(
      "You 9.90 by summer 2027, estimate: 0.40 below the estimated team average of 10.3."
    );
    expect(targetRowGapSentence({ utr: 9.2, basis: today }, s, "reach")).toBe("You 9.20 today: 1.10 below the estimated team average of 10.3.");
    expect(targetRowGapSentence({ utr: 10.4, basis: today }, s, "likely")).toBe("You 10.40 today: 0.10 above the estimated team average of 10.3.");
    expect(targetRowGapSentence({ utr: 9.5, basis: { kind: "plan", year: 2027 } }, checkedSchool("c", 9.97), "target")).toBe(
      "You 9.50 by summer 2027, your plan: 0.47 below the team average of 9.97."
    );
    // One gap whatever the label: no label picks a floor or a middle to name.
    for (const band of ["likely", "target", "reach", "out-of-range"] as const) {
      expect(targetRowGapSentence({ utr: 8.5, basis: estimate }, s, band)).toBe(
        "You 8.50 by summer 2027, estimate: 1.80 below the estimated team average of 10.3."
      );
    }
    expect(targetRowGapSentence(null, s, "reach")).toBe("Log a UTR to see your gap.");
    expect(targetRowGapSentence({ utr: 8.5, basis: estimate }, s, "unverified")).toBe("Log a UTR to see your gap.");
  });

  it("closestSchoolsMeasuredFrom and rangeBarYouLine carry the basis", () => {
    expect(closestSchoolsMeasuredFrom({ utr: 8.5, basis: estimate })).toBe("your 8.50 by summer 2027, estimate");
    expect(closestSchoolsMeasuredFrom({ utr: 8.2, basis: today })).toBe("your 8.20 today");
    expect(closestSchoolsMeasuredFrom(null)).toBeNull();
    expect(rangeBarYouLine({ youLabel: "You", you: 8.5, youIsEstimate: true, youBasis: "by summer 2027, estimate", median: 10.3 })).toBe(
      "You 8.50 by summer 2027, estimate · below the team average (est. 10.3)"
    );
    expect(rangeBarYouLine({ youLabel: "You", you: 8.2, youIsEstimate: false, youBasis: null, median: 10.3 })).toBe(
      "You 8.20 · below the team average (est. 10.3)"
    );
  });
});

describe("A3: one chart vocabulary", () => {
  it("names each line once", () => {
    expect(CHART_LINE_NAMES).toEqual({ logged: "Your UTR", estimate: "Estimate", plan: "Plan" });
  });

  it("the legend lists only what is drawn, in those words (swatches since 2026-11-27)", () => {
    expect(chartLegendItems({ estimate: false, planUtr: "11.50" })).toEqual([
      { key: "logged", label: "Your UTR (logged)" },
      { key: "plan", label: "Plan to 11.50" },
    ]);
    expect(chartLegendItems({ estimate: true, planUtr: null })).toEqual([
      { key: "logged", label: "Your UTR (logged)" },
      { key: "estimate", label: "Estimate" },
    ]);
    expect(chartLegendItems({ estimate: false, planUtr: null })).toEqual([{ key: "logged", label: "Your UTR (logged)" }]);
  });

  it("both charts use it, and both draw the estimate dotted", () => {
    expect(codeOnly("components/seeded/roadmap/plan-trajectory-chart.tsx")).toMatch(/chartLegendItems\(\{/);
    expect(codeOnly("components/seeded/dashboard/seeded-dashboard-layout.tsx")).toMatch(/chartLegendItems\(\{/);
    for (const file of [
      "components/seeded/roadmap/plan-trajectory-chart.tsx",
      "components/seeded/dashboard/utr-vs-plan-chart.tsx",
      "components/seeded/family/dashboard/utr-trend-chart.tsx",
    ]) {
      expect(codeOnly(file), file).toMatch(/points=\{(paths\.estimate|estimateLine|projLine)\}[^>]*strokeDasharray="0\.5 6"/);
    }
    // /family's legend swatch is dotted and named like the others.
    const family = codeOnly("components/seeded/family/dashboard/utr-trend-chart.tsx");
    expect(family).toMatch(/strokeDasharray="0\.5 6" strokeLinecap="round" \/>\s*<\/svg>\s*\{CHART_LINE_NAMES\.estimate\}/);
    for (const file of ["components/seeded/roadmap/plan-trajectory-chart.tsx", "components/seeded/dashboard/seeded-dashboard-layout.tsx"]) {
      // B24 too: "The line is the UTRs you've logged." was the logged-only
      // case's own wording on /today.
      expect(codeOnly(file), file).not.toMatch(/Green dashes|Dashed: your plan|Dotted: your estimate|The line is the UTRs|UTRs you've logged/);
    }
  });
});

describe("A4: the fit report's zero state", () => {
  const zero = {
    programCount: 37,
    programLabel: "men's",
    utr: 5,
    closest: { slug: "m", name: "Middlebury", gap: 3.1, relation: "3.10 below the estimated team average of 8.1" },
  };
  const utr = { isProjected: true, planningPacePerYear: 1, year: 2027, source: "typical-growth" } as RecruitingTimeUtr;

  it("leads with the homepage's zero sentence (closest program and its gap to the team average) when nothing is in range now or by the summer", () => {
    const lead = fitReportLead({ todayInRange: 0, recruitingInRange: 0, utr }, "player", zero);
    expect(lead).toBe(nothingInRangeSentence(zero));
    expect(lead).toBe("None of our 37 men's programs are in range at 5.00 yet. Closest: Middlebury, 3.10 below the estimated team average of 8.1.");
    expect(lead).not.toMatch(/\b0 programs\b/);
  });

  it("keeps the dated headline when the summer projection has programs in range — without '0 programs'", () => {
    const lead = fitReportLead({ todayInRange: 0, recruitingInRange: 3, utr }, "player", zero);
    expect(lead).toBe(fitReportHeadline({ todayInRange: 0, recruitingInRange: 3, utr }, "player"));
    expect(lead).toMatch(/^Today, no program is in range\. If you gain about 1\.00 UTR a year/);
  });

  it("opens on the first non-empty label, Long shot when that is all there is", () => {
    expect(defaultFitTab({ reach: 0, target: 0, likely: 0, outOfRange: 37 })).toBe("out-of-range");
    expect(defaultFitTab({ reach: 4, target: 0, likely: 0, outOfRange: 33 })).toBe("reach");
    expect(defaultFitTab({ reach: 4, target: 2, likely: 1, outOfRange: 30 })).toBe("target");
    expect(defaultFitTab({ reach: 0, target: 0, likely: 2, outOfRange: 30 })).toBe("likely");
  });

  it("an empty label tab says the label's rule (the gap to the team average), in words, not '0 programs'", () => {
    expect(emptyBandSentence("likely")).toBe("No program is a Safe bet: this rating is below every team average.");
    expect(emptyBandSentence("target")).toBe("No program is a Good match: no team average is above this rating by 0.5 or less.");
    expect(emptyBandSentence("reach")).toBe("No program is a Stretch: no team average is above this rating by more than 0.5 and up to 1.5.");
    expect(emptyBandSentence("out-of-range")).toBe("No program is a Long shot: no team average is more than 1.5 above this rating.");
    // The numbers are the rule's own, not typed here twice.
    expect(emptyBandSentence("target")).toContain(GOOD_MATCH_GAP_UTR.toFixed(1));
    expect(emptyBandSentence("reach")).toContain(`more than ${GOOD_MATCH_GAP_UTR.toFixed(1)} and up to ${STRETCH_GAP_UTR.toFixed(1)}`);
    expect(emptyBandSentence("out-of-range")).toContain(`more than ${STRETCH_GAP_UTR.toFixed(1)}`);
    for (const band of ["reach", "target", "likely", "out-of-range"] as const) {
      expect(emptyBandSentence(band)).toMatch(/^No program/);
      expect(emptyBandSentence(band)).toMatch(/team average/);
      // No count of zero. (The rule's "0.5" is a gap, not a count.)
      expect(emptyBandSentence(band)).not.toMatch(/(?<![\d.])0(?![\d.])/);
      // No floor or middle decides a label (Niran, 2026-11-30).
      expect(emptyBandSentence(band)).not.toMatch(/floor|middle|median|range/i);
    }
  });

  it("the report renders through these, and drops the zero-count lines", () => {
    const src = codeOnly("components/seeded/onboarding/seeded-pre-auth-onboarding.tsx");
    expect(src).toMatch(/pickedTab \?\? defaultFitTab\(counts\)/);
    expect(src).toMatch(/emptyBandSentence\(tab\)/);
    expect(src).toMatch(/\{report && counts\.target \+ counts\.likely > 0 && \(/);
    expect(src).toMatch(/report\.todayInRange \+ report\.recruitingInRange > 0 &&/);
    expect(src).not.toMatch(/useState<FitBand>\("target"\)/);
  });
});
