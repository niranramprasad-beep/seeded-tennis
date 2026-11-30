// The words a player reads about fit (Niran, 2026-11-27): no "band" on any
// screen, the four tiers named Safe bet / Good match / Stretch / Long shot,
// every explanation said as the real comparison, and a college player's UTR
// only ever a whole number on the school page. Clearly-fake data only.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { SCHOOL_FIT_BAND_LABEL } from "./school-fit";
import { fitComparisonSentence, schoolsListTeamLine, teamRangeCaption, type JudgingRating } from "./fit-copy";
import type { SchoolLite } from "./types";
import { formatTeamAverage, formatTeamEstimate, formatTeamUtr, formatTeamUtrRange } from "./utils";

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
    const ALLOWED = /Target schools|Target-school|Targets start|Reach out/g;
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
    expect(SCHOOL_FIT_BAND_LABEL).toEqual({ likely: "Safe bet", target: "Good match", reach: "Stretch", "out-of-range": "Long shot" });
  });

  it("the school page heading is 'Your chances here'", () => {
    const src = readFileSync("components/seeded/schools/seeded-school-detail.tsx", "utf8");
    expect(src).toMatch(/"Your chances here"/);
  });
});

describe("fitComparisonSentence — the real comparison, said plainly", () => {
  const checked = {
    shortName: "Fake U", minCompetitiveUTR: 10.4, avgRosterUTR: 11, utrRange: { low: 10.4, middle: 11, high: 12.1 },
  } as unknown as SchoolLite;
  const estimated = { shortName: "Est U", minCompetitiveUTR: 9, avgRosterUTR: 10.2, utrRange: null } as unknown as SchoolLite;
  const plan: JudgingRating = { utr: 11.5, basis: { kind: "plan", year: 2027 } };
  const est: JudgingRating = { utr: 8.7, basis: { kind: "estimate", year: 2027 } };

  it("one sentence per tier, naming the rating, the line the tier turns on and whether it is a realistic shot (Niran, 2026-11-29)", () => {
    expect(fitComparisonSentence(plan, checked, "likely")).toBe(
      "Your plan UTR (11.50 by summer 2027) is at or above the middle of Fake U's roster (11.xx). Safe bet: a realistic shot."
    );
    expect(fitComparisonSentence({ ...plan, utr: 10.6 }, checked, "target")).toBe(
      "Your plan UTR (10.60 by summer 2027) is at or above the floor of Fake U's roster (10.xx). Good match: a realistic shot."
    );
    expect(fitComparisonSentence({ ...est, utr: 9.7 }, checked, "reach")).toBe(
      "Your estimated UTR (9.70 by summer 2027) is below the floor of Fake U's roster (10.xx) by 1.0 or less. Stretch: close, not a realistic shot yet."
    );
    expect(fitComparisonSentence(est, checked, "out-of-range", "Avery")).toBe(
      "Avery's estimated UTR (8.70 by summer 2027) is more than 1.0 below the floor of Fake U's roster (10.xx). Long shot: not a realistic shot."
    );
  });

  it("without a plan, Stretch and Long shot say the same 1.0 bound, never a pace (Niran, D2, 2026-11-30)", () => {
    const today: JudgingRating = { utr: 9.6, basis: { kind: "today" } };
    expect(fitComparisonSentence(today, checked, "reach")).toBe(
      "Your UTR (9.60) is below the floor of Fake U's roster (10.xx) by 1.0 or less. Stretch: close, not a realistic shot yet."
    );
    expect(fitComparisonSentence({ ...today, utr: 9.2 }, checked, "out-of-range")).toBe(
      "Your UTR (9.20) is more than 1.0 below the floor of Fake U's roster (10.xx). Long shot: not a realistic shot."
    );
    for (const j of [est, today]) {
      for (const band of ["reach", "out-of-range"] as const) {
        expect(fitComparisonSentence(j, checked, band)).not.toMatch(/\bpace\b|climb|summer before senior year/);
      }
    }
  });

  it("a Plan UTR below the floor says the 1.0 bound it was judged on, never a pace (Niran, 2026-11-29)", () => {
    expect(fitComparisonSentence({ ...plan, utr: 9.5 }, checked, "reach")).toBe(
      "Your plan UTR (9.50 by summer 2027) is below the floor of Fake U's roster (10.xx) by 1.0 or less. Stretch: close, not a realistic shot yet."
    );
    expect(fitComparisonSentence({ ...plan, utr: 9.2 }, checked, "out-of-range")).toBe(
      "Your plan UTR (9.20 by summer 2027) is more than 1.0 below the floor of Fake U's roster (10.xx). Long shot: not a realistic shot on this plan."
    );
  });

  it("a label on an unchecked team says it is based on an estimate (Niran, 2026-11-29)", () => {
    for (const band of ["likely", "target", "reach", "out-of-range"] as const) {
      expect(fitComparisonSentence(est, estimated, band)).toMatch(/based on our estimate of the team's range/);
      expect(fitComparisonSentence(est, checked, band)).not.toMatch(/estimate of the team's range/);
    }
  });

  it("Stretch promises no pace of the player's own: it rests on the 1.0 gap, never a pace (verifier HIGH 2; D2)", () => {
    for (const j of [est, plan, { utr: 9, basis: { kind: "today" } } as JudgingRating]) {
      expect(fitComparisonSentence(j, checked, "reach")).not.toMatch(/\bpace\b|gets? (you|them) (there|to)/);
    }
  });

  it("judged on today's rating (the date has passed), the sentence names no date", () => {
    const today: JudgingRating = { utr: 9, basis: { kind: "today" } };
    for (const band of ["reach", "out-of-range"] as const) {
      expect(fitComparisonSentence(today, checked, band)).not.toMatch(/summer before senior year/);
    }
  });

  it("an unchecked team: the estimated floor or middle to one decimal, labelled, never a drawn top (verifier MEDIUM; Niran, 2026-11-29)", () => {
    const s = fitComparisonSentence(est, estimated, "target")!;
    expect(s).toContain("Est U's floor (est. 9.0)");
    expect(fitComparisonSentence(est, estimated, "likely")).toContain("Est U's middle (est. 10.2)");
    expect(s).not.toMatch(/\.xx/); // an estimate is not banded like a player's rating
    expect(s).not.toMatch(/11\.(4|xx)/); // the drawn top, avg + (avg − floor)
  });

  it("a checked team's sentence bands its floor and never prints the top", () => {
    expect(fitComparisonSentence(est, checked, "reach")).toContain("the floor of Fake U's roster (10.xx)");
    expect(fitComparisonSentence(est, checked, "reach")).not.toMatch(/12\./);
  });

  it("no rating or no tier → null (the caller shows its own prompt)", () => {
    expect(fitComparisonSentence(null, checked, "likely")).toBeNull();
    expect(fitComparisonSentence(plan, checked, "unverified")).toBeNull();
    expect(fitComparisonSentence(plan, checked, null)).toBeNull();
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
// A player formatter given a team value.
const TEAM_ARG = /(range\.(min|max)|minCompetitiveUTR|avgRosterUTR|utrRange|targetFloor|\b(low|high|median)!|utrNeeded|\bfloor\b)/;
const PLAYER_FORMATTER_CALL = /(formatUtrEstimate|formatPlayerUtr|formatTargetUtr)\(([^()]*)\)/g;
// A floor/middle/top formatted to decimals.
const TEAM_LINE_TO_FIXED = /(minCompetitiveUTR|avgRosterUTR|range\.(min|max)|utrRange\??\.(low|middle|high)|\b(low|high|median)!?|targetFloor)\)?\.toFixed\(/g;
// A raw floor/middle/top dropped straight into text.
// (`low={range.min}` is a prop for the range bar, which bands it itself.)
const TEAM_LINE_RAW = /(?<![=])\$?\{\s*(range\.(min|max)|(school|s)\.(minCompetitiveUTR|avgRosterUTR)|(school|s)\.utrRange\??\.(low|middle|high)|(low|high|median)!?)\s*\}/g;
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

/** The checks above over one source text (comments stripped). */
function teamNumberHits(src: string, file = "<snippet>"): string[] {
  const hits: string[] = [];
  const code = src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  for (const m of code.matchAll(PLAYER_FORMATTER_CALL)) {
    if (TEAM_ARG.test(m[2])) hits.push(`${file}: ${m[0]}`);
  }
  for (const m of code.matchAll(TEAM_LINE_TO_FIXED)) hits.push(`${file}: ${m[0]}`);
  for (const m of code.matchAll(TEAM_LINE_RAW)) hits.push(`${file}: ${m[0]}`);
  for (const m of code.matchAll(TEAM_AVERAGE_CALL)) {
    if (!MEAN_ARG.test(m[1]) || NOT_A_MEAN.test(m[1])) hits.push(`${file}: ${m[0]}`);
  }
  for (const m of code.matchAll(TEAM_ESTIMATE_CALL)) {
    if (!ESTIMATE_ARG.test(m[1]) || NOT_AN_ESTIMATE.test(m[1])) hits.push(`${file}: ${m[0]}`);
  }
  return hits;
}

describe("team numbers print as whole numbers only, except the average (Niran, 2026-11-27 / 2026-11-29)", () => {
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

  it("the gap line's and next-tier line's estimates are set only for an unchecked team (2026-11-29)", () => {
    expect(readFileSync("lib/fit-copy.ts", "utf8")).toMatch(/const estimatedLine = estimated \? line : null;/);
    expect(readFileSync("lib/school-fit.ts", "utf8")).toMatch(/const estimatedNeeded = school\.utrRange \? null : utrNeeded;/);
    // Every caller decides `estimated` from the team itself.
    const copy = readFileSync("lib/fit-copy.ts", "utf8");
    for (const call of copy.match(/teamLineRelation\((?!\s*rating)[^;]*?\)(?=[`;,\n])/g) ?? []) {
      expect(call, call).toMatch(/!school\.utrRange\)|!input\.checked\)/);
    }
  });

  it("no file formats a team's floor, middle, top or a gap to one any other way, and formatTeamAverage only ever takes a mean", () => {
    const hits: string[] = [];
    // The owner-only admin page and the catalog import tooling work with the
    // exact figures on purpose; no visitor reads them.
    for (const f of FILES.filter((x) => !x.startsWith("components/admin/") && !x.startsWith("lib/catalog/"))) {
      hits.push(...teamNumberHits(readFileSync(f, "utf8"), f));
    }
    expect(hits).toEqual([]);
  });

  it("the team-average screens print it with formatTeamAverage (Schools list and compare, school page, roster tile, range bar)", () => {
    for (const f of [
      "components/seeded/ui/range-bar.tsx",
      "components/seeded/schools/seeded-schools-browser.tsx",
      "components/seeded/onboarding/seeded-pre-auth-onboarding.tsx",
      "components/seeded/methodology/seeded-methodology-view.tsx",
      "app/schools/[slug]/page.tsx",
      "lib/fit-copy.ts",
    ]) {
      expect(readFileSync(f, "utf8"), f).toMatch(/formatTeamAverage\(/);
    }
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
      "lib/parent-dashboard.ts",
      "components/seeded/ui/range-bar.tsx",
      "components/seeded/schools/seeded-schools-browser.tsx",
      "components/seeded/schools/seeded-school-detail.tsx",
      "components/seeded/onboarding/seeded-pre-auth-onboarding.tsx",
      "app/schools/[slug]/page.tsx",
    ]) {
      expect(readFileSync(f, "utf8"), f).toMatch(/formatTeamUtr(Range)?\(|teamRangeCaption\(|rangeCaption\(/);
    }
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
  it("' · {Tier} at {line}', the line banded or labelled an estimate", async () => {
    const { nextTierSuffix } = await import("./fit-copy");
    expect(nextTierSuffix({ targetBand: "likely", line: "11.xx" })).toBe(" · Safe bet at 11.xx");
    expect(nextTierSuffix({ targetBand: "target", line: "est. 10.6" })).toBe(" · Good match at est. 10.6");
    const src = readFileSync("components/seeded/roadmap/target-schools-list.tsx", "utf8");
    expect(src).not.toMatch(/won't realistically close|could realistically close/);
    expect(src).toMatch(/nextTierSuffix\(explanation\.nextBand\)/);
  });
});

describe("below the floor, the next step never grades a pace: the label decides realism (D2; verifier, PR #104)", () => {
  // Repro: no history, today 7.0, class of 2030, an estimate of about 9.5,
  // an estimated floor of 10.6 → Long shot, beside "The pace that takes is
  // within our planning limit" and "Good match by …: within the pace we plan
  // with". And the reverse: Stretch rows read "more than our planning limit"
  // with "Consider instead" alternatives, the same next step as a Long shot.
  const VERDICT = /within|well within|a stretch|planning limit|realistic|beyond the pace|there's room/i;
  const NOW = new Date(2026, 10, 30, 12);
  const mk = (slug: string, floor: number, checked: boolean): SchoolLite =>
    ({
      id: slug, slug, name: slug, shortName: slug, city: null, state: "CA", conference: "", division: "D1", gender: "men",
      primaryColor: "", secondaryColor: "", textColor: "", usNewsRanking: 20,
      minCompetitiveUTR: floor, avgRosterUTR: floor + 1,
      utrRange: checked ? { low: floor, middle: floor + 1, high: floor + 2, mean: null, source: "x", sourceUrl: null, sourceDate: "2026-11-25" } : null,
    }) as unknown as SchoolLite;
  const ALT = { ...mk("alt", 5, false), shortName: "Alt" } as SchoolLite;
  const floors = Array.from({ length: 41 }, (_, i) => Math.round((7 + i * 0.15) * 100) / 100);
  const schools = floors.flatMap((f) => [mk(`c${f}`, f, true), mk(`e${f}`, f, false)]);
  const slow = [
    { date: new Date(2025, 10, 30, 12), utr: 6.8 },
    { date: new Date(2026, 4, 30, 12), utr: 6.9 },
    { date: new Date(2026, 10, 20, 12), utr: 7.0 },
  ];
  const players = [
    { name: "no history", history: [] as typeof slow, planUtr: null as number | null, graduationYear: 2030 },
    { name: "3+ slow ratings", history: slow, planUtr: null, graduationYear: 2029 },
    { name: "plan 9.0", history: slow, planUtr: 9.0, graduationYear: 2029 },
    { name: "summer passed", history: slow, planUtr: null, graduationYear: 2027 },
  ];

  for (const p of players) {
    it(`${p.name}: no Stretch or Long shot next step or suffix grades a pace; alternatives only on Long shots`, async () => {
      const { buildFitReport } = await import("./fit");
      const { explainSchoolFit } = await import("./school-fit");
      const { nextTierSuffix } = await import("./fit-copy");
      const report = buildFitReport({
        currentUtr: 7.0, graduationYear: p.graduationYear, gender: "male", schools, planUtr: p.planUtr,
        projectionInput: { utrHistory: p.history, graduationYear: p.graduationYear, gender: "male", now: NOW }, now: NOW,
      })!;
      let below = 0;
      for (const s of schools) {
        const band = report.bandBySlug.get(s.slug)!;
        const ex = explainSchoolFit(7.0, s, {
          graduationYear: p.graduationYear, now: NOW, band, estimate: report.utr, catalog: [s, ALT], planUtr: p.planUtr,
        });
        if (band === "reach" || band === "out-of-range") {
          below++;
          expect(ex.nextBand, s.slug).not.toBeNull();
          expect(ex.nextBand!.message, s.slug).not.toMatch(VERDICT);
          expect(nextTierSuffix(ex.nextBand!), s.slug).not.toMatch(VERDICT);
        }
        expect(ex.unreachable, `${s.slug} ${band}`).toBe(band === "out-of-range");
        if (band !== "out-of-range") expect(ex.alternatives, s.slug).toEqual([]);
        else expect(ex.alternatives.map((a) => a.slug), s.slug).toEqual(["alt"]);
      }
      expect(below).toBeGreaterThan(0);
      expect(report.counts.reach, "the grid has Stretches").toBeGreaterThan(0);
      expect(report.counts.outOfRange, "the grid has Long shots").toBeGreaterThan(0);
    });
  }
});
