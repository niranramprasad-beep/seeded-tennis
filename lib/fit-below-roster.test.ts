import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { belowRosterApplies, belowRosterLine, type JudgingRating } from "./fit-copy";
import { GOOD_MATCH_GAP_UTR } from "./school-fit";
import type { SchoolLite } from "./types";

// "BELOW EVERYONE ON THIS ROSTER TODAY (lowest 9.xx)." (Niran, 2026-11-30)
//
// A Good match is up to 0.5 below the team average. On 33 of the 202 checked
// teams the lowest reliable rostered player is within 0.5 of the average, so
// a player below every reliable player on the roster can still read "Good
// match". The label stays; the expanded Schools row and the school page add
// this one line.
//
// Whether it applies needs the lowest player's EXACT rating, which no client
// may read (migration 055). Migration 057 makes the comparison in the
// database and returns only the banded answer. These checks hold the three
// things that keep that small: the function answers only inside the Good
// match window, only to signed-in callers, and only with a whole number.

// The live definition: 060 replaced 057's body (Niran, 2026-12-05).
const MIGRATION = "supabase/migrations/060_roster_line_whole_number.sql";
const strip = (sql: string) => sql.replace(/--.*$/gm, "");

describe("057 + 060: program_roster_lowest_if_below", () => {
  const sql = strip(readFileSync(MIGRATION, "utf8"));
  const fn = /create or replace function public\.program_roster_lowest_if_below\(p_slug text, p_utr numeric\)([\s\S]*?)\$\$;/i.exec(sql);

  it("is a locked-down definer that returns one integer", () => {
    expect(fn).not.toBeNull();
    const body = fn![1];
    expect(body).toMatch(/returns integer/i);
    expect(body).toMatch(/security definer/i);
    expect(body).toMatch(/set search_path = ''/);
    expect(body).toMatch(/\bstable\b/i);
  });

  it("returns the lowest reliable rating's whole number, never the exact rating", () => {
    const body = fn![1];
    // The final select list is exactly the floor.
    const finalSelect = /\)\s*select([\s\S]*?)from cur, lowest/i.exec(body)![1].trim();
    expect(finalSelect).toBe("floor(lowest.utr)::int");
    // Reliable ratings with a profile link only (054's rule for a rating that may be shown).
    expect(body).toMatch(/select min\(r\.utr\) as utr/i);
    expect(body).toMatch(/and r\.utr_reliable\s+and r\.utr is not null\s+and r\.utr_profile_url is not null/i);
  });

  it("answers only inside the Good match window, with the app's own 0.5", () => {
    const body = fn![1];
    // Below the average...
    expect(body).toMatch(/and round\(p_utr, 2\) < round\(cur\.mean, 2\)/);
    // ...by GOOD_MATCH_GAP_UTR or less. If the constant changes, this file
    // and the SQL must change together.
    const window = /and round\(cur\.mean, 2\) - round\(p_utr, 2\) <= (\d+(?:\.\d+)?)/.exec(body);
    expect(window).not.toBeNull();
    expect(Number(window![1])).toBe(GOOD_MATCH_GAP_UTR);
    // And below the lowest reliable player's WHOLE number (060): the answer
    // flips only at an integer, never at the exact rating, so nudging a
    // plan 0.01 at a time finds nothing the roster page does not print.
    expect(body).toMatch(/and round\(p_utr, 2\) < floor\(lowest\.utr\);/);
    expect(body).not.toMatch(/< lowest\.utr\b/);
    // The current range: entered most recently (lib/catalog/programs.ts currentRange).
    expect(body).toMatch(/order by t\.created_at desc, t\.source_date desc\s+limit 1/i);
  });

  it("is granted to signed-in users only: no anon, no PUBLIC", () => {
    expect(sql).toMatch(/revoke all on function public\.program_roster_lowest_if_below\(text, numeric\) from public, anon, authenticated;/);
    const grants = [...sql.matchAll(/grant execute on function public\.program_roster_lowest_if_below\(text, numeric\) to ([^;]+);/g)];
    expect(grants).toHaveLength(1);
    expect(grants[0][1].split(",").map((r) => r.trim())).toEqual(["authenticated", "service_role"]);
  });

  it("changes no table, column, policy or data", () => {
    expect(sql).not.toMatch(/\b(alter table|create table|drop table|create policy|drop policy|update public\.|insert into|delete from|grant select)\b/i);
  });
});

describe("the line", () => {
  it("is Niran's sentence, with the banded number only", () => {
    expect(belowRosterLine(9)).toBe("Below everyone on this roster today (lowest 9.xx).");
    expect(belowRosterLine(12)).toBe("Below everyone on this roster today (lowest 12.xx).");
    for (const n of [1, 5, 9, 10, 13, 16]) {
      // No digit after the point, ever: nothing exact about a roster player.
      expect(belowRosterLine(n)).not.toMatch(/\.\d/);
    }
  });

  it("is absent when the database said it does not apply, or sent something that is not a whole number", () => {
    for (const v of [null, undefined, 0, -1, 9.57, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(belowRosterLine(v as number | null | undefined), String(v)).toBeNull();
    }
  });
});

describe("when a screen asks at all", () => {
  const checked = { utrRange: { low: 9.6, middle: 9.9, high: 11, mean: 9.97, source: "t", sourceUrl: null, sourceDate: "2026-11-29" }, programSlug: "x-men" } as Pick<SchoolLite, "utrRange" | "programSlug">;
  const unchecked = { programSlug: undefined } as Pick<SchoolLite, "utrRange" | "programSlug">;
  const judging: JudgingRating = { utr: 9.5, basis: { kind: "estimate", year: 2027 } };

  it("only for a checked team with a Good match label and a rating", () => {
    expect(belowRosterApplies(checked, "target", judging)).toBe(true);
    for (const band of ["likely", "reach", "out-of-range", "unverified", null, undefined]) {
      expect(belowRosterApplies(checked, band, judging), String(band)).toBe(false);
    }
    expect(belowRosterApplies(unchecked, "target", judging)).toBe(false); // an estimate has no roster
    expect(belowRosterApplies({ ...checked, programSlug: undefined }, "target", judging)).toBe(false);
    expect(belowRosterApplies(checked, "target", null)).toBe(false);
    expect(belowRosterApplies(checked, "target", { utr: 0, basis: { kind: "today" } })).toBe(false); // the no-rating sentinel
  });
});

describe("the wiring", () => {
  const loader = readFileSync("lib/db/roster.ts", "utf8");
  const hook = readFileSync("lib/hooks/use-below-roster.ts", "utf8");

  it("the loader asks the function as the signed-in user, with the number as printed, and never reads the roster table", () => {
    expect(loader).toMatch(/client\.rpc\("program_roster_lowest_if_below", \{\s*p_slug: programSlug,[\s\S]*?p_utr: Number\(utr\.toFixed\(2\)\),\s*\}\)/);
    const fnSrc = loader.slice(loader.indexOf("export async function loadRosterLowestIfBelow"));
    expect(fnSrc).toMatch(/const client = getSupabase\(\)/);
    expect(fnSrc).not.toMatch(/publicClient\(\)/);
    expect(loader).not.toMatch(/\.from\("program_roster"\)/);
    // A failed or missing function is "no line", never a throw.
    expect(fnSrc).toMatch(/if \(error \|\| data === null \|\| data === undefined\) return null;/);
  });

  it("the hook asks only when belowRosterApplies, and prints through belowRosterLine", () => {
    expect(hook).toMatch(/const ask = school != null && belowRosterApplies\(school, band, judging\);/);
    expect(hook).toMatch(/return ask \? belowRosterLine\(data\) : null;/);
    expect(hook).toMatch(/\["below-roster", slug, utr\.toFixed\(2\)\]/);
  });

  it("the school page and the expanded Schools row pass the report's label and the rating it was judged on, and keep the label", () => {
    const page = readFileSync("components/seeded/schools/seeded-school-detail.tsx", "utf8");
    expect(page).toMatch(/const belowRoster = useBelowRosterLine\(school, reportBand, judgingRating\);/);
    expect(page).toMatch(/\{belowRoster && explanation\.band === "target" && \(/);
    const list = readFileSync("components/seeded/schools/seeded-schools-browser.tsx", "utf8");
    expect(list).toMatch(/const expandedBelowRoster = useBelowRosterLine\(expandedSchool, expandedSchool \? bandFor\(expandedSchool\) : null, judging\);/);
    expect(list).toMatch(/\{fit === "target" && expandedBelowRoster && \(/);
    // Nothing else calls the loader or builds the sentence itself.
    for (const src of [page, list]) {
      // (A comment may quote the sentence; code may not.)
      const code = src.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\/.*$/gm, "");
      expect(code).not.toMatch(/loadRosterLowestIfBelow|Below everyone on this roster/);
    }
  });
});
