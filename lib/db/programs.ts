// Reads imported programs (migration 048) and writes team ranges.
//
// Reads are public catalog data, so the server loader uses the publishable
// key with no session — the same thing a signed-out visitor's browser could
// read. Team ranges come through team_ranges_public() (migration 058): each
// program's current range with floor, middle and top as WHOLE numbers and
// the exact average. Since 059 no client role can read the exact columns
// (Niran, 2026-12-05); only the importer, with the service role, does. Writes to team_ranges go through the signed-in browser client and
// RLS decides (team_ranges_insert_admin: app admins only, as themselves,
// with a source and a date). The form being admin-only is cosmetic; the
// policy is the gate.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { narrowOptionalLiteral } from "./narrow";
import type { ImportedProgram, ProgramDetails, RangeSourceType, TeamRange } from "@/lib/catalog/programs";
import { RANGE_SOURCE_TYPES } from "@/lib/catalog/programs";

const GENDERS = ["men", "women"] as const;
const DIVISIONS = ["D1", "D2", "D3", "NAIA", "JUCO"] as const;

/** Named, never `*`: entered_by is not readable by clients (048's column
 * grant), and `select *` would fail on it. The SERVICE-ROLE importer's read
 * only (scripts/import-rosters.ts): since 059, `low`, `middle`, `high` and
 * `mean` are not readable by anon or authenticated. */
// `mean` is migration 056: production must have it before this ships, or
// the read fails and the catalog refuses to build (loadImportedProgramsResult).
export const TEAM_RANGE_COLUMNS =
  "program_id, low, middle, high, mean, source_type, source, source_url, source_date, created_at";

const PROGRAM_COLUMNS =
  "id, slug, school, gender, division, conference, roster_url, season_shown, season_start_year, players_listed, unknown_class_count, source_date, source_url";

type Client = SupabaseClient<Database>;

export function publicClient(): Client | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    // Catalog data changes when the owner imports or enters a range; an
    // hour's staleness on a public page is fine and keeps it cacheable.
    global: { fetch: (input, init) => fetch(input, { ...init, next: { revalidate: 3600 } }) },
  });
}

type ProgramRow = Pick<
  Database["public"]["Tables"]["programs"]["Row"],
  | "id"
  | "slug"
  | "school"
  | "gender"
  | "division"
  | "conference"
  | "roster_url"
  | "season_shown"
  | "season_start_year"
  | "players_listed"
  | "unknown_class_count"
  | "source_date"
  | "source_url"
>;
type RangeRow = Omit<Database["public"]["Tables"]["team_ranges"]["Row"], "id" | "entered_by">;

/** One row of team_ranges_public() (058). Typed by hand so the read does
 * not depend on regenerated database types. */
export interface PublicRangeRow {
  program_id: string;
  low_whole: number;
  middle_whole: number;
  high_whole: number;
  mean: number | string | null;
  source_type: string;
  source: string;
  source_url: string | null;
  source_date: string;
  created_at: string;
}

/** The public range in the table's shape, its floor, middle and top whole
 * numbers. Floored again here: nothing exact passes this line even if the
 * function changed. */
export function fromPublicRange(r: PublicRangeRow): RangeRow {
  return {
    program_id: r.program_id,
    low: Math.floor(Number(r.low_whole)),
    middle: Math.floor(Number(r.middle_whole)),
    high: Math.floor(Number(r.high_whole)),
    mean: r.mean === null || r.mean === undefined ? null : Number(r.mean),
    source_type: r.source_type,
    source: r.source,
    source_url: r.source_url,
    source_date: r.source_date,
    created_at: r.created_at,
  } as RangeRow;
}
type CountRow = Database["public"]["Tables"]["program_class_counts"]["Row"];

/** program_details (migration 053). Typed by hand rather than from
 * database.types so a database without 053 still type-checks the read. */
export interface DetailRow {
  program_id: string;
  city: string | null;
  state: string | null;
  cost_of_attendance_usd: number | null;
  coa_year: string | null;
  coa_source_url: string | null;
  acceptance_rate: number | string | null;
  undergrad_enrollment: number | null;
  scorecard_source_url: string | null;
  coaches_page_url: string | null;
  questionnaire_url: string | null;
  read_date: string;
}

const DETAIL_COLUMNS =
  "program_id, city, state, cost_of_attendance_usd, coa_year, coa_source_url, acceptance_rate, undergrad_enrollment, scorecard_source_url, coaches_page_url, questionnaire_url, read_date";

const httpUrl = (v: string | null): string | null => (v && /^https?:\/\//i.test(v) ? v : null);

/** One details row in the UI shape. A number without its source is dropped
 * here too (053's CHECKs already refuse it; this is the second wall). */
export function toProgramDetails(row: DetailRow): ProgramDetails {
  const coaSource = httpUrl(row.coa_source_url);
  const cost = row.cost_of_attendance_usd !== null && row.coa_year && coaSource ? Number(row.cost_of_attendance_usd) : null;
  const scorecard = httpUrl(row.scorecard_source_url);
  const rate = row.acceptance_rate === null ? null : Number(row.acceptance_rate);
  return {
    city: row.city,
    state: row.state,
    costOfAttendanceUsd: cost,
    coaYear: cost !== null ? row.coa_year : null,
    coaSourceUrl: cost !== null ? coaSource : null,
    acceptanceRate: scorecard && rate !== null && rate > 0 && rate <= 1 ? rate : null,
    undergradEnrollment: scorecard && row.undergrad_enrollment ? Number(row.undergrad_enrollment) : null,
    scorecardSourceUrl: scorecard,
    coachesPageUrl: httpUrl(row.coaches_page_url),
    questionnaireUrl: httpUrl(row.questionnaire_url),
    readDate: row.read_date,
  };
}

export function toTeamRange(row: RangeRow): TeamRange | null {
  const sourceType = narrowOptionalLiteral(row.source_type, RANGE_SOURCE_TYPES);
  if (!sourceType) return null;
  return {
    low: Number(row.low),
    middle: Number(row.middle),
    high: Number(row.high),
    mean: row.mean === null || row.mean === undefined ? null : Number(row.mean),
    sourceType,
    source: row.source,
    sourceUrl: row.source_url,
    sourceDate: row.source_date,
    createdAt: row.created_at,
  };
}

/** Joins the three tables into the UI shape. Exported for tests. Rows with
 * a value outside the schema's enums are dropped, not coerced. */
export function assemblePrograms(
  programs: ProgramRow[],
  counts: CountRow[],
  ranges: RangeRow[],
  details: DetailRow[] = []
): ImportedProgram[] {
  const detailsBy = new Map(details.map((d) => [d.program_id, d]));
  const out: ImportedProgram[] = [];
  for (const p of programs) {
    const gender = narrowOptionalLiteral(p.gender, GENDERS);
    const division = narrowOptionalLiteral(p.division, DIVISIONS);
    if (!gender || !division) continue;
    out.push({
      id: p.id,
      slug: p.slug,
      school: p.school,
      gender,
      division,
      conference: p.conference,
      rosterUrl: p.roster_url,
      seasonShown: p.season_shown,
      seasonStartYear: p.season_start_year,
      playersListed: p.players_listed,
      unknownClassCount: p.unknown_class_count,
      sourceDate: p.source_date,
      sourceUrl: p.source_url,
      classCounts: counts
        .filter((c) => c.program_id === p.id)
        .map((c) => ({ classYear: c.class_year, players: c.players })),
      ranges: ranges
        .filter((r) => r.program_id === p.id)
        .map(toTeamRange)
        .filter((r): r is TeamRange => r !== null),
      details: detailsBy.has(p.id) ? toProgramDetails(detailsBy.get(p.id)!) : null,
    });
  }
  return out;
}

/** One request's worth of rows. The database API returns at most 1,000 rows
 * to an unpaged select and says nothing about the rest. */
export const CATALOG_PAGE_SIZE = 1000;

interface PagedResult<T> {
  data: T[] | null;
  error: { message: string } | null;
  count: number | null;
}

/**
 * Reads EVERY row of a catalog table, a page at a time.
 *
 * Why: the four catalog reads below were single unpaged selects, so anything
 * past the API's 1,000-row cap was silently dropped. Found 2026-11-29 on
 * staging, where program_class_counts holds 1,402 rows: 49 checked teams
 * lost their class counts, and with them the Schools list's "leaving"
 * number, with no error anywhere. Production (739 rows) was under the cap
 * by about 70 programs. team_ranges keeps its history, so it grows with
 * every re-import and would have dropped current ranges the same way.
 *
 * `page(from, to)` must ask for an exact count and a stable order. The loop
 * stops when it has `count` rows (or, without a count, on a short page).
 */
export async function selectAllRows<T>(
  page: (from: number, to: number) => PromiseLike<PagedResult<T>>,
  pageSize: number = CATALOG_PAGE_SIZE
): Promise<{ data: T[]; error: { message: string } | null }> {
  const rows: T[] = [];
  for (;;) {
    // Next page starts after the rows actually received, so a server whose
    // own cap is below `pageSize` loses nothing.
    const from = rows.length;
    const { data, error, count } = await page(from, from + pageSize - 1);
    if (error) return { data: [], error };
    const got = data ?? [];
    rows.push(...got);
    const done = count != null ? rows.length >= count : got.length < pageSize;
    // An empty page always ends it: never loop on a count that cannot be met.
    if (done || got.length === 0) return { data: rows, error: null };
  }
}

/**
 * Every imported program with its class counts and ranges, for the
 * flag-gated /schools section and the admin form. Empty (never throws) when
 * Supabase is not configured or a read fails — the section then shows
 * nothing rather than breaking /schools.
 */
export async function loadImportedPrograms(client: Client | null = publicClient()): Promise<ImportedProgram[]> {
  return (await loadImportedProgramsResult(client)).programs;
}

/** The same read, saying whether it failed — so the catalog merge can refuse
 * to BUILD on a failed read instead of quietly shipping the legacy list
 * (independent review, 2026-11-22). */
export async function loadImportedProgramsResult(
  client: Client | null = publicClient()
): Promise<{ programs: ImportedProgram[]; error: string | null }> {
  if (!client) return { programs: [], error: "Supabase is not configured (no public URL or key)" };
  // Every read is paged with an exact count and a stable order
  // (selectAllRows): an unpaged select stops at 1,000 rows without an error.
  const exact = { count: "exact" as const };
  const [programs, counts, ranges, details] = await Promise.all([
    selectAllRows<ProgramRow>((from, to) =>
      client.from("programs").select(PROGRAM_COLUMNS, exact).order("school").order("id").range(from, to)
    ),
    selectAllRows<CountRow>((from, to) =>
      client
        .from("program_class_counts")
        .select("program_id, class_year, players", exact)
        .order("program_id")
        .order("class_year")
        .range(from, to)
    ),
    // 058: whole numbers and the average, current range only. GET, so the
    // fetch is cacheable like the table reads.
    selectAllRows<PublicRangeRow>((from, to) =>
      (client as unknown as SupabaseClient)
        .rpc("team_ranges_public", {}, { get: true, count: "exact" })
        .order("program_id")
        .range(from, to) as unknown as PromiseLike<PagedResult<PublicRangeRow>>
    ),
    // 053. Not in database.types until it is on production; a failed read
    // (no table yet) means "no details", never "no programs".
    selectAllRows<DetailRow>((from, to) =>
      (client as unknown as SupabaseClient)
        .from("program_details")
        .select(DETAIL_COLUMNS, exact)
        .order("program_id")
        .range(from, to)
    ),
  ]);
  const failed = programs.error ?? counts.error ?? ranges.error;
  if (failed) return { programs: [], error: failed.message };
  return {
    programs: assemblePrograms(programs.data, counts.data, ranges.data.map(fromPublicRange), details.error ? [] : details.data),
    error: null,
  };
}

export interface NewTeamRange {
  programId: string;
  low: number;
  middle: number;
  high: number;
  sourceType: RangeSourceType;
  source: string;
  sourceUrl: string | null;
  sourceDate: string;
}

/** Client-side shape check, so the admin sees a sentence instead of a
 * Postgres constraint name. The database re-checks every one of these. */
export function teamRangeInputError(r: NewTeamRange, todayIso: string): string | null {
  const nums = [r.low, r.middle, r.high];
  if (!r.programId) return "Pick a program.";
  if (nums.some((v) => !Number.isFinite(v))) return "Enter all three numbers.";
  if (nums.some((v) => v < 1 || v > 16.5)) return "UTR values run from 1.00 to 16.50.";
  if (!(r.low <= r.middle && r.middle <= r.high)) return "Low must be at or below middle, and middle at or below high.";
  if (!RANGE_SOURCE_TYPES.includes(r.sourceType)) return "Pick where the range came from.";
  if (r.source.trim().length < 3) return "Say where the range came from (at least a few words).";
  if (r.sourceUrl && !/^https?:\/\/\S+$/i.test(r.sourceUrl)) return "The source link must start with http:// or https://.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.sourceDate)) return "Enter the date the source was read.";
  if (r.sourceDate > todayIso) return "The source date can't be in the future.";
  return null;
}

/** Insert one range as the signed-in user. RLS refuses anyone who is not an
 * app admin (42501), and refuses entered_by for anyone else. */
export async function insertTeamRange(client: Client, r: NewTeamRange): Promise<{ error: string | null }> {
  const { error } = await client.from("team_ranges").insert({
    program_id: r.programId,
    low: r.low,
    middle: r.middle,
    high: r.high,
    source_type: r.sourceType,
    source: r.source.trim(),
    source_url: r.sourceUrl?.trim() || null,
    source_date: r.sourceDate,
  });
  if (!error) return { error: null };
  if (error.code === "42501") return { error: "Only an app admin can add a range." };
  return { error: "Could not save the range. Check the values and try again." };
}

/** Whether the signed-in user is an app admin. False on any error. */
export async function isAppAdmin(client: Client): Promise<boolean> {
  const { data, error } = await client.rpc("is_app_admin");
  return !error && data === true;
}
