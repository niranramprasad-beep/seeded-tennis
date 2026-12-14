import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// The Plan page's profile card sits beside the chart of every logged rating.
// With logged ratings but an empty profile current_utr, its UTR tile read
// "Not tracked" (Niran, 2026-12-05). The tile, and the "last 12 months" note
// that replaced the pace tile (2026-12-13), read the latest logged rating in
// that case; the plan's own numbers (lib/plan-momentum.ts) and the fit report
// still read player.currentUTR.
const src = readFileSync(join(__dirname, "..", "components/seeded/roadmap/seeded-roadmap-layout.tsx"), "utf8");

describe("the Plan profile tiles agree with the chart", () => {
  it("the UTR tile falls back to the latest logged rating", () => {
    expect(src).toMatch(/const tileUtr = hasRealUtr\(player\.currentUTR\) \? player\.currentUTR : lastLoggedUtr\?\.utr \?\? null;/);
    expect(src).toMatch(/value=\{formatUtrOrNotTracked\(tileUtr\)\}/);
    expect(src).not.toMatch(/value=\{formatUtrOrNotTracked\(player\.currentUTR\)\}/);
  });

  it("the last-months note is worked out from the same rating", () => {
    expect(src).toMatch(/lastMonthsNote\(\{ currentUtr: tileUtr, entries: utrEntries \}\)/);
  });

  it("the plan math still reads player.currentUTR only", () => {
    expect(src).toMatch(/const realUtr = hasRealUtr\(player\.currentUTR\) \? player\.currentUTR : null;/);
    expect(src).toMatch(/buildPlanMomentum\(\{ today, goalDate, currentUtr: realUtr,/);
    expect(src).not.toMatch(/buildPlanMomentum\([^)]*tileUtr/);
  });

  // Niran, 2026-12-14: the last tile read "Not tracked · logged record"
  // beside a chart full of logged ratings. It counted match results only.
  it("the last tile shows the record, or the real count of logged ratings", () => {
    expect(src).toMatch(/const loggedCount = useMemo\(\(\) => loggedRatingCount\(utrEntries\), \[utrEntries\]\);/);
    expect(src).toMatch(/<StatTile \{\.\.\.loggedTile\(record, loggedCount\)\} \/>/);
    expect(src).not.toMatch(/recordTile/);
  });
});
