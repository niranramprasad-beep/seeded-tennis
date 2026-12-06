-- 058_team_ranges_public.sql
--
-- STATUS: written 2026-12-05 (Niran's run: "no visitor, signed in or not,
-- can find any player's exact rating or any team's exact floor, middle or
-- top"). Applied to staging, then production, BEFORE the code that reads it
-- (HANDOFF §J Step 34). Additive: a function only. The revoke that closes
-- the table read is 059, applied once the app reads this function.
--
-- ===========================================================================
-- Why
-- ===========================================================================
-- A checked team's top (and often its floor or middle) is one college
-- player's exact rating. 048 column-grants team_ranges.low, middle and high
-- to anon and authenticated behind a `using (true)` policy, so one request
-- with the publishable key returns every exact floor and top. Since PR #106
-- a fit label needs only the team AVERAGE (the mean, 056, public by
-- design); floor, middle and top only feed the range bar and the tooltip,
-- which print whole numbers ("12.xx") and, since 2026-12-05, draw the bar
-- between whole-number edges.
--
-- So the app reads the catalog's ranges through this function, which
-- returns, per program, its CURRENT range only:
--   low_whole, middle_whole, high_whole  -- floor(low/middle/high), integers
--   mean                                 -- the exact average (public)
--   source_type, source, source_url, source_date, created_at
-- "Current" = the row entered most recently (created_at, then source_date),
-- the rule of lib/catalog/programs.ts currentRange() and of 057.
-- Old ranges are not returned at all: two exact averages of one team a
-- player apart, with the roster's player count, would give that player's
-- rating away.
--
-- SECURITY DEFINER so it can read the columns 059 takes away from its
-- callers; it returns nothing exact but the mean. Empty search_path.
--
-- ===========================================================================
-- Verify
-- ===========================================================================
--   select prosecdef, proconfig from pg_proc where proname = 'team_ranges_public';
--   select has_function_privilege('anon', 'public.team_ranges_public()', 'execute'),
--          has_function_privilege('authenticated', 'public.team_ranges_public()', 'execute');  -- t, t
--   -- one row per program, whole numbers only:
--   select count(*), count(distinct program_id),
--          count(*) filter (where low_whole <= middle_whole and middle_whole <= high_whole)
--   from public.team_ranges_public();
--   -- the same current rows as the table, floored:
--   select count(*) from public.team_ranges_public() f
--   join lateral (select * from public.team_ranges t where t.program_id = f.program_id
--                 order by t.created_at desc, t.source_date desc limit 1) c on true
--   where f.low_whole = floor(c.low) and f.middle_whole = floor(c.middle)
--     and f.high_whole = floor(c.high) and f.mean is not distinct from c.mean;
--
-- ===========================================================================
-- Rollback (pasteable; only BEFORE 059 and before the code that reads it,
-- or the catalog read fails and /schools refuses to build)
-- ===========================================================================
--   drop function if exists public.team_ranges_public();
--
-- No begin/commit here, like 054-057: the runner wraps the file in one
-- transaction.

create or replace function public.team_ranges_public()
returns table (
  program_id uuid,
  low_whole integer,
  middle_whole integer,
  high_whole integer,
  mean numeric,
  source_type text,
  source text,
  source_url text,
  source_date date,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct on (t.program_id)
    t.program_id,
    floor(t.low)::integer,
    floor(t.middle)::integer,
    floor(t.high)::integer,
    t.mean,
    t.source_type,
    t.source,
    t.source_url,
    t.source_date,
    t.created_at
  from public.team_ranges t
  order by t.program_id, t.created_at desc, t.source_date desc;
$$;

comment on function public.team_ranges_public() is
  'Each program''s current team range: floor, middle and top as WHOLE numbers, the exact mean, and the source. The only read of team_ranges'' numbers for anon and authenticated (059 revokes the columns). Migration 058; Niran 2026-12-05.';

-- CREATE FUNCTION grants EXECUTE to PUBLIC by default: take it back, then
-- give it to the API roles. Signed-out visitors need it (/schools is public).
revoke all on function public.team_ranges_public() from public, anon, authenticated;
grant execute on function public.team_ranges_public() to anon, authenticated, service_role;
