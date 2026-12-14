import { describe, expect, it } from "vitest";
import {
  budgetBar,
  budgetMessage,
  budgetStatus,
  buildParentDashboard,
  buildUtrChart,
  nextEvent,
  parentWeekActions,
  recentExpenses,
  seasonBudgetView,
  seasonSpendKpi,
  targetSchoolsKpi,
  tournamentCheckHref,
  utrChartAriaLabel,
  utrChartCaption,
  utrKpi,
  weeklyReportHasNews,
  type ChartInput,
} from "./parent-dashboard";
import { buildFitReport, expectedPath, recruitingTimeUtr } from "./fit";
import { fitBandForGap, fitGap, labelStartsAt, type FitTeam } from "./school-fit";
import { formatShortDate } from "./time";
import { formatUtrEstimate } from "./utils";
import type { TournamentEntry } from "./db/events";
import type { BudgetExpense } from "./db/family";
import type { SchoolLite, SchoolUtrRange } from "./types";

// Every sentence /family prints to a parent, pinned against the numbers it
// came from. All dates are injected and LOCAL (new Date(y, m, d)).

const NOW = new Date(2026, 10, 18, 10); // Wed Nov 18 2026, 10:00 local

// THE FIT RULE these sentences rest on (Niran, 2026-11-30): one team number
// per school — the one on its row: a checked roster's exact average
// (utrRange.mean), an unchecked team's estimate (avgRosterUTR) — and the gap
// from it to the rating. 0 or less = Strong fit, up to 0.5 = Good match, up to
// 1.5 = Stretch, more = Long shot. No floor and no median decides a label.

/** A team with a checked roster. Only `mean` is its team number; the median
 *  (also `avgRosterUTR` on a checked school) and the floor are carried along
 *  and set apart from the mean so a test fails if either is read instead. */
function checkedTeam(slug: string, mean: number | null, middle = (mean ?? 9) + 0.6) {
  const utrRange: SchoolUtrRange = {
    low: middle - 1,
    middle,
    high: middle + 1,
    mean,
    source: "Hand-curated from public sources: Test source",
    sourceUrl: null,
    sourceDate: "2026-11-01",
  };
  return { slug, shortName: `School ${slug.toUpperCase()}`, avgRosterUTR: middle, utrRange };
}

/** A team with no checked roster: Seeded's estimate is its team number. */
function estimatedTeam(slug: string, avgRosterUTR: number) {
  return { slug, shortName: `School ${slug.toUpperCase()}`, avgRosterUTR };
}

/** The chart's line for a one-school list, as buildParentDashboard hands it
 *  to the chart: where a Good match starts at that team, and how it prints. */
function lineFor(team: FitTeam): { targetStart: number; targetStartText: string } {
  const start = labelStartsAt("target", team);
  return { targetStart: start.utr, targetStartText: start.text };
}

/** The label the one rule gives `utr` at `team` (internal key). */
const labelAt = (utr: number, team: FitTeam) => fitBandForGap(fitGap(utr, team));

const entry = (over: Partial<TournamentEntry>): TournamentEntry => ({
  id: "t1",
  userId: "kid",
  name: "Winter Open",
  level: "L4",
  eventDate: "2026-12-05",
  city: "Rockville",
  state: "MD",
  travelHours: 2,
  distanceMiles: 90,
  drawUtr: null,
  goalUtr: null,
  entryCost: 90,
  travelCost: 60,
  status: "saved",
  createdAt: "2026-11-01T00:00:00Z",
  ...over,
});

describe("budget status thresholds", () => {
  it("normal below 90%, near from 90% to the limit, over past it", () => {
    expect(budgetStatus(0, 1000)).toBe("normal");
    expect(budgetStatus(899, 1000)).toBe("normal");
    expect(budgetStatus(900, 1000)).toBe("near");
    expect(budgetStatus(1000, 1000)).toBe("near");
    expect(budgetStatus(1000.01, 1000)).toBe("over");
  });

  it("a bar with a limit carries its status, percent, room and overage", () => {
    const b = budgetBar({ key: "gear", label: "Gear", spent: 560, limit: 500 });
    expect(b).toMatchObject({ status: "over", usedPct: 112, left: 0, overBy: 60, widthPct: 100 });
    const n = budgetBar({ key: "x", label: "X", spent: 460, limit: 500 });
    expect(n).toMatchObject({ status: "near", usedPct: 92, left: 40, overBy: 0 });
  });

  it("a bar without a limit has no status at all — only its share of the total", () => {
    const b = budgetBar({ key: "travel", label: "Travel", spent: 750, limit: null, scale: 3000 });
    expect(b.status).toBeNull();
    expect(b.usedPct).toBeNull();
    expect(b.widthPct).toBe(25);
  });
});

describe("the budget message", () => {
  it("Board 22's example: says where it is over AND where money is left", () => {
    const total = budgetBar({ key: "total", label: "Season total", spent: 2460, limit: 3000 });
    const gear = budgetBar({ key: "gear", label: "Gear", spent: 360, limit: 300 });
    const lessons = budgetBar({ key: "lessons", label: "Lessons", spent: 820, limit: 1200 });
    expect(budgetMessage(total, [gear, lessons])).toEqual({
      tone: "over",
      text: "Gear is $60 over. Lessons has $380 left, so the season total is still under budget.",
    });
  });

  it("over in a category AND in total says both, never 'still under budget'", () => {
    const total = budgetBar({ key: "total", label: "Season total", spent: 3100, limit: 3000 });
    const gear = budgetBar({ key: "gear", label: "Gear", spent: 400, limit: 300 });
    const lessons = budgetBar({ key: "lessons", label: "Lessons", spent: 1100, limit: 1200 });
    expect(budgetMessage(total, [gear, lessons])!.text).toBe(
      "Gear is $100 over. Lessons has $100 left, but the season total is $100 over."
    );
  });

  it("with only a season total (today's data model): over names the biggest cost", () => {
    const v = seasonBudgetView({ totalBudget: 3000, spent: 3060, entriesSpent: 900, travelSpent: 1460, campsSpent: 700 });
    expect(v.total.status).toBe("over");
    expect(v.categories.every((c) => c.status === null)).toBe(true);
    expect(v.message).toEqual({
      tone: "over",
      text: "The season total is $60 over budget. Travel is the biggest cost so far, at $1,460.",
    });
  });

  it("near says how much is used and how much is left", () => {
    const v = seasonBudgetView({ totalBudget: 3000, spent: 2760, entriesSpent: 1000, travelSpent: 1000, campsSpent: 760 });
    expect(v.message).toEqual({ tone: "near", text: "92% of the season budget is used. $240 is left." });
  });

  it("normal and no-budget say nothing", () => {
    expect(seasonBudgetView({ totalBudget: 3000, spent: 2460, entriesSpent: 2460, travelSpent: 0, campsSpent: 0 }).message).toBeNull();
    expect(seasonBudgetView({ totalBudget: 0, spent: 300, entriesSpent: 300, travelSpent: 0, campsSpent: 0 }).message).toBeNull();
  });
});

describe("KPI sentences", () => {
  it("season spend: '$2,460 / of $3,000 · 82% used'", () => {
    const v = seasonBudgetView({ totalBudget: 3000, spent: 2460, entriesSpent: 2460, travelSpent: 0, campsSpent: 0 });
    expect(seasonSpendKpi(v)).toEqual({ value: "$2,460", detail: "of $3,000 · 82% used", status: "normal" });
    const none = seasonBudgetView({ totalBudget: 0, spent: 120, entriesSpent: 120, travelSpent: 0, campsSpent: 0 });
    expect(seasonSpendKpi(none)).toEqual({ value: "$120", detail: "No season budget set yet", status: null });
  });

  it("target schools: a true sentence from the report's own in-range count", () => {
    expect(targetSchoolsKpi({ inRange: 3 }, 3).sentence).toBe("All 3 are in range.");
    expect(targetSchoolsKpi({ inRange: 2 }, 2).sentence).toBe("Both are in range.");
    expect(targetSchoolsKpi({ inRange: 1 }, 1).sentence).toBe("It's in range: a Good match or Strong fit.");
    expect(targetSchoolsKpi({ inRange: 2 }, 5).sentence).toBe("2 of 5 are in range.");
    expect(targetSchoolsKpi({ inRange: 1 }, 5).sentence).toBe("1 of 5 is in range.");
    expect(targetSchoolsKpi({ inRange: 0 }, 4).sentence).toBe("None of the 4 are in range yet.");
    expect(targetSchoolsKpi(null, 4).sentence).toBe("No UTR yet, so no fit.");
    expect(targetSchoolsKpi({ inRange: 0 }, 0).sentence).toBe("No target schools saved yet.");
  });

  it("target schools: agrees with buildFitReport for real schools", () => {
    // A senior, so the report judges today's rating, 9.20. School b's floor
    // is set where the old floor-and-middle rule said the opposite (below a
    // floor was never in range), so the count fails if a floor decides a
    // label again: it would read "1 of 3".
    const schools = [
      { slug: "a", minCompetitiveUTR: 8, avgRosterUTR: 9 }, // 0.20 above "est. 9.0": Strong fit
      { slug: "b", minCompetitiveUTR: 9.5, avgRosterUTR: 9.6 }, // 0.40 below, and below its floor: Good match
      { slug: "c", minCompetitiveUTR: 13, avgRosterUTR: 14 }, // 4.80 below: Long shot
    ] as SchoolLite[];
    const report = buildFitReport({ currentUtr: 9.2, graduationYear: 2027, gender: "male", schools, now: NOW })!;
    expect([...report.bandBySlug]).toEqual([
      ["a", "likely"],
      ["b", "target"],
      ["c", "out-of-range"],
    ]);
    expect(report.inRange).toBe(2);
    expect(targetSchoolsKpi(report, 3).sentence).toBe("2 of 3 are in range.");

    // Above a team's floor is not "in range": 9.20 is over this floor (8.5)
    // and 0.80 below the team's number, a Stretch.
    const stretch = [{ slug: "d", minCompetitiveUTR: 8.5, avgRosterUTR: 10 }] as SchoolLite[];
    const one = buildFitReport({ currentUtr: 9.2, graduationYear: 2027, gender: "male", schools: stretch, now: NOW })!;
    expect(one.bandBySlug.get("d")).toBe("reach");
    expect(targetSchoolsKpi(one, 1).sentence).toBe("It's not in range yet.");

    // A checked roster counts on its average (9.60, 0.40 away), not its
    // median (10.4, 1.20 away).
    const checked = [{ ...checkedTeam("e", 9.6, 10.4), minCompetitiveUTR: 9.4 }] as SchoolLite[];
    const avg = buildFitReport({ currentUtr: 9.2, graduationYear: 2027, gender: "male", schools: checked, now: NOW })!;
    expect(targetSchoolsKpi(avg, 1).sentence).toBe("It's in range: a Good match or Strong fit.");
  });

  it("UTR: two decimals, a real delta with its month, and never a number nobody logged", () => {
    const entries = [
      { utr: 7.0, recordedAt: "2026-02-10" },
      { utr: 7.2, recordedAt: "2026-06-01" },
      { utr: 7.5, recordedAt: "2026-11-01" },
    ];
    expect(utrKpi(entries, 7.5, NOW)).toEqual({
      hasUtr: true,
      value: "7.50",
      delta: 0.5,
      deltaText: "+7.1% (+0.50) since February",
      deltaAmount: "+0.50",
      deltaPercent: "+7.1%",
      since: "February",
      direction: "up",
    });
    expect(utrKpi(entries, null, NOW)).toMatchObject({ hasUtr: false, value: "No UTR yet", deltaText: null });
    expect(utrKpi(entries, 0, NOW).value).toBe("No UTR yet");
    expect(utrKpi([{ utr: 7.5, recordedAt: "2026-11-01" }], 7.5, NOW).deltaText).toBeNull();
  });

  it("UTR: a fall reads as a fall, with a minus sign, and a stale baseline names its year", () => {
    const down = utrKpi(
      [
        { utr: 8.1, recordedAt: "2025-03-02" },
        { utr: 7.9, recordedAt: "2026-10-01" },
      ],
      7.9,
      NOW
    );
    expect(down.deltaText).toBe("−2.5% (−0.20) since March 2025");
    expect(down.direction).toBe("down");
  });

  it("UTR: a YYYY-MM-DD is a LOCAL date (Feb 1 is never 'since January')", () => {
    const k = utrKpi(
      [
        { utr: 6.0, recordedAt: "2026-02-01" },
        { utr: 6.4, recordedAt: "2026-11-01" },
      ],
      6.4,
      NOW
    );
    expect(k.deltaText).toBe("+6.7% (+0.40) since February");
    expect(formatShortDate("2026-12-01")).toBe("Dec 1");
  });

  it("next event: soonest on or after today (local), with its place", () => {
    const e = nextEvent(
      [
        entry({ id: "past", eventDate: "2026-11-17" }),
        entry({ id: "today", eventDate: "2026-11-18", name: "Today Classic" }),
        entry({ id: "later", eventDate: "2026-12-20" }),
      ],
      NOW
    )!;
    expect(e.id).toBe("today");
    expect(e.daysAway).toBe(0);
    expect(e.dateLabel).toBe("Wed, Nov 18");
    expect(e.place).toBe("Rockville, MD");
    expect(nextEvent([entry({ eventDate: "2026-01-01" })], NOW)).toBeNull();
  });
});

describe("recent expenses and the week's actions", () => {
  const expenses: BudgetExpense[] = [
    { id: "x1", category: "camps", label: "Racquet restring", amount: 40, expenseDate: "2026-11-15", createdAt: "" },
    { id: "x2", category: "travel", label: "Hotel", amount: 210, expenseDate: "2026-10-02", createdAt: "" },
  ];

  it("newest first, entered tournaments only, local dates, whole dollars", () => {
    const rows = recentExpenses(
      [entry({ id: "e1", status: "entered", eventDate: "2026-11-01" }), entry({ id: "s1", status: "saved" })],
      expenses
    );
    expect(rows.map((r) => r.id)).toEqual(["x1", "e1", "x2"]);
    expect(rows[0]).toEqual({ id: "x1", dateLabel: "Nov 15", item: "Racquet restring", category: "Camps", amount: "$40" });
    expect(rows[1]).toMatchObject({ item: "Winter Open", category: "Tournament", amount: "$150" });
  });

  it("the report is 'ready' only when something happened this week", () => {
    const quiet = { utrEntries: [], outreachUpdatedAt: [], expenses: [], entries: [], now: NOW };
    expect(weeklyReportHasNews(quiet)).toBe(false);
    expect(weeklyReportHasNews({ ...quiet, utrEntries: [{ recordedAt: "2026-11-16" }] })).toBe(true);
    expect(weeklyReportHasNews({ ...quiet, utrEntries: [{ recordedAt: "2026-11-01" }] })).toBe(false);
    expect(weeklyReportHasNews({ ...quiet, entries: [{ eventDate: "2026-11-22" }] })).toBe(true);
    expect(weeklyReportHasNews({ ...quiet, outreachUpdatedAt: ["2026-11-17T20:00:00Z"] })).toBe(true);
  });

  it("only real actions; 'Read it' is the one primary", () => {
    const over = seasonBudgetView({ totalBudget: 1000, spent: 1060, entriesSpent: 1060, travelSpent: 0, campsSpent: 0 });
    const ok = seasonBudgetView({ totalBudget: 1000, spent: 100, entriesSpent: 100, travelSpent: 0, campsSpent: 0 });
    const ev = nextEvent([entry({})], NOW);
    const all = parentWeekActions({ childFirst: "Maya", reportHasNews: true, budget: over, nextEvent: ev, checkHref: "/tournament-fit?x" });
    expect(all.map((a) => [a.id, a.label])).toEqual([
      ["report", "Read it"],
      ["budget", "Adjust"],
      ["event", "Check"],
    ]);
    expect(all.filter((a) => a.primary).map((a) => a.id)).toEqual(["report"]);
    expect(all[1].text).toBe("The season budget is $60 over.");
    expect(parentWeekActions({ childFirst: "Maya", reportHasNews: false, budget: ok, nextEvent: null, checkHref: null })).toEqual([]);
  });

  it("'Check' opens the tournament checker with the event filled in", () => {
    const href = tournamentCheckHref(entry({}), 7.45);
    expect(href.startsWith("/tournament-fit?")).toBe(true);
    const p = new URLSearchParams(href.split("?")[1]);
    expect(p.get("name")).toBe("Winter Open");
    expect(p.get("utr")).toBe("7.45");
    expect(p.get("travel")).toBe("short");
    expect(new URLSearchParams(tournamentCheckHref(entry({}), null).split("?")[1]).get("utr")).toBeNull();
  });
});

describe("the UTR chart: every number from lib/fit.ts, every sentence true", () => {
  // The chart follows the shared rule (lib/projection-rule.ts), the same one
  // the fit report beside it and the player's own screens use: no logged
  // history decides it (2026-12-12).
  //
  // THE LINE (Niran, 2026-11-30): where a Good match starts, 0.5 below the
  // lowest team number on the list. Here the list is one checked roster
  // averaging 9.00, so the line is 8.50.
  const TEAM = checkedTeam("a", 9.0);
  const input: ChartInput = {
    entries: [
      { utr: 7.0, recordedAt: "2025-09-10" },
      { utr: 7.5, recordedAt: "2026-11-01" },
    ],
    currentUtr: 7.5,
    graduationYear: 2029,
    gender: "female",
    ...lineFor(TEAM),
    now: NOW,
  };
  const subjectOf = (i: ChartInput) => ({
    currentUtr: i.currentUtr,
    graduationYear: i.graduationYear!,
    gender: i.gender!,
    cap: i.cap ?? null,
    now: NOW,
  });
  const rtuFor = (i: ChartInput) => recruitingTimeUtr(subjectOf(i))!;

  it("the projection's end is recruitingTimeUtr's, exactly, and the line is the expected path", () => {
    const model = buildUtrChart(input)!;
    const rtu = rtuFor(input);
    expect(rtu.source).toBe("expected");
    expect(model.projection!.value).toBe(rtu.value);
    expect(model.projection!.year).toBe(2028);
    // Today, then each August 1 up to the summer before senior year.
    expect(model.projection!.path).toEqual(expectedPath(subjectOf(input)).map((c) => ({ date: c.date, value: c.value })));
    const last = model.projection!.path[model.projection!.path.length - 1];
    expect(last.value).toBe(rtu.value);
    expect(model.projection!.path[0].value).toBe(7.5);
    // Never below today, at any step.
    for (const step of model.projection!.path) expect(step.value).toBeGreaterThanOrEqual(7.5);
    expect(model.domain.min).toBeLessThanOrEqual(7.0);
    expect(model.domain.max).toBeGreaterThanOrEqual(rtu.value);
  });

  it("logged history does not move the line: the shared rule reads today's rating only", () => {
    const steep = { ...input, entries: [{ utr: 6.0, recordedAt: "2026-02-10" }, { utr: 7.5, recordedAt: "2026-11-01" }] };
    const falling = { ...input, entries: [{ utr: 8.5, recordedAt: "2026-02-10" }] };
    expect(buildUtrChart(steep)!.projection).toEqual(buildUtrChart(input)!.projection);
    expect(buildUtrChart(falling)!.projection).toEqual(buildUtrChart(input)!.projection);
  });

  it("the server's cap is the fit report's cap: the line and the report agree", () => {
    const capped = { ...input, cap: 8 };
    const model = buildUtrChart(capped)!;
    expect(model.projection!.value).toBe(8);
    const report = buildFitReport({ currentUtr: 7.5, graduationYear: 2029, gender: "female", schools: [], cap: 8, now: NOW })!;
    expect(report.utr.value).toBe(model.projection!.value);
    // A cap below today never pulls the line under today's rating.
    const low = buildUtrChart({ ...input, cap: 7 })!;
    for (const step of low.projection?.path ?? []) expect(step.value).toBeGreaterThanOrEqual(7.5);
  });

  it("no rating, no chart — and the caption says so", () => {
    const none = buildUtrChart({ ...input, currentUtr: null });
    expect(none).toBeNull();
    expect(utrChartCaption(none, { ...input, childFirst: "Maya" })).toBe(
      "Maya hasn't logged a UTR yet, so there is no trend to show."
    );
  });

  it("the line is where a Good match starts: 0.5 below the team number, printed like the team number", () => {
    expect(lineFor(TEAM)).toEqual({ targetStart: 8.5, targetStartText: "8.50" });
    const model = buildUtrChart(input)!;
    expect(model.targetStart).toBe(8.5);
    expect(model.targetStartText).toBe("8.50");
    expect(labelAt(8.5, TEAM)).toBe("target");
    expect(labelAt(8.49, TEAM)).toBe("reach");
    const high = buildUtrChart({ ...input, ...lineFor(checkedTeam("b", 11.5)) })!;
    expect(high.targetStart).toBe(11);
    expect(high.domain.max).toBeGreaterThanOrEqual(11);
  });

  it("caption: the first checkpoint on the expected path that reaches a Good match", () => {
    const model = buildUtrChart(input)!;
    expect(utrChartCaption(model, { ...input, childFirst: "Maya" })).toBe(
      "On Maya's expected path, Maya could be a Good match for a first target school by summer 2028."
    );
    // True of the numbers: not a Good match today, and the expected number
    // for that summer clears the line.
    expect(labelAt(7.5, TEAM)).toBe("reach");
    expect(model.projection!.value).toBeGreaterThanOrEqual(model.targetStart!);
    // A lower line is reached at an earlier checkpoint (Aug 1 2027).
    const nearTeam = checkedTeam("a", 8.5);
    const near = { ...input, ...lineFor(nearTeam) };
    expect(near.targetStart).toBe(8);
    expect(utrChartCaption(buildUtrChart(near), { ...near, childFirst: "Maya" })).toBe(
      "On Maya's expected path, Maya could be a Good match for a first target school by summer 2027."
    );
  });

  it("caption: honest when the expected path does not get there by senior summer", () => {
    const farTeam = checkedTeam("a", 11.5);
    const far = { ...input, ...lineFor(farTeam) };
    const model = buildUtrChart(far)!;
    expect(utrChartCaption(model, { ...far, childFirst: "Maya" })).toBe(
      "On Maya's expected path, Maya is still short of 11.00, where a Good match starts on the target list, by summer 2028."
    );
    expect(model.projection!.value).toBeLessThan(model.targetStart!);
    expect(["reach", "out-of-range"]).toContain(labelAt(model.projection!.value, farTeam));
    const bare = { ...far, targetStartText: null };
    expect(utrChartCaption(buildUtrChart(bare), { ...bare, childFirst: "Maya" })).toBe(
      "On Maya's expected path, Maya is still short of a Good match for any target school by summer 2028."
    );
  });

  it("caption: a line cut from an unchecked team's estimate prints as an estimate, never as an exact rating (Niran, 2026-11-29 and 2026-11-30)", () => {
    const est = { ...input, ...lineFor(estimatedTeam("a", 11.5)) };
    expect(est.targetStartText).toBe("est. 11.0");
    const model = buildUtrChart(est)!;
    expect(utrChartCaption(model, { ...est, childFirst: "Maya" })).toBe(
      "On Maya's expected path, Maya is still short of est. 11.0, where a Good match starts on the target list, by summer 2028."
    );
    expect(utrChartAriaLabel(model, "Maya")).toMatch(/A Good match for a target school starts at est\. 11\.0\.$/);
    expect(lineFor(estimatedTeam("a", 9.84))).toEqual({ targetStart: 9.3, targetStartText: "est. 9.3" });
    expect(lineFor(checkedTeam("a", 9.84))).toEqual({ targetStart: 9.34, targetStartText: "9.34" });
  });


  it("caption: already a Good match for one school, or no targets", () => {
    // A roster averaging 8.00: a Good match from 7.50, which is Maya's rating.
    const thereTeam = checkedTeam("a", 8.0);
    const there = { ...input, ...lineFor(thereTeam) };
    expect(there.targetStart).toBe(7.5);
    const already = "Maya is already a Good match or better for at least one target school.";
    expect(utrChartCaption(buildUtrChart(there), { ...there, childFirst: "Maya" })).toBe(already);
    expect(labelAt(7.5, thereTeam)).toBe("target");
    // Above the team number it is still true ("or better": a Strong fit).
    const above = { ...there, currentUtr: 8.2 };
    expect(utrChartCaption(buildUtrChart(above), { ...above, childFirst: "Maya" })).toBe(already);
    expect(labelAt(8.2, thereTeam)).toBe("likely");
    // One hundredth under the line is a Stretch, and the sentence is not said.
    const under = { ...there, currentUtr: 7.49 };
    expect(utrChartCaption(buildUtrChart(under), { ...under, childFirst: "Maya" })).not.toBe(already);
    expect(labelAt(7.49, thereTeam)).toBe("reach");

    const none = { ...input, targetStart: null, targetStartText: null };
    expect(utrChartCaption(buildUtrChart(none), { ...none, childFirst: "Maya" })).toBe(
      "Maya has no target schools yet, so there is no lineup average to compare against."
    );
  });

  it("caption: below the line with nothing to project says only that, and why", () => {
    // A senior: today IS the recruiting rating, so there is no estimate and
    // no month to name. 7.50 is 1.50 below the team's 9.00.
    const senior = { ...input, graduationYear: 2027 };
    expect(utrChartCaption(buildUtrChart(senior), { ...senior, childFirst: "Maya" })).toBe(
      "Maya is below 8.50, where a Good match starts on the target list."
    );
    const noYear = { ...input, graduationYear: null };
    expect(buildUtrChart(noYear)!.projection).toBeNull();
    expect(utrChartCaption(buildUtrChart(noYear), { ...noYear, childFirst: "Maya" })).toBe(
      "Maya is below 8.50, where a Good match starts on the target list. With no class year set, there is no estimate."
    );
    expect(labelAt(7.5, TEAM)).toBe("reach");
  });

  it("a senior gets no projection (today IS the recruiting rating)", () => {
    const senior = { ...input, graduationYear: 2027 };
    expect(buildUtrChart(senior)!.projection).toBeNull();
  });


  it("the aria-label is a full sentence of what the picture shows", () => {
    const model = buildUtrChart(input)!;
    const rtu = rtuFor(input);
    expect(utrChartAriaLabel(model, "Maya")).toBe(
      `Maya's UTR trend. 2 ratings logged from Sep 2025 to Nov 2026. Today: 7.50. ` +
        `Recruiting UTR, projected for summer 2028, the summer before senior year: about ${formatUtrEstimate(rtu.value)}. An estimate, not a promise. ` +
        `A Good match for a target school starts at 8.50.`
    );
    const none = buildUtrChart({ ...input, targetStart: null, targetStartText: null })!;
    expect(utrChartAriaLabel(none, "Maya")).not.toMatch(/Good match/);
  });
});

describe("the whole page model", () => {
  it("a child with no UTR gets no fake number anywhere", () => {
    const m = buildParentDashboard({
      childFirst: "Maya",
      classYear: 2029,
      gender: "female",
      currentUtr: null,
      utrEntries: [],
      fitReport: null,
      targetSchools: [estimatedTeam("a", 9)],
      budgetSummary: { totalBudget: 0, spent: 0, entriesSpent: 0, travelSpent: 0, campsSpent: 0 },
      childEntries: [],
      familyEntries: [],
      expenses: [],
      outreachUpdatedAt: [],
      now: NOW,
    });
    expect(m.utr.value).toBe("No UTR yet");
    expect(m.chart).toBeNull();
    expect(m.chartAriaLabel).toBeNull();
    expect(m.targets.rows).toEqual([{ slug: "a", name: "School A", band: "unverified", estimated: true }]);
    expect(m.targets.sentence).toBe("No UTR yet, so no fit.");
    expect(m.chartCaption).toBe("Maya hasn't logged a UTR yet, so there is no trend to show.");
    expect(m.actions).toEqual([]);
  });

  // Where the chart's line comes from (Niran, 2026-11-30): 0.5 below the
  // LOWEST team number on the child's list — each team's number being the
  // one on its row. It replaced the lowest team floor.
  const page = (targetSchools: Parameters<typeof buildParentDashboard>[0]["targetSchools"], currentUtr = 7.5) =>
    buildParentDashboard({
      childFirst: "Maya",
      classYear: 2029,
      gender: "female",
      currentUtr,
      utrEntries: [],
      fitReport: null,
      targetSchools,
      budgetSummary: { totalBudget: 0, spent: 0, entriesSpent: 0, travelSpent: 0, campsSpent: 0 },
      childEntries: [],
      familyEntries: [],
      expenses: [],
      outreachUpdatedAt: [],
      now: NOW,
    });

  it("the chart's line is 0.5 below the lowest team number on the list, and a checked average prints exactly", () => {
    // Team numbers: A's checked average 9.97 (its median is 9.2 and its
    // floor 8.2 — neither is the number), B's estimate 10.5, C's checked
    // average 11.20. The lowest is 9.97, so a Good match starts at 9.47.
    const a = checkedTeam("a", 9.97, 9.2);
    const m = page([estimatedTeam("b", 10.5), a, checkedTeam("c", 11.2)]);
    expect(m.chart!.targetStart).toBe(9.47);
    expect(m.chart!.targetStartText).toBe("9.47");
    // The line is the rule's edge for that team.
    expect(labelAt(9.47, a)).toBe("target");
    expect(labelAt(9.46, a)).toBe("reach");
    // And every sentence about it prints the same number.
    expect(m.chartCaption).toBe(
      "On Maya's expected path, Maya is still short of 9.47, where a Good match starts on the target list, by summer 2028."
    );
    expect(m.chartAriaLabel).toMatch(/A Good match for a target school starts at 9\.47\.$/);
    expect(m.chart!.projection!.value).toBeLessThan(9.47);
    // The order of the list does not matter.
    expect(page([checkedTeam("c", 11.2), a, estimatedTeam("b", 10.5)]).chart!.targetStart).toBe(9.47);
  });

  it("when the lowest team number is an unchecked team's estimate, the line prints as 'est. X.X'", () => {
    // "Team est. 9.8" (stored 9.84) against a checked average of 10.20: the
    // lowest is the estimate, so a Good match starts at est. 9.3.
    const b = estimatedTeam("b", 9.84);
    const m = page([checkedTeam("a", 10.2), b]);
    expect(m.chart!.targetStart).toBe(9.3);
    expect(m.chart!.targetStartText).toBe("est. 9.3");
    expect(labelAt(9.3, b)).toBe("target");
    expect(labelAt(9.29, b)).toBe("reach");
    expect(m.chartCaption).toMatch(/still short of est\. 9\.3, where a Good match starts on the target list, by summer 2028\.$/);
    expect(m.chartAriaLabel).toMatch(/A Good match for a target school starts at est\. 9\.3\.$/);
    expect(m.targets.rows.map((r) => r.estimated)).toEqual([false, true]);
  });

  it("a checked roster stored without an average draws no line: an exact line would give its median away", () => {
    // None on production or staging, and the catalog merge refuses one
    // (lib/catalog/merge.ts rule 5). A line at median − 0.5 on a ticked axis
    // would give the median back (independent verifier, 2026-11-30).
    const m = page([checkedTeam("a", null, 9.34)]);
    expect(m.chart!.targetStart).toBeNull();
    expect(m.chart!.targetStartText).toBeNull();
    expect(m.chartCaption).not.toMatch(/8\.84|9\.34|8\.xx/);
    expect(m.chartAriaLabel).not.toMatch(/Good match/);
    // Beside a team with an average, the line is that team's alone.
    const mixed = page([checkedTeam("a", null, 9.34), checkedTeam("b", 11.2)]);
    expect(mixed.chart!.targetStart).toBe(10.7);
    expect(mixed.chart!.targetStartText).toBe("10.70");
  });

  it("with a child already on or over the line, the caption says so; with no target schools there is no line", () => {
    const a = checkedTeam("a", 8.0);
    expect(page([a, checkedTeam("c", 11.2)]).chartCaption).toBe(
      "Maya is already a Good match or better for at least one target school."
    );
    expect(labelAt(7.5, a)).toBe("target");
    const none = page([]);
    expect(none.chart!.targetStart).toBeNull();
    expect(none.chart!.targetStartText).toBeNull();
    expect(none.chartCaption).toBe("Maya has no target schools yet, so there is no lineup average to compare against.");
    expect(none.chartAriaLabel).not.toMatch(/Good match/);
  });
});
