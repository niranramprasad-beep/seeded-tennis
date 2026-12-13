// ONE projection rule across the public site and the signed-in app (Niran,
// 2026-12-12). With today fixed at 2026-12-12, the app's expected number
// (recruitingTimeUtr, the roadmap's last checkpoint, the fit report, the
// pace check) equals the public site's (the home fit card's
// projectLandingUtr, the quiz and Schools form's buildDiagnosticFitReport)
// for the five cases the brief names, with and without a cap.
//
// And the guard: no expected or estimated UTR the app shows is ever lower
// than the player's UTR today.
import { describe, expect, it } from "vitest";
import { buildDiagnosticFitReport, buildFitReport, expectedPath, projectionPath, recruitingTimeUtr } from "@/lib/fit";
import { projectLandingUtr } from "@/lib/landing-fit";
import { paceCheck } from "@/lib/pace-check";
import { buildUtrChart } from "@/lib/parent-dashboard";
import type { PlayerGender } from "@/lib/types";

const TODAY = new Date(2026, 11, 12);

// The five cases, with the number both sides must print (one decimal; a
// senior's is today's own rating).
const CASES: { name: string; gender: PlayerGender; utr: number; year: number; expected: number }[] = [
  { name: "men 6.0 / 2029", gender: "male", utr: 6.0, year: 2029, expected: 7.9 },
  { name: "men 9.4 / 2028", gender: "male", utr: 9.4, year: 2028, expected: 9.8 },
  { name: "women 9.4 / 2028", gender: "female", utr: 9.4, year: 2028, expected: 9.7 },
  { name: "women 6.0 / 2029", gender: "female", utr: 6.0, year: 2029, expected: 7.4 },
  { name: "a 2027 senior (men 8.2)", gender: "male", utr: 8.2, year: 2027, expected: 8.2 },
];

// Two whole-number caps of the shape projectionCaps() returns (a team top
// plus one); none of them binds the five cases. And no caps at all.
const CAP_SETS = [
  { men: null, women: null },
  { men: 16, women: 12 },
];

function appNumbers(c: (typeof CASES)[number], cap: number | null) {
  const subject = { currentUtr: c.utr, graduationYear: c.year, gender: c.gender, cap, now: TODAY };
  const path = expectedPath(subject);
  const report = buildFitReport({ currentUtr: c.utr, graduationYear: c.year, gender: c.gender, schools: [], cap, now: TODAY });
  return {
    recruiting: recruitingTimeUtr(subject)!.value,
    roadmapFinal: path[path.length - 1].value,
    fitReport: report!.utr.value,
    paceCheck: paceCheck({ currentUtr: c.utr, goalUtr: null, graduationYear: c.year, gender: c.gender, cap, today: TODAY })!.expected,
  };
}

function publicNumbers(c: (typeof CASES)[number], cap: number | null) {
  const landing = projectLandingUtr({
    currentUtr: c.utr,
    graduationYear: c.year,
    gender: c.gender === "male" ? "men" : "women",
    today: TODAY,
    cap,
  })!;
  const quiz = buildDiagnosticFitReport({ todayUtr: c.utr, graduationYear: c.year, gender: c.gender, schools: [], cap, now: TODAY })!;
  return { homeCard: landing.shown, quizAndSchoolsForm: quiz.report.utr.value };
}

describe("the app and the public site give the same expected number (today 2026-12-12)", () => {
  for (const caps of CAP_SETS) {
    it.each(CASES)(`$name (caps ${caps.men ?? "none"}/${caps.women ?? "none"})`, (c) => {
      const cap = c.gender === "male" ? caps.men : caps.women;
      const app = appNumbers(c, cap);
      const pub = publicNumbers(c, cap);
      expect(pub).toEqual({ homeCard: c.expected, quizAndSchoolsForm: c.expected });
      expect(app).toEqual({ recruiting: c.expected, roadmapFinal: c.expected, fitReport: c.expected, paceCheck: c.expected });
    });
  }

  it("the senior's roadmap is today alone, and the report says the date has passed", () => {
    const senior = CASES[4];
    const path = expectedPath({ currentUtr: senior.utr, graduationYear: senior.year, gender: senior.gender, cap: null, now: TODAY });
    expect(path).toHaveLength(1);
    expect(path[0]).toMatchObject({ isToday: true, isFinal: true, value: 8.2 });
    expect(recruitingTimeUtr({ currentUtr: senior.utr, graduationYear: senior.year, gender: senior.gender, cap: null, now: TODAY })!.targetPassed).toBe(true);
  });

  it("the roadmap's checkpoints are today, then each August 1 to the summer before senior year", () => {
    const path = expectedPath({ currentUtr: 6, graduationYear: 2029, gender: "male", cap: null, now: TODAY });
    expect(path.map((p) => [p.date.getFullYear(), p.date.getMonth(), p.date.getDate(), p.display])).toEqual([
      [2026, 11, 12, "6.00"],
      [2027, 7, 1, "6.8"],
      [2028, 7, 1, "7.9"],
    ]);
    expect(path.map((p) => p.isFinal)).toEqual([false, false, true]);
  });
});

describe("guard: no expected or estimated UTR is ever lower than today's", () => {
  const ratings = [1, 2.5, 4, 5.95, 6, 7.25, 8.2, 9.4, 9.47, 10.8, 12, 13.5, 15, 16.5];
  const years = [2026, 2027, 2028, 2029, 2030, 2031];
  // Caps below, at and above today's rating: the rule never lets a cap pull
  // the number under today's.
  const caps = [null, 3, 6, 9, 12, 16];
  const days = [TODAY, new Date(2027, 6, 31), new Date(2027, 7, 1), new Date(2028, 0, 15)];

  it("recruitingTimeUtr, every checkpoint, the chart line, the fit report, the pace check and the parent chart", () => {
    let checked = 0;
    for (const gender of ["male", "female"] as const)
      for (const utr of ratings)
        for (const year of years)
          for (const cap of caps)
            for (const now of days) {
              const subject = { currentUtr: utr, graduationYear: year, gender, cap, now };
              const where = `${gender} ${utr} ${year} cap ${cap} ${now.toDateString()}`;
              expect(recruitingTimeUtr(subject)!.value, where).toBeGreaterThanOrEqual(utr);
              const path = expectedPath(subject);
              for (const p of path) expect(p.value, `${where} ${p.date.toDateString()}`).toBeGreaterThanOrEqual(utr);
              // And the path never falls from one checkpoint to the next.
              for (let i = 1; i < path.length; i++) expect(path[i].value, where).toBeGreaterThanOrEqual(path[i - 1].value);
              for (const p of projectionPath(subject)) expect(p.value, where).toBeGreaterThanOrEqual(utr);
              const report = buildFitReport({ currentUtr: utr, graduationYear: year, gender, schools: [], cap, now });
              expect(report!.utr.value, where).toBeGreaterThanOrEqual(utr);
              const pace = paceCheck({ currentUtr: utr, goalUtr: 10, graduationYear: year, gender, cap, today: now });
              expect(pace!.expected, where).toBeGreaterThanOrEqual(utr);
              const chart = buildUtrChart({ entries: [], currentUtr: utr, graduationYear: year, gender, targetStart: null, cap, now });
              if (chart?.projection) {
                expect(chart.projection.value, where).toBeGreaterThanOrEqual(utr);
                for (const p of chart.projection.path) expect(p.value, where).toBeGreaterThanOrEqual(utr);
              }
              checked++;
            }
    expect(checked).toBe(2 * ratings.length * years.length * caps.length * days.length);
  });
});
