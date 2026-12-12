// The shape of a logged UTR point, and two small date/grade helpers. The
// weighted-regression trend line that lived here was deleted on 2026-12-12
// with the app's old estimate: every projection is THE public rule
// (lib/projection-rule.ts) now.

export interface UtrDataPoint {
  date: Date;
  utr: number;
  /**
   * A point on an assumed line, not a rating anyone logged. lib/fit.ts's
   * loggedPaceFor() never takes a pace from a marked point.
   */
  synthetic?: true;
}

/** "you'll reach 8.2 by fall of junior year" — the nearest upcoming September 1st. */
export function nextFallDate(today: Date = new Date()): Date {
  const fallThisYear = new Date(today.getFullYear(), 8, 1); // Sept 1
  return today <= fallThisYear ? fallThisYear : new Date(today.getFullYear() + 1, 8, 1);
}

const GRADE_STANDING: Record<number, string> = {
  9: "freshman",
  10: "sophomore",
  11: "junior",
  12: "senior",
};

/** "freshman", "sophomore", ... falls back to "Nth-grade" outside that range. */
export function gradeStandingName(grade: number): string {
  return GRADE_STANDING[grade] ?? `${grade}th-grade`;
}
