import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// Alignment rules (Niran, 2026-12-05, Part 6).
const browser = readFileSync("components/seeded/schools/seeded-schools-browser.tsx", "utf8");
const imported = readFileSync("components/schools/imported-programs-section.tsx", "utf8");
const sidebar = readFileSync("components/seeded/layout/sidebar.tsx", "utf8");

describe("Schools list numbers are tabular", () => {
  it("band and Saved counts on the filter chips", () => {
    expect(browser).toMatch(/\{FIT_BAND_LABEL\[band\]\} <Num>\{band === "out-of-range"/);
    expect(browser).toMatch(/Saved <Num>\{savedSlugs\.size\}<\/Num>/);
    // The placeholder chips hold the same width as the real ones.
    expect(browser).toMatch(/\{label\} <Num>00<\/Num>/);
  });
  it("the roster check date", () => {
    expect(browser).not.toMatch(/"whitespace-nowrap font-mono text-sm text-stone"/);
    expect(browser).toMatch(/cn\("whitespace-nowrap text-sm text-stone", NUM_CLASS\)/);
  });
  it("conference counts and the leaving lines of the programs not yet listed", () => {
    expect(imported).toMatch(/\(<Num>\{list\.length\}<\/Num>\)/);
    expect(imported).toMatch(/<NumText text=\{finalYear\.text\} \/>/);
    expect(imported).toMatch(/<NumText text=\{note\} \/>/);
  });
});

describe("collapsed sidebar", () => {
  it("logo, buttons and nav icons share one centre line, scrollbar or not", () => {
    expect(sidebar).toMatch(/collapsed && "justify-center px-0"/);
    expect(sidebar).toMatch(/collapsed && "\[scrollbar-gutter:stable_both-edges\]"/);
  });
});
