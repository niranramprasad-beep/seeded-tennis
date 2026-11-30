-- 057_program_roster_lowest_if_below.sql
--
-- STATUS: written 2026-11-30 (Niran's decision the same day: "Exact, in the
-- database"). Applied to staging 2026-11-30 and to PRODUCTION 2026-11-30
-- 23:02 UTC (Niran's go; verify and results in docs/HANDOFF.md §J Step 33),
-- before the code that calls it merged (PR #107). That code treats a missing
-- function as "no line", so neither order could break a page.
--
-- ===========================================================================
-- Why
-- ===========================================================================
-- Since 2026-11-30 a fit label is the gap between the player's number and
-- the team average on the school's row; a Good match is up to 0.5 below it.
-- On 33 of the 202 checked teams the lowest reliable rostered player sits
-- within 0.5 of the average, so a player rated BELOW every reliable player
-- on the roster can still read "Good match". Niran: keep the label, and add
-- one line to the expanded Schools row and the school page:
--   "Below everyone on this roster today (lowest 9.xx)."
--
-- Knowing when to show it needs the lowest player's EXACT rating, and since
-- 055 no client can read program_roster.utr (whole numbers only, through
-- program_roster_page). Comparing on whole numbers would show the line on 3
-- of the 33 teams. So the comparison is made here, in the database, and only
-- its answer leaves:
--   program_roster_lowest_if_below(p_slug, p_utr)
--     -> the lowest reliable rating's WHOLE number (floor), when p_utr is a
--        Good match for the team (below its average by 0.5 or less) AND below
--        every reliable rated player on its roster;
--     -> NULL otherwise (not a Good match, not below everyone, no such
--        program, no average, no reliable rating).
-- The exact rating is never returned.
--
-- ===========================================================================
-- What it gives away, and how that is kept small (Niran accepted this,
-- 2026-11-30)
-- ===========================================================================
-- The point where the answer flips from a number to NULL is the lowest
-- player's rating, so a signed-in caller who tries numbers a hundredth apart
-- can pin that one player's rating to the hundredth. Three limits:
--   1. It answers only inside the Good match window (average - 0.5 up to,
--      not including, the average). For the 169 checked teams whose lowest
--      player is more than 0.5 below the average it never returns a number,
--      and says nothing about where below that window the lowest player is.
--   2. EXECUTE is granted to `authenticated` only: no signed-out caller, no
--      publishable-key-only script.
--   3. It returns the banded number, like every roster rating on a screen.
-- The 0.5 is lib/school-fit.ts GOOD_MATCH_GAP_UTR. lib/fit-below-roster.test.ts
-- fails the build if the two differ.
--
-- Both sides are compared as the app prints them: p_utr and the average to
-- two decimals (lib/school-fit.ts fitGap). The team's average is its CURRENT
-- range's mean: the row entered most recently (created_at, then source_date),
-- the same rule as lib/catalog/programs.ts currentRange().
--
-- No table, column, policy or grant on a table changes. No data changes.
--
-- ===========================================================================
-- Verify
-- ===========================================================================
--   -- the function exists, definer, empty search_path
--   select prosecdef, proconfig from pg_proc where proname = 'program_roster_lowest_if_below';
--   -- who may run it: authenticated and service_role only (expect f, t)
--   select has_function_privilege('anon', 'public.program_roster_lowest_if_below(text, numeric)', 'execute'),
--          has_function_privilege('authenticated', 'public.program_roster_lowest_if_below(text, numeric)', 'execute');
--   -- as postgres, for one team with the lowest player inside the window:
--   --   just below the lowest reliable rating -> its whole number
--   --   at the lowest reliable rating         -> null
--   --   more than 0.5 below the average       -> null
--   --   at or above the average               -> null
--   -- as a signed-out visitor: permission denied
--   begin; set local role anon;
--   select public.program_roster_lowest_if_below('<slug>', 9.5); rollback;
--   -- program_roster.utr is still not readable (055 unchanged): permission denied
--   begin; set local role authenticated; select utr from public.program_roster limit 1; rollback;
--
-- ===========================================================================
-- Rollback (pasteable)
-- ===========================================================================
--   drop function if exists public.program_roster_lowest_if_below(text, numeric);
-- The app then shows no "Below everyone on this roster" line; nothing else
-- changes and nothing throws. (If the function is ever restored by hand,
-- re-run the revoke/grant below: CREATE FUNCTION grants EXECUTE to PUBLIC.)
--
-- No begin/commit here, like 054-056: the runner wraps the file in one
-- transaction (apply_migration on staging; HANDOFF §J Step 33 on production).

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
    -- Below every reliable player on the roster.
    and round(p_utr, 2) < lowest.utr;
$$;

comment on function public.program_roster_lowest_if_below(text, numeric) is
  'The whole number of a program''s lowest reliable roster rating, only when p_utr is a Good match for the team (below its average by 0.5 or less) and below every reliable player; NULL otherwise. Never the exact rating. Migration 057; Niran 2026-11-30.';

-- CREATE FUNCTION grants EXECUTE to PUBLIC by default: take it back, then
-- give it to signed-in users only (the line needs a player's number, and a
-- signed-out caller must not be able to probe).
revoke all on function public.program_roster_lowest_if_below(text, numeric) from public, anon, authenticated;
grant execute on function public.program_roster_lowest_if_below(text, numeric) to authenticated, service_role;
