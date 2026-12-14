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
| C: big screens and leftovers | (this PR) | in progress | founder photo: `public/founder.jpg` is missing, placeholder stays |
| Part 0: pick up, clean up | | not started | |
| Part 1: import finished schools | | not started | no "College Tennis UTR Database*.xlsx" in ~/Downloads at 2026-12-13 23:00 (older copies exist in ~/seeded-data); re-check before skipping |
| Part 2: lineup averages | | not started | ~/Downloads/seeded-p6 has D1.tsv, D2.tsv, D3.tsv (+ *_clean.tsv) |
| Part 3: one team number | | not started | |
| Part 4: one fit method in plain words | | not started | |
| Part 5: update last run's copy | | not started | the "are being added" line was never written (DECISIONS 2026-12-13) |
| Part 6: premium polish, /design-preview | | not started | |
| Part 7: prove it live | | not started | |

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
