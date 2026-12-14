import { describe, expect, it } from "vitest";
import { coverageTable, legacyCoverageTable } from "./coverage";
import {
  bandableRange,
  currentRange,
  daysSince,
  finalYearDisplay,
  leavingFor,
  leavingLabel,
  leavingTitle,
  formatIsoDate,
  LEVEL_NOT_RATED,
  rangeDisplay,
  type ImportedProgram,
  type TeamRange,
} from "./programs";
import { assertSafeImportTarget, projectRefFromJwtKey, projectRefFromUrl } from "./import-target";
import { assemblePrograms, CATALOG_PAGE_SIZE, loadImportedProgramsResult, selectAllRows, teamRangeInputError } from "@/lib/db/programs";
import { teamFitNumber } from "@/lib/school-fit";

const NOW = new Date(2026, 10, 19, 12); // local 2026-11-19

function range(over: Partial<TeamRange> = {}): TeamRange {
  return {
    low: 6,
    middle: 7,
    high: 8,
    mean: 7.1,
    sourceType: "hand_curated",
    source: "Test source",
    sourceUrl: null,
    sourceDate: "2026-11-01",
    createdAt: "2026-11-01T10:00:00Z",
    ...over,
  };
}

function program(over: Partial<ImportedProgram> = {}): ImportedProgram {
  return {
    id: "p1",
    slug: "test-college-a-women",
    school: "Test College A",
    gender: "women",
    division: "D3",
    conference: "NESCAC",
    rosterUrl: null,
    seasonShown: "2026-27",
    seasonStartYear: 2026,
    playersListed: 8,
    unknownClassCount: 0,
    sourceDate: "2026-11-19",
    sourceUrl: null,
    classCounts: [
      { classYear: 2027, players: 3 },
      { classYear: 2028, players: 2 },
      { classYear: 2030, players: 3 },
    ],
    ranges: [],
    ...over,
  };
}

describe("no range, no level — the gate", () => {
  it("a program with no range is 'Level not rated yet' and never bandable", () => {
    const p = program();
    expect(bandableRange(p, NOW)).toBeNull();
    expect(rangeDisplay(p, NOW)).toMatchObject({ headline: LEVEL_NOT_RATED, rated: false, sourceLine: null });
  });

  // Until 2026-11-30 the gate handed fit math a floor and a middle and
  // nothing else. It now also hands over the roster's AVERAGE, which is the
  // number on the program's row and the only one a label is judged on
  // (Niran, 2026-11-30; lib/school-fit.ts teamFitNumber). The floor (low)
  // and median (middle) still travel, but decide no label.
  it("a current, sourced range is bandable: it carries the average the label is judged on", () => {
    const bandable = bandableRange(program({ ranges: [range()] }), NOW);
    expect(bandable).toEqual({ minCompetitiveUTR: 6, avgRosterUTR: 7, utrRange: { mean: 7.1 } });
    expect(teamFitNumber(bandable!)).toEqual({ value: 7.1, kind: "average", text: "7.10", noun: "the team average" });
    // A range stored without an average (a history row, or one the sheet's
    // importer did not write) says so, and is judged on its median instead.
    const noMean = bandableRange(program({ ranges: [range({ mean: null })] }), NOW);
    expect(noMean).toEqual({ minCompetitiveUTR: 6, avgRosterUTR: 7, utrRange: { mean: null } });
    expect(teamFitNumber(noMean!)).toEqual({ value: 7, kind: "middle", text: "7.xx", noun: "the team average" });
  });

  it("a range over a year old is shown, greyed, and kept out of bands", () => {
    const p = program({ ranges: [range({ sourceDate: "2025-11-01" })] });
    expect(bandableRange(p, NOW)).toBeNull();
    const d = rangeDisplay(p, NOW);
    expect(d.stale).toBe(true);
    expect(d.rated).toBe(false);
    expect(d.sourceLine).toMatch(/over a year old, so not used for fit/);
  });

  it("an inconsistent or unsourced range is not a level at all", () => {
    for (const bad of [
      range({ low: 8, middle: 7 }),
      range({ high: 17 }),
      range({ source: "  " }),
      range({ sourceDate: "Nov 2026" }),
      range({ low: Number.NaN }),
    ]) {
      expect(bandableRange(program({ ranges: [bad] }), NOW)).toBeNull();
      expect(rangeDisplay(program({ ranges: [bad] }), NOW).headline).toBe(LEVEL_NOT_RATED);
    }
  });

  it("the most recently ENTERED range wins (a correction is a new row)", () => {
    const older = range({ low: 5, sourceDate: "2026-09-01", createdAt: "2026-09-02T00:00:00Z" });
    const newer = range({ low: 6.5, sourceDate: "2026-10-01", createdAt: "2026-10-01T00:00:00Z" });
    const sameDayLater = range({ low: 6.6, sourceDate: "2026-10-01", createdAt: "2026-10-02T00:00:00Z" });
    expect(currentRange({ ranges: [older, newer, sameDayLater] })?.low).toBe(6.6);
    // Saved by mistake with a source date that is too late, then corrected
    // with the true, earlier date: the correction is current.
    const mistake = range({ low: 9, sourceDate: "2026-11-15", createdAt: "2026-11-15T10:00:00Z" });
    const correction = range({ low: 7, sourceDate: "2026-11-01", createdAt: "2026-11-15T10:05:00Z" });
    expect(currentRange({ ranges: [mistake, correction] })?.low).toBe(7);
  });

  it("shows the source and date beside the number", () => {
    const d = rangeDisplay(program({ ranges: [range({ sourceUrl: "https://example.com/x" })] }), NOW);
    // Whole numbers only (2026-12-05); the exact average when there is one.
    expect(d.headline).toMatch(/^Team UTR 6\.xx–8\.xx · middle 7\.xx( · average \d+\.\d\d)?$/);
    expect(d.sourceLine).toBe("Hand-curated from public sources: Test source, Nov 1, 2026");
    expect(d.sourceUrl).toBe("https://example.com/x");
  });
});

describe("final-year line", () => {
  it("carries the roster season and the date it was read", () => {
    const d = finalYearDisplay(program(), NOW);
    expect(d.text).toBe("3 seniors on the 2026-27 roster, checked Nov 19, 2026");
    expect(d.notes).toEqual([]);
  });

  it("says plainly when the roster is last season's", () => {
    const p = program({ seasonShown: "2025-26", seasonStartYear: 2025, classCounts: [{ classYear: 2026, players: 1 }] });
    const d = finalYearDisplay(p, NOW);
    expect(d.text).toBe("1 senior on the 2025-26 roster, checked Nov 19, 2026");
    expect(d.notes[0]).toMatch(/This is the 2025-26 roster, not the current season's\. Its seniors have already finished\./);
  });

  it("warns that unreadable class labels can make the count low", () => {
    const d = finalYearDisplay(program({ unknownClassCount: 2 }), NOW);
    expect(d.notes).toContain("2 of 8 listed players had a class year we could not read, so the count may be low.");
  });

  it("an empty roster is Not tracked, never zero seniors", () => {
    const d = finalYearDisplay(program({ playersListed: 0, classCounts: [] }), NOW);
    expect(d.text).toBe("Not tracked");
    expect(d.tracked).toBe(false);
  });

  it("says Not tracked, never '0 seniors', when no class label could be read", () => {
    const d = finalYearDisplay(program({ playersListed: 10, unknownClassCount: 10, classCounts: [] }), NOW);
    expect(d.tracked).toBe(false);
    expect(d.text).toBe("Not tracked");
    expect(d.text).not.toMatch(/0 seniors/);
    expect(d.notes[0]).toMatch(/no class years we could read/);
  });

  it("still counts when only some labels were unreadable", () => {
    const d = finalYearDisplay(
      program({ playersListed: 10, unknownClassCount: 9, classCounts: [{ classYear: 2027, players: 1 }] }),
      NOW
    );
    expect(d.tracked).toBe(true);
    expect(d.notes.join(" ")).toMatch(/9 of 10/);
  });
});

describe("dates do not move with the time zone", () => {
  it("formatIsoDate reads the string, not a Date", () => {
    expect(formatIsoDate("2026-01-01")).toBe("Jan 1, 2026");
    expect(formatIsoDate("2026-12-31")).toBe("Dec 31, 2026");
  });

  it("daysSince counts calendar days from local today", () => {
    expect(daysSince("2026-11-19", NOW)).toBe(0);
    expect(daysSince("2026-11-18", new Date(2026, 10, 19, 0, 5))).toBe(1);
    expect(daysSince("2025-11-19", NOW)).toBe(365);
  });
});

describe("coverage counts only rated programs", () => {
  it("with no ranges at all, every sample player sees zero Good match / Strong fit from imports", () => {
    const rows = coverageTable([program(), program({ gender: "men" })], NOW);
    expect(rows).toHaveLength(6);
    for (const r of rows) {
      expect(r.target + r.likely).toBe(0);
      expect(r.ratedPrograms).toBe(0);
      expect(r.unratedPrograms).toBe(1);
    }
  });

  // `target` = Good match (0.5 or less below the team number), `likely` =
  // Strong fit (at or above it). The team number of an imported program is its
  // roster's average, range.mean (Niran, 2026-11-30).
  it("labels a rated program through the one fit path, from its average", () => {
    // Floor 6, median 7, average 7.1.
    const rated = program({ ranges: [range({ low: 6, middle: 7, high: 8 })] });
    const rows = coverageTable([rated, program()], NOW);
    const w = (utr: number) => rows.find((r) => r.gender === "women" && r.utr === utr)!;
    expect(w(5)).toMatchObject({ target: 0, likely: 0, ratedPrograms: 1, unratedPrograms: 1 }); // 2.10 below
    // 7 is AT the median, which used to make it a Strong fit. It is 0.10 below
    // the average: a Good match.
    expect(w(7)).toMatchObject({ target: 1, likely: 0 });
    expect(w(9)).toMatchObject({ target: 0, likely: 1 });

    // The thresholds, measured from the average 7.1.
    const edges = coverageTable([rated], NOW, [6.59, 6.6, 7.09, 7.1]);
    const at = (utr: number) => edges.find((r) => r.gender === "women" && r.utr === utr)!;
    expect(at(6.59)).toMatchObject({ target: 0, likely: 0 }); // 0.51 below: a Stretch
    expect(at(6.6)).toMatchObject({ target: 1, likely: 0 }); // exactly 0.50 below
    expect(at(7.09)).toMatchObject({ target: 1, likely: 0 });
    expect(at(7.1)).toMatchObject({ target: 0, likely: 1 }); // at the average
  });

  it("the average decides, where the median or the floor would have said otherwise", () => {
    const at7 = (r: Partial<TeamRange>) =>
      coverageTable([program({ ranges: [range(r)] })], NOW).find((row) => row.gender === "women" && row.utr === 7)!;
    // Median 7.8 (0.80 away: a Stretch), average 7.4 (0.40 away: a Good match).
    expect(at7({ low: 6.5, middle: 7.8, high: 8.4, mean: 7.4 })).toMatchObject({ target: 1, likely: 0 });
    // Median 7.0 (a Strong fit), average 7.6 (0.60 away: a Stretch).
    expect(at7({ low: 6.5, middle: 7.0, high: 9.2, mean: 7.6 })).toMatchObject({ target: 0, likely: 0 });
    // Median 7.4 (a Good match), average 6.9 (at or above it: a Strong fit).
    expect(at7({ low: 6.0, middle: 7.4, high: 7.9, mean: 6.9 })).toMatchObject({ target: 0, likely: 1 });
    // A floor above the rating used to mean "not in range". 7 is below this
    // floor (7.2) and 0.40 below the average: a Good match.
    expect(at7({ low: 7.2, middle: 7.3, high: 8.0, mean: 7.4 })).toMatchObject({ target: 1, likely: 0 });
    // Only a range with no average is judged on its median.
    expect(at7({ low: 6.5, middle: 7.4, high: 8.4, mean: null })).toMatchObject({ target: 1, likely: 0 });
    expect(at7({ low: 6.5, middle: 7.6, high: 8.4, mean: null })).toMatchObject({ target: 0, likely: 0 });
  });

  it("legacy coverage is computed from the catalog it is given, each unchecked school from its estimate", () => {
    // No utrRange: the team number is the estimate, avgRosterUTR, at one
    // decimal. 9 is 1.00 below "est. 10.0" (a Stretch) and 0.40 below
    // "est. 9.4" (a Good match).
    const rows = legacyCoverageTable([
      { gender: "men", avgRosterUTR: 10 },
      { gender: "men", avgRosterUTR: 9.4 },
    ]);
    expect(rows.find((r) => r.gender === "men" && r.utr === 9)).toMatchObject({ programs: 2, target: 1, likely: 0 });
    expect(rows.find((r) => r.gender === "men" && r.utr === 7)).toMatchObject({ programs: 2, target: 0, likely: 0 });
    expect(rows.find((r) => r.gender === "women" && r.utr === 9)).toMatchObject({ programs: 0 });
    // The estimate is compared as printed: 9.54 shows "est. 9.5", so 9 is
    // exactly 0.50 below it (a Good match); 9.56 shows "est. 9.6" (a Stretch).
    const printed = (avgRosterUTR: number) =>
      legacyCoverageTable([{ gender: "men", avgRosterUTR }]).find((r) => r.gender === "men" && r.utr === 9)!;
    expect(printed(9.54)).toMatchObject({ target: 1, likely: 0 });
    expect(printed(9.56)).toMatchObject({ target: 0, likely: 0 });
    expect(printed(9.0)).toMatchObject({ target: 0, likely: 1 });
  });
});

describe("the importer refuses production", () => {
  const STAGING = "https://gnlcpnsweqbtwpaqhqqg.supabase.co";
  const PROD = "https://tfpjssmhiptbwigarxpx.supabase.co";
  const jwt = (ref: string) =>
    `x.${Buffer.from(JSON.stringify({ ref, role: "service_role" })).toString("base64url")}.y`;

  it("accepts staging", () => {
    expect(assertSafeImportTarget({ url: STAGING, key: "sb_secret_test" })).toBe("gnlcpnsweqbtwpaqhqqg");
    expect(assertSafeImportTarget({ url: STAGING, key: jwt("gnlcpnsweqbtwpaqhqqg") })).toBe("gnlcpnsweqbtwpaqhqqg");
  });

  it("refuses production by URL, by key, and even when 'allowed'", () => {
    expect(() => assertSafeImportTarget({ url: PROD, key: "sb_secret_test" })).toThrow(/PRODUCTION/);
    expect(() => assertSafeImportTarget({ url: PROD, key: "k", allowRef: "tfpjssmhiptbwigarxpx" })).toThrow(/PRODUCTION/);
    expect(() => assertSafeImportTarget({ url: STAGING, key: jwt("tfpjssmhiptbwigarxpx") })).toThrow(/PRODUCTION/);
  });

  it("refuses an unknown project unless named, and a key for another project", () => {
    const other = "https://abcdefghijklmnopqrst.supabase.co";
    expect(() => assertSafeImportTarget({ url: other, key: "k" })).toThrow(/not the staging project/);
    expect(assertSafeImportTarget({ url: other, key: "k", allowRef: "abcdefghijklmnopqrst" })).toBe("abcdefghijklmnopqrst");
    expect(() => assertSafeImportTarget({ url: STAGING, key: jwt("abcdefghijklmnopqrst") })).toThrow(/key is for/);
  });

  it("refuses missing settings and unreadable URLs", () => {
    expect(() => assertSafeImportTarget({ url: "", key: "k" })).toThrow(/SUPABASE_URL/);
    expect(() => assertSafeImportTarget({ url: STAGING, key: "" })).toThrow(/SERVICE_ROLE_KEY/);
    expect(() => assertSafeImportTarget({ url: "http://localhost:54321", key: "k" })).toThrow(/cannot read/);
    expect(projectRefFromUrl("not a url")).toBeNull();
    expect(projectRefFromJwtKey("sb_secret_abc")).toBeNull();
  });
});

describe("database rows -> programs", () => {
  it("joins counts and ranges and drops values outside the enums", () => {
    const base = {
      slug: "s", school: "Test College A", conference: "NESCAC", roster_url: null, season_shown: "2026-27",
      season_start_year: 2026, players_listed: 2, unknown_class_count: 0, source_date: "2026-11-19", source_url: null,
    };
    const out = assemblePrograms(
      [
        { ...base, id: "a", gender: "women", division: "D3" },
        { ...base, id: "b", gender: "coed", division: "D3" },
        { ...base, id: "c", gender: "men", division: "D9" },
      ],
      [{ program_id: "a", class_year: 2027, players: 2 }],
      [
        { program_id: "a", low: 6, middle: 7, high: 8, mean: 7.1, source_type: "hand_curated", source: "Test source", source_url: null, source_date: "2026-11-01", created_at: "2026-11-01T00:00:00Z" },
        { program_id: "a", low: 6, middle: 7, high: 8, mean: null, source_type: "scraped", source: "x", source_url: null, source_date: "2026-11-01", created_at: "2026-11-01T00:00:00Z" },
      ]
    );
    expect(out.map((p) => p.id)).toEqual(["a"]);
    expect(out[0].classCounts).toEqual([{ classYear: 2027, players: 2 }]);
    expect(out[0].ranges).toHaveLength(1);
  });
});

describe("admin form input check", () => {
  const ok = {
    programId: "p1", low: 6, middle: 7, high: 8, sourceType: "hand_curated" as const,
    source: "Test source", sourceUrl: null, sourceDate: "2026-11-19",
  };
  it("accepts a complete range", () => {
    expect(teamRangeInputError(ok, "2026-11-19")).toBeNull();
  });
  it("names each problem", () => {
    expect(teamRangeInputError({ ...ok, programId: "" }, "2026-11-19")).toMatch(/program/);
    expect(teamRangeInputError({ ...ok, low: 9 }, "2026-11-19")).toMatch(/at or below/);
    expect(teamRangeInputError({ ...ok, high: 17 }, "2026-11-19")).toMatch(/16\.50/);
    expect(teamRangeInputError({ ...ok, source: "x" }, "2026-11-19")).toMatch(/where the range came from/);
    expect(teamRangeInputError({ ...ok, sourceUrl: "ftp://x" }, "2026-11-19")).toMatch(/http/);
    expect(teamRangeInputError({ ...ok, sourceDate: "2026-11-20" }, "2026-11-19")).toMatch(/future/);
    expect(teamRangeInputError({ ...ok, middle: Number.NaN }, "2026-11-19")).toMatch(/all three/);
  });
});

describe("the Schools list's Openings column: 'N leaving' from the checked roster (Niran, 2026-11-29)", () => {
  it("counts the current season's final-year class", () => {
    const l = leavingFor(program(), NOW)!;
    expect(l.count).toBe(3);
    expect(leavingLabel(l)).toBe("3 leaving");
    expect(leavingTitle(l)).toContain("2026-27 roster, checked Nov 19, 2026");
    expect(leavingTitle(l)).not.toMatch(/open spot|openings? (available|left)/i);
  });

  it("a real zero is a count, not a blank", () => {
    const l = leavingFor(program({ classCounts: [{ classYear: 2028, players: 8 }] }), NOW)!;
    expect(leavingLabel(l)).toBe("0 leaving");
  });

  it("no class data is a blank cell (null)", () => {
    expect(leavingFor(program({ playersListed: 0, classCounts: [] }), NOW)).toBeNull();
    expect(leavingFor(program({ classCounts: [] }), NOW)).toBeNull();
    expect(leavingFor(program({ unknownClassCount: 8 }), NOW)).toBeNull();
    // An earlier season's seniors have already finished.
    expect(leavingFor(program({ seasonShown: "2025-26", seasonStartYear: 2025 }), NOW)).toBeNull();
  });

  it("some unread class labels make the count a floor: '3+ leaving', said in the title", () => {
    const l = leavingFor(program({ unknownClassCount: 2 }), NOW)!;
    expect(l.atLeast).toBe(true);
    expect(leavingLabel(l)).toBe("3+ leaving");
    expect(leavingTitle(l)).toMatch(/^At least 3 players in their final season/);
    expect(leavingTitle(l)).toContain("2 of 8 listed players had a class year we could not read, so the real number may be higher");
    // Every label read: a plain count.
    expect(leavingFor(program(), NOW)!.atLeast).toBe(false);
  });

  it("nobody counted AND unread labels is no value: never '0 leaving' (an unread label may be a senior)", () => {
    const p = program({ unknownClassCount: 2, classCounts: [{ classYear: 2030, players: 6 }] });
    expect(leavingFor(p, NOW)).toBeNull();
    // With every label read, a real zero still prints.
    expect(leavingLabel(leavingFor(program({ classCounts: [{ classYear: 2030, players: 8 }] }), NOW)!)).toBe("0 leaving");
  });
});

describe("catalog reads are paged: nothing past the API's 1,000-row cap is dropped (2026-11-29)", () => {
  // A stand-in for the database API: any select returns at most `cap` rows.
  function cappedTable<T>(all: T[], cap = 1000) {
    const calls: [number, number][] = [];
    const page = async (from: number, to: number) => {
      calls.push([from, to]);
      return { data: all.slice(from, Math.min(to + 1, from + cap)), error: null, count: all.length };
    };
    return { page, calls };
  }

  it("reads all 1,402 rows staging holds, in two requests", async () => {
    const all = Array.from({ length: 1402 }, (_, i) => i);
    const t = cappedTable(all);
    const out = await selectAllRows(t.page);
    expect(out.error).toBeNull();
    expect(out.data).toEqual(all);
    expect(t.calls).toEqual([
      [0, CATALOG_PAGE_SIZE - 1],
      [CATALOG_PAGE_SIZE, 2 * CATALOG_PAGE_SIZE - 1],
    ]);
  });

  it("one request when everything fits; exact multiples and a lower server cap still finish complete", async () => {
    const small = cappedTable([1, 2, 3]);
    expect((await selectAllRows(small.page)).data).toEqual([1, 2, 3]);
    expect(small.calls).toHaveLength(1);
    const exact = Array.from({ length: 2000 }, (_, i) => i);
    expect((await selectAllRows(cappedTable(exact).page)).data).toHaveLength(2000);
    // A project whose cap is lower than our page size: the count keeps it going.
    const lowCap = cappedTable(Array.from({ length: 1402 }, (_, i) => i), 500);
    expect((await selectAllRows(lowCap.page)).data).toHaveLength(1402);
  });

  it("a failed page is an error, never a short list passed off as the catalog", async () => {
    let n = 0;
    const out = await selectAllRows<number>(async () =>
      n++ === 0
        ? { data: Array.from({ length: 1000 }, (_, i) => i), error: null, count: 1402 }
        : { data: null, error: { message: "boom" }, count: null }
    );
    expect(out.error?.message).toBe("boom");
    expect(out.data).toEqual([]);
  });

  it("an impossible count cannot loop for ever", async () => {
    const out = await selectAllRows<number>(async (from) => ({ data: from === 0 ? [1] : [], error: null, count: 99 }));
    expect(out.data).toEqual([1]);
  });

  it("the loader pages every catalog table with an exact count and a stable order", async () => {
    // 381 programs with 4 class rows each = 1,524 class rows, like staging.
    const programs = Array.from({ length: 381 }, (_, i) => ({
      id: `p${String(i).padStart(3, "0")}`,
      slug: `school-${i}-men`,
      school: `School ${String(i).padStart(3, "0")}`,
      gender: "men",
      division: "D1",
      conference: "Test",
      roster_url: null,
      season_shown: "2026-27",
      season_start_year: 2026,
      players_listed: 8,
      unknown_class_count: 0,
      source_date: "2026-11-19",
      source_url: null,
    }));
    const tables: Record<string, unknown[]> = {
      programs,
      program_class_counts: programs.flatMap((p) => [2027, 2028, 2029, 2030].map((y) => ({ program_id: p.id, class_year: y, players: 2 }))),
      team_ranges: [],
      program_details: [],
    };
    const seen: Record<string, { count: unknown; orders: string[]; ranges: [number, number][] }> = {};
    const client = {
      // team_ranges is read through team_ranges_public() since 058: the same
      // paging rules apply to the function's rows.
      rpc(fn: string, _args: unknown, opts?: { count?: string; get?: boolean }) {
        expect(fn).toBe("team_ranges_public");
        expect(opts?.get).toBe(true);
        return client.from("team_ranges").select("*", opts);
      },
      from(table: string) {
        const rec = (seen[table] ??= { count: null, orders: [], ranges: [] });
        const q = {
          select(_cols: string, opts?: { count?: string }) {
            rec.count = opts?.count ?? null;
            return q;
          },
          order(col: string) {
            if (!rec.orders.includes(col)) rec.orders.push(col);
            return q;
          },
          range(from: number, to: number) {
            rec.ranges.push([from, to]);
            const all = tables[table];
            return Promise.resolve({ data: all.slice(from, Math.min(to + 1, from + 1000)), error: null, count: all.length });
          },
        };
        return q;
      },
    };
    const out = await loadImportedProgramsResult(client as never);
    expect(out.error).toBeNull();
    expect(out.programs).toHaveLength(381);
    // The last program's class counts sit past row 1,000: they must be there.
    expect(out.programs.every((p) => p.classCounts.length === 4)).toBe(true);
    expect(seen.program_class_counts.ranges).toEqual([[0, 999], [1000, 1999]]);
    for (const t of ["programs", "program_class_counts", "team_ranges", "program_details"]) {
      expect(seen[t].count, t).toBe("exact");
      expect(seen[t].orders.length, t).toBeGreaterThan(0);
    }
  });
});
