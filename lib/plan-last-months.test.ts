// /plan's "Your last 12 months: +0.38" note (lib/plan-last-months.ts): what
// the rating did, never a forecast, and hidden when it cannot be said.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { lastMonthsNote } from "@/lib/plan-last-months";

const NOW = new Date(2026, 11, 13);
const entry = (recordedAt: string, utr: number) => ({ recordedAt, utr });

describe("lastMonthsNote", () => {
  it("a rating a year ago: the change over those 12 months, not a yearly rate", () => {
    expect(lastMonthsNote({ currentUtr: 6.38, entries: [entry("2025-12-13", 6), entry("2026-12-01", 6.38)], now: NOW })).toBe(
      "Your last 12 months: +0.38"
    );
  });

  it("only a six-month-old rating: says 6 months and the change over them, not doubled", () => {
    expect(lastMonthsNote({ currentUtr: 6.2, entries: [entry("2026-06-13", 6), entry("2026-12-01", 6.2)], now: NOW })).toBe(
      "Your last 6 months: +0.20"
    );
  });

  it("the real number of months when the rating is not exactly a year old", () => {
    expect(lastMonthsNote({ currentUtr: 7, entries: [entry("2026-02-13", 6.5), entry("2026-12-01", 7)], now: NOW })).toBe(
      "Your last 10 months: +0.50"
    );
  });

  it("whole months, even when the rating was logged mid-month", () => {
    expect(lastMonthsNote({ currentUtr: 11, entries: [entry("2026-04-12", 10.8), entry("2026-10-25", 11)], now: NOW })).toBe(
      "Your last 8 months: +0.20"
    );
    expect(lastMonthsNote({ currentUtr: 6.38, entries: [entry("2025-12-05", 6), entry("2026-12-01", 6.38)], now: NOW })).toBe(
      "Your last 12 months: +0.38"
    );
  });

  it("a drop and no change", () => {
    expect(lastMonthsNote({ currentUtr: 5.9, entries: [entry("2025-12-13", 6), entry("2026-12-01", 5.9)], now: NOW })).toBe(
      "Your last 12 months: −0.10"
    );
    expect(lastMonthsNote({ currentUtr: 6, entries: [entry("2025-12-13", 6), entry("2026-12-01", 6)], now: NOW })).toBe(
      "Your last 12 months: no change"
    );
  });

  it("hidden with fewer than two logged ratings", () => {
    expect(lastMonthsNote({ currentUtr: 6.38, entries: [entry("2025-12-13", 6)], now: NOW })).toBeNull();
    expect(lastMonthsNote({ currentUtr: 6.38, entries: [], now: NOW })).toBeNull();
    expect(lastMonthsNote({ currentUtr: 6.38, entries: undefined, now: NOW })).toBeNull();
  });

  it("hidden when no logged rating is 5 to 13 months old, or there is no rating today", () => {
    expect(lastMonthsNote({ currentUtr: 6.4, entries: [entry("2026-11-01", 6.3), entry("2026-12-01", 6.4)], now: NOW })).toBeNull();
    expect(lastMonthsNote({ currentUtr: 6.4, entries: [entry("2024-01-01", 5), entry("2024-06-01", 5.5)], now: NOW })).toBeNull();
    expect(lastMonthsNote({ currentUtr: null, entries: [entry("2025-12-13", 6), entry("2026-12-01", 6.38)], now: NOW })).toBeNull();
    expect(lastMonthsNote({ currentUtr: 0, entries: [entry("2025-12-13", 6), entry("2026-12-01", 6.38)], now: NOW })).toBeNull();
  });
});

describe("/plan shows the note under the chart, not as a profile tile", () => {
  const src = readFileSync("components/seeded/roadmap/seeded-roadmap-layout.tsx", "utf8");

  it("the profile card has no pace tile", () => {
    expect(src).not.toMatch(/label="your pace"/);
    expect(src).not.toMatch(/formatPacePerYear/);
  });

  it("the note sits after the chart, in the chart's own card", () => {
    // The three checkpoint tiles that followed it were removed on
    // 2026-12-14 (Plan momentum, Part 5); the pace card and the goal card
    // come after the chart's card.
    const chart = src.indexOf("<PlanPath");
    const note = src.indexOf("{lastMonths &&");
    const cards = src.indexOf("<PaceCard");
    expect(chart).toBeGreaterThan(-1);
    expect(note).toBeGreaterThan(chart);
    expect(cards).toBeGreaterThan(note);
    expect(src).not.toMatch(/ExpectedPathCheckpoints/);
  });
});
