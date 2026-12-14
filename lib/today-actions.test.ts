import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buildTodayActions, buildThisWeekItems, daysSince, isSundayCheckinDue } from "./today-actions";
import { extraSchools } from "./db/schools-data-extra";
import type { SchoolLite, SchoolUtrRange } from "./types";

function school(overrides: Partial<SchoolLite>): SchoolLite {
  return {
    id: overrides.slug ?? "s",
    slug: "s",
    name: "Test School",
    shortName: "Test",
    city: "Testville",
    state: "VA",
    conference: "Test Conf",
    division: "D3",
    gender: "women",
    primaryColor: "#000",
    secondaryColor: "#000",
    textColor: "#fff",
    avgRosterUTR: 9.5,
    minCompetitiveUTR: 8.5,
    usNewsRanking: 50,
    ...overrides,
  };
}

const NOW = new Date("2026-11-08T12:00:00Z");

/** A checked roster's range. Only `mean` decides a label (Niran,
 *  2026-11-30); the floor, median and top are carried, not read. */
function checkedRange(over: Partial<SchoolUtrRange>): SchoolUtrRange {
  return {
    low: 9.4,
    middle: 10.4,
    high: 11.2,
    mean: 9.97,
    source: "Hand-curated from public sources: Test source",
    sourceUrl: null,
    sourceDate: "2026-11-01",
    ...over,
  };
}

// The email nudge is judged on TODAY's rating by the one fit rule (Niran,
// 2026-11-30): the team number on the school's row minus the rating. 0.5 or
// less below it (a Good match or a Strong fit) gets the nudge; a team's floor
// decides nothing. The fixtures below set floors that the OLD rule (floor and
// middle) would have judged the other way, so each test fails if a floor is
// read again.
describe("buildTodayActions", () => {
  it("surfaces a newly-qualifying school with no outreach row as an email action", () => {
    // 0.40 below the team's estimate, and BELOW its floor (9.6): the old rule
    // called that a Stretch and sent no nudge.
    const target = school({ slug: "middlebury", shortName: "Middlebury", minCompetitiveUTR: 9.6, avgRosterUTR: 9.8 });
    const actions = buildTodayActions(9.4, [target], {}, NOW);
    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({ kind: "email", id: "email-middlebury", title: "Email the Middlebury coach" });
    // The sentence is the subtraction a reader can do from the two numbers
    // in it, on an unchecked team's estimate (one decimal, said to be one).
    expect(actions[0].description).toBe("Your UTR today (9.40) is 0.40 below the estimated team average of 9.8.");
  });

  it("the nudge starts exactly 0.5 below the team number, whatever the floor is", () => {
    const at = (utr: number, avgRosterUTR: number) =>
      buildTodayActions(utr, [school({ slug: "edge", shortName: "Edge", minCompetitiveUTR: 1, avgRosterUTR })], {}, NOW);
    expect(at(9.3, 9.8)).toHaveLength(1); // exactly 0.50 below: a Good match
    expect(at(9.3, 9.8)[0].description).toBe("Your UTR today (9.30) is 0.50 below the estimated team average of 9.8.");
    expect(at(9.29, 9.8)).toHaveLength(0); // 0.51 below: a Stretch
    // At or above the team number is a Strong fit, and the sentence says which side.
    expect(at(9.8, 9.8)[0].description).toBe("Your UTR today (9.80) is at the estimated team average of 9.8.");
    expect(at(10.1, 9.8)[0].description).toBe("Your UTR today (10.10) is 0.30 above the estimated team average of 9.8.");
  });

  it("does not suggest emailing a school still out of reach", () => {
    // A Long shot: 2.2 below the team number.
    const far = school({ slug: "emory", minCompetitiveUTR: 9.8, avgRosterUTR: 11.6 });
    expect(buildTodayActions(9.4, [far], {}, NOW)).toHaveLength(0);
    // A Stretch: 1.2 below the team number. 9.4 is ABOVE this team's floor
    // (8.8), which the old rule called in range and nudged.
    const stretch = school({ slug: "middlebury", shortName: "Middlebury", minCompetitiveUTR: 8.8, avgRosterUTR: 10.6 });
    expect(buildTodayActions(9.4, [stretch], {}, NOW)).toHaveLength(0);
  });

  it("a checked roster is judged on its exact average, never its median", () => {
    // Average 9.97, median 10.4. At 9.50 the average is 0.47 away (a Good
    // match) and the median 0.90 away (a Stretch): only the average nudges.
    const checked = school({ slug: "checked", shortName: "Checked", minCompetitiveUTR: 9.4, avgRosterUTR: 10.4, utrRange: checkedRange({}) });
    const actions = buildTodayActions(9.5, [checked], {}, NOW);
    expect(actions).toHaveLength(1);
    expect(actions[0].description).toBe("Your UTR today (9.50) is 0.47 below the team average of 9.97.");
    // And the other way round: average 10.4, median 9.97. The median would
    // nudge at 9.50; the average (0.90 away) does not.
    const high = school({ slug: "high", avgRosterUTR: 9.97, utrRange: checkedRange({ middle: 9.97, mean: 10.4 }) });
    expect(buildTodayActions(9.5, [high], {}, NOW)).toHaveLength(0);
  });

  it("the sentence states the gap and never a label word", () => {
    // The pill on the school's row is judged on the Plan UTR or the estimate
    // and may read differently, so this line names no label of its own.
    const schools = [
      school({ slug: "est", shortName: "Est", avgRosterUTR: 9.8 }),
      school({ slug: "avg", shortName: "Avg", avgRosterUTR: 10.4, utrRange: checkedRange({}) }),
      school({ slug: "above", shortName: "Above", avgRosterUTR: 9.0 }),
    ];
    const actions = buildTodayActions(9.5, schools, {}, NOW);
    expect(actions).toHaveLength(3);
    for (const a of actions) {
      expect(a.description).toMatch(/^Your UTR today \(9\.50\) is /);
      expect(a.description).not.toMatch(/Strong fit|Good match|Stretch|Long shot|Likely|Target|Reach|in range|competitive range|floor/i);
    }
  });

  it("the homepage's example Today card is this function's output for Emory women's at 9.90", () => {
    // components/seeded/home/seeded-home-view.tsx hard-codes the example
    // card's sentence. It is pinned to the code here: if the wording changes
    // this fails the build instead of the homepage going stale. The team
    // number is Emory women's lineup average as read from its UTR team page
    // on 2026-12-13 (8.53); until 2026-12-14 the card used the legacy
    // catalog's estimate (10.3).
    const legacy = extraSchools.find((s) => s.slug === "emory-w")!;
    expect(legacy).toBeDefined();
    const emoryW = {
      ...legacy,
      avgRosterUTR: 8.53,
      utrRange: { low: 8, middle: 8, high: 8, mean: 8.53, source: "UTR Power 6 lineup average", sourceUrl: null, sourceDate: "2026-12-13", lineup: true, numberOnly: true },
    };
    const actions = buildTodayActions(9.9, [emoryW], {}, NOW);
    expect(actions).toHaveLength(1);
    const [action] = actions;
    expect(action.kind).toBe("email");
    expect(action.title).toBe("Email the Emory coach");

    const home = readFileSync("components/seeded/home/seeded-home-view.tsx", "utf8");
    // The card under that title, and the sentence inside it, read from the
    // source: the title and the body are one <ProductShotAction>.
    const card = home.match(/<ProductShotAction\s+title="Email the Emory coach"\s+body="([^"]*)"/);
    expect(card, "the homepage's example Emory card").not.toBeNull();
    expect(card![1]).toBe(action.description);
    expect(home).toContain(`body="${action.description}"`);
  });

  it("surfaces an overdue follow-up for a contacted school with no reply after 10+ days", () => {
    const target = school({ slug: "williams", shortName: "Williams" });
    const contactedAt = new Date(NOW.getTime() - 14 * 86_400_000).toISOString();
    const actions = buildTodayActions(9.4, [target], { williams: { status: "emailed", updatedAt: contactedAt } }, NOW);
    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({ kind: "followup", id: "followup-williams" });
    expect(actions[0].description).toContain("14 days");
  });

  it("does not flag a recently-contacted school as overdue yet", () => {
    const target = school({ slug: "richmond" });
    const contactedAt = new Date(NOW.getTime() - 2 * 86_400_000).toISOString();
    const actions = buildTodayActions(9.4, [target], { richmond: { status: "emailed", updatedAt: contactedAt } }, NOW);
    expect(actions).toHaveLength(0);
  });

  it("treats a replied school as settled, not actionable", () => {
    const target = school({ slug: "bucknell" });
    const actions = buildTodayActions(9.4, [target], { bucknell: { status: "replied", updatedAt: NOW.toISOString() } }, NOW);
    expect(actions).toHaveLength(0);
  });

  it("returns an empty list when the player has zero actions due", () => {
    const actions = buildTodayActions(9.4, [], {}, NOW);
    expect(actions).toEqual([]);
  });

  it("surfaces a reminder once its remind_at date has arrived", () => {
    const target = school({ slug: "amherst", shortName: "Amherst" });
    const remindAt = new Date(NOW.getTime() - 86_400_000).toISOString(); // yesterday
    const actions = buildTodayActions(
      9.4,
      [target],
      { amherst: { status: "researching", updatedAt: NOW.toISOString(), remindAt } },
      NOW
    );
    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({ kind: "reminder", id: "reminder-amherst" });
    expect(actions[0].description).toContain("Amherst");
  });

  it("surfaces a reminder due exactly today", () => {
    const target = school({ slug: "tufts", shortName: "Tufts" });
    const actions = buildTodayActions(
      9.4,
      [target],
      { tufts: { status: "researching", updatedAt: NOW.toISOString(), remindAt: NOW.toISOString() } },
      NOW
    );
    expect(actions.some((a) => a.id === "reminder-tufts")).toBe(true);
  });

  it("does not surface a reminder whose date has not arrived yet", () => {
    const target = school({ slug: "colby", shortName: "Colby" });
    const remindAt = new Date(NOW.getTime() + 86_400_000).toISOString(); // tomorrow
    const actions = buildTodayActions(
      9.4,
      [target],
      { colby: { status: "researching", updatedAt: NOW.toISOString(), remindAt } },
      NOW
    );
    expect(actions.some((a) => a.id === "reminder-colby")).toBe(false);
  });

  it("does not surface a reminder when none was ever set", () => {
    const target = school({ slug: "hamilton", shortName: "Hamilton" });
    const actions = buildTodayActions(
      9.4,
      [target],
      { hamilton: { status: "researching", updatedAt: NOW.toISOString() } },
      NOW
    );
    expect(actions.some((a) => a.id === "reminder-hamilton")).toBe(false);
  });

  it("sorts email actions before follow-ups", () => {
    const emailTarget = school({ slug: "aaa-school", shortName: "AAA" });
    const followupTarget = school({ slug: "zzz-school", shortName: "ZZZ" });
    const contactedAt = new Date(NOW.getTime() - 20 * 86_400_000).toISOString();
    const actions = buildTodayActions(
      9.4,
      [followupTarget, emailTarget],
      { "zzz-school": { status: "emailed", updatedAt: contactedAt } },
      NOW
    );
    expect(actions.map((a) => a.kind)).toEqual(["email", "followup"]);
  });

  it("sorts reminders after both emails and follow-ups", () => {
    const emailTarget = school({ slug: "aaa-school", shortName: "AAA" });
    const followupTarget = school({ slug: "mmm-school", shortName: "MMM" });
    const reminderTarget = school({ slug: "zzz-school", shortName: "ZZZ" });
    const contactedAt = new Date(NOW.getTime() - 20 * 86_400_000).toISOString();
    const actions = buildTodayActions(
      9.4,
      [reminderTarget, followupTarget, emailTarget],
      {
        "mmm-school": { status: "emailed", updatedAt: contactedAt },
        "zzz-school": { status: "researching", updatedAt: NOW.toISOString(), remindAt: NOW.toISOString() },
      },
      NOW
    );
    expect(actions.map((a) => a.kind)).toEqual(["email", "followup", "reminder"]);
  });
});

describe("buildThisWeekItems", () => {
  it("always includes the standing weekly check-in", () => {
    const items = buildThisWeekItems([], {}, NOW);
    expect(items.some((i) => i.id === "weekly-checkin")).toBe(true);
  });

  it("includes a follow-up due within the next 7 days, not an overdue one", () => {
    const dueSoon = school({ slug: "due-soon" });
    const alreadyOverdue = school({ slug: "overdue" });
    const items = buildThisWeekItems(
      [dueSoon, alreadyOverdue],
      {
        // contacted 8 days ago -> due in 2 days (inside the 7-day window)
        "due-soon": { status: "emailed", updatedAt: new Date(NOW.getTime() - 8 * 86_400_000).toISOString() },
        // contacted 25 days ago -> was due 15 days ago, already overdue/surfaced elsewhere
        overdue: { status: "emailed", updatedAt: new Date(NOW.getTime() - 25 * 86_400_000).toISOString() },
      },
      NOW
    );
    expect(items.some((i) => i.id === "due-due-soon")).toBe(true);
    expect(items.some((i) => i.id === "due-overdue")).toBe(false);
  });
});

describe("isSundayCheckinDue", () => {
  // 2026-11-08 is a real Sunday; 2026-11-11 is a real Wednesday.
  // Local noon, so it is Sunday in every zone the suite runs in (test:tz).
  const SUNDAY = new Date(2026, 10, 8, 12);
  const WEDNESDAY = new Date("2026-11-11T12:00:00Z");

  it("is due on Sunday with no entries logged at all", () => {
    expect(isSundayCheckinDue([], SUNDAY)).toBe(true);
  });

  it("is due on Sunday even right after a recent (non-today) entry", () => {
    expect(isSundayCheckinDue([{ recordedAt: "2026-11-05" }], SUNDAY)).toBe(true);
  });

  it("is NOT due on Sunday once today's entry already exists", () => {
    expect(isSundayCheckinDue([{ recordedAt: "2026-11-08" }], SUNDAY)).toBe(false);
  });

  it("is NOT due on a weekday with a recent entry inside the 7-day window", () => {
    expect(isSundayCheckinDue([{ recordedAt: "2026-11-09" }], WEDNESDAY)).toBe(false);
  });

  it("is due on a weekday once the last entry is more than 7 days old (genuinely overdue)", () => {
    expect(isSundayCheckinDue([{ recordedAt: "2026-11-01" }], WEDNESDAY)).toBe(true);
  });

  it("is due on a weekday with no entries ever logged", () => {
    expect(isSundayCheckinDue([], WEDNESDAY)).toBe(true);
  });

  it("is NOT due on a weekday once today's entry already exists, even if other entries are old", () => {
    expect(
      isSundayCheckinDue([{ recordedAt: "2026-10-01" }, { recordedAt: "2026-11-11" }], WEDNESDAY)
    ).toBe(false);
  });

  it("uses the most recently dated entry, not just the last one in the array", () => {
    // Oldest listed last, most recent listed first — still correctly NOT overdue.
    expect(
      isSundayCheckinDue([{ recordedAt: "2026-11-09" }, { recordedAt: "2026-01-01" }], WEDNESDAY)
    ).toBe(false);
  });
});

describe("daysSince", () => {
  it("computes whole days between two dates", () => {
    expect(daysSince(new Date(NOW.getTime() - 3 * 86_400_000).toISOString(), NOW)).toBe(3);
  });

  it("never returns a negative number for a future date", () => {
    expect(daysSince(new Date(NOW.getTime() + 86_400_000).toISOString(), NOW)).toBe(0);
  });
});
