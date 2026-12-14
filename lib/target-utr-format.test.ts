import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { formatCheckpointUtr, formatPlayerUtr, formatTargetUtr } from "./utils";
import { expectedPath } from "./fit";

// PR-POLISH (2026-11-20): a UTR Seeded computed as a TARGET (plan checkpoints,
// the upside "Estimate", "We plan with …") prints at the nearest 0.05. A
// rating the player logged or typed keeps its exact two decimals.
describe("formatTargetUtr — nearest 0.05, two decimals", () => {
  it.each([
    [6.59, "6.60"],
    [6.57, "6.55"],
    [6.575, "6.60"], // half rounds up despite 131.49999… in floating point
    [6.524, "6.50"],
    [7.12, "7.10"],
    [7.13, "7.15"],
    [8.1, "8.10"],
    [9, "9.00"],
    [16.49, "16.50"],
    [1, "1.00"],
  ])("%s → %s", (v, out) => {
    expect(formatTargetUtr(v)).toBe(out);
  });

  it("a logged rating is NOT rounded — formatPlayerUtr keeps what was entered", () => {
    expect(formatPlayerUtr(6.59)).toBe("6.59");
    expect(formatPlayerUtr(5.97)).toBe("5.97");
  });
});

describe("formatCheckpointUtr", () => {
  it("rounds a checkpoint on the way to the goal", () => {
    expect(formatCheckpointUtr(6.59, 8.73)).toBe("6.60");
    expect(formatCheckpointUtr(6.59, null)).toBe("6.60");
    expect(formatCheckpointUtr(6.59)).toBe("6.60");
  });

  it("prints the final checkpoint — the player's own goal — exactly as typed", () => {
    expect(formatCheckpointUtr(8.73, 8.73)).toBe("8.73");
  });
});

// The plan checkpoints, the upside "Estimate" and "We plan with …" were
// deleted on 2026-12-12. The expected path prints its projected checkpoints
// to one decimal (formatProjection, the public rule's format) and today's
// rating exactly; every screen prints that `display`, never re-formats it.
describe("the expected path's numbers as printed", () => {
  const path = expectedPath({ currentUtr: 6.59, graduationYear: 2029, gender: "male", cap: null, now: new Date(2026, 11, 12) });

  it("today exact, each projected checkpoint to one decimal", () => {
    expect(path[0]).toMatchObject({ isToday: true, value: 6.59, display: "6.59" });
    for (const c of path.slice(1)) expect(c.display).toMatch(/^\d+\.\d$/);
  });

  it("/today prints the checkpoint's display; the chart prints expected points as estimates", () => {
    // /plan's own tiles of this path were removed on 2026-12-14 (Plan
    // momentum, Part 5): its chart and track print the same rule through
    // lib/plan-momentum.ts formatTypicalUtr, one decimal too.
    expect(readFileSync("lib/plan-momentum.ts", "utf8")).toMatch(/shown === currentUtr \? currentUtr\.toFixed\(2\) : shown\.toFixed\(1\)/);
    const today = readFileSync("components/seeded/dashboard/seeded-dashboard-layout.tsx", "utf8");
    expect(today).toMatch(/\{nextCheckpoint\.display\}/);
    expect(today).not.toMatch(/formatPlayerUtr\(nextCheckpoint/);
    const chart = readFileSync("components/seeded/dashboard/utr-vs-plan-chart.tsx", "utf8");
    expect(chart).toMatch(/formatUtrEstimate\(p\.value\)/);
  });
});
