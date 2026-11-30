import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// One name for the tool: the nav, ⌘K and /methodology say "Tournament
// checker", and the browser tab said "Tournament Fit Finder" (Niran's sweep,
// 2026-11-29).
describe("the tournament checker has one name", () => {
  it("the page title matches the nav", () => {
    expect(readFileSync("components/seeded/layout/nav-links.ts", "utf8")).toMatch(/label: "Tournament checker"/);
    const page = readFileSync("app/tournament-fit/page.tsx", "utf8");
    expect(page).toMatch(/title: "Tournament checker — Seeded"/);
    expect(page).not.toMatch(/Fit Finder/);
  });
});
