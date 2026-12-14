import { describe, expect, it } from "vitest";
import {
  DIVISION_ONE_MOSTLY,
  HERO_DIVISION_LINE,
  HERO_EMPTY_LINE,
  HERO_HEADLINE_ORDER,
  HERO_SCALE_ORDER,
  divisionMix,
  heroAnswer,
  heroBandLinkLabel,
  heroBelowLine,
  heroBasisLine,
  heroButtonLabel,
  heroClampLine,
  heroCountsSentence,
  heroDivisionLine,
  heroMarkerLabel,
  heroMarkerSentence,
  heroScale,
  heroSentence,
  heroSentenceText,
  landingFit,
  landingProjectionCaps,
  parseHeroUtr,
  projectLandingUtr,
  utrArticle,
} from "./landing-fit";
import { projectUtr } from "./projection-rule";
import { buildFitReport } from "./fit";
import type { SchoolLite } from "./types";

// The landing page checker (Niran, 2026-12-05; one rule since 2026-12-06;
// the hero whose headline is the calculator since 2026-12-12). "today" and
// the cap are arguments so these never depend on the clock or the catalogue.
const DEC_5_2026 = new Date(2026, 11, 5, 12);

// Fictional teams, judged on their (estimated or checked) TEAM number only.
// No individual player's rating appears here.
function team(slug: string, teamNumber: number, opts: { checked?: boolean; gender?: "men" | "women" } = {}): SchoolLite {
  return {
    id: slug,
    slug,
    name: `School ${slug}`,
    shortName: slug,
    division: "D1",
    gender: opts.gender ?? "women",
    avgRosterUTR: teamNumber,
    minCompetitiveUTR: teamNumber - 1,
    ...(opts.checked ? { utrRange: { mean: teamNumber } } : {}),
  } as unknown as SchoolLite;
}

/** `n` teams at one team number. */
const teams = (prefix: string, n: number, teamNumber: number, gender: "men" | "women" = "women") =>
  Array.from({ length: n }, (_, i) => team(`${prefix}${i}`, teamNumber, { gender }));

const answerFor = (utrText: string, graduationYear: number, schools: SchoolLite[], gender: "men" | "women" = "women", cap: number | null = 13) =>
  heroAnswer({ utrText, graduationYear, gender, schools, today: DEC_5_2026, cap });

const say = (utrText: string, graduationYear: number, schools: SchoolLite[], gender: "men" | "women" = "women") => {
  const { answer } = answerFor(utrText, graduationYear, schools, gender);
  return heroSentenceText(heroSentence(answer, utrText), utrText);
};

// The projection itself is THE public rule, pinned in
// lib/projection-rule.test.ts (Niran's six cases). Here: that the hero uses
// it, its caps, and what the hero does with the answer.
describe("the hero projects with the one public rule", () => {
  it("is lib/projection-rule.ts's projectUtr, to the summer before senior year", () => {
    const mine = projectLandingUtr({ currentUtr: 9.4, graduationYear: 2028, gender: "women", today: DEC_5_2026, cap: 13 });
    const rule = projectUtr({ currentUtr: 9.4, graduationYear: 2028, gender: "women", today: DEC_5_2026, cap: 13 });
    expect(mine).toEqual(rule);
    expect(mine!.targetYear).toBe(2027);
  });
  it("no usable rating → null, never a default", () => {
    for (const u of [0, null, 25]) {
      expect(projectLandingUtr({ currentUtr: u, graduationYear: 2029, gender: "men", today: DEC_5_2026, cap: 16 })).toBeNull();
    }
  });
});

describe("landingProjectionCaps — whole numbers from checked teams only, plus one", () => {
  const s = (gender: "men" | "women", high?: number) =>
    ({ gender, ...(high === undefined ? {} : { utrRange: { high } }) }) as unknown as SchoolLite;
  it("the highest checked top for each gender, floored, plus one", () => {
    expect(landingProjectionCaps([s("men", 13), s("men", 14), s("women", 12), s("women"), s("men")])).toEqual({ men: 15, women: 13 });
  });
  it("a gender with no checked team has no cap", () => {
    expect(landingProjectionCaps([s("men", 13), s("women")])).toEqual({ men: 14, women: null });
  });
  it("only ever returns whole numbers", () => {
    const caps = landingProjectionCaps([s("men", 13.9), s("women", 12.2)]);
    expect(Number.isInteger(caps.men)).toBe(true);
    expect(Number.isInteger(caps.women)).toBe(true);
  });
});

describe("landingFit — the one fit rule, on the projected rating only", () => {
  const schools = [team("a", 6.2), team("b", 8.0), team("c", 8.4, { checked: true }), team("d", 9.3), team("e", 12.0)];
  const fit = (currentUtr: number | null, graduationYear: number, list: SchoolLite[] = schools) =>
    landingFit({ currentUtr, graduationYear, gender: "female", schools: list, today: DEC_5_2026, cap: 13 });

  it("the counts are buildFitReport's at the projected rating, and there is no today answer", () => {
    const r = fit(6.0, 2029)!;
    const at = (utr: number) =>
      buildFitReport({ currentUtr: utr, graduationYear: 2029, gender: "female", schools, view: "today", now: DEC_5_2026 })!.todayCounts;
    expect(r.counts).toEqual(at(r.projection.shown));
    expect(r.projection.shown).toBe(7.4);
    // 7.4 vs 6.2 = Strong fit; vs 8.0 and 8.4 (checked) = Stretch; 9.3, 12.0 = Long shot.
    expect(r.counts).toEqual({ likely: 1, target: 0, reach: 2, outOfRange: 2 });
    expect(r.total).toBe(5);
    expect(Object.keys(r)).not.toContain("today");
  });

  it("a team printed between the exact and the printed projection gets the label the printed numbers say", () => {
    // women 9.4 / 2028 → 9.713, printed 9.7. A checked team averaging 9.71
    // is above the printed 9.7: a Good match, as the screen reads (the
    // unrounded 9.713 would have called it a Strong fit).
    const r = fit(9.4, 2028, [team("m", 9.71, { checked: true })])!;
    expect(r.projection.value).toBeGreaterThan(9.71);
    expect(r.counts).toEqual({ likely: 0, target: 1, reach: 0, outOfRange: 0 });
  });

  it("no usable rating → null", () => {
    expect(fit(0, 2029)).toBeNull();
  });
});

describe("the typed UTR", () => {
  it("empty, not a number, and a number", () => {
    expect(parseHeroUtr("")).toEqual({ state: "empty" });
    expect(parseHeroUtr("   ")).toEqual({ state: "empty" });
    for (const bad of ["abc", "9.4.1", "-3", ".", "9 4", "1e3"]) expect(parseHeroUtr(bad), bad).toEqual({ state: "invalid" });
    expect(parseHeroUtr("9.4")).toEqual({ state: "ok", utr: 9.4, text: "9.4", clamped: false });
    expect(parseHeroUtr("9")).toEqual({ state: "ok", utr: 9, text: "9.0", clamped: false });
    expect(parseHeroUtr("9.")).toEqual({ state: "ok", utr: 9, text: "9.0", clamped: false });
    expect(parseHeroUtr(" 9,47 ")).toEqual({ state: "ok", utr: 9.47, text: "9.47", clamped: false });
  });

  it("accepts 1.0 to 16.5 and holds anything outside at the nearest end, saying so", () => {
    expect(parseHeroUtr("1")).toMatchObject({ utr: 1, clamped: false });
    expect(parseHeroUtr("16.5")).toMatchObject({ utr: 16.5, clamped: false });
    expect(parseHeroUtr("25")).toEqual({ state: "ok", utr: 16.5, text: "16.5", clamped: true });
    expect(parseHeroUtr("0.4")).toEqual({ state: "ok", utr: 1, text: "1.0", clamped: true });
    expect(parseHeroUtr("0")).toMatchObject({ utr: 1, clamped: true });
    expect(heroClampLine(16.5)).toBe("UTR runs from 1.0 to 16.5, so this uses 16.5.");
    expect(heroClampLine(1)).toBe("UTR runs from 1.0 to 16.5, so this uses 1.0.");
  });

  it("'a' or 'an', as the number is read aloud", () => {
    for (const t of ["9.4", "12.5", "7.0", "4", "10", "1", "16.5", "", "abc"]) expect(utrArticle(t), t).toBe("A");
    for (const t of ["8", "8.5", "11", "11.25", "8,2"]) expect(utrArticle(t), t).toBe("An");
  });
});

// women 9.4 / 2028 on 2026-12-05 is projected 9.7: 73 teams at or below it,
// 26 up to 0.5 above, 23 up to 1.5 above, 2 further off.
const WOMEN_124 = [...teams("s", 73, 9.0), ...teams("g", 26, 10.0), ...teams("r", 23, 11.0), ...teams("x", 2, 12.5)];

// men 10 / 2029 on 2026-12-05 is projected 10.9: 8 teams at or below it,
// 10 up to 0.5 above, 37 up to 1.5 above, 53 further off.
const MEN_108 = [...teams("s", 8, 10.0, "men"), ...teams("g", 10, 11.2, "men"), ...teams("r", 37, 12.0, "men"), ...teams("x", 53, 13.5, "men")];

describe("the headline counts every team in range (Niran, 2026-12-12)", () => {
  it("in range is Strong fit and Good match together; then a Stretch, then a Long shot", () => {
    expect(HERO_HEADLINE_ORDER).toEqual(["in-range", "reach", "out-of-range"]);
  });

  it("in range: Strong fits + Good matches", () => {
    const { answer } = answerFor("10", 2029, MEN_108, "men", 16);
    expect(answer!.counts).toEqual({ likely: 8, target: 10, reach: 37, outOfRange: 53 });
    expect(answer).toMatchObject({ group: "in-range", count: 18, total: 108, projectedText: "10.9", utrText: "10.0", clamped: false });
    expect(say("10", 2029, MEN_108, "men")).toBe("A 10 UTR is in range at 18 college teams.");
    expect(heroButtonLabel(answer, 108)).toBe("See the 18 teams");
  });

  it("women's 9.4 / 2028: 73 Strong fits + 26 Good matches", () => {
    expect(say("9.4", 2028, WOMEN_124)).toBe("A 9.4 UTR is in range at 99 college teams.");
    const { answer } = answerFor("9.4", 2028, WOMEN_124);
    expect(answer).toMatchObject({ group: "in-range", count: 99, total: 124, projectedText: "9.7" });
    expect(answer!.counts).toEqual({ likely: 73, target: 26, reach: 23, outOfRange: 2 });
  });

  it("only Strong fits, or only Good matches, is still in range", () => {
    expect(say("12.5", 2028, teams("s", 118, 11.0))).toBe("A 12.5 UTR is in range at 118 college teams.");
    expect(say("9.4", 2028, teams("g", 26, 10.0))).toBe("A 9.4 UTR is in range at 26 college teams.");
  });

  it("nothing in range: a Stretch", () => {
    // 7.0 / 2028 is projected 7.5: 8.5 is 1.0 above, 12.0 is far off.
    const list = [...teams("r", 9, 8.5), ...teams("x", 40, 12.0)];
    const { answer } = answerFor("7.0", 2028, list);
    expect(answer).toMatchObject({ group: "reach", count: 9, projectedText: "7.5" });
    expect(say("7.0", 2028, list)).toBe("A 7.0 UTR is a Stretch at 9 college teams.");
    expect(heroButtonLabel(answer, 49)).toBe("See the 9 teams");
  });

  it("only Long shots: no count, and the button offers the closest teams", () => {
    const list = teams("x", 30, 11.0);
    const { answer } = answerFor("4.0", 2030, list);
    expect(answer).toMatchObject({ group: "out-of-range", count: 30 });
    // Said plainly, with no label thrown at every team (Niran, 2026-12-13).
    expect(say("4.0", 2030, list)).toBe("A 4.0 UTR is below the teams we track.");
    expect(heroSentenceText(heroSentence(answer, "4.0", true), "4.0")).toBe("A 4.0 UTR is below the Division 1 teams we track.");
    expect(heroBelowLine(false)).not.toMatch(/Division/);
    expect(heroSentence(answer, "4.0").count).toBeNull();
    expect(heroButtonLabel(answer, 30)).toBe("See the closest teams");
  });

  it("one team is 'team', not 'teams'", () => {
    expect(say("9.4", 2028, [team("g", 10.0), ...teams("r", 5, 11.0)])).toBe("A 9.4 UTR is in range at 1 college team.");
    expect(say("9.4", 2028, [team("r", 11.0)])).toBe("A 9.4 UTR is a Stretch at 1 college team.");
    const { answer } = answerFor("9.4", 2028, [team("g", 10.0)]);
    expect(heroButtonLabel(answer, 1)).toBe("See the 1 team");
  });

  it("'An' before an 8 or an 11", () => {
    expect(say("8.5", 2028, teams("g", 3, 9.0))).toBe("An 8.5 UTR is in range at 3 college teams.");
  });

  it("the parts the hero draws: the count on its own, so it can be yellow", () => {
    const { answer } = answerFor("9.4", 2028, WOMEN_124);
    expect(heroSentence(answer, "9.4")).toEqual({ article: "A", middle: "UTR is in range at", count: "99", tail: "college teams." });
  });

  it("empty or not a number: the sentence with its gap, and the line that says what to type", () => {
    for (const typed of ["", "abc"]) {
      const { parsed, answer } = answerFor(typed, 2028, WOMEN_124);
      expect(parsed.state).toBe(typed ? "invalid" : "empty");
      expect(answer).toBeNull();
      expect(heroSentence(answer, typed)).toEqual({ article: "A", middle: "UTR is in range at ... college teams.", count: null, tail: "" });
    }
    expect(heroSentenceText(heroSentence(null), "")).toBe("A UTR is in range at ... college teams.");
    expect(HERO_EMPTY_LINE).toBe("Type your UTR, for example 8.5.");
    expect(heroButtonLabel(null, 124)).toBe("See all 124 teams");
  });

  it("a number out of range is judged at the nearest end", () => {
    const { answer } = answerFor("25", 2028, WOMEN_124, "women", 13);
    expect(answer).toMatchObject({ utrText: "16.5", clamped: true, group: "in-range", count: 124 });
  });
});

describe("the one line beside the button, and the marker", () => {
  it("says what the answer is based on", () => {
    const { answer } = answerFor("9.4", 2028, WOMEN_124);
    expect(heroBasisLine(answer!)).toBe(
      "Recruiting UTR 9.7 (9.40 today). Projected for the summer before senior year. An estimate, not a promise."
    );
    expect(heroMarkerLabel(answer!)).toBe("You 9.7");
    expect(heroMarkerSentence(answer!)).toBe("You are projected at 9.7");
    expect(heroBasisLine(answerFor("10", 2029, MEN_108, "men", 16).answer!)).toBe(
      "Recruiting UTR 10.9 (10.00 today). Projected for the summer before senior year. An estimate, not a promise."
    );
    // A 2027 senior on 2026-12-05: that summer is behind them.
    const senior = answerFor("9.4", 2027, WOMEN_124).answer!;
    expect(senior.projection.targetPassed).toBe(true);
    expect(heroBasisLine(senior)).toBe(
      "Recruiting UTR 9.40 (9.40 today). The summer before senior year has passed, so it is your UTR today."
    );
    expect(heroMarkerLabel(senior)).toBe("You 9.4");
    expect(heroMarkerSentence(senior)).toBe("You are at 9.4 today");
  });
});

describe("the line about divisions is shown only while it is true", () => {
  const of = (d1: number, d2: number, d3: number) => [
    ...Array.from({ length: d1 }, () => ({ division: "D1" as const })),
    ...Array.from({ length: d2 }, () => ({ division: "D2" as const })),
    ...Array.from({ length: d3 }, () => ({ division: "D3" as const })),
  ];

  it("counts the mix", () => {
    expect(divisionMix(of(7, 2, 1))).toEqual({ total: 10, d1: 7, d2: 2, d3: 1, d1Share: 0.7 });
    expect(divisionMix([])).toEqual({ total: 0, d1: 0, d2: 0, d3: 0, d1Share: 0 });
  });

  it("more than 60% Division 1: the line; 60% or less, or no teams: nothing", () => {
    expect(DIVISION_ONE_MOSTLY).toBe(0.6);
    // It no longer promises more Division 2 and 3 teams: they are on the
    // site (2026-12-14).
    expect(HERO_DIVISION_LINE).toBe("Most of the teams we track are Division 1.");
    expect(HERO_DIVISION_LINE).not.toMatch(/coming|being added|so far/);
    expect(heroDivisionLine(of(61, 20, 19))).toBe(HERO_DIVISION_LINE);
    expect(heroDivisionLine(of(10, 0, 0))).toBe(HERO_DIVISION_LINE);
    expect(heroDivisionLine(of(60, 20, 20))).toBeNull();
    expect(heroDivisionLine(of(3, 4, 3))).toBeNull();
    expect(heroDivisionLine([])).toBeNull();
  });

  it("on the mix production has had since 2026-12-14, neither team type is 'mostly Division 1'", () => {
    // Counted on production after the lineup averages loaded: men 233 D1,
    // 134 D2, 285 D3 (36% D1); women 303 D1, 169 D2, 233 D3 (43% D1).
    const men = of(233, 134, 285);
    const women = of(303, 169, 233);
    expect(divisionMix(men).d1Share).toBeLessThan(DIVISION_ONE_MOSTLY);
    expect(divisionMix(women).d1Share).toBeLessThan(DIVISION_ONE_MOSTLY);
    expect(heroDivisionLine(men)).toBeNull();
    expect(heroDivisionLine(women)).toBeNull();
    // So a rating below every team reads "the teams we track", with no
    // "Division 1" in it.
    expect(heroBelowLine(divisionMix(men).d1Share > DIVISION_ONE_MOSTLY)).toBe("UTR is below the teams we track.");
    expect(heroBelowLine(divisionMix(women).d1Share > DIVISION_ONE_MOSTLY)).toBe("UTR is below the teams we track.");
  });
});

describe("the scale: a team-number line split by the fit rule", () => {
  // Team numbers from 6.2 to 12.5: the line runs 6 to 13.
  const list = [team("low", 6.2), ...WOMEN_124];
  const { answer } = answerFor("9.4", 2028, list);
  const scale = heroScale(list, answer)!;

  it("runs from the lowest team number rounded down to the highest rounded up, a tick at each whole UTR", () => {
    expect([scale.min, scale.max]).toEqual([6, 13]);
    expect(scale.ticks).toEqual([6, 7, 8, 9, 10, 11, 12, 13]);
    expect(heroScale([team("only", 9.0)], null)).toMatchObject({ min: 9, max: 10, bands: [], marker: null });
    expect(heroScale([], answer)).toBeNull();
  });

  it("four bands in line order, their widths true to the line: at or below, 0.5 above, 1.5 above, beyond", () => {
    expect(HERO_SCALE_ORDER).toEqual(["likely", "target", "reach", "out-of-range"]);
    expect(scale.bands.map((b) => b.band)).toEqual([...HERO_SCALE_ORDER]);
    const widths = scale.bands.map((b) => Math.round(b.width * 7 * 100) / 100);
    // You are at 9.7 on a 6-to-13 line.
    expect(widths).toEqual([3.7, 0.5, 1, 1.8]);
    expect(scale.marker).toBeCloseTo(3.7 / 7, 10);
    expect(scale.markerOff).toBeNull();
    expect(scale.bands.map((b) => b.count)).toEqual([74, 26, 23, 2]);
    expect(scale.bands.reduce((sum, b) => sum + b.width, 0)).toBeCloseTo(1, 10);
    expect(scale.bands[1].start).toBeCloseTo(scale.marker!, 10);
  });

  it("a band that falls off the line has no width, and its count is zero", () => {
    // Projected above every team: all Strong fits, the marker at the right end.
    const high = answerFor("14", 2028, list, "women", 16).answer!;
    const top = heroScale(list, high)!;
    expect(top.marker).toBe(1);
    // 14 is past the line's top (13): the marker points off that end.
    expect(top.markerOff).toBe("above");
    expect(top.bands.map((b) => b.width)).toEqual([1, 0, 0, 0]);
    expect(top.bands.map((b) => b.count)).toEqual([125, 0, 0, 0]);
    // Far below every team: all Long shots, the marker at the left end.
    const low = answerFor("2", 2027, list).answer!;
    const bottom = heroScale(list, low)!;
    expect(bottom.marker).toBe(0);
    expect(bottom.markerOff).toBe("below");
    expect(bottom.bands.map((b) => b.width)).toEqual([0, 0, 0, 1]);
    expect(bottom.bands.map((b) => b.count)).toEqual([0, 0, 0, 125]);
  });

  it("a Good match or Stretch band with no team that runs off the end of the line is not drawn (Niran, 2026-12-13)", () => {
    // The men's 6.0 / class of 2029 case: projected 7.9, every team at 10.0
    // or more, so the line starts at 10 and nothing is a Stretch. With the
    // line starting at 9 the Stretch band (8.4 to 9.4) would show as a sliver
    // of orange at the left edge with no team in it.
    const list = [...teams("a", 5, 9.6), ...teams("b", 30, 11.0)];
    const low = answerFor("6.0", 2029, list, "men").answer!;
    expect(low.projectedText).toBe("7.9");
    expect(low.counts).toMatchObject({ likely: 0, target: 0, reach: 0, outOfRange: 35 });
    const scale = heroScale(list, low)!;
    expect(scale.min).toBe(9);
    expect(scale.bands.map((b) => b.width)).toEqual([0, 0, 0, 1]);
    expect(scale.bands[3].start).toBe(0);
    expect(scale.markerOff).toBe("below");
    expect(heroMarkerLabel(low, scale.markerOff)).toBe("You 7.9, below this range");

    // The same band WITH a team in it is drawn, clipped at the line's end.
    const some = [...teams("s", 1, 9.2), ...teams("b", 30, 11.0)];
    const withStretch = heroScale(some, answerFor("6.0", 2029, some, "men").answer!)!;
    expect(withStretch.bands[2].count).toBe(1);
    expect(withStretch.bands[2].width).toBeGreaterThan(0);

    // And a band with no team that is wholly ON the line stays: it is true
    // that no team sits in it, and the line shows where it would be.
    const gap = [...teams("lo", 3, 8.0), ...teams("hi", 3, 12.0)];
    const mid = heroScale(gap, answerFor("9.0", 2027, gap).answer!)!;
    expect(mid.bands[1].count).toBe(0);
    expect(mid.bands[1].width).toBeGreaterThan(0);
    expect(mid.bands.reduce((sum, b) => sum + b.width, 0)).toBeCloseTo(1, 10);
  });

  it("the same at the top end: an empty Stretch band past the last number goes to the band beside it", () => {
    const list = teams("t", 10, 12.6);
    const high = answerFor("12.0", 2027, list).answer!;
    const scale = heroScale(list, high)!;
    // Line 12 to 13; rating 12.0; Good match to 12.5... the teams at 12.6 are a Stretch.
    expect(scale.bands.map((b) => b.count)).toEqual([0, 0, 10, 0]);
    expect(scale.bands.reduce((sum, b) => sum + b.width, 0)).toBeCloseTo(1, 10);
    const above = heroScale(list, answerFor("16", 2027, list).answer!)!;
    expect(heroMarkerLabel(answerFor("16", 2027, list).answer!, above.markerOff)).toMatch(/^You \d+(\.\d)?, above this range$/);
  });

  it("every team is counted in the band its number sits in", () => {
    for (const utr of ["5", "7.3", "9.4", "10.8", "12.1"]) {
      const a = answerFor(utr, 2029, list).answer!;
      const s = heroScale(list, a)!;
      const you = a.projection.shown;
      const inBand = (from: number, to: number) => list.filter((t) => t.avgRosterUTR > from && t.avgRosterUTR <= to).length;
      expect(s.bands.map((b) => b.count), utr).toEqual([
        inBand(-Infinity, you),
        inBand(you, you + 0.5),
        inBand(you + 0.5, you + 1.5),
        inBand(you + 1.5, Infinity),
      ]);
    }
  });

  it("names each band for a screen reader, and gives the four counts as one sentence", () => {
    expect(heroBandLinkLabel(73, "likely")).toBe("73 Strong fit teams, open the list");
    expect(heroBandLinkLabel(1, "target")).toBe("1 Good match team, open the list");
    expect(heroCountsSentence(answerFor("9.4", 2028, WOMEN_124).answer!)).toBe(
      "Of 124 women's teams: 73 Strong fit, 26 Good match, 23 Stretch and 2 Long shot."
    );
  });
});
