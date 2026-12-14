import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// The Plan page's profile card sits beside the chart of every logged rating.
// With logged ratings but an empty profile current_utr, its UTR tile read
// "Not tracked" (Niran, 2026-12-05). The tile, and the "last 12 months" note
// that replaced the pace tile (2026-12-13), read the latest logged rating in
// that case; the plan, its
// expected path, the pace check and the fit report still read player.currentUTR.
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
    expect(src).toMatch(/expectedPath\(\{ currentUtr: realUtr,/);
    expect(src).not.toMatch(/expectedPath\(\{ currentUtr: tileUtr/);
  });
});
