// The words a player reads about fit (Niran, 2026-11-27): no "band" on any
// screen, the four tiers named Strong fit / Good match / Stretch / Long shot,
// every explanation said as the real comparison, and a college player's UTR
// only ever a whole number on the school page. Since Niran, 2026-11-30 the
// real comparison is ONE gap: the team number on the school's row (a checked
// roster's exact average, or our estimate) minus the player's rating. Every
// explanation states that gap; none names a floor or a middle as what decided
// a label. Clearly-fake data only.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import {
  GOOD_MATCH_GAP_UTR,
  SCHOOL_FIT_BAND_LABEL,
  STRETCH_GAP_UTR,
  classifySchoolFit,
  explainSchoolFit,
  fitBandForGap,
  fitBasis,
  fitGap,
  labelStartsAt,
  teamFitNumber,
  teamGapPhrase,
  type SchoolFitBand,
} from "./school-fit";
import {
  FIT_ESTIMATE_SENTENCE,
  fitComparisonSentence,
  fitLabelText,
  schoolsListTeamLine,
  targetRowGapSentence,
  teamGapSentence,
  teamRangeCaption,
  whyBandGapLines,
  type JudgingRating,
  type RatingBasis,
} from "./fit-copy";
import type { SchoolLite } from "./types";
import { formatPlayerUtr, formatTeamAverage, formatTeamEstimate, formatTeamUtr, formatTeamUtrRange } from "./utils";

function walk(dir: string, acc: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    if (e === "node_modules" || e.startsWith(".")) continue;
    const full = join(dir, e);
    if (statSync(full).isDirectory()) walk(full, acc);
    else if (/\.tsx?$/.test(e) && !e.includes(".test.")) acc.push(full);
  }
  return acc;
}
const FILES = [...walk("app"), ...walk("components"), ...walk("lib")];

/** Every string literal, template text and JSX text in a file — what can
 *  reach a screen. Comments and identifiers are not scanned. */
function textsOf(file: string): { line: number; text: string; className: boolean }[] {
  const src = readFileSync(file, "utf8");
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: { line: number; text: string; className: boolean }[] = [];
  const visit = (n: ts.Node) => {
    let text: string | null = null;
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) text = n.text;
    else if (ts.isTemplateExpression(n)) text = [n.head.text, ...n.templateSpans.map((s) => s.literal.text)].join(" ");
    else if (ts.isJsxText(n)) text = n.text;
    if (text != null && !(n.parent && (ts.isImportDeclaration(n.parent) || ts.isExportDeclaration(n.parent)))) {
      const attr = n.parent && ts.isJsxAttribute(n.parent) ? n.parent.name.getText() : null;
      out.push({ line: sf.getLineAndCharacterOfPosition(n.getStart()).line + 1, text, className: attr === "className" });
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

// Not words a person reads: a CSS hook class and the engine's own file name.
const NOT_COPY = new Set(["lib/fit/engine-files.ts"]);

describe("no 'band' on any screen", () => {
  it("no string, template or JSX text says band / bands", () => {
    const hits: string[] = [];
    for (const f of FILES) {
      if (NOT_COPY.has(f)) continue;
      for (const t of textsOf(f)) {
        if (t.className) continue;
        if (/\bband(s|ed|ing)?\b/i.test(t.text.replace(/\bpre-session-bands\b/g, ""))) hits.push(`${f}:${t.line} ${t.text.trim().slice(0, 80)}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it("no screen names a fit tier the old way (Likely / Target / Reach / Out of range)", () => {
    // "Target schools" is the saved list, "Reach out" a verb, and the
    // tournament checker's "Out of range" a draw, not a school.
    // Allowed phrases are removed match by match, so "a Reach. Target
    // schools need work." still fails on its "Reach".
    // "Reach 7.67 to stay on the path." is /plan's checkpoint line, in
    // Niran's words (2026-12-14): a verb before a rating, not a tier.
    const ALLOWED = /Target schools|Target-school|Targets start|Reach out|Reach +(?:to stay on the path|and you have hit your goal)/g;
    const hits: string[] = [];
    for (const f of FILES) {
      if (f.startsWith("components/seeded/methodology/tournament-checker-section")) continue;
      for (const t of textsOf(f)) {
        if (t.className) continue;
        const rest = t.text.replace(ALLOWED, "");
        if (/\b(Likely|Reach|Target)\b/.test(rest) || /\bout of range\b/i.test(rest)) {
          hits.push(`${f}:${t.line} ${t.text.trim().slice(0, 80)}`);
        }
      }
    }
    expect(hits).toEqual([]);
  });

  it("the four tier names are Niran's", () => {
    expect(SCHOOL_FIT_BAND_LABEL).toEqual({ likely: "Strong fit", target: "Good match", reach: "Stretch", "out-of-range": "Long shot" });
  });

  it("the school page heading is 'Your chances here'", () => {
    const src = readFileSync("components/seeded/schools/seeded-school-detail.tsx", "utf8");
    expect(src).toMatch(/"Your chances here"/);
  });
});

// Three clearly-fake teams, one of each kind a row can show.
//  - CHECKED: a hand-checked roster with a stored average (utrRange.mean).
//    Its floor, median and top are deliberately different numbers from the
//    average, so a sentence that printed one of them would be caught.
//  - ESTIMATED: no checked roster; `avgRosterUTR` is our estimate.
//  - NO_MEAN: a checked roster stored without an average (a range from before
//    migration 056; none on production). Its row shows the median banded.
const fakeRange = (mean: number | null) => ({ low: 9.1, middle: 10.05, high: 11.4, mean, source: "x", sourceUrl: null, sourceDate: "2026-11-25" });
const CHECKED = { shortName: "Fake U", minCompetitiveUTR: 9.1, avgRosterUTR: 10.05, utrRange: fakeRange(9.97) } as unknown as SchoolLite;
const ESTIMATED = { shortName: "Est U", minCompetitiveUTR: 9, avgRosterUTR: 10.5 } as unknown as SchoolLite;
const NO_MEAN = { shortName: "Old U", minCompetitiveUTR: 9.1, avgRosterUTR: 10.05, utrRange: fakeRange(null) } as unknown as SchoolLite;

// The plan basis is gone (2026-12-12): a goal no longer judges the main label.
const BASES: RatingBasis[] = [{ kind: "estimate", year: 2027 }, { kind: "today" }];
const LABELS = ["likely", "target", "reach", "out-of-range"] as const;
/** Every rating from 7.50 to 11.50, a hundredth apart: all four labels at
 *  both teams, and every threshold crossed. */
const GRID = Array.from({ length: 401 }, (_, i) => (750 + i) / 100);
/** What decided a label before 2026-11-30, and may never be said to again. */
const OLD_DECIDERS = /\b(floor|middle|median|quartile|range)\b/i;
/** A sentence with the judging rating's own parenthesis taken out, so what
 *  is left holds only the gap and the team number. */
// An expected UTR prints at one decimal (as the public site prints it,
// 2026-12-12), a logged rating at two.
const withoutSubject = (sentence: string) => sentence.replace(/\(\d+\.\d{1,2}(?: by summer \d{4})?\)/, "");
const bandFor = (utr: number, school: SchoolLite): SchoolFitBand => classifySchoolFit(fitBasis(utr), school);

describe("fitComparisonSentence — the gap to the team average, then the label (Niran, 2026-11-30)", () => {
  const plan: JudgingRating = { utr: 9.5, basis: { kind: "estimate", year: 2027 } };
  const est: JudgingRating = { utr: 8.9, basis: { kind: "estimate", year: 2027 } };
  const today: JudgingRating = { utr: 9.6, basis: { kind: "today" } };

  it("one sentence per label: the rating fit was judged on, its gap to the team average, the label", () => {
    // The owner's own example.
    expect(fitComparisonSentence(plan, CHECKED, "target")).toBe(
      "Your Recruiting UTR (9.5) is 0.47 below the team average of 9.97. Good match."
    );
    expect(fitComparisonSentence({ ...plan, utr: 10.3 }, CHECKED, "likely")).toBe(
      "Your Recruiting UTR (10.3) is 0.33 above the team average of 9.97. Strong fit."
    );
    expect(fitComparisonSentence({ ...today, utr: 9.97 }, CHECKED, "likely")).toBe(
      "Your UTR (9.97) is at the team average of 9.97. Strong fit."
    );
    expect(fitComparisonSentence(est, CHECKED, "reach")).toBe(
      "Your Recruiting UTR (8.9) is 1.07 below the team average of 9.97. Stretch."
    );
    expect(fitComparisonSentence({ ...est, utr: 8.2 }, CHECKED, "out-of-range", "Avery")).toBe(
      "Avery's Recruiting UTR (8.2) is 1.77 below the team average of 9.97. Long shot."
    );
    expect(fitComparisonSentence(today, CHECKED, "target")).toBe("Your UTR (9.60) is 0.37 below the team average of 9.97. Good match.");
  });

  it("the thresholds a sentence can state: 0.50 is still a Good match, 1.50 still a Stretch", () => {
    const at = (utr: number) => fitComparisonSentence({ utr, basis: { kind: "today" } }, CHECKED, bandFor(utr, CHECKED));
    expect(at(9.96)).toBe("Your UTR (9.96) is 0.01 below the team average of 9.97. Good match.");
    expect(at(9.47)).toBe("Your UTR (9.47) is 0.50 below the team average of 9.97. Good match.");
    expect(at(9.46)).toBe("Your UTR (9.46) is 0.51 below the team average of 9.97. Stretch.");
    expect(at(8.47)).toBe("Your UTR (8.47) is 1.50 below the team average of 9.97. Stretch.");
    expect(at(8.46)).toBe("Your UTR (8.46) is 1.51 below the team average of 9.97. Long shot.");
    expect(GOOD_MATCH_GAP_UTR).toBe(0.5);
    expect(STRETCH_GAP_UTR).toBe(1.5);
  });

  it("an unchecked team: the gap to the ESTIMATED team average, to one decimal, the label marked (est.) and the estimate sentence (Niran, 2026-11-29 / 2026-11-30)", () => {
    expect(FIT_ESTIMATE_SENTENCE).toBe("This label is based on our estimate of the team's average: its roster hasn't been checked.");
    expect(fitComparisonSentence({ ...plan, utr: 10 }, ESTIMATED, "target")).toBe(
      `Your Recruiting UTR (10.0) is 0.50 below the estimated team average of 10.5. Good match (est.). ${FIT_ESTIMATE_SENTENCE}`
    );
    expect(fitComparisonSentence({ ...today, utr: 10.5 }, ESTIMATED, "likely")).toBe(
      `Your UTR (10.50) is at the estimated team average of 10.5. Strong fit (est.). ${FIT_ESTIMATE_SENTENCE}`
    );
    expect(fitComparisonSentence(est, ESTIMATED, "out-of-range")).toBe(
      `Your Recruiting UTR (8.9) is 1.60 below the estimated team average of 10.5. Long shot (est.). ${FIT_ESTIMATE_SENTENCE}`
    );
    // Not banded like a player's rating, and not the guessed floor or the
    // drawn top (avg + (avg − floor) = 12.0).
    for (const band of LABELS) {
      const s = fitComparisonSentence(est, ESTIMATED, band)!;
      expect(s).not.toMatch(/\.xx/);
      expect(s).not.toMatch(/\b9\.0\b|\b12\.0\b/);
    }
    // A `utrRange` of null is an unchecked team too (the catalogue's shape).
    const nullRange = { ...ESTIMATED, utrRange: null } as unknown as SchoolLite;
    expect(fitComparisonSentence(est, nullRange, "out-of-range")).toBe(fitComparisonSentence(est, ESTIMATED, "out-of-range"));
  });

  it("'est.' is on the label exactly when the team is unchecked", () => {
    for (const band of LABELS) {
      expect(fitLabelText(band, true)).toBe(`${SCHOOL_FIT_BAND_LABEL[band]} (est.)`);
      expect(fitLabelText(band, false)).toBe(SCHOOL_FIT_BAND_LABEL[band]);
      for (const basis of BASES) {
        const j = { utr: 9.2, basis };
        expect(fitComparisonSentence(j, ESTIMATED, band)).toContain(`${SCHOOL_FIT_BAND_LABEL[band]} (est.). ${FIT_ESTIMATE_SENTENCE}`);
        expect(fitComparisonSentence(j, ESTIMATED, band)).toMatch(/the estimated team average of 10\.5\./);
        for (const team of [CHECKED, NO_MEAN]) {
          expect(fitComparisonSentence(j, team, band)).not.toMatch(/\(est\.\)|estimated team average|\bour estimate\b/);
        }
      }
    }
  });

  it("GRID: every label × checked / estimated × plan / estimate / today states the gap, the subtraction a reader can do, and classifySchoolFit's label", () => {
    const seen = new Set<string>();
    for (const school of [CHECKED, ESTIMATED]) {
      const team = teamFitNumber(school);
      const estimated = school === ESTIMATED;
      for (const basis of BASES) {
        for (const utr of GRID) {
          const band = bandFor(utr, school);
          seen.add(`${school.shortName}/${basis.kind}/${band}`);
          const s = fitComparisonSentence({ utr, basis }, school, band)!;
          const where = `${school.shortName} ${basis.kind} ${utr}: ${s}`;
          // The gap, the team average and its number, in the one phrasing.
          const m = s.match(/\) is (?:(\d+\.\d{2}) (below|above)|(at)) (the team average|the estimated team average) of (\d+\.\d+)\. /);
          expect(m, where).not.toBeNull();
          const [, size, side, at, noun, teamText] = m!;
          expect(noun, where).toBe(estimated ? "the estimated team average" : "the team average");
          // The team number is the one on the school's row.
          expect(teamText, where).toBe(team.text);
          expect(schoolsListTeamLine(school), where).toBe(`${estimated ? "Team est." : "Team avg"} ${teamText}`);
          // The stated gap is team number − rating, both as printed.
          const stated = at ? 0 : (side === "below" ? 1 : -1) * Number(size);
          expect(Math.round(stated * 100), where).toBe(Math.round(Number(teamText) * 100) - Math.round(Number(formatPlayerUtr(utr)) * 100));
          expect(stated, where).toBe(fitGap(utr, school));
          // The label follows from the stated gap alone, and is the pill's.
          expect(fitBandForGap(stated), where).toBe(band);
          const tail = `. ${fitLabelText(band, estimated)}.${estimated ? ` ${FIT_ESTIMATE_SENTENCE}` : ""}`;
          expect(s.endsWith(tail), where).toBe(true);
          // No floor, middle or range decided it, and nothing grades realism or a pace.
          expect(s, where).not.toMatch(OLD_DECIDERS);
          expect(s, where).not.toMatch(/realistic|\bpace\b|climb|summer before senior year|gets? (you|them) (there|to)/i);
        }
      }
    }
    // Every combination was really exercised.
    expect(seen.size).toBe(2 * BASES.length * LABELS.length);
  });

  it("judged on today's rating (the date has passed), the sentence names no date", () => {
    for (const school of [CHECKED, ESTIMATED]) {
      for (const band of LABELS) {
        expect(fitComparisonSentence(today, school, band)).not.toMatch(/summer|\b20\d\d\b/);
      }
    }
  });

  it("a checked team's sentence prints its average and the gap to it, never its floor, median or top (a player's rating)", () => {
    for (const basis of BASES) {
      for (const utr of GRID) {
        const s = fitComparisonSentence({ utr, basis }, CHECKED, bandFor(utr, CHECKED))!;
        // Beyond the player's own rating: the gap (when there is one) and 9.97. Nothing else.
        const numbers = withoutSubject(s).match(/\d+\.\w+/g) ?? [];
        expect(numbers.at(-1), s).toBe("9.97");
        expect(numbers.length, s).toBe(fitGap(utr, CHECKED) === 0 ? 1 : 2);
      }
    }
  });

  it("a checked roster stored WITHOUT an average: only the side of its banded middle, never an exact gap (a median is one player's rating)", () => {
    expect(teamFitNumber(NO_MEAN)).toEqual({ value: 10.05, kind: "middle", text: "10.xx", noun: "the team average" });
    expect(fitComparisonSentence(today, NO_MEAN, bandFor(9.6, NO_MEAN))).toBe(
      "Your UTR (9.60) is below the middle of the team's roster (10.xx). Good match."
    );
    expect(fitComparisonSentence({ ...today, utr: 10.05 }, NO_MEAN, bandFor(10.05, NO_MEAN))).toBe(
      "Your UTR (10.05) is at or above the middle of the team's roster (10.xx). Strong fit."
    );
    for (const basis of BASES) {
      for (const utr of GRID) {
        const s = fitComparisonSentence({ utr, basis }, NO_MEAN, bandFor(utr, NO_MEAN))!;
        expect(withoutSubject(s), s).not.toMatch(/\d\.\d/);
        expect(s, s).toMatch(new RegExp(`\\(10\\.xx\\)\\. ${SCHOOL_FIT_BAND_LABEL[bandFor(utr, NO_MEAN)]}\\.$`));
      }
    }
  });

  it("no rating or no tier → null (the caller shows its own prompt)", () => {
    expect(fitComparisonSentence(null, CHECKED, "likely")).toBeNull();
    expect(fitComparisonSentence(plan, CHECKED, "unverified")).toBeNull();
    expect(fitComparisonSentence(plan, CHECKED, null)).toBeNull();
  });
});

describe("every other fit explanation states the same gap, and names no floor or middle (Niran, 2026-11-30)", () => {
  const NOW = new Date(2026, 10, 30, 12);
  const full = (s: SchoolLite, slug: string): SchoolLite =>
    ({
      ...s, id: slug, slug, name: s.shortName, city: null, state: "CA", conference: "", division: "D1", gender: "men",
      primaryColor: "", secondaryColor: "", textColor: "", usNewsRanking: 20,
    }) as SchoolLite;
  const TEAMS = [full(CHECKED, "checked"), full(ESTIMATED, "estimated")];
  /** "0.47 below the team average of 9.97" and its two siblings. */
  const GAP_PHRASE = /^(?:\d+\.\d{2} (?:below|above)|at) the (?:estimated )?team average of \d+\.\d+$/;

  it("teamGapPhrase: below / above / at, the estimate named as one", () => {
    expect(teamGapPhrase(9.5, CHECKED)).toBe("0.47 below the team average of 9.97");
    expect(teamGapPhrase(10.27, CHECKED)).toBe("0.30 above the team average of 9.97");
    expect(teamGapPhrase(9.97, CHECKED)).toBe("at the team average of 9.97");
    expect(teamGapPhrase(10, ESTIMATED)).toBe("0.50 below the estimated team average of 10.5");
    expect(teamGapPhrase(9.6, NO_MEAN)).toBe("below the middle of the team's roster (10.xx)");
    expect(teamGapPhrase(10.05, NO_MEAN)).toBe("at or above the middle of the team's roster (10.xx)");
    // 10.6 − 9.6 is 1.00 on screen, never 0.99 or 1.0000000000000002.
    expect(teamGapPhrase(9.6, { avgRosterUTR: 10.6 })).toBe("1.00 below the estimated team average of 10.6");
  });

  it("GRID: teamGapSentence, the /plan target row and today's line under a label all carry teamGapPhrase", () => {
    for (const school of TEAMS) {
      for (const utr of GRID) {
        const phrase = teamGapPhrase(utr, school);
        expect(phrase, `${school.slug} ${utr}`).toMatch(GAP_PHRASE);
        const band = bandFor(utr, school);
        for (const basis of BASES) {
          const judging = { utr, basis };
          const sentence = teamGapSentence(utr, basis, school)!;
          expect(sentence.endsWith(`: ${phrase}`), sentence).toBe(true);
          expect(targetRowGapSentence(judging, school, band)).toBe(`${sentence}.`);
          // Today's own gap is said beside a label judged on another rating.
          const todayUtr = 7.9;
          const todayLine = `You 7.90 today: ${teamGapPhrase(todayUtr, school)}`;
          expect(whyBandGapLines(judging, todayUtr, school)).toEqual(basis.kind === "today" ? [] : [todayLine]);
          for (const text of [sentence, todayLine]) expect(text, text).not.toMatch(OLD_DECIDERS);
        }
      }
    }
  });

  it("GRID: explainSchoolFit's summary is today's rating and its gap; the gap field is the same number", () => {
    for (const school of TEAMS) {
      for (const utr of GRID) {
        const ex = explainSchoolFit(utr, school, { graduationYear: 2029, now: NOW });
        expect(ex.band, `${school.slug} ${utr}`).toBe(bandFor(utr, school));
        expect(ex.summary).toBe(`You're ${formatPlayerUtr(utr)} today, ${teamGapPhrase(utr, school)}.`);
        expect(ex.gap).toBe(fitGap(utr, school));
        expect(ex.summary, ex.summary).not.toMatch(OLD_DECIDERS);
      }
    }
    expect(explainSchoolFit(8.2, TEAMS[0], { graduationYear: 2029, now: NOW, subjectName: "Avery" }).summary).toBe(
      "Avery is 8.20 today, 1.77 below the team average of 9.97."
    );
  });

  it("'What would move it' goes one label up, at the rating that label starts at: exact for a checked average, 'est.' for an estimate", () => {
    const next = (utr: number, school: SchoolLite) =>
      explainSchoolFit(utr, school, { graduationYear: 2029, now: NOW, band: bandFor(utr, school) }).nextBand;
    const [checked, estimated] = TEAMS;
    // Long shot → Stretch at average − 1.5; Stretch → Good match at average − 0.5; Good match → Strong fit at the average.
    expect(next(8.2, checked)).toMatchObject({ targetBand: "reach", utrNeeded: 8.47, line: "8.47", gap: 0.27 });
    expect(next(8.2, checked)!.message).toBe("Reaching 8.47 by Aug 1, 2028 would make this a Stretch for you.");
    expect(next(8.9, checked)).toMatchObject({ targetBand: "target", utrNeeded: 9.47, line: "9.47", gap: 0.57 });
    expect(next(8.9, checked)!.message).toBe("Reaching 9.47 by Aug 1, 2028 would make this a Good match for you.");
    expect(next(9.5, checked)).toMatchObject({ targetBand: "likely", utrNeeded: 9.97, line: "9.97", gap: 0.47 });
    expect(next(9.5, checked)!.message).toBe("Reaching 9.97 by Aug 1, 2028 would make this a Strong fit for you.");
    expect(next(9.97, checked)).toBeNull(); // already a Strong fit
    // An unchecked team: the line is an estimate, one decimal, labelled.
    expect(next(8.2, estimated)!.message).toBe("Reaching est. 9.0 by Aug 1, 2028 would make this a Stretch for you.");
    expect(next(9.2, estimated)!.message).toBe("Reaching est. 10.0 by Aug 1, 2028 would make this a Good match for you.");
    expect(next(10.2, estimated)!.message).toBe("Reaching est. 10.5 by Aug 1, 2028 would make this a Strong fit for you.");
  });

  it("GRID: the line a next-step names really is where that label starts, and the message names no floor or middle", () => {
    const ONE_UP: Record<SchoolFitBand, SchoolFitBand | null> = { "out-of-range": "reach", reach: "target", target: "likely", likely: null };
    for (const school of TEAMS) {
      for (const utr of GRID) {
        const band = bandFor(utr, school);
        const nb = explainSchoolFit(utr, school, { graduationYear: 2029, now: NOW }).nextBand;
        if (ONE_UP[band] == null) {
          expect(nb, `${school.slug} ${utr}`).toBeNull();
          continue;
        }
        expect(nb!.targetBand, `${school.slug} ${utr}`).toBe(ONE_UP[band]);
        // Reaching exactly the line gives the label; a hundredth less does not.
        expect(bandFor(nb!.utrNeeded, school)).toBe(nb!.targetBand);
        expect(bandFor(Math.round(nb!.utrNeeded * 100 - 1) / 100, school)).toBe(band);
        expect(nb!.message).toContain(`Reaching ${nb!.line} by `);
        expect(nb!.message).toContain(`would make this a ${SCHOOL_FIT_BAND_LABEL[nb!.targetBand]} for you.`);
        expect(nb!.line.startsWith("est. ")).toBe(school.slug === "estimated");
        expect(Number(nb!.line.replace("est. ", ""))).toBe(nb!.utrNeeded);
        expect(nb!.message, nb!.message).not.toMatch(OLD_DECIDERS);
      }
    }
  });
});

describe("the school page: college players as whole numbers, nothing 'Not tracked'", () => {
  it("the U.S. News line is printed only when there is a rank (its null text says 'not tracked')", () => {
    const src = readFileSync("components/seeded/schools/seeded-school-detail.tsx", "utf8");
    const calls = [...src.matchAll(/academicRankSentence\(/g)];
    expect(calls).toHaveLength(1);
    expect(src).toMatch(/school\.usNewsRanking !== null \? \(\s*<p[^>]*>\{academicRankSentence\(school\.usNewsRanking\)\}/);
  });

  it("the roster loader hands the page only toRosterPlayer's output", () => {
    const src = readFileSync("lib/db/roster.ts", "utf8");
    expect(src).toMatch(/return \{ players: sortRoster\(players\)\.map\(toRosterPlayer\), staff: members \};/);
    expect(src).toMatch(/export async function loadProgramRosterPage\([^)]*\): Promise<ProgramRosterPage>/);
    expect(src).toMatch(/players: RosterPlayer\[\];/);
    expect(src).not.toMatch(/hometown/);
  });

  it("the roster table has no Hometown column and prints the whole number with a profile link", () => {
    const src = readFileSync("components/seeded/schools/school-roster.tsx", "utf8");
    expect(src).not.toMatch(/hometown/i);
    expect(src).toMatch(/\{p\.utrWhole\}\.xx/);
    expect(src).toMatch(/target="_blank"/);
    expect(src).not.toMatch(/toFixed\(/);
  });

  it("no school screen prints 'Not tracked' / 'Location not tracked' for a school field", () => {
    for (const f of [
      "components/seeded/schools/seeded-school-detail.tsx",
      "components/seeded/schools/school-roster.tsx",
      "components/seeded/schools/seeded-schools-browser.tsx",
      "components/seeded/onboarding/seeded-pre-auth-onboarding.tsx",
    ]) {
      const hits = textsOf(f).filter((t) => /Location not tracked|Cost and aid: Not tracked/.test(t.text));
      expect(hits, f).toEqual([]);
    }
    const detail = textsOf("components/seeded/schools/seeded-school-detail.tsx").filter((t) => /^Not tracked$/.test(t.text.trim()));
    expect(detail).toEqual([]);
  });
});

// The team numbers a visitor may read exactly, and the ones they may not
// (Niran, 2026-11-27 and 2026-11-29). A team's AVERAGE (`utrRange.mean`,
// the mean of the reliable ratings, team_ranges.mean/056) prints to two
// decimals through formatTeamAverage: a mean is no one player's rating. The
// floor, middle and top each equal one player's rating, as does every roster
// rating, so they print as whole numbers only.
//
// Since Niran, 2026-11-30 the average also decides every label, so two more
// things print exactly, both read from the average and nothing else: the gap
// to it ("0.47 below the team average of 9.97", teamGapPhrase) and the rating
// a label starts at (the average minus 0, 0.5 or 1.5: "9.47", labelStartsAt).
// The floor, the middle (median) and the top still never print exactly, and
// neither does a gap to one.
//
// A player formatter given a team value.
const TEAM_ARG = /(range\.(min|max)|minCompetitiveUTR|avgRosterUTR|utrRange|targetFloor|\b(low|high|median)!|utrNeeded|\bfloor\b)/;
const PLAYER_FORMATTER_CALL = /(formatUtrEstimate|formatPlayerUtr|formatTargetUtr)\(([^()]*)\)/g;
// A floor/middle/top formatted to decimals.
const TEAM_LINE_TO_FIXED = /(minCompetitiveUTR|avgRosterUTR|range\.(min|max)|utrRange\??\.(low|middle|high)|\b(low|high|median)!?|targetFloor)\)?\.toFixed\(/g;
// A raw floor/middle/top dropped straight into text.
// (`low={range.min}` is a prop for the range bar, which bands it itself.)
const TEAM_LINE_RAW = /(?<![=])\$?\{\s*(range\.(min|max)|(school|s)\.(minCompetitiveUTR|avgRosterUTR)|(school|s)\.utrRange\??\.(low|middle|high)|(low|high|median)!?)\s*\}/g;
// An exact GAP to a floor, middle or top: a subtraction with one of them on
// either side, printed to decimals ("(utr - s.minCompetitiveUTR).toFixed(2)",
// "Math.abs(school.avgRosterUTR - utr).toFixed(1)"). The gap to the AVERAGE
// is the only one a screen may print, and it goes through fitGap.
const TEAM_LINE_GAP_TO_FIXED = /\([^()]*\b(minCompetitiveUTR|avgRosterUTR|utrRange\??\.(low|middle|high)|range\.(min|max))\b[^()]*\)\.toFixed\(/g;
// The exact formatter, and the only argument it may take: a mean.
const TEAM_AVERAGE_CALL = /formatTeamAverage\(([^()]*)\)/g;
const MEAN_ARG = /\bmean\b/;
const NOT_A_MEAN = /(low|high|middle|median|min|max|minCompetitiveUTR|avgRosterUTR|targetFloor|utrWhole|\butr\b|currentUTR|currentUtr|\byou\b|judging)/;
// The one-decimal estimate formatter (Niran, 2026-11-29), and the only
// arguments it may take: the legacy catalog's two estimate fields. Never a
// checked team's floor, middle, top or mean, and never a player's rating.
const TEAM_ESTIMATE_CALL = /(?<!function )formatTeamEstimate\(([^()]*)\)/g; // calls, not the declaration
// (The range bar's `estimatedFloor/Middle/Top` are its low/median/high
// props only when the team is unchecked; the test below pins that.)
const ESTIMATE_ARG = /\b(avgRosterUTR|minCompetitiveUTR|estimated(Floor|Middle|Top|Line|Needed))\b/;
const NOT_AN_ESTIMATE = /(utrRange|\bmean\b|\b(low|high|middle|median|min|max)\b|range\.|targetFloor|utrWhole|\butr\b|currentUTR|currentUtr|\byou\b|judging)/;

// THE LABEL LINES (Niran, 2026-11-30). The rating a label starts at is the
// team number minus 0, 0.5 or 1.5, printed at the team number's own
// precision. That is ONE expression, in lib/school-fit.ts labelStartsAt,
// whose local `utr` is that line: never a player's rating, never a floor,
// middle or top. It is taken out of the scan by its exact text and pinned
// below, in source and in behaviour, so any other `formatTeamAverage(utr)` or
// `formatTeamEstimate(utr)` still fails the build.
const LABEL_LINE_FILE = "lib/school-fit.ts";
const LABEL_LINE_EXPR =
  'team.kind === "average" ? formatTeamAverage(utr) : team.kind === "estimate" ? `est. ${formatTeamEstimate(utr)}` : formatTeamUtr(utr)';

/** The checks above over one source text (comments stripped). */
function teamNumberHits(src: string, file = "<snippet>"): string[] {
  const hits: string[] = [];
  const code = src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  for (const m of code.matchAll(PLAYER_FORMATTER_CALL)) {
    if (TEAM_ARG.test(m[2])) hits.push(`${file}: ${m[0]}`);
  }
  for (const m of code.matchAll(TEAM_LINE_TO_FIXED)) hits.push(`${file}: ${m[0]}`);
  for (const m of code.matchAll(TEAM_LINE_GAP_TO_FIXED)) {
    // One hit per expression: "(utr - s.avgRosterUTR).toFixed(" is already
    // TEAM_LINE_TO_FIXED's when the team line is the last operand.
    if (!hits.some((h) => m[0].endsWith(h.slice(file.length + 2)))) hits.push(`${file}: ${m[0]}`);
  }
  for (const m of code.matchAll(TEAM_LINE_RAW)) hits.push(`${file}: ${m[0]}`);
  for (const m of code.matchAll(TEAM_AVERAGE_CALL)) {
    if (!MEAN_ARG.test(m[1]) || NOT_A_MEAN.test(m[1])) hits.push(`${file}: ${m[0]}`);
  }
  for (const m of code.matchAll(TEAM_ESTIMATE_CALL)) {
    if (!ESTIMATE_ARG.test(m[1]) || NOT_AN_ESTIMATE.test(m[1])) hits.push(`${file}: ${m[0]}`);
  }
  return hits;
}

describe("team numbers print as whole numbers only, except the average and what is read from it (Niran, 2026-11-27 / 2026-11-29 / 2026-11-30)", () => {
  it("formatTeamUtr: 12.37 → '12.xx'", () => {
    expect(formatTeamUtr(12.37)).toBe("12.xx");
    expect(formatTeamUtr(12)).toBe("12.xx");
    expect(formatTeamUtr(9.999)).toBe("9.xx");
  });

  it("the Schools list's one line: 'Team avg 13.07' for a checked roster, 'Team est. 10.5' for an unchecked team's estimate (Niran, 2026-11-29)", () => {
    expect(schoolsListTeamLine({ avgRosterUTR: 13.34, utrRange: { low: 12.94, middle: 13.34, high: 13.86, mean: 13.07, source: "x", sourceUrl: null, sourceDate: "2026-11-25" } })).toBe("Team avg 13.07");
    // No checked roster: our own estimate, one decimal, labelled. Not banded
    // like a player's rating, because it is not one.
    expect(schoolsListTeamLine({ avgRosterUTR: 10.5 })).toBe("Team est. 10.5");
    expect(schoolsListTeamLine({ avgRosterUTR: 12.6, utrRange: undefined })).toBe("Team est. 12.6");
    expect(schoolsListTeamLine({ avgRosterUTR: 10.46 })).toBe("Team est. 10.5");
    // A checked roster with no stored mean: the median is one player's
    // rating, so it stays a whole number.
    expect(schoolsListTeamLine({ avgRosterUTR: 12.6, utrRange: { low: 11, middle: 12.6, high: 14, mean: null, source: "x", sourceUrl: null, sourceDate: "2026-11-25" } })).toBe("Team 12.xx");
  });

  it("formatTeamEstimate: an unchecked team's estimate prints to one decimal", () => {
    expect(formatTeamEstimate(10.5)).toBe("10.5");
    expect(formatTeamEstimate(10.46)).toBe("10.5");
    expect(formatTeamEstimate(9)).toBe("9.0");
  });

  it("formatTeamAverage: the mean prints exactly, to two decimals", () => {
    expect(formatTeamAverage(11.4249)).toBe("11.42");
    expect(formatTeamAverage(13.39)).toBe("13.39");
    expect(formatTeamAverage(9)).toBe("9.00");
  });

  it("the guard allows the exact team average and still fails an exact floor, top, middle or player rating", () => {
    expect(teamNumberHits("formatTeamAverage(s.utrRange.mean)")).toEqual([]);
    expect(teamNumberHits("formatTeamAverage(school.utrRange.mean)")).toEqual([]);
    expect(teamNumberHits("formatTeamAverage(RANGE_EXAMPLE.mean)")).toEqual([]);
    expect(teamNumberHits("formatTeamAverage(mean)")).toEqual([]);
    for (const bad of [
      "formatTeamAverage(range.min)", // the floor
      "formatTeamAverage(range.max)", // the top
      "formatTeamAverage(s.utrRange.high)",
      "formatTeamAverage(school.minCompetitiveUTR)",
      "formatTeamAverage(s.avgRosterUTR)", // the median
      "formatTeamAverage(low!)",
      "formatTeamAverage(p.utr)", // a player's rating
      "formatTeamAverage(player.currentUTR)",
      "`${school.utrRange.high}`",
      "school.utrRange.low.toFixed(2)",
      "formatPlayerUtr(school.minCompetitiveUTR)",
      // Outside labelStartsAt's one pinned expression, a bare `utr` is a
      // player's rating to the guard.
      "formatTeamAverage(utr)",
      // An exact gap to the floor, the median or the top, either way round.
      "(utr - school.minCompetitiveUTR).toFixed(2)",
      "(school.minCompetitiveUTR - utr).toFixed(2)",
      "Math.abs(s.avgRosterUTR - judging.utr).toFixed(1)",
      "(school.utrRange.high - utr).toFixed(2)",
      "(range.min - you).toFixed(2)",
    ]) {
      expect(teamNumberHits(bad), bad).toHaveLength(1);
    }
  });

  it("the guard allows formatTeamEstimate only on the legacy estimate fields, never a checked number or a player's rating", () => {
    expect(teamNumberHits("formatTeamEstimate(school.avgRosterUTR)")).toEqual([]);
    expect(teamNumberHits("formatTeamEstimate(s.minCompetitiveUTR)")).toEqual([]);
    expect(teamNumberHits("formatTeamEstimate(estimatedFloor!)")).toEqual([]);
    for (const bad of [
      "formatTeamEstimate(s.utrRange.mean)", // a checked team's mean
      "formatTeamEstimate(mean)",
      "formatTeamEstimate(range.min)", // the floor
      "formatTeamEstimate(s.utrRange.low)",
      "formatTeamEstimate(low!)",
      "formatTeamEstimate(high!)",
      "formatTeamEstimate(median!)",
      "formatTeamEstimate(p.utr)", // a player's rating
      "formatTeamEstimate(player.currentUTR)",
      "formatTeamEstimate(judgingUtr)",
      "formatTeamEstimate(utr)",
    ]) {
      expect(teamNumberHits(bad), bad).toHaveLength(1);
    }
  });

  it("the range bar's estimated lines are its props only for an unchecked team, and the tooltip labels them 'est.' (Niran, 2026-11-29)", () => {
    const src = readFileSync("components/seeded/ui/range-bar.tsx", "utf8");
    expect(src).toMatch(/const estimatedFloor = checked \? null : low;/);
    expect(src).toMatch(/const estimatedMiddle = checked \? null : median;/);
    expect(src).toMatch(/const estimatedTop = checked \? null : high;/);
    expect(src).toMatch(/Floor est\. \{formatTeamEstimate\(estimatedFloor!\)\} · Average est\. \{formatTeamEstimate\(estimatedMiddle!\)\}/);
    expect(src).toMatch(/Floor \{formatTeamUtr\(low!\)\} · Middle \{formatTeamUtr\(median!\)\}/);
  });

  it("the range bar's line is an estimate only for an unchecked team, and it is the bar's alone (2026-11-29 / 2026-11-30)", () => {
    const copy = readFileSync("lib/fit-copy.ts", "utf8");
    expect(copy).toMatch(/const estimatedLine = estimated \? line : null;/);
    // teamLineRelation serves the range bar tooltip only: private to
    // lib/fit-copy.ts, one call, and `estimated` decided from the team itself.
    expect(copy).not.toMatch(/export function teamLineRelation/);
    const calls = copy.match(/teamLineRelation\((?!\s*rating)[^;]*?\)(?=[`;,\n}])/g) ?? [];
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatch(/!input\.checked\)/);
    for (const f of FILES.filter((x) => x !== "lib/fit-copy.ts")) {
      expect(readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ""), f).not.toMatch(/teamLineRelation\(/);
    }
  });

  it("the team number a label is judged on is read through the row's own formatter: estimate, average, or the banded median", () => {
    const src = readFileSync("lib/school-fit.ts", "utf8");
    const fn = src.slice(src.indexOf("export function teamFitNumber("), src.indexOf("function hundredths("));
    // Unchecked → the estimate; a stored mean → the average; else the median, banded.
    expect(fn).toMatch(/if \(!school\.utrRange\) \{\s*const text = formatTeamEstimate\(school\.avgRosterUTR\);\s*return \{ value: Number\(text\), kind: "estimate", text, noun: ESTIMATED_AVERAGE_NOUN \};/);
    expect(fn).toMatch(/const mean = school\.utrRange\.mean;\s*if \(mean != null\) \{\s*const text = formatTeamAverage\(mean\);\s*return \{ value: Number\(text\), kind: "average", text, noun: school\.utrRange\.lineup \? LINEUP_AVERAGE_NOUN : TEAM_AVERAGE_NOUN \};/);
    expect(fn).toMatch(/return \{ value: school\.avgRosterUTR, kind: "middle", text: formatTeamUtr\(school\.avgRosterUTR\), noun: TEAM_AVERAGE_NOUN \};/);
    expect(teamFitNumber(CHECKED)).toEqual({ value: 9.97, kind: "average", text: "9.97", noun: "the team average" });
    expect(teamFitNumber(ESTIMATED)).toEqual({ value: 10.5, kind: "estimate", text: "10.5", noun: "the estimated team average" });
    expect(teamFitNumber({ avgRosterUTR: 10.46 })).toEqual({ value: 10.5, kind: "estimate", text: "10.5", noun: "the estimated team average" });
    expect(teamFitNumber(NO_MEAN)).toEqual({ value: 10.05, kind: "middle", text: "10.xx", noun: "the team average" });
  });

  it("the label lines: exact only when read from a checked average, 'est.' from an estimate, banded from a median (Niran, 2026-11-30)", () => {
    const src = readFileSync(LABEL_LINE_FILE, "utf8");
    const fn = src.slice(src.indexOf("export function labelStartsAt("), src.indexOf("function computeNextBandChange("));
    // The line is the team number minus the label's 0 / 0.5 / 1.5, and its
    // precision follows the KIND of team number, in that one expression.
    expect(fn).toMatch(/const team = teamFitNumber\(school\);/);
    expect(fn).toMatch(/const utr = \(hundredths\(team\.value\) - Math\.round\(LABEL_STARTS_BELOW\[band\] \* 100\)\) \/ 100;/);
    expect(fn.split(LABEL_LINE_EXPR)).toHaveLength(2);
    expect(src.split(LABEL_LINE_EXPR)).toHaveLength(2);
    expect(src).toMatch(/const LABEL_STARTS_BELOW: [^=]*= \{\s*likely: 0,\s*target: GOOD_MATCH_GAP_UTR,\s*reach: STRETCH_GAP_UTR,\s*\};/);

    const lines = (school: SchoolLite) => (["likely", "target", "reach"] as const).map((band) => labelStartsAt(band, school));
    // A checked average of 9.97 (floor 9.1, median 10.05, top 11.4).
    expect(lines(CHECKED)).toEqual([{ utr: 9.97, text: "9.97" }, { utr: 9.47, text: "9.47" }, { utr: 8.47, text: "8.47" }]);
    // Our estimate: one decimal, labelled.
    expect(lines(ESTIMATED)).toEqual([{ utr: 10.5, text: "est. 10.5" }, { utr: 10, text: "est. 10.0" }, { utr: 9, text: "est. 9.0" }]);
    // A median: whole numbers only, whichever label.
    expect(lines(NO_MEAN).map((l) => l.text)).toEqual(["10.xx", "9.xx", "8.xx"]);
    for (const l of lines(NO_MEAN)) expect(l.text).not.toMatch(/\d\.\d/);
  });

  it("an exact gap is only ever a gap to the average: a roster without one says the side, and nothing prints its floor, median or top", () => {
    const src = readFileSync("lib/school-fit.ts", "utf8");
    const fn = src.slice(src.indexOf("export function teamGapPhrase("), src.indexOf("const LABEL_STARTS_BELOW"));
    // The median case returns before any number is formatted.
    expect(fn.indexOf('if (team.kind === "middle")')).toBeGreaterThan(-1);
    expect(fn.indexOf('if (team.kind === "middle")')).toBeLessThan(fn.indexOf(".toFixed("));
    for (const utr of GRID) {
      expect(teamGapPhrase(utr, NO_MEAN), `${utr}`).toMatch(/^(below|at or above) the middle of the team's roster \(10\.xx\)$/);
      // A checked average: the gap and 9.97, never 9.1 / 10.05 / 11.4.
      const numbers = teamGapPhrase(utr, CHECKED).match(/\d+\.\d+/g)!;
      expect(numbers.at(-1), `${utr}`).toBe("9.97");
      expect(numbers.length, `${utr}`).toBe(fitGap(utr, CHECKED) === 0 ? 1 : 2);
    }
  });

  it("no file formats a team's floor, middle, top or a gap to one any other way, and formatTeamAverage only ever takes a mean", () => {
    const hits: string[] = [];
    // The owner-only admin page and the catalog import tooling work with the
    // exact figures on purpose; no visitor reads them.
    for (const f of FILES.filter((x) => !x.startsWith("components/admin/") && !x.startsWith("lib/catalog/"))) {
      let src = readFileSync(f, "utf8");
      if (f === LABEL_LINE_FILE) {
        // labelStartsAt's one expression (pinned above), and only that one.
        const parts = src.split(LABEL_LINE_EXPR);
        expect(parts).toHaveLength(2);
        src = parts.join("LABEL_LINE");
      }
      hits.push(...teamNumberHits(src, f));
    }
    expect(hits).toEqual([]);
  });

  it("the team-average screens print it with formatTeamAverage (Schools list and compare, school page, roster tile, range bar)", () => {
    for (const f of [
      "components/seeded/ui/range-bar.tsx",
      "components/seeded/schools/seeded-schools-browser.tsx",
      "components/seeded/methodology/seeded-methodology-view.tsx",
      "app/schools/[slug]/page.tsx",
      "lib/fit-copy.ts",
    ]) {
      expect(readFileSync(f, "utf8"), f).toMatch(/formatTeamAverage\(/);
    }
    // The pre-auth table prints its team numbers through the one caption
    // (teamRangeCaption, which calls formatTeamAverage), so a team with a
    // lineup average and no roster gets no range there either (2026-12-14).
    expect(readFileSync("components/seeded/onboarding/seeded-pre-auth-onboarding.tsx", "utf8")).toMatch(/teamRangeCaption\(/);
    // The school page, Plan's target list and the pre-auth table hand the
    // range bar the mean so its tooltip prints it.
    for (const f of [
      "components/seeded/schools/seeded-school-detail.tsx",
      "components/seeded/schools/seeded-schools-browser.tsx",
      "components/seeded/roadmap/target-schools-list.tsx",
      "components/seeded/onboarding/seeded-pre-auth-onboarding.tsx",
    ]) {
      expect(readFileSync(f, "utf8"), f).toMatch(/mean=\{(s|school)\.utrRange\?\.mean\}/);
    }
  });

  it("the team-number screens band the floor and top (formatTeamUtr, or the captions built on it)", () => {
    for (const f of [
      "lib/fit-copy.ts",
      "lib/school-fit.ts",
      "components/seeded/ui/range-bar.tsx",
      "components/seeded/schools/seeded-schools-browser.tsx",
      "components/seeded/schools/seeded-school-detail.tsx",
      "components/seeded/onboarding/seeded-pre-auth-onboarding.tsx",
      "app/schools/[slug]/page.tsx",
    ]) {
      expect(readFileSync(f, "utf8"), f).toMatch(/formatTeamUtr(Range)?\(|teamRangeCaption\(|rangeCaption\(/);
    }
    // /family's dashboard prints no floor or top any more (Niran, 2026-11-30):
    // its one team number is where a Good match starts, read through
    // labelStartsAt, so it is exact, "est." or banded by the same rule.
    const family = readFileSync("lib/parent-dashboard.ts", "utf8");
    expect(family).toMatch(/const start = labelStartsAt\("target", s\);/);
    expect(family).not.toMatch(/minCompetitiveUTR|targetFloor/);
  });

  it("a floor and top with the same whole number print once: 'Team 8.xx', never '8.xx–8.xx' (Niran, 2026-11-29)", () => {
    expect(formatTeamUtrRange(8.1, 8.9)).toBe("8.xx");
    expect(formatTeamUtrRange(9.1, 11.5)).toBe("9.xx\u201311.xx");
    expect(teamRangeCaption({ min: 8.2, max: 8.7 })).toBe("Team 8.xx");
    expect(teamRangeCaption({ min: 8.2, max: 8.7 }, 8.45)).toBe("Team 8.xx · average 8.45");
    expect(teamRangeCaption({ min: 8.2, max: 9.7 })).toBe("Team 8.xx\u20139.xx");
    // No hand-built "formatTeamUtr(min)–formatTeamUtr(max)" pair is left to repeat a number.
    for (const f of ["lib/fit-copy.ts", "components/seeded/onboarding/seeded-pre-auth-onboarding.tsx", "components/seeded/schools/seeded-school-detail.tsx"]) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(/formatTeamUtr\([^)]*\)\}(–|\\u2013)\$\{formatTeamUtr\(/);
    }
  });
});

describe("the /plan target row names the next tier and its line, no pace verdict (D2, 2026-11-30)", () => {
  it("' · {Tier} at {line}': exact for a checked average, 'est.' for an estimate, banded for a roster without an average", async () => {
    const { nextTierSuffix } = await import("./fit-copy");
    expect(nextTierSuffix({ targetBand: "likely", line: "9.97" })).toBe(" · Strong fit at 9.97");
    expect(nextTierSuffix({ targetBand: "target", line: "est. 10.0" })).toBe(" · Good match at est. 10.0");
    expect(nextTierSuffix({ targetBand: "reach", line: "8.47" })).toBe(" · Stretch at 8.47");
    expect(nextTierSuffix({ targetBand: "likely", line: "10.xx" })).toBe(" · Strong fit at 10.xx");
    // The line it is handed is labelStartsAt's, through explainSchoolFit.
    const school = { ...CHECKED, id: "c", slug: "c", name: "Fake U", state: "CA", division: "D1", gender: "men", usNewsRanking: 20 } as SchoolLite;
    const nb = explainSchoolFit(8.9, school, { graduationYear: 2029, now: new Date(2026, 10, 30, 12) }).nextBand!;
    expect(nextTierSuffix(nb)).toBe(` · Good match at ${labelStartsAt("target", school).text}`);
    expect(nextTierSuffix(nb)).toBe(" · Good match at 9.47");
    const src = readFileSync("components/seeded/roadmap/target-schools-list.tsx", "utf8");
    expect(src).not.toMatch(/won't realistically close|could realistically close/);
    expect(src).toMatch(/nextTierSuffix\(explanation\.nextBand\)/);
  });
});

describe("below a Good match, the next step never grades a pace: the label decides realism (D2; verifier, PR #104)", () => {
  // Repro (under the floor rule of the day): no history, today 7.0, class of
  // 2030, an estimate of about 9.5 → Long shot, beside "The pace that takes
  // is within our planning limit" and "Good match by …: within the pace we
  // plan with". And the reverse: Stretch rows read "more than our planning
  // limit" with "Consider instead" alternatives, the same next step as a Long
  // shot. The labels are read from the gap to the team average now (Niran,
  // 2026-11-30); the next step still only names a line, a date and a label.
  const VERDICT = /within|well within|planning limit|realistic|beyond the pace|there's room/i;
  // "a stretch: right at our planning limit" was a verdict; "a Stretch" is
  // the label one step up from a Long shot. Case tells them apart.
  const STRETCH_AS_VERDICT = /\bstretch\b/;
  const NOW = new Date(2026, 10, 30, 12);
  /** `team` is the number on the row: a checked roster's average, our
   *  estimate, or (no stored average) a checked roster's median. */
  const mk = (slug: string, team: number, kind: "avg" | "est" | "median"): SchoolLite =>
    ({
      id: slug, slug, name: slug, shortName: slug, city: null, state: "CA", conference: "", division: "D1", gender: "men",
      primaryColor: "", secondaryColor: "", textColor: "", usNewsRanking: 20,
      minCompetitiveUTR: Math.round((team - 0.9) * 100) / 100,
      avgRosterUTR: kind === "avg" ? Math.round((team + 0.08) * 100) / 100 : team,
      utrRange:
        kind === "est"
          ? null
          : {
              low: Math.round((team - 0.9) * 100) / 100, middle: kind === "avg" ? Math.round((team + 0.08) * 100) / 100 : team,
              high: Math.round((team + 1.4) * 100) / 100, mean: kind === "avg" ? team : null,
              source: "x", sourceUrl: null, sourceDate: "2026-11-25",
            },
    }) as unknown as SchoolLite;
  const ALT = { ...mk("alt", 5, "est"), shortName: "Alt" } as SchoolLite;
  const teamNumbers = Array.from({ length: 41 }, (_, i) => Math.round((7 + i * 0.15) * 100) / 100);
  const schools = teamNumbers.flatMap((t) => [mk(`a${t}`, t, "avg"), mk(`e${t}`, t, "est"), mk(`m${t}`, t, "median")]);
  const ONE_UP: Record<SchoolFitBand, SchoolFitBand | null> = { "out-of-range": "reach", reach: "target", target: "likely", likely: null };
  // Logged history no longer moves the number (the shared rule reads today's
  // rating only), and a saved goal judges only its own second line.
  const players = [
    { name: "class of 2030", goalUtr: null as number | null, graduationYear: 2030 },
    { name: "class of 2029", goalUtr: null, graduationYear: 2029 },
    { name: "goal 9.0", goalUtr: 9.0, graduationYear: 2029 },
    { name: "summer passed", goalUtr: null, graduationYear: 2027 },
  ];

  for (const p of players) {
    it(`${p.name}: no next step or suffix grades a pace; it goes one label up; alternatives only on Long shots`, async () => {
      const { buildFitReport } = await import("./fit");
      const { nextTierSuffix } = await import("./fit-copy");
      const report = buildFitReport({
        currentUtr: 7.0, graduationYear: p.graduationYear, gender: "male", schools, goalUtr: p.goalUtr, now: NOW,
      })!;
      let below = 0;
      for (const s of schools) {
        const band = report.bandBySlug.get(s.slug)!;
        // The report's label is the one rule on the report's rating.
        expect(band, s.slug).toBe(bandFor(report.utr.value, s));
        const ex = explainSchoolFit(7.0, s, {
          graduationYear: p.graduationYear, now: NOW, band, estimate: report.utr, catalog: [s, ALT],
        });
        // A roster judged on its median (no stored average) has no line a
        // screen may print, so it names no next step (verifier, 2026-11-30).
        if (band === "likely" || teamFitNumber(s).kind === "middle") expect(ex.nextBand, s.slug).toBeNull();
        else {
          below++;
          expect(ex.nextBand, s.slug).not.toBeNull();
          expect(ex.nextBand!.targetBand, s.slug).toBe(ONE_UP[band]);
          expect(ex.nextBand!.line, s.slug).toBe(labelStartsAt(ex.nextBand!.targetBand as Exclude<SchoolFitBand, "out-of-range">, s).text);
          for (const text of [ex.nextBand!.message, nextTierSuffix(ex.nextBand!)]) {
            expect(text, s.slug).not.toMatch(VERDICT);
            expect(text, s.slug).not.toMatch(STRETCH_AS_VERDICT);
            expect(text, s.slug).toContain(SCHOOL_FIT_BAND_LABEL[ex.nextBand!.targetBand]);
            expect(text, s.slug).not.toMatch(/\b(floor|middle|median|quartile)\b/i);
          }
          // A median's line is banded; an average's or an estimate's is not.
          expect(/\.xx/.test(ex.nextBand!.line), s.slug).toBe(s.slug.startsWith("m"));
          expect(ex.nextBand!.line.startsWith("est. "), s.slug).toBe(s.slug.startsWith("e"));
        }
        expect(ex.unreachable, `${s.slug} ${band}`).toBe(band === "out-of-range");
        if (band !== "out-of-range") expect(ex.alternatives, s.slug).toEqual([]);
        else expect(ex.alternatives.map((a) => a.slug), s.slug).toEqual(["alt"]);
      }
      expect(below).toBeGreaterThan(0);
      expect(report.counts.target, "the grid has Good matches").toBeGreaterThan(0);
      expect(report.counts.reach, "the grid has Stretches").toBeGreaterThan(0);
      expect(report.counts.outOfRange, "the grid has Long shots").toBeGreaterThan(0);
    });
  }
});
