import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { codeOnly } from "./testing/source-text";

// Niran, 2026-12-12: the homepage "Check your fit" card is a title, three
// inputs (UTR, grad year, a Men's / Women's switch), one headline number, one
// counts sentence, three teams, one button and one small line. These pin what
// left it so it does not grow back.
const FILE = "components/seeded/home/seeded-home-view.tsx";
const src = readFileSync(FILE, "utf8");
const card = src.slice(src.indexOf("function FitCalculatorCard("), src.indexOf("/* --------------------------------------------------------- TRUST STRIP */"));

describe("the homepage fit card stays simple", () => {
  it("is titled 'Check your fit'", () => {
    expect(card).toMatch(/>Check your fit</);
    expect(card).not.toMatch(/>Your fit</);
  });

  it("asks three things: UTR, grad year and a Men's / Women's switch — no GPA", () => {
    expect(card).toMatch(/label="Current UTR"/);
    expect(card).toMatch(/label="Grad year"/);
    expect(card).toMatch(/<GenderToggle\b[\s\S]*?labelledBy=\{teamLabelId\}/);
    expect(card).not.toMatch(/GPA|gpa/);
    // One row from 640 up; UTR and grad year share a row on a phone.
    expect(card).toMatch(/grid-cols-2 [^"]*sm:grid-cols-\[minmax\(0,1fr\)_minmax\(0,1fr\)_auto\]/);
  });

  it("has no count tiles, no 'Nearest in range' label, no team numbers on its rows and no long footnote", () => {
    const code = codeOnly(FILE);
    expect(card).not.toMatch(/Nearest in range|Closest teams by gap/i);
    expect(code).not.toMatch(/schoolsListTeamLine|CountTiles|LANDING_PROJECTION_NOTE|coverageNote/);
    expect(card).toMatch(/\{LANDING_FOOTNOTE\}\{" "\}\s*<Link\s+href="\/methodology#public-projection"/);
  });

  it("keeps the small 'est.' on an estimated team's label", () => {
    expect(card).toMatch(/<FitBadge band=\{row\.band\} estimated=\{!row\.school\.utrRange\}/);
  });

  it("has no text under 13px", () => {
    const sizes = [...card.matchAll(/text-\[(\d+)px\]/g)].map((m) => Number(m[1]));
    expect(sizes.length).toBeGreaterThan(0);
    expect(sizes.filter((n) => n < 13)).toEqual([]);
    expect(card).not.toMatch(/\btext-(xs|\[1[0-2]px\])\b/);
  });
});
