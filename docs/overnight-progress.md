# Overnight progress (run started 2026-12-13, evening)

Re-read this file and `git log --oneline -30 origin/main` before doing
anything else if context is lost. Update after every part.

## The two briefs

1. First brief (2026-12-13): three PRs. A = roadmap follow-ups, B = home page
   and Schools hand-off, C = big screens and leftovers.
2. Second brief (arrived mid-run, the "overnight" brief): Parts 0 to 7. It
   assumes A, B and C had already shipped. They had not (only A was open), so
   B and C are finished first and the overnight parts build on them.

## Status

| Step | PR | State | Notes |
|---|---|---|---|
| A: roadmap follow-ups | #134 | merged 99696ad, deployed, live check passed | /methodology says "Needs a faster pace" |
| B: home and Schools hand-off | #135 | merged a95abbe, deployed, live check passed | men 6.0/2029: "A 6.0 UTR is below the Division 1 teams we track."; women 4.0/2030: "A 4.0 UTR is in range at 1 college team."; analytics get path only (capture in ~/seeded-evidence/2026-12-13-three-prs/b/live/analytics-capture.txt) |
| C: big screens and leftovers | #136 | merged ead3f53, deployed, live check passed | content 1160 / 1480 / 1680 px at 1440 / 1920 / 2560 (81% / 77% / 66%); body text 17.0 / 18.3 / 20.0 px; no sideways scroll at six widths; `public/founder.jpg` is missing, placeholder stays |
| Part 0: pick up, clean up | | done | no open PRs; six merged remote branches deleted; `verify` green on ead3f53; production "before": 202 programs (D1 men 92, D1 women 110), 1,842 roster rows, 244 range rows |
| Part 1: import finished schools | | **skipped** | no "College Tennis UTR Database*.xlsx" in ~/Downloads (re-checked 2026-12-14 00:20); nothing imported, nothing changed |
| Part 2: lineup averages | #137 | merged 0dff378, deployed; production data loaded 2026-12-14 06:07 to 06:11 UTC; one rebuild; live check passed | production now 1,357 teams (D1 536, D2 303, D3 518); roster rows unchanged at 1,842; home: men 6.0/2029 in range at 169 teams, women 5.0/2029 at 300, men 10.0/2029 at 431 |
| Part 3: one team number | #138 | merged e031e18, deployed, live check passed | Schools header "YOU VS LINEUP AVERAGE", All · D1 · D2 · D3 switch, no "est."; Elmhurst men (D3, number only) and Arizona State men (D1, roster) pages 200; home counts unchanged (men 6.0: 169 in range; women 5.0: 300); no sideways scroll |
| Part 4: one fit method in plain words | #139 | merged 4a7e194, deployed, live check passed | "Strong fit", label meanings, "Recruiting UTR 7.9 (5.95 today)", "If you reach 9.0: 65 more teams in range." |
| Part 5: update last run's copy | #140 | merged 20d7062, deployed, live check passed | no "more teams are coming"; Schools opens closest first; home re-tested for 4, 6, 8, 10, 12 men and women: none says "below the teams we track"; analytics: 0 requests carry the rating |
| Part 6: premium polish, /design-preview | #141 | merged 0debae2, deployed, live check passed | tokens in LAYOUT_RULES §10; contrast 0 failures in 6,240 texts; score 15; `/design-preview` live, noindex, linked from nowhere |
| Part 7: prove it live | (this PR, the record only) | done | every check below passed on production at 0debae2 |

## What each of the first brief's PRs changed

- **A (#134)**: pace status renamed "Needs a faster pace"; one chart back on
  the Plan roadmap card ("The road to X", dashed "Your goal 8.0" line); the
  "Your pace" tile became the note "Your last 12 months: +0.38" under the
  chart; today's UTR shows at two decimals in the checkpoint tile.
- **B**: honest below-range headline and "See the closest teams"
  (`/schools?sort=closest`); no empty off-line band on the scale; four lines
  held at 390px; no UTR in any link (sessionStorage hand-off); Vercel
  analytics get the path only; school pages get the inline UTR form.
- **C**: container steps 1160 / 1320 / 1480 / 1680 (`--content-max`), type
  that grows above 1440 (`postcss/seeded-type-grow.cjs`), section gaps capped
  at 12vh, signed-in pages up to 1480px, Compare on the phone toolbar row,
  founder photo switch, PR #128's leftovers. Keep all of it in Part 6.

## Judgment calls so far

- B and C are built before Part 0 because the overnight brief depends on them.
- The "Division 2 and 3 teams ... are being added." line was skipped (Part 5
  removes it the same night).
- Parent-view check (A.5) used the already-existing fake link (persona a in
  family FAKEFAM-P1); nothing was linked or unlinked. Passwords scrambled after.

## Working notes

- Worktree: scratchpad `wt`; never switch the main checkout's branch.
- Wait for production deploys through the GitHub deployments API, not by
  polling the site.
- `.claude/launch.json` in the main checkout has a `seeded-run-1213` entry to
  remove at the end.

## Facts for Parts 1 to 3 (found 2026-12-14, before starting them)

- Last import (2026-11-29, HANDOFF §J Steps 29 to 31): `scripts/import-utr-database.ts`
  reads CSV exports of the sheet's tabs (never .xlsx, never a CSV inside the
  repo) and emits one SQL transaction (`--teams --players --program-info
  --roster --emit-sql out.sql --target production`). The SQL was applied as
  data (no migration) through the Supabase MCP in units of 40 KB or less,
  staging first. Pure logic: `lib/catalog/utr-database.ts`,
  `program-info.ts`, `roster-pages.ts`. Slug = slugify(school) + "-" + gender.
- Tables: `programs` (slug unique; conference non-empty; division in
  D1/D2/D3/NAIA/JUCO; `source_date` NOT NULL), `program_class_counts`,
  `team_ranges` (low/middle/high NOT NULL with low <= middle <= high; `mean`
  nullable; **`source_type` CHECK allows only licensed_feed, coach_submitted,
  hand_curated**), `program_details`, `program_roster` (exact `utr` stored,
  not selectable by anon/authenticated since 055; hometown no longer
  written), `program_staff`.
- **'utr_power6' is refused by the CHECK and schema changes are off limits.**
  Plan: store `source_type = 'hand_curated'` with a `source` text that starts
  "UTR Power 6" and let the app treat that prefix as the Power 6 kind.
- The app's merge (`lib/catalog/merge.ts:65-70`) accepts only hand_curated
  ranges whose source starts "College Tennis UTR Database" with a non-null
  mean, not older than 365 days. A new program needs a `programs` row and a
  `team_ranges` row; no static catalog entry.
- School pages are static (`generateStaticParams`, `dynamicParams = false`,
  revalidate 3600): **a new program gets a page only after a redeploy.**
- Estimates today: 68 hand-typed programs in `lib/db/schools-data-mens.ts`,
  `-womens.ts`, `-extra.ts` ("UNVERIFIED ESTIMATES", no source or date). 6 D2
  and 8 D3 among them. The database has no D2 or D3 program.
- "est." renders: `fit-badge.tsx:71,85,161`, `lib/fit-copy.ts:199,351,423,451`,
  `lib/school-fit.ts:441,474`, `range-bar.tsx:232`, `seeded-schools-browser.tsx:1352`,
  `seeded-school-detail.tsx:319`, `lib/db/schools.ts:189-229`; `FitBadge
  estimated={!utrRange}` in six components. `teamFitNumber`
  (`lib/school-fit.ts:157`) decides estimate / average / middle.

## Part 2: lineup averages (2026-12-14)

**Inputs.** `~/Downloads/seeded-p6/D1.tsv` (543 rows), `D2.tsv` (326),
`D3.tsv` (631). The .xlsx is missing, so D3 comes from `D3.tsv` (same pull,
same columns). 98 rows had no conference and were shifted one column left;
all were repaired. The pull scripts in that folder were NOT run (CLAUDE.md:
never fetch UTR data); only the three files were read.

**Result of the read: 1,500 rows, 1,357 loaded, 143 skipped.**
- Loaded: D1 men 233, D1 women 303, D2 men 134, D2 women 169, D3 men 285,
  D3 women 233.
- Skipped, lineup average under 3.0: 111 (D3 women 91, D2 women 11, D3 men
  8, D2 men 1).
- Skipped, blank Power 6: 31 (D1 6, D2 11, D3 14).
- Skipped, no gender: 1 (a UTR test row, "QA-Auto-FreeCollege").
- Unmatched: none. All 202 teams already on the site matched (184 by exact
  name, 18 teams of 10 schools through a written alias list, conferences
  agree on every one). 1,155 teams are new.
- Full lists: `~/seeded-data/power6-2026-12-13/skipped.txt`,
  `resolved.json`, the parser `build.py` and the six text pieces that were
  loaded (`A1`..`A5` new teams, `B1` the 202 existing).

**How it is stored (no schema change).** A `team_ranges` row with
`source_type = 'hand_curated'` and a `source` that starts "UTR Power 6"
(the CHECK refuses a new source type and schema is off limits), `mean` = the
lineup average, `source_url` = the UTR team page, `source_date` = 2026-12-13.
An existing team's row copies its roster's floor, middle and top. A new team
gets a `programs` row with no roster link and a row whose floor, middle and
top are the lineup average itself; the app marks that team "number only"
and never draws or prints them (`lib/catalog/power6.ts`).

**Staging (gnlcpnsweqbtwpaqhqqg), done.** 1,357 programs now have a Power 6
row as their latest (the six counts above, exactly); 202 of them keep a
roster range; 0 lineup averages sit a whole number above the roster top or
below the floor; `program_roster` is unchanged at 1,842. Programs 381 to
1,528 (1,147 new; 8 names already existed there as old unrated rows).

**Production (tfpjssmhiptbwigarxpx).** Backup first:
`~/seeded-data/backups/prod-2026-12-14-before-power6/` (programs 202, public
ranges 202, class counts 739, details 202, staff 506). Before: programs 202,
`team_ranges` 244, roster 1,842, staff 506, last range row 2026-11-29
02:04 UTC. **Order: the code first, then the data, then a rebuild.** The old
code lists any imported program it does not know in a section at the foot of
/schools, so the data must not arrive before this PR is live; and a new
school only gets its page at the next build (`dynamicParams = false`).
Rollback: `delete from team_ranges where source like 'UTR Power 6%' and
created_at > '2026-12-14 05:57+00'`, then `delete from programs where
roster_url is null and source_url like 'https://app.utrsports.net/colleges/%'
and created_at > '2026-12-14 05:57+00'`.

**Checked on staging in a browser.** Schools: 652 men's teams, every row
"Lineup avg", no "est.", 60 rows drawn at a time. Home: men 6.0 / 2029 is in
range at 169 teams, women 5.0 / 2029 at 300, men 10.0 / 2029 at 431. A team
with only a number (Elmhurst men) shows "Lineup average 3.05 · Roster coming
soon" and no band, zero or "undefined". Duke men keeps floor 12.xx, top
14.xx and shows lineup average 13.34.

**Low numbers that were loaded anyway** (the brief's only cut is 3.0; these
look low for their division and are worth a human look): D1 men Tennessee
State 3.86, Southern (Baton Rouge) 3.49, LSU New Orleans 5.72, Eastern
Kentucky 7.01, Alabama A&M 7.48; D1 women LSU New Orleans 3.65, Mississippi
Valley State 4.31, Tennessee State 4.91, North Carolina A&T 4.96, Long
Island 5.22, Monmouth 5.45; D2 men Puerto Rico (Piedras) 3.32, Le
Moyne-Owen 4.11, Shaw 5.76, Bluefield State 5.86.

**Production, done (2026-12-14).** After #137 was live (deployment
success, site unchanged at 202 teams), the six pieces went in, insert only,
each guarded by its md5: B1 202 range rows; A1 270, A2 270, A3 275, A4 290,
A5 50 programs with one range row each (1,155). First row 06:07:46 UTC, last
06:10:53 UTC. Verify, the HANDOFF Step 37 query: **1,357 / 202 / 0 / 0 /
1,842.** Tables now: `programs` 1,357 (was 202), `team_ranges` 1,601 (was
244), `program_roster` 1,842 (same), `program_staff` 506 (same),
`program_details` 202 (same), `program_class_counts` 739 (same);
`team_ranges_public()` returns 1,357 rows; no program is without a range.
By division and gender: D1 men 233, D1 women 303, D2 men 134, D2 women 169,
D3 men 285, D3 women 233. Nothing was updated or deleted, so the safety stop
(fewer teams or fewer roster rows) could not trip.

Then one production rebuild of the same commit (Vercel redeploy,
`dpl_EpNGbGuetaWtYdrQQZyuqd9G7TDh`, READY) so every new team has a page.

**Live check after the rebuild (seededtennis.com, signed out).**
- Home, class of 2029: men 6.0 "in range at 169 college teams" (of 652:
  Safe bet 150, Good match 19, Stretch 62, Long shot 421); women 5.0 "in
  range at 300" (of 705: 268 / 32 / 120 / 285); men 10.0 "in range at 431"
  (356 / 75 / 130 / 91). No sideways scroll.
- School pages, all 200 with no page error: Arizona State men (D1, checked
  roster: "Floor 13.xx · Middle 13.xx · Lineup average 13.24 · Top of range
  13.xx"), Abilene Christian men (D1, number only: "Lineup average 12.27 ·
  Roster coming soon"), Adelphi women (D2, 7.24), Elmhurst men (D3, 3.05),
  Emory women (D3, 8.53). No "est.", "undefined" or "NaN" on any.
- Page source of the Arizona State page: the only two-decimal ratings in it
  are team lineup averages (its own and the "Consider instead" candidates').
  No player's rating; roster ratings print as "13.xx".

## Part 3: one team number everywhere (2026-12-14)

- **One name.** `LINEUP_AVERAGE_LABEL` "Lineup average" and
  `LINEUP_AVERAGE_HINT` "The average UTR of the team's six best players."
  (`lib/catalog/power6.ts`) are the only copies. The Schools column is "You
  vs lineup average" (hint on hover and in the note under the table), each
  row shows the number alone under it, and the compare panel, the school
  page tile, the range notes, the pill legend, /methodology, the home page
  and the page descriptions use the same words. Fit sentences say "0.50
  below the lineup average of 8.13." for a team that has one.
- **No "est."** on a Power 6 team: every pill reads `estimated={!utrRange}`
  and a lineup team always has a `utrRange`; `lib/catalog/power6.test.ts`
  pins it for a number-only team and a rostered one. The estimate path
  (`avgRosterUTR` with no range, "Team est. 10.5") still exists for a team
  with no lineup average; today no team in the catalog takes it.
- **Division switch.** All · D1 · D2 · D3 on the Schools toolbar
  (`components/seeded/schools/division-switch.tsx`), out of the Filters
  panel. On a 390px phone Men's/Women's, Filters and Compare keep their one
  row (measured: 24 to 351px on one line) and the switch takes the next line;
  every target is 44px. The list still draws 60 rows at a time.
- **Home page weight.** The hero now gets five fields per team
  (`heroTeams`), not the whole catalog row: it was over a megabyte of page
  with 1,350 teams.
- **Checked in a browser (local, staging data).** /schools at 1440 and 390:
  "YOU VS LINEUP AVERAGE", no "est.", D3 shows "Showing 285 of 652 men's
  programs", no sideways scroll. Elmhurst men and Duke men pages read as in
  Part 2 with the full hint line.

## Part 4: one fit method in plain words (2026-12-14)

- **Rename.** "Safe bet" → "Strong fit" in 53 files. A guard test fails the
  build if the old words come back in app, components, lib or the live
  docs. Old `?fit=safe-bet` links still work.
- **Meanings.** One sentence per label, from one place. Shown under the
  label on the school page, an expanded Schools row, the free fit report
  and the home legend; behind "What the labels mean" on Schools, Today,
  Plan and Family. The pill's tooltip starts with it.
- **Recruiting UTR.** One line on every fit screen: "Recruiting UTR 7.9
  (5.95 today)". Home hero, Schools (visitor and signed in), school page
  (with the inline visitor form), free fit report, Today, Plan roadmap
  card, Family, /methodology.
- **Goal line.** Under the roadmap chart: "If you reach 9.0: 65 more teams
  in range." Seen on staging as a fake 5.95 class-of-2029 player with a
  9.0 goal; the labels did not change.
- **Rating-only line.** Once per fit screen.
- **Checked in a browser (local, staging data).** Signed out at 390 and
  1440: home (men 6.0 / 2029), the hand-off to Schools, an expanded row,
  the opened label key (44px to tap on the phone), Emory men's page. Signed
  in as fake staging personas: Plan with and without a goal at 1440 and
  390, Today, a school page. No "Safe bet", no "est.", no sideways scroll.
  The two personas' passwords were scrambled again afterwards and the
  goal put back to none (checked with a query).
- Screenshots: `~/seeded-evidence/2026-12-14-overnight/part4/`.

## Part 4, after the merge

PR #139 merged as `4a7e194`; production deploy READY. Live at 390 and 1440:
the home line "Recruiting UTR 7.9 (6.00 today)", the label meanings, the
rating-only line, "What the labels mean" on Schools, Emory men's sentence
"…3.94 below the lineup average of 11.84. Long shot." No "Safe bet", no
"est.", no sideways scroll. Evidence: `~/seeded-evidence/2026-12-14-overnight/part4-live/`.

## Part 5: update what the last run assumed (2026-12-14)

- **The named line** ("Division 2 and 3 teams, where most juniors play, are
  being added.") never shipped. The caption that did promise more teams now
  only states the mix, behind the 60% rule.
- **Home re-test on production, class of 2029** (in range of total; Strong
  fit · Good match · Stretch · Long shot):

  | UTR | Men (652) | Women (705) |
  |---|---|---|
  | 4.0 | 99 (81 · 18 · 48 · 505) | 252 (210 · 42 · 69 · 384) |
  | 6.0 | 169 (150 · 19 · 62 · 421) | 411 (342 · 69 · 143 · 151) |
  | 8.0 | 266 (231 · 35 · 90 · 296) | 619 (565 · 54 · 68 · 18) |
  | 10.0 | 431 (356 · 75 · 130 · 91) | 704 (691 · 13 · 1 · 0) |
  | 12.0 | 622 (592 · 30 · 30 · 0) | 705 (705 · 0 · 0 · 0) |

  None shows "below the teams we track". It still shows for a rating more
  than 1.5 under the lowest team (a 1.0 senior): true, and "See the closest
  teams" opens Schools on the 60 nearest.
- **The 60% rule on the new mix.** Men 233 of 652 Division 1 (36%), women
  303 of 705 (43%): neither is "mostly Division 1", so the words "Division
  1" no longer appear in the sentence or under the scale. Pinned in
  `lib/landing-fit.test.ts`.
- **Schools opens closest first** (was best first), on a first visit and
  from the home page. Niran to confirm (TODO).
- **Analytics, again.** On production after the merge: 23 requests recorded
  across home, typing a rating, the hand-off to Schools, the quiz, a school
  page and an old `?utr=` link. Page views carry the path only (`/`,
  `/schools`, `/onboarding`, `/schools/[slug]`). Requests carrying the
  rating, the grad year or the old query string: 0.
  `~/seeded-evidence/2026-12-14-overnight/part5-live/analytics.txt`.
- PR #140 merged as `20d7062`; production READY; live check passed
  (`part5-live/`).

## Part 6: premium polish (2026-12-14)

**Looked first.** 42 screenshots (14 pages at 390, 1440 and 2560) before
any change. The ten things that most made it look cheap:

| # | What | Done |
|---|---|---|
| 1 | Home: three pastel feature cards with icon tiles | Fixed: one surface, hairlines |
| 2 | Parents: a 2×2 grid of identical icon-tile cards | Fixed: one surface, hairlines |
| 3 | A scroll progress bar on every page | Removed |
| 4 | Every home section fades up on scroll; the ball bounces forever | Fade removed; the ball stays (Niran, 2026-12-06) |
| 5 | Founder card: a dashed box with a drawn person in place of a photo | Removed |
| 6 | Eight shadow styles, one a green glow | Two: rest, raise |
| 7 | Twelve corner sizes; cards at 12, 14, 16 and 20 side by side | Five: 4, 6, 8, 14, pill |
| 8 | The fit scale in three forms with three different "you" markers | One ball on all of them; one track shape |
| 9 | Boxes inside boxes (Plan status in a box in a card, a dashed box round the Schools form) | Those two flattened; others remain on Today and the school page |
| 10 | A fake browser frame round the Today preview | Left (Niran, 2026-12-06) |

**Tokens.** `docs/LAYOUT_RULES.md` §10: type scale, spacing, corners,
borders, shadows, motion, states, the "never" list. Guard:
`lib/design-tokens.test.ts`.

**States.** Tabbed through 12 pages (home, Schools, a school page,
pricing, parents, fit report, login, methodology, Today, Plan, Outreach,
Events): every keyboard stop shows the focus ring. Hover, pressed,
disabled and loading already lived in `SeededButton`; the table of states
is now in §10.

**Contrast.** `node scripts/contrast-audit.mjs` with a signed-in fake
persona: 68 page loads (11 public and 6 signed-in pages, light and dark,
390 and 1440), 6,240 pieces of text, 0 below WCAG AA. With the bar raised
to 5:1 the script reports one pair (4.65:1), which shows it can fail.

**Score (the brief's list; must be under 25): 15.**

| Item | Points |
|---|---|
| Purple or blue gradient | 0 (none drawn; a code scan finds only unused legacy tokens) |
| Centered hero over three cards | 0 |
| Same card everywhere | 10 (the signed-in pages still put most things in one bordered card, without a shadow) |
| Glass effects | 0 |
| Emoji icons | 0 |
| Left-border cards | 0 |
| Untouched default grays | 0 (no `gray-`/`slate-`/`zinc-` class anywhere) |
| Fake social proof | 0 |
| No signature element | 0 (the fit scale and its ball) |
| Pills everywhere | 0 (buttons are 8px; pills are labels and choices) |
| Pointless animation | 5 (the ball on the net) |

**Screenshots.** `docs/overnight-design/`: each page at three widths,
before on the left and after on the right.

**`/design-preview`.** A hidden page for Niran to judge: the "Baseline"
direction. Big Shoulders (scoreboard lettering) with Besley (a Clarendon
slab), the fit scale drawn as a court with the player as the lime centre
mark. Two screens, one example (men, 6.0, class of 2029): the home hero
and Arizona State men's page, computed by the live pages' own functions.
`noindex`, linked from nowhere, not in the sitemap or robots.txt, its own
CSS module and fonts, nothing shared back into the site.
Its two fonts are self-hosted files in `app/design-preview/fonts/` (the
site's rule: no build may fetch from Google). Left off the page:
acceptance rate (a guard test allows that field only on the real school
page). Known weak spot: on the court the Good match and Long shot zones
are close to the green around them (1.7:1 and 2.2:1 as shapes; the white
lines and the named key carry the meaning).

## Part 6, after the merge

PR #141 merged as `0debae2` (11 commits); `verify` passed in 4m14s;
production deploy READY. Live at 390 and 1440: no scroll bar, no faded
sections, the three capabilities on one surface (no tinted backgrounds),
no founder placeholder, the parents page's four points without icon tiles,
no dashed box round the Schools form, the lime ball on the home scale and
on all 60 drawn Schools rows, one shadow style in use on the home page.
`/design-preview` answers 200 with `noindex, nofollow`, its two fonts
load, and no page, the sitemap or robots.txt mentions it. No page errors,
no sideways scroll. Evidence: `~/seeded-evidence/2026-12-14-overnight/part6-live/`.

## Part 7: proved on the live site (2026-12-14, production at 0debae2)

**Team counts** (production database):

| | Before (2026-12-13) | After |
|---|---|---|
| Division 1 men | 92 | 233 |
| Division 1 women | 110 | 303 |
| Division 2 men | 0 | 134 |
| Division 2 women | 0 | 169 |
| Division 3 men | 0 | 285 |
| Division 3 women | 0 | 233 |
| **All** | **202** | **1,357** |

All 1,357 have a UTR Power 6 lineup average. 202 have a roster (the same
202 as before, all Division 1): the roster import (Part 1) did not run.

**Home page, class of 2029** (Strong fit · Good match · Stretch · Long shot):

| Case | In range | Counts | Recruiting UTR |
|---|---|---|---|
| Men's 6.0 | 169 of 652 | 150 · 19 · 62 · 421 | 7.9 |
| Women's 5.0 | 300 of 705 | 268 · 32 · 120 · 285 | 6.5 |
| Men's 10.0 | 431 of 652 | 356 · 75 · 130 · 91 | 10.9 |

**School pages** (all 200, no page errors, no "undefined", no "est."):

| Page | Division | Roster | Shows |
|---|---|---|---|
| Arizona State men | D1 | yes | "Floor 13.xx · Middle 13.xx · Lineup average 13.24 · Top of range 13.xx"; roster ratings as "13.xx", "12.xx" |
| Abilene Christian men | D1 | no | "Lineup average 12.27 · Roster coming soon" |
| Adelphi men / women | D2 | no | "Lineup average 10.93" / "7.24 · Roster coming soon" |
| Emory men / women | D3 | no | "Lineup average 11.84" / "8.53 · Roster coming soon" |

No Division 2 or 3 team has a roster yet, so "with a roster" could only be
checked for Division 1.

**View source, Arizona State men** (the served HTML, 74,895 bytes): every
two-decimal number is one of three things: a team's lineup average (this
team's 13.24 and the comparison teams'), an icon's drawing coordinates, or
a CSS value. No `utr`, `rating` or player-rating field is in the page; the
team's floor, middle and top are whole numbers (13, 13, 13).

**Words.** "Safe bet", "are being added", "teams are coming", "est." and
"undefined": none, in the text or the source of 13 public pages.

**Sideways scroll.** None on 13 pages at 390, 768, 1280, 1440, 1920 and
2560 (78 page loads).

**Checks.** CI on `main` at `0debae2`: success. No open pull requests.
Remote branches: `main` and Herdy's three. Evidence:
`~/seeded-evidence/2026-12-14-overnight/part7/`.

## Judgment calls, Part 4

- Today's rating in the line keeps two decimals ("10.00 today"), not the
  brief's "10.0": the player's own rating has always been printed exactly.
- Meanings sit under a single label, and one tap away where a screen lists
  many labels.
- "If you reach X" counts the player's own team type; no line when the goal
  is not above the Recruiting UTR.
- The roadmap's no-goal status reads "Projected for summer 2028" (it used
  to repeat the number that now sits on the line above it).
- "Expected path" stays as the name of the dotted line; its end point is
  the Recruiting UTR.
- Dated history keeps the word "Safe bet".
- The pricing table said the Plan UTR "sets your fit on every screen"; that
  stopped being true in PR #131 and is now corrected.
- Seen, not changed: two staging accounts (`fake-final-b-parent`,
  `fake-final-b-player`) have working passwords, against CLAUDE.md's note
  that none does. Not mine; left alone.

## Judgment calls, Parts 5 and 6

- Schools opens "closest first" instead of "best first" (Niran to confirm).
- The ball on the net and the browser frame round the Today preview stay.
- The founder placeholder is removed; the card is its words until
  `public/founder.jpg` exists.
- Corners, shadows and timings were cut to one small set; no colour changed.
- The score uses the brief's list (it leaves out the skill's 20 points for
  Inter, which the brief says to keep).
- The inspiration-research skill's survey was not run.
- `/design-preview`: the helper's fonts were switched from a build-time
  Google fetch to self-hosted files (the files Next had already fetched for
  the local server), because the site's rule forbids the fetch. Not in
  robots.txt on purpose. Acceptance rate left off the page.
- Part 7's record is one small docs PR of its own.

## Judgment calls, Parts 0 to 2

- Part 1 skipped, as the brief says to when the file is missing.
- D3 read from `D3.tsv` because the workbook with the "D3 P6" tab is missing.
- "utr_power6" is stored as hand_curated + the "UTR Power 6" source text.
- A blank conference is stored as "Not tracked" (the column cannot be empty)
  and left off the screen. "MC" is stored as MAAC (all nine schools are MAAC
  members); A-10, AAC, Ivy and WCC are stored under the names the site
  already uses. Every other label is kept as UTR writes it.
- Two schools are both "Anderson University" (D2 and D3): their slugs carry
  the division.
- The 68 hand-typed "estimate" teams all match a Power 6 row (62 by the old
  rule, 6 by full name). West Florida follows UTR's listing (D1, ASUN).
- A team with only a number does not move the projection caps (they read
  checked roster tops only), so nobody's projected number changes tonight.
- The range bar's scale now starts at 2 (was 6) so a 3.05 team fits on it.
- Two schools that shorten to the same name keep their full names on lists.
- The Schools list draws 60 rows at a time and school pages carry only the
  teams a "Consider instead" suggestion can use: with 1,400 teams every
  school page was 1.2 MB and the build 3.3 GB; now about 50 KB and 116 MB.
- "Consider instead" breaks ties by the team nearest the player's level
  (was the alphabet).
- Production data waits for this PR's deploy, then one rebuild (above).

## Judgment calls, Part 3

- The division filter moved out of the Filters panel to an always-visible
  switch; there is one control, not two. On phones it sits on its own line
  under Men's/Women's, Filters and Compare.
- A fit sentence says "the lineup average" for a Power 6 team. A team with
  only a checked roster's mean would still say "the team average", and a
  team with neither "the estimated team average"; no team is in either
  state today.
- The Schools row shows the lineup average as the number alone ("12.86"):
  the column header names it, and "Lineup average 12.86" on every row
  crowded the bar.
- The home page's example card now uses Emory women's real lineup average
  (8.53, read 2026-12-13) in place of the old estimate (10.3).
- "Fit (best first)" was left as decided on 2026-11-30 (smallest gap
  first). With 1,350 teams a strong player now sees the weakest teams
  first, because every team far below them is a Safe bet. Not changed
  tonight; worth a decision.
- Today, Plan and Family pages still carry the whole catalog (about 1.1 MB
  each). Only the home page was slimmed. Follow-up in TODO.

