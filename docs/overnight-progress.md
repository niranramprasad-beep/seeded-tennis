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
| B: home and Schools hand-off | (this PR) | in progress | see below |
| C: big screens and leftovers | | not started | founder photo: `public/founder.jpg` is missing |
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
- **C**: not built yet.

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
