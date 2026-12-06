-- 060_roster_line_whole_number.sql
--
-- STATUS: written 2026-12-05 (Niran's run). Applied to staging, then
-- production (HANDOFF §J Step 36). Replaces the body of
-- program_roster_lowest_if_below() (057); same name, arguments, return
-- type and grants. The app code is unchanged: it shows the line whenever the
-- function returns a whole number.
--
-- ===========================================================================
-- Why
-- ===========================================================================
-- 057 returned the lowest player's whole number when p_utr was below that
-- player's EXACT rating. The point where the answer flips from a number to
-- NULL was therefore the exact rating: a signed-in user who nudged their
-- Plan UTR by 0.01 could pin it to the hundredth (057 said so and Niran
-- accepted it on 2026-11-30; on 2026-12-05 he asked for it closed).
--
-- Now the comparison is with the WHOLE number: the line shows only when the
-- player's number is below floor(lowest) — below 11.00 for an 11.xx player.
-- The flip point is an integer the roster page already prints ("11.xx"),
-- so nudging finds nothing new. Inside the Good match window nothing else
-- changes; the line is still true ("below everyone on this roster") because
-- it is stricter than before. It shows on fewer teams: when the player is
-- between the lowest player's whole number and their exact rating, the line
-- is now absent.
--
-- ===========================================================================
-- Verify
-- ===========================================================================
--   select prosecdef, proconfig from pg_proc where proname = 'program_roster_lowest_if_below';
--   select has_function_privilege('anon', 'public.program_roster_lowest_if_below(text, numeric)', 'execute'),        -- f
--          has_function_privilege('authenticated', 'public.program_roster_lowest_if_below(text, numeric)', 'execute'); -- t
--   -- as postgres, for one team whose lowest player L (whole W = floor(L)) has W >= average - 0.5:
--   --   just below W            -> W
--   --   at W, and between W and L -> null (057 answered W here)
--   -- for every team and every p_utr in 0.01 steps, the answer only ever
--   -- changes at a whole number or at the Good match window's edges
--   -- (average - 0.5, average), both public.
--
-- ===========================================================================
-- Rollback (pasteable): re-run 057's create-or-replace (its file is
-- unchanged), then its revoke/grant lines.
-- ===========================================================================
--
-- No begin/commit here: the runner wraps the file in one transaction.

create or replace function public.program_roster_lowest_if_below(p_slug text, p_utr numeric)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  with cur as (
    -- The team's current range: the one entered most recently.
    select t.mean
    from public.team_ranges t
    join public.programs p on p.id = t.program_id
    where p.slug = p_slug
    order by t.created_at desc, t.source_date desc
    limit 1
  ),
  lowest as (
    -- The lowest RELIABLE rating on the roster, with its profile link (054's
    -- rule for a rating that may be shown at all).
    select min(r.utr) as utr
    from public.program_roster r
    join public.programs p on p.id = r.program_id
    where p.slug = p_slug
      and r.utr_reliable
      and r.utr is not null
      and r.utr_profile_url is not null
  )
  select floor(lowest.utr)::int
  from cur, lowest
  where p_utr is not null
    and cur.mean is not null
    and lowest.utr is not null
    -- A Good match: below the average, by 0.5 or less (GOOD_MATCH_GAP_UTR).
    and round(p_utr, 2) < round(cur.mean, 2)
    and round(cur.mean, 2) - round(p_utr, 2) <= 0.5
    -- Below the lowest reliable player's WHOLE number (060, Niran
    -- 2026-12-05): the answer flips only at an integer, which the roster
    -- page already prints ("11.xx"), never at the exact rating.
    and round(p_utr, 2) < floor(lowest.utr);
$$;

comment on function public.program_roster_lowest_if_below(text, numeric) is
  'The whole number of a program''s lowest reliable roster rating, only when p_utr is a Good match for the team (below its average by 0.5 or less) and below that whole number; NULL otherwise. Never the exact rating, and the answer never flips at it. Migrations 057 and 060; Niran 2026-11-30 and 2026-12-05.';

-- CREATE FUNCTION grants EXECUTE to PUBLIC by default: take it back, then
-- give it to signed-in users only (the line needs a player's number, and a
-- signed-out caller must not be able to probe).
revoke all on function public.program_roster_lowest_if_below(text, numeric) from public, anon, authenticated;
grant execute on function public.program_roster_lowest_if_below(text, numeric) to authenticated, service_role;
