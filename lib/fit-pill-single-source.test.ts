import { describe, expect, it } from "vitest";
import ts from "typescript";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import {
  FIT_BAND_ICON,
  FIT_BAND_LABEL,
  FIT_BAND_RULE,
  FIT_BAND_RULE_PLAN,
  FIT_ESTIMATE_SUFFIX,
  FIT_TEAM_AVERAGE_RULE,
  fitBadgeTitle,
} from "@/components/seeded/ui/fit-badge";
import { FIT_ESTIMATE_SENTENCE } from "./fit-copy";
import { classifySchoolFit, fitBasis, GOOD_MATCH_GAP_UTR, SCHOOL_FIT_BAND_LABEL, STRETCH_GAP_UTR } from "./school-fit";
import { decodeSourceText, readableSource } from "./testing/source-text";
import { PLANNING_PACE_CAP_PER_YEAR } from "./fit";
import { HelpCircle, Lock } from "lucide-react";

// Herdy's design review (2026-11-22): ONE fit pill. Every Safe bet / Good
// match / Stretch / Long shot (internally likely / target / reach /
// out-of-range; the old names until 2026-11-27) — and "No UTR yet" / "Locked" — is
// drawn by components/seeded/ui/fit-badge.tsx or reads its label, colour and
// icon from there. Before this there were four tables of the same words and
// tints (the pill, the schools filter chips, the onboarding report, the
// landing calculator) and a `label` override that put a question mark on a
// rating that was locked, not unknown.

const ROOT = join(__dirname, "..");
const PILL = "components/seeded/ui/fit-badge.tsx";

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(name) && !name.includes(".test.")) out.push(p);
  }
  return out;
}
const FILES = ["app", "components", "lib"].flatMap((d) => walk(join(ROOT, d))).map((f) => relative(ROOT, f));
const read = (f: string) => readFileSync(join(ROOT, f), "utf8");

const BAND_WORDS = ["Likely", "Target", "Reach", "Out of range", "No UTR yet"];

describe("one fit pill", () => {
  it("no other file keeps its own band → label table", () => {
    const table = /\b(?:likely|reach)\s*:\s*["'`](?:Likely|Reach)["'`]|["']out-of-range["']\s*:\s*["'`]Out of range["'`]/;
    const offenders = FILES.filter((f) => f !== PILL && f !== "lib/school-fit.ts" && table.test(read(f)));
    expect(offenders).toEqual([]);
  });

  it("no other file keeps its own band → colour table", () => {
    // `reach: "…clay-tint…"` / `likely: { on: "…sage-tint…" }` — the shape
    // the schools filter chips used to carry.
    const tone = /\b(?:reach|likely)\s*:\s*\{?\s*(?:on\s*:\s*)?["'`][^"'`]*(?:clay|sage)-tint/;
    const offenders = FILES.filter((f) => f !== PILL && f.endsWith(".tsx") && tone.test(read(f)));
    expect(offenders).toEqual([]);
  });

  it("no element styled as a pill spells out a band word itself", () => {
    const offenders: string[] = [];
    for (const f of FILES.filter((x) => x.endsWith(".tsx") && x !== PILL && !x.startsWith("components/dev/"))) {
      const sf = ts.createSourceFile(f, read(f), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const visit = (node: ts.Node) => {
        if (ts.isJsxElement(node)) {
          const cls = node.openingElement.attributes.properties
            .find((p) => ts.isJsxAttribute(p) && p.name.getText() === "className")
            ?.getText() ?? "";
          if (/rounded-pill/.test(cls)) {
            const text = node.children
              .filter(ts.isJsxText)
              .map((t) => t.getText().trim())
              .join(" ");
            for (const w of BAND_WORDS) {
              if (new RegExp(`(^|\\s)${w}(\\s|$)`).test(text)) {
                offenders.push(`${f}:${sf.getLineAndCharacterOfPosition(node.getStart()).line + 1} "${w}"`);
              }
            }
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
    expect(offenders).toEqual([]);
  });

  it("FitBadge takes a state, not a free-text label override", () => {
    const src = read(PILL);
    expect(src).not.toMatch(/label\?\s*:\s*string/);
    for (const f of FILES.filter((x) => x.endsWith(".tsx"))) {
      expect(read(f), f).not.toMatch(/<FitBadge\b[^>]*\blabel=/);
    }
  });

  it("the locked state is a padlock, never a question mark", () => {
    expect(FIT_BAND_ICON.locked).toBe(Lock);
    expect(FIT_BAND_ICON.locked).not.toBe(HelpCircle);
    expect(FIT_BAND_LABEL.locked).toMatch(/Locked/);
  });

  it("band words come from lib/school-fit.ts, the same words its sentences use", () => {
    for (const band of ["likely", "target", "reach", "out-of-range"] as const) {
      expect(FIT_BAND_LABEL[band]).toBe(SCHOOL_FIT_BAND_LABEL[band]);
    }
  });
});

describe("the pill's words match the rule the code applies (the gap to the team average; Niran, 2026-11-30)", () => {
  // The team number on each row: our estimate for an unchecked team, the
  // exact average for a hand-checked roster. Both 10.0 here, so one rating
  // must get one label at both. The checked roster's floor, median and top
  // are set where the old rule (floor and middle) would have answered
  // differently.
  const estimated = { minCompetitiveUTR: 9, avgRosterUTR: 10 };
  const checked = { minCompetitiveUTR: 9.6, avgRosterUTR: 10.4, utrRange: { low: 9.6, middle: 10.4, high: 11.5, mean: 10 } };
  const TEAMS = [estimated, checked];
  // The basis is the rating and nothing else (D2, 2026-11-30).
  const basis = (utr: number) => fitBasis(utr);
  const BANDS = ["likely", "target", "reach", "out-of-range"] as const;
  /** What decided a label before 2026-11-30. */
  const OLD_DECIDERS = /\b(floor|middle|median|quartile|range)\b/i;

  it("Safe bet starts AT the team average; Good match runs to 0.5 below it, inclusive", () => {
    for (const team of TEAMS) {
      expect(classifySchoolFit(basis(10.3), team)).toBe("likely");
      expect(classifySchoolFit(basis(10), team)).toBe("likely");
      expect(classifySchoolFit(basis(9.99), team)).toBe("target");
      expect(classifySchoolFit(basis(9.5), team)).toBe("target");
      expect(classifySchoolFit(basis(9.49), team)).toBe("reach");
    }
    expect(FIT_BAND_RULE.likely).toBe("Your rating is at or above the team average.");
    expect(FIT_BAND_RULE.target).toBe(`Your rating is below the team average by ${GOOD_MATCH_GAP_UTR.toFixed(1)} or less.`);
    expect(FIT_BAND_RULE.target).toBe("Your rating is below the team average by 0.5 or less.");
  });

  it("Stretch / Long shot say the 0.5 and 1.5 gaps below the team average, and no pace or date (D2)", () => {
    const good = GOOD_MATCH_GAP_UTR.toFixed(1);
    const stretch = STRETCH_GAP_UTR.toFixed(1);
    expect(FIT_BAND_RULE.reach).toBe(`Your rating is below the team average by more than ${good}, up to ${stretch}.`);
    expect(FIT_BAND_RULE["out-of-range"]).toBe(`Your rating is more than ${stretch} below the team average.`);
    expect(FIT_BAND_RULE.reach).toBe("Your rating is below the team average by more than 0.5, up to 1.5.");
    expect(FIT_BAND_RULE["out-of-range"]).toBe("Your rating is more than 1.5 below the team average.");
    // The plan's tooltip is the same rule, naming the plan.
    for (const band of BANDS) {
      expect(FIT_BAND_RULE_PLAN[band]).toBe(FIT_BAND_RULE[band].replace(/^Your rating/, "Your plan UTR"));
    }
    // No projection decides a label, so no tooltip may say one does.
    for (const s of [...Object.values(FIT_BAND_RULE), ...Object.values(FIT_BAND_RULE_PLAN)]) {
      expect(s).not.toMatch(/pace|summer|a year|projection|three ratings/i);
      // The planning cap (1.5 a year) is never a label's rule. The Stretch
      // gap happens to be the same figure, so the cap is matched as a rate.
      expect(s).not.toMatch(new RegExp(`${String(PLANNING_PACE_CAP_PER_YEAR).replace(".", "\\.")}( UTR)? (a|per) year`));
    }
    // Up to 1.5 below the 10.0 average is a Stretch; more is a Long shot —
    // whatever the history behind the rating, and wherever the floor is.
    for (const team of TEAMS) {
      expect(classifySchoolFit(basis(9.49), team)).toBe("reach");
      expect(classifySchoolFit(basis(8.5), team)).toBe("reach");
      expect(classifySchoolFit(basis(8.49), team)).toBe("out-of-range");
      expect(classifySchoolFit(basis(7), team)).toBe("out-of-range");
    }
  });

  it("each rule's words are true of the rating that gets the label, at a checked and an estimated team alike", () => {
    // Read the rule back as arithmetic on (team average − rating), from the
    // sentence itself, and check it against classifySchoolFit hundredth by
    // hundredth. A rule that says one thing while the code does another fails.
    const holds = (rule: string, gap: number): boolean => {
      if (/is at or above the team average\.$/.test(rule)) return gap <= 0;
      let m = rule.match(/is below the team average by (\d\.\d) or less\.$/);
      if (m) return gap > 0 && gap <= Number(m[1]);
      m = rule.match(/is below the team average by more than (\d\.\d), up to (\d\.\d)\.$/);
      if (m) return gap > Number(m[1]) && gap <= Number(m[2]);
      m = rule.match(/is more than (\d\.\d) below the team average\.$/);
      if (m) return gap > Number(m[1]);
      throw new Error(`a rule this test cannot read: ${rule}`);
    };
    for (const team of TEAMS) {
      for (let i = 700; i <= 1100; i++) {
        const utr = i / 100;
        const gap = (1000 - i) / 100; // the team number is 10.00 at both
        const band = classifySchoolFit(basis(utr), team);
        for (const b of BANDS) {
          expect(holds(FIT_BAND_RULE[b], gap), `${utr} ${b}`).toBe(b === band);
          expect(holds(FIT_BAND_RULE_PLAN[b], gap), `${utr} plan ${b}`).toBe(b === band);
        }
      }
    }
  });

  it("no rule names a floor, a middle or a range as what decides a label", () => {
    for (const s of [...Object.values(FIT_BAND_RULE), ...Object.values(FIT_BAND_RULE_PLAN)]) {
      expect(s).not.toMatch(OLD_DECIDERS);
    }
    for (const band of BANDS) {
      expect(FIT_BAND_RULE[band]).toMatch(/the team average/);
      // Which average it is depends on the team; FIT_TEAM_AVERAGE_RULE says.
      expect(FIT_BAND_RULE[band]).not.toMatch(/estimate|checked|mean/i);
    }
    expect(FIT_BAND_RULE.unverified).toBe("No rating logged yet, so there is nothing to compare with the team average.");
  });

  it("the team-average rule names BOTH sources of the number a label is judged on", () => {
    // 2026-11-22: a hand-checked roster's numbers reach classifySchoolFit
    // through lib/catalog/merge.ts; every other team still has the
    // hand-entered estimate. Since Niran, 2026-11-30 the number that decides
    // a label is the team AVERAGE on the school's row: a checked roster's
    // exact mean ("Team avg"), or our estimate ("Team est."). The legend must
    // say both, where each comes from, and that an estimate is marked.
    expect(FIT_TEAM_AVERAGE_RULE).toMatch(/The team average is the number on the school's row\./);
    expect(FIT_TEAM_AVERAGE_RULE).toMatch(/hand-checked against each player's UTR profile/);
    expect(FIT_TEAM_AVERAGE_RULE).toMatch(/Roster checked/);
    expect(FIT_TEAM_AVERAGE_RULE).toMatch(/the exact average of the reliable singles ratings, “Team avg”/);
    expect(FIT_TEAM_AVERAGE_RULE).toMatch(/Every other team's is our estimate from section 1, “Team est\.”/);
    expect(FIT_TEAM_AVERAGE_RULE).toMatch(/no published source or check date/);
    expect(FIT_TEAM_AVERAGE_RULE).toMatch(/its label says “est\.”/);
    // It must not call the estimate a quartile or a median, nor say a floor
    // or a middle decides anything.
    expect(FIT_TEAM_AVERAGE_RULE).not.toMatch(/floor|middle|median|quartile/i);
    // The per-label rules say "the team average" only.
    for (const s of Object.values(FIT_BAND_RULE)) {
      expect(s).not.toMatch(/quartile|median|estimated/i);
    }
  });

  it("an unchecked team's label carries 'est.' and the estimate sentence; a checked team's does not", () => {
    expect(FIT_ESTIMATE_SUFFIX).toBe("est.");
    for (const band of BANDS) {
      expect(fitBadgeTitle(band, { estimated: true })).toBe(`${FIT_BAND_RULE[band]} ${FIT_ESTIMATE_SENTENCE}`);
      expect(fitBadgeTitle(band, { estimated: true, plan: true })).toBe(`${FIT_BAND_RULE_PLAN[band]} ${FIT_ESTIMATE_SENTENCE}`);
      expect(fitBadgeTitle(band)).toBe(FIT_BAND_RULE[band]);
      expect(fitBadgeTitle(band, { plan: true })).toBe(FIT_BAND_RULE_PLAN[band]);
      expect(fitBadgeTitle(band)).not.toMatch(/estimate/i);
    }
    // The two non-label states never claim an estimate.
    expect(fitBadgeTitle("unverified", { estimated: true })).toBe(FIT_BAND_RULE.unverified);
    expect(fitBadgeTitle("locked", { estimated: true })).toBe(FIT_BAND_RULE.locked);
    expect(FIT_ESTIMATE_SENTENCE).toMatch(/our estimate of the team's average/);
    expect(FIT_ESTIMATE_SENTENCE).not.toMatch(/range|floor|middle/);
    // The pill draws the suffix only for an estimated team's real label.
    const src = read(PILL);
    expect(src).toMatch(/const showEstimate = estimated && isBand;/);
    expect(src).toMatch(/\{showEstimate && \(\s*<>\s*<span aria-hidden[^>]*>\{FIT_ESTIMATE_SUFFIX\}<\/span>/);
  });

  it("a label is never a percent", () => {
    for (const s of [...Object.values(FIT_BAND_RULE), ...Object.values(FIT_BAND_LABEL), FIT_TEAM_AVERAGE_RULE]) {
      expect(s).not.toMatch(/%|percent|chance/i);
    }
  });

  it("the methodology legend reads the pill's rule and the rule's own numbers, not its own copy", () => {
    const src = read("components/seeded/methodology/seeded-methodology-view.tsx");
    expect(src).toMatch(/FIT_BAND_RULE\[band\]/);
    expect(src).toMatch(/\{FIT_TEAM_AVERAGE_RULE\}/);
    expect(src).toMatch(/\{FIT_ESTIMATE_SUFFIX\}/);
    // The thresholds in its prose are the constants, never typed numbers.
    expect(src.match(/\{GOOD_MATCH_GAP_UTR\.toFixed\(1\)\}/g)).toHaveLength(2);
    expect(src.match(/\{STRETCH_GAP_UTR\.toFixed\(1\)\}/g)).toHaveLength(2);
    expect(src).not.toMatch(/FIT_RANGE_RULE/);
  });

  it("the methodology page says the team average decides a label, and never a floor or a middle", () => {
    const file = "components/seeded/methodology/seeded-methodology-view.tsx";
    const text = readableSource(file);
    // "How fit is judged" (section 5), from its heading to the next section:
    // sliced from the source (comments out), then read as a visitor reads it.
    const raw = read(file).replace(/\/\*[\s\S]*?\*\//g, "");
    const from = raw.indexOf('<Section id="how-fit-is-judged"');
    const to = raw.indexOf('<Section id="confidence"');
    expect(from).toBeGreaterThan(-1);
    expect(to).toBeGreaterThan(from);
    const judged = decodeSourceText(raw.slice(from, to));
    expect(judged.length).toBeGreaterThan(500);
    expect(judged).toMatch(/One subtraction decides every label: the team average on the school's row, minus your rating\./);
    expect(judged).toMatch(/Your pace never decides a label/);
    expect(judged).toMatch(/states the gap its label came from, like "0\.47 below the team average of 9\.97\. Good match\."/);
    expect(judged).not.toMatch(/\b(floor|middle|median|quartile)\b/i);
    // The short version at the top: the average, not a range.
    const intro = text.slice(text.indexOf("Short version:"), text.indexOf("We never show a percent chance"));
    expect(intro).toMatch(/we compare your UTR to each team's average, the number on its row/);
    expect(intro).not.toMatch(/\b(floor|middle|median|quartile|range)\b/i);
    // Elsewhere the page still describes the floor, middle and top as what
    // the range BAR draws. That is allowed; saying one of them decides a
    // label is not. Sentence by sentence over the whole page:
    // (every string and every run of JSX text, which is what reaches the
    // screen; comments and identifiers are not copy).
    const sf = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const copy: string[] = [];
    const collect = (node: ts.Node) => {
      if (ts.isImportDeclaration(node)) return;
      if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isJsxText(node)) copy.push(decodeSourceText(node.text));
      ts.forEachChild(node, collect);
    };
    collect(sf);
    const sentences = copy.flatMap((unit) => unit.split(/(?<=[.!?;:])\s+/));
    const BAR_WORDS = /\b(floor|middle|median|quartile)\b/i;
    // The bar's own section and the data table do name them, so the scan is
    // really reading the page.
    expect(sentences.filter((x) => BAR_WORDS.test(x)).length).toBeGreaterThanOrEqual(4);
    const DECIDES = /\b(labels?|Safe bet|Good match|Stretch|Long shot|judged|decides?|your fit)\b/;
    expect(sentences.filter((x) => BAR_WORDS.test(x) && DECIDES.test(x))).toEqual([]);
    // And section 3 says outright that the bar is not the label.
    expect(text).toMatch(/The bar shows where a team's players sit; your label is read from the\s+team average alone \(section 5\)\./);
  });
});
