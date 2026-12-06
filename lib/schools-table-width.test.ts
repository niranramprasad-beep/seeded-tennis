import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// docs/LAYOUT_RULES.md §4: a column is at least as wide as its widest content,
// and the table scrolls sideways instead. The program column was
// minmax(0, 2.2fr): at 1024 wide every school name was 0px (Niran's sweep,
// 2026-11-29).
describe("the Schools table never squeezes the program column to nothing", () => {
  const src = readFileSync("components/seeded/schools/seeded-schools-browser.tsx", "utf8");
  it("the program column has a minimum and the table's minimum width is computed from the columns", () => {
    expect(src).toMatch(/const PROGRAM_COLUMN_MIN_PX = 200;/);
    expect(src).toMatch(/track: `minmax\(\$\{PROGRAM_COLUMN_MIN_PX\}px,2\.2fr\)`/);
    expect(src).not.toMatch(/"minmax\(0,2\.2fr\)"/);
    expect(src).toMatch(/className="schools-table-min" style=\{\{ "--table-min": `\$\{tableMinWidth\}px` \}/);
    // The scroller is the containing block for the rows' absolute sr-only
    // labels, or they widen the whole page (QA final 2026-12-03, 1T02).
    expect(src).toMatch(/<div className="relative overflow-x-auto[^"]*">\s*<div className="schools-table-min"/);
  });
  it("the minimum applies from 640px up only (phones have their own template)", () => {
    const css = readFileSync("app/globals.css", "utf8");
    expect(css).toMatch(/@media \(min-width: 640px\) \{\s*\.schools-table-min \{\s*min-width: var\(--table-min\);/);
  });
});
