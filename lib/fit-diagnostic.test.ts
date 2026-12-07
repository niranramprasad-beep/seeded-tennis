import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { buildSync } from "esbuild";
import {
  SUMMER_STARTED_NOTE,
  buildDiagnosticFitReport,
  diagnosticProjection,
  projectionTargetDate,
} from "./fit";
import { PROJECTION_NOTE, projectUtr } from "./projection-rule";
import { toLocalDateString, shiftLocalMonths } from "./time";
import type { SchoolLite } from "./types";

// The /onboarding diagnostic's projection (board 20). Since 2026-12-06 it is
// THE public projection rule (lib/projection-rule.ts): a yearly gain that
// shrinks as the rating rises, to August 1 of the summer before senior year,
// capped by the server's whole-number cap. Past ratings are context only.
// Expected values were worked out from the rule by hand (a separate script).

const NOW = new Date(2026, 10, 18, 12, 0, 0); // Nov 18 2026, local noon

describe("diagnosticProjection", () => {
  it("projects with the one public rule to the summer before senior year", () => {
    const p = diagnosticProjection({ todayUtr: 8, graduationYear: 2030, gender: "male", now: NOW })!;
    expect(p.basis).toBe("projection-rule");
    expect(p.value).toBe(10.1);
    expect(p.display).toBe("10.1");
    expect(p.targetYear).toBe(2029);
    expect(p.isEstimate).toBe(true);
    expect(p.note).toBe(PROJECTION_NOTE);
    expect(p.recruiting.value).toBe(p.value);
    expect(p.recruiting.low).toBe(p.value);
    expect(p.recruiting.high).toBe(p.value);
    const rule = projectUtr({ currentUtr: 8, graduationYear: 2030, gender: "men", today: NOW, cap: null })!;
    expect(p.value).toBe(rule.shown);
  });

  it("women gain 70% of the men's rate", () => {
    expect(diagnosticProjection({ todayUtr: 8, graduationYear: 2029, gender: "female", now: NOW })!.value).toBe(9.0);
    expect(diagnosticProjection({ todayUtr: 8, graduationYear: 2029, gender: "male", now: NOW })!.value).toBe(9.5);
  });

  it("past ratings are context, never an input", () => {
    const plain = diagnosticProjection({ todayUtr: 8, graduationYear: 2030, gender: "male", now: NOW })!;
    const withPast = diagnosticProjection({
      todayUtr: 8,
      yearAgoUtr: 7,
      sixMonthsAgoUtr: 7.9,
      graduationYear: 2030,
      gender: "male",
      now: NOW,
    })!;
    expect(withPast.value).toBe(plain.value);
    expect(withPast.recentChange).toBe("up 1.0 in the last year");
    expect(plain.recentChange).toBeNull();
    const falling = diagnosticProjection({ todayUtr: 8, sixMonthsAgoUtr: 8.4, graduationYear: 2030, gender: "male", now: NOW })!;
    expect(falling.value).toBe(plain.value);
    expect(falling.recentChange).toBe("down 0.4 in the last 6 months");
  });

  it("target summer already passed: today's rating, and it says so", () => {
    const p = diagnosticProjection({ todayUtr: 8.37, yearAgoUtr: 7, graduationYear: 2027, gender: "male", now: NOW })!;
    expect(p.basis).toBe("summer-started");
    expect(p.value).toBe(8.37);
    expect(p.display).toBe("8.37");
    expect(p.isEstimate).toBe(false);
    expect(p.monthsToTarget).toBe(0);
    expect(p.note).toBe(SUMMER_STARTED_NOTE);
    expect(p.recruiting.isProjected).toBe(false);
  });

  it("holds at the server's cap, never below today", () => {
    const capped = diagnosticProjection({ todayUtr: 14.9, graduationYear: 2030, gender: "male", cap: 16, now: NOW })!;
    expect(capped.value).toBe(16);
    expect(capped.cappedByCeiling).toBe(true);
    const above = diagnosticProjection({ todayUtr: 13, graduationYear: 2030, gender: "female", cap: 12, now: NOW })!;
    expect(above.value).toBe(13);
  });

  it("no usable rating today → null, never a default", () => {
    for (const todayUtr of [null, undefined, 0, 0.5, 17, Number.NaN]) {
      expect(diagnosticProjection({ todayUtr, graduationYear: 2030, gender: "male", now: NOW })).toBeNull();
    }
  });

  it("ignores past ratings outside 1–16.5 rather than describing them", () => {
    const p = diagnosticProjection({
      todayUtr: 8,
      yearAgoUtr: 0,
      sixMonthsAgoUtr: 20,
      graduationYear: 2030,
      gender: "male",
      now: NOW,
    })!;
    expect(p.recentChange).toBeNull();
  });
});

describe("buildDiagnosticFitReport: the report bands at the number the card shows", () => {
  const SCHOOLS = [
    { slug: "a", minCompetitiveUTR: 12.4, avgRosterUTR: 13.6 },
    { slug: "b", minCompetitiveUTR: 10.0, avgRosterUTR: 11.2 },
    { slug: "c", minCompetitiveUTR: 8.6, avgRosterUTR: 9.6 },
    { slug: "d", minCompetitiveUTR: 6.2, avgRosterUTR: 7.4 },
  ].map((s) => ({ ...s, id: s.slug, name: s.slug, shortName: s.slug }) as unknown as SchoolLite);

  it("projected view, judged at the projection as printed", () => {
    const built = buildDiagnosticFitReport({
      todayUtr: 8,
      yearAgoUtr: 7,
      graduationYear: 2030,
      gender: "male",
      schools: SCHOOLS,
      now: NOW,
    })!;
    expect(built.report.utr).toBe(built.projection.recruiting);
    expect(built.report.utr.value).toBe(10.1);
    expect(built.report.utr.isProjected).toBe(true);
    expect(built.report.view).toBe("recruiting");
    expect(built.report.utr.low).toBe(built.report.utr.high);
    expect(built.report.utr.assumption).toBe(built.projection.note);
    expect(built.report.inRange).toBe(built.report.counts.target + built.report.counts.likely);
    // 10.1 vs a team average of 9.6: at or above → Safe bet.
    expect(built.report.bandBySlug.get("c")).toBe("likely");
    // 10.1 vs 11.2: 1.1 below → Stretch.
    expect(built.report.bandBySlug.get("b")).toBe("reach");
    // 10.1 vs 13.6: 3.5 below → Long shot.
    expect(built.report.bandBySlug.get("a")).toBe("out-of-range");
  });

  it("projection.recruiting carries the same year and value", () => {
    const p = diagnosticProjection({ todayUtr: 9, sixMonthsAgoUtr: 8.5, graduationYear: 2029, gender: "female", now: NOW })!;
    const r = p.recruiting;
    expect(r.value).toBe(p.value);
    expect(r.value).toBe(9.9);
    expect(r.year).toBe(2028);
    expect(r.basis).toBe("projected");
  });

  it("no rating → null (the report shows its honest empty state)", () => {
    expect(
      buildDiagnosticFitReport({ todayUtr: null, graduationYear: 2030, gender: "male", schools: SCHOOLS, now: NOW })
    ).toBeNull();
  });
});

describe("month arithmetic and local dates (leap years, short months, time zones)", () => {
  it("clamps to the end of a shorter month instead of rolling into the next", () => {
    expect(toLocalDateString(shiftLocalMonths(new Date(2026, 7, 31), -6))).toBe("2026-02-28");
    expect(toLocalDateString(shiftLocalMonths(new Date(2028, 7, 31), -6))).toBe("2028-02-29"); // leap
    expect(toLocalDateString(shiftLocalMonths(new Date(2028, 1, 29), -12))).toBe("2027-02-28");
    expect(toLocalDateString(shiftLocalMonths(new Date(2027, 2, 31), -1))).toBe("2027-02-28");
    expect(toLocalDateString(shiftLocalMonths(new Date(2026, 0, 15), -6))).toBe("2025-07-15"); // across a year
    expect(toLocalDateString(shiftLocalMonths(new Date(2026, 4, 31), -6))).toBe("2025-11-30");
  });

  // A test worker cannot change its own time zone (ICU reads TZ once), so
  // each zone runs the REAL modules in a fresh `node` with TZ set: the
  // modules are bundled with esbuild and piped in. The first value proves
  // the zone took effect, so these can never all quietly run in the
  // machine's own zone (which a first version of this test did).
  const OFFSET_NOV_2026: Record<string, number> = {
    "America/Los_Angeles": 480,
    "Pacific/Auckland": -780,
    UTC: 0,
    "Asia/Kolkata": -330,
  };
  const probe = buildSync({
    stdin: {
      contents: `
        import { toLocalDateString, shiftLocalMonths } from "@/lib/time";
        import { projectionTargetDate } from "@/lib/fit";
        import { pastRatingDate, pastRatingMonthLabel, diagnosticUtrEntries, EMPTY_ANSWERS } from "@/lib/onboarding/diagnostic";
        const lateEvening = new Date(2026, 10, 18, 23, 30, 0);
        const justAfterMidnight = new Date(2026, 10, 1, 0, 5, 0);
        const leapEdge = new Date(2028, 7, 31, 23, 59, 0);
        console.log(JSON.stringify({
          offset: new Date(2026, 10, 18).getTimezoneOffset(),
          late: toLocalDateString(lateEvening),
          lateMinus6: pastRatingDate(6, lateEvening),
          lateLabel6: pastRatingMonthLabel(6, lateEvening),
          lateLabel12: pastRatingMonthLabel(12, lateEvening),
          midnightMinus12: toLocalDateString(shiftLocalMonths(justAfterMidnight, -12)),
          leapMinus6: pastRatingDate(6, leapEdge),
          target: toLocalDateString(projectionTargetDate(2030)),
          entries: diagnosticUtrEntries(
            { ...EMPTY_ANSWERS, role: "player", utrTodayText: "8.25", utrSixMonthsText: "7.9", utrYearText: "7.4" },
            lateEvening
          ).map((e) => e.recordedAt),
        }));
      `,
      resolveDir: process.cwd(),
      loader: "ts",
    },
    bundle: true,
    platform: "node",
    format: "cjs",
    write: false,
    logLevel: "silent",
  }).outputFiles[0].text;

  for (const tz of Object.keys(OFFSET_NOV_2026)) {
    it(`late evening, just after midnight and Aug 31 of a leap year keep their local dates in ${tz}`, () => {
      const out = JSON.parse(
        execFileSync(process.execPath, ["-"], { input: probe, env: { ...process.env, TZ: tz }, encoding: "utf8" })
      );
      expect(out.offset, "the child really ran in this zone").toBe(OFFSET_NOV_2026[tz]);
      expect(out.late).toBe("2026-11-18");
      expect(out.lateMinus6).toBe("2026-05-18");
      expect(out.lateLabel6).toBe("May 2026");
      expect(out.lateLabel12).toBe("November 2025");
      expect(out.midnightMinus12).toBe("2025-11-01");
      expect(out.leapMinus6).toBe("2028-02-29");
      // The projection target is local June 1 wherever you are.
      expect(out.target).toBe("2029-06-01");
      expect(out.entries).toEqual(["2025-11-18", "2026-05-18", "2026-11-18"]);
    });
  }
});
