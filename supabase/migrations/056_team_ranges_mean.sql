-- 056_team_ranges_mean.sql
--
-- STATUS: written 2026-11-29 for the "team average" fix (Niran's brief,
-- 2026-11-29). Applied to STAGING (gnlcpnsweqbtwpaqhqqg) 2026-11-29.
-- Production (tfpjssmhiptbwigarxpx) needs Niran's explicit, current-turn
-- sign-off; the code that selects the new column (lib/db/programs.ts
-- TEAM_RANGE_COLUMNS) must not deploy before this is on production, or the
-- catalog read fails and /schools refuses to build (loadImportedProgramsResult).
--
-- ===========================================================================
-- Why
-- ===========================================================================
-- Niran, 2026-11-29: show each team's exact UTR average again, to two
-- decimals, everywhere a team's level appears. Individual players, the team
-- floor and the top stay whole numbers ("12.xx"), because the floor and top
-- equal one player's exact rating.
--
-- team_ranges stores low (lower quartile), middle (MEDIAN, not a mean) and
-- high (top). None of them is the team's average, so a column is added:
--   mean numeric(4,2) null — the arithmetic mean of the reliable singles UTRs
--   of the players on the official roster, the same set the floor, middle and
--   top come from (lib/catalog/utr-database.ts RANGE_RULE). It is the
--   figure the owner's sheet prints as "Team Avg UTR (reliable only)".
--
-- No CHECK ties mean to low..high: on four real teams one low outlier puts
-- the mean below the lower quartile (e.g. mean 13.39 under a 13.49 floor).
-- That is the data, not an error.
--
-- ===========================================================================
-- Backfill
-- ===========================================================================
-- Each program's CURRENT range (newest source_date, then created_at) gets
-- the mean of its program_roster rows with utr_reliable and a rating,
-- provided the range is the sheet importer's (hand_curated, source starting
-- "College Tennis UTR Database") and at least 5 such rows exist (the
-- importer's own minimum). Older history rows keep null: their roster was
-- not kept. Checked on staging 2026-11-29: all 202 means equal the sheet's
-- "Team Avg UTR (reliable only)" to the cent, and the reliable counts and
-- medians match too.
--
-- The importer (scripts/import-utr-database.ts) writes the column for new
-- ranges from this change on.
--
-- ===========================================================================
-- Verify (as postgres, then `set local role anon`)
-- ===========================================================================
--   select count(*) filter (where mean is not null) as with_mean, count(*) as ranges
--     from public.team_ranges;                       -- 202 with_mean on both projects
--   select count(*) from (
--     select distinct on (program_id) mean from public.team_ranges
--     order by program_id, source_date desc, created_at desc) c where mean is null;  -- 0
--   begin; set local role anon;
--   select mean from public.team_ranges limit 1; rollback;   -- allowed: mean is public, like low/middle/high
--
-- Rollback (pasteable; the column and its data go, nothing else changes):
--   alter table public.team_ranges drop column if exists mean;
-- Roll the CODE back first (revert the PR that selects `mean`), or the read
-- fails until it is.

alter table public.team_ranges
  add column if not exists mean numeric(4, 2)
  check (mean is null or mean between 1 and 16.5);

comment on column public.team_ranges.mean is
  'Arithmetic mean of the reliable singles UTRs on the official roster (the set low/middle/high are computed from), to two decimals. Shown exactly; floor and top are shown as whole numbers. Null on history rows and on ranges not from the sheet importer.';

-- 048 granted SELECT column by column (every column but entered_by); a new
-- column is not covered until it is named here.
grant select (mean) on table public.team_ranges to anon, authenticated;

with cur as (
  select distinct on (tr.program_id) tr.id, tr.program_id
  from public.team_ranges tr
  where tr.source_type = 'hand_curated' and tr.source like 'College Tennis UTR Database%'
  order by tr.program_id, tr.source_date desc, tr.created_at desc
),
m as (
  select r.program_id, round(avg(r.utr), 2) as mean, count(*) as n
  from public.program_roster r
  where r.utr_reliable and r.utr is not null
  group by r.program_id
)
update public.team_ranges t
set mean = m.mean
from cur join m on m.program_id = cur.program_id
where t.id = cur.id and m.n >= 5;
