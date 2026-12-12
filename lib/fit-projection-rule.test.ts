import { describe, expect, it } from "vitest";
import {
  LOGGED_PACE_MAX_MONTHS,
  LOGGED_PACE_MIN_MONTHS,
  LOGGED_PACE_YEAR_AGO_FROM_MONTHS,
  buildFitReport,
  formatPacePerYear,
  loggedPaceFor,
  playerPacePerYear,
  recruitingTimeUtr,
  utrHistoryFromEntries,
} from "./fit";
import { projectUtr } from "./projection-rule";
import { localMonthsBetween } from "./time";
import type { UtrDataPoint } from "./utr-projection";

// recruitingTimeUtr's one rule since 2026-12-12: THE public projection
// (lib/projection-rule.ts projectUtr) with the player's gender and the
// server's cap. The summer before senior year passed → today's rating;
// otherwise the rule's yearly gain to August 1 of graduation year − 1.
// A player's logged history no longer moves the number: the old
// "your own logged pace" rule made a projection change right after sign-up
// (docs/DECISIONS.md, 2026-11-18, superseded). The logged pace survives only
// as context ("your pace" on /plan), through loggedPaceFor below.

const NOW = new Date(2026, 10, 18, 12, 0, 0); // Wed Nov 18 2026, local noon
const day = (y: number, m: number, d: number) => new Date(y, m - 1, d);
const pt = (y: number, m: number, d: number, utr: number): UtrDataPoint => ({ date: day(y, m, d), utr });
const base = { currentUtr: 8, graduationYear: 2030, gender: "male" as const, cap: null, now: NOW };

describe("rule 1: the summer before senior year has passed", () => {
  it("today's rating, labelled as today's, with no caveat", () => {
    const r = recruitingTimeUtr({ ...base, graduationYear: 2027 })!;
    expect(r.source).toBe("current");
    expect(r.value).toBe(8);
    expect(r.isProjected).toBe(false);
    expect(r.targetPassed).toBe(true);
    expect(r.assumption).toBeNull();
    expect(r.year).toBe(2026);
  });
});

describe("rule 2: the public rule's expected number", () => {
  it("is projectUtr's shown number, labelled expected, for August 1 of grad − 1", () => {
    const r = recruitingTimeUtr(base)!;
    const p = projectUtr({ currentUtr: 8, graduationYear: 2030, gender: "male", cap: null, today: NOW })!;
    expect(r.value).toBe(p.shown);
    expect(r.source).toBe("expected");
    expect(r.basis).toBe("projected");
    expect(r.isProjected).toBe(true);
    expect(r.targetPassed).toBe(false);
    expect(r.year).toBe(2029);
    expect(r.assumption).toBe("Projection is an estimate, not a promise.");
  });

  it("is held at the server's cap, and the cap never pulls a real rating down", () => {
    const capped = recruitingTimeUtr({ ...base, gender: "female", currentUtr: 11, cap: 11.5 })!;
    expect(capped.value).toBe(11.5);
    expect(capped.cappedByCeiling).toBe(true);
    const above = recruitingTimeUtr({ ...base, gender: "female", currentUtr: 13, cap: 12 })!;
    expect(above.value).toBe(13);
    expect(above.isProjected).toBe(false);
  });

  it("never rounds below today's rating", () => {
    // Held at a cap below today: today's exact 8.24, not a rounded 8.2.
    expect(recruitingTimeUtr({ ...base, currentUtr: 8.24, cap: 8 })!.value).toBe(8.24);
  });

  it("buildFitReport judges on that number, whatever the player has logged", () => {
    const report = buildFitReport({ ...base, schools: [] })!;
    expect(report.utr).toEqual(recruitingTimeUtr(base));
  });
});

describe("the logged pace (context only: it projects nothing)", () => {
  it("the window constants are the documented 5 / 9 / 13 months", () => {
    expect([LOGGED_PACE_MIN_MONTHS, LOGGED_PACE_YEAR_AGO_FROM_MONTHS, LOGGED_PACE_MAX_MONTHS]).toEqual([5, 9, 13]);
  });

  it("year-ago rating: (today − past) / months", () => {
    const p = loggedPaceFor({ currentUtr: 8, history: [pt(2025, 11, 18, 7)], now: NOW })!;
    expect(p.months).toBe(12);
    expect(p.perMonth).toBeCloseTo(1 / 12, 12);
    expect(p.perYear).toBeCloseTo(1, 12);
    expect(playerPacePerYear({ currentUtr: 8, history: [pt(2025, 11, 18, 7)], now: NOW })).toBeCloseTo(1, 12);
  });

  it("prefers a year-ago rating (closest to 12) over a 6-month one", () => {
    const p = loggedPaceFor({ currentUtr: 8, history: [pt(2025, 10, 30, 6.5), pt(2025, 12, 1, 7), pt(2026, 5, 18, 7.9)], now: NOW })!;
    expect(p.from.date).toEqual(day(2025, 12, 1)); // 11.5 months beats 12.6
  });

  it("ignores ratings Postgres would refuse and synthetic points", () => {
    expect(loggedPaceFor({ currentUtr: 8, history: [pt(2025, 11, 18, 0), pt(2026, 5, 18, 17)], now: NOW })).toBeNull();
    expect(loggedPaceFor({ currentUtr: 8, history: [{ ...pt(2026, 5, 18, 7), synthetic: true }], now: NOW })).toBeNull();
  });

  it("window edges are local calendar days, inclusive: 13 months and 5 months count, a day beyond does not", () => {
    const pick = (h: UtrDataPoint[]) => loggedPaceFor({ currentUtr: 8, history: h, now: NOW })?.from.date ?? null;
    expect(pick([pt(2025, 10, 18, 7)])).toEqual(day(2025, 10, 18)); // exactly 13
    expect(pick([pt(2025, 10, 17, 7)])).toBeNull(); // 13 months + 1 day
    expect(pick([pt(2026, 6, 18, 7)])).toEqual(day(2026, 6, 18)); // exactly 5
    expect(pick([pt(2026, 6, 19, 7)])).toBeNull(); // 1 day under 5
    // The time of day on either side does not move an edge.
    expect(loggedPaceFor({ currentUtr: 8, history: [pt(2025, 10, 18, 7)], now: new Date(2026, 10, 18, 23, 59) })).not.toBeNull();
    expect(loggedPaceFor({ currentUtr: 8, history: [pt(2026, 6, 18, 7)], now: new Date(2026, 10, 18, 0, 1) })).not.toBeNull();
  });

  it("9 months is the year-ago side of the split; a day younger is the 6-month side", () => {
    // Exactly 9 months (year side) beats a 6-month rating; a day younger
    // (six side) loses to the one closer to 6.
    const h9 = [pt(2026, 2, 18, 7.1), pt(2026, 5, 18, 7.6)];
    expect(loggedPaceFor({ currentUtr: 8, history: h9, now: NOW })!.from.date).toEqual(day(2026, 2, 18));
    const h9less = [pt(2026, 2, 19, 7.1), pt(2026, 5, 18, 7.6)];
    expect(loggedPaceFor({ currentUtr: 8, history: h9less, now: NOW })!.from.date).toEqual(day(2026, 5, 18));
  });

  it("ties go to the more recent rating; two on one day to the later row", () => {
    // 11 and 13 months are equally close to 12.
    expect(
      loggedPaceFor({ currentUtr: 8, history: [pt(2025, 10, 18, 7), pt(2025, 12, 18, 7.2)], now: NOW })!.from.utr
    ).toBe(7.2);
    expect(
      loggedPaceFor({ currentUtr: 8, history: [pt(2025, 11, 18, 7), pt(2025, 11, 18, 7.3)], now: NOW })!.from.utr
    ).toBe(7.3);
  });

  it("formats the pace signed, to two decimals, a year, with no negative zero", () => {
    expect(formatPacePerYear(1.0)).toBe("+1.00 a year");
    expect(formatPacePerYear(1.449)).toBe("+1.45 a year");
    expect(formatPacePerYear(0)).toBe("+0.00 a year");
    expect(formatPacePerYear(-0.001)).toBe("+0.00 a year");
    expect(formatPacePerYear(-0.126)).toBe("−0.13 a year");
    // A pace something NEEDS is unsigned: "needs about 2.25 a year".
    expect(formatPacePerYear(2.25, { signed: false })).toBe("2.25 a year");
  });
});


describe("dates", () => {
  it("localMonthsBetween counts calendar months by local day", () => {
    expect(localMonthsBetween(day(2025, 11, 18), new Date(2026, 10, 18, 23, 30))).toBe(12);
    expect(localMonthsBetween(day(2026, 5, 18), NOW)).toBe(6);
    expect(localMonthsBetween(day(2026, 2, 28), day(2026, 8, 31))).toBeCloseTo(6 + 3 / 31, 12);
    expect(localMonthsBetween(NOW, day(2026, 5, 18))).toBe(-6);
  });

  it("utrHistoryFromEntries reads a date-only row as that LOCAL day", () => {
    const [p] = utrHistoryFromEntries([{ utr: 7, recordedAt: "2025-10-18" }]);
    expect([p.date.getFullYear(), p.date.getMonth(), p.date.getDate(), p.date.getHours()]).toEqual([2025, 9, 18, 0]);
  });
});

