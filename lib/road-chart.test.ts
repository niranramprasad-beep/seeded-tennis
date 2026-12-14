// /plan's one chart, "The road to X" (Niran, 2026-12-13): the title, the
// goal label, and that the chart draws the tiles' own checkpoints.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { expectedPath } from "@/lib/fit";
import { roadChartTitle, roadGoalLabel } from "@/lib/road-chart";

const TODAY = new Date(2026, 11, 12);
const path = (currentUtr: number, graduationYear: number) =>
  expectedPath({ currentUtr, graduationYear, gender: "male", cap: null, now: TODAY });

describe("roadChartTitle", () => {
  const checkpoints = path(6, 2029); // 6.00 today, 6.8, then 7.9 by summer 2028

  it("with a goal saved: the road to the goal", () => {
    expect(roadChartTitle({ checkpoints, goal: 8 })).toBe("The road to 8.0");
    expect(roadChartTitle({ checkpoints, goal: 8.25 })).toBe("The road to 8.25");
  });

  it("without a goal: the road to the expected UTR at the last checkpoint, as its tile prints it", () => {
    expect(checkpoints[checkpoints.length - 1].display).toBe("7.9");
    expect(roadChartTitle({ checkpoints, goal: null })).toBe("The road to 7.9");
    expect(roadChartTitle({ checkpoints, goal: 0 })).toBe("The road to 7.9");
  });

  it("a senior past the target date gets no chart", () => {
    const senior = path(8.2, 2027);
    expect(senior).toHaveLength(1);
    expect(roadChartTitle({ checkpoints: senior, goal: 9 })).toBeNull();
    expect(roadChartTitle({ checkpoints: [], goal: 9 })).toBeNull();
  });
});

describe("roadGoalLabel", () => {
  it('"Your goal 8.0", or nothing without a goal', () => {
    expect(roadGoalLabel(8)).toBe("Your goal 8.0");
    expect(roadGoalLabel(10.5)).toBe("Your goal 10.5");
    expect(roadGoalLabel(null)).toBeNull();
    expect(roadGoalLabel(undefined)).toBeNull();
  });
});

describe("the chart on /plan", () => {
  const chart = readFileSync("components/seeded/roadmap/road-chart.tsx", "utf8");
  const layout = readFileSync("components/seeded/roadmap/seeded-roadmap-layout.tsx", "utf8");

  it("sits under the status line and above the checkpoint tiles, fed the same checkpoints", () => {
    const status = layout.indexOf("<RoadmapStatus");
    const road = layout.indexOf("<RoadChart checkpoints={path}");
    const tiles = layout.indexOf("<ExpectedPathCheckpoints checkpoints={path}");
    expect(status).toBeGreaterThan(-1);
    expect(road).toBeGreaterThan(status);
    expect(tiles).toBeGreaterThan(road);
  });

  it("draws one line and prints each checkpoint's own display, never a number of its own", () => {
    expect(chart.match(/<polyline/g)).toHaveLength(1);
    expect(chart).toMatch(/\{p\.c\.display\}/);
    expect(chart).not.toMatch(/value\.toFixed|formatUtrEstimate|projectUtr|<polygon|<path/);
  });
});
