# Seeded — Data Quality

Data quality *is* the product. A fit band is only as honest as the roster
number behind it.

## Current state (2026-11-20)

| Data | Where it lives | Reliability today |
|---|---|---|
| School name, city, state, division, conference | `lib/db/schools-data-*.ts` | PARTIALLY RELIABLE — from public knowledge, never source-checked, no date |
| `avgRosterUTR`, `minCompetitiveUTR` | same | **UNVERIFIED** — no source, no date, no per-player basis. Labelled "Unverified estimate" (`UTR_RANGE_SOURCE_LABEL`) wherever it renders |
| `usNewsRanking` | same | PARTIALLY RELIABLE — no year recorded |
| Coach names/emails, recent recruits, conference rank, program blurbs, recruiting URLs | — | **REMOVED** (P0-3). All were invented. The outreach "To" field is typed by the user per draft; staff contacts are found through a web search (`staffDirectorySearchQuery()` in `lib/db/schools.ts`), never a guessed URL |
| Player UTR history | `utr_entries` | PROVISIONAL — self-reported; DB CHECK 1–16.5, no outlier check yet |
| Match results | `matches` | PROVISIONAL — self-reported |
| Tournament verdicts | `/tournament-fit` | Need the draw's average UTR from the user; there is no level-to-UTR table (it had no source) |
| NCAA contact dates (Plan checklist) | code constants | RELIABLE as general guidance, labelled "confirm at ncaa.org" |

**Coverage:** 68 programs — 37 men's, 31 women's, almost all upper D1 (see
the table in `docs/CATALOG_EXPANSION.md`). A typical junior at UTR 5–9 sees
almost nothing in Target or Likely. Coverage, not polish, is the gap.

### Guards (fail the build)
- `lib/db/schools-catalog-honesty.test.ts` — any catalog entry growing a
  coach name/email, recruit list, conference rank, program blurb, URL,
  email-shaped string, or **any field outside the explicit allowlist**.
  Adding a real, sourced field means editing that allowlist deliberately.
- `lib/no-invented-school-data.test.ts`, `lib/no-invented-goal.test.ts`,
  `lib/utr-sentinel.test.ts`, `lib/pace-honesty.test.ts` and the fit-band
  tests — see CLAUDE.md for what each protects.

## The fix in progress: PR E (catalog phase 1)
Migration 048 (PR E #9, merged to `main` 2026-11-20; on production since
2026-11-20 23:55 UTC with **no rows** — staging holds the imported rows, and
the reading code is behind a flag that is off) moves the catalog into the database:
- `programs` + `program_class_counts` — that a program exists and how many
  rostered players are in each graduating class, from the program's own
  roster page on a known date. Service-role writes only, by
  `scripts/import-rosters.ts`, which refuses to run against production. **No
  player names or per-player rows are stored.**
- `team_ranges` — a team's UTR range, entered by an app admin one range at a
  time, each with its own source and date. Insert-only; a correction is a
  new row. A program with no range has no level and never reaches
  `classifySchoolFit` ("Level not rated yet").

This supersedes the 2026-11-10 draft (a reserved migration `012` with
per-player rows). Plan and sizing: `docs/CATALOG_EXPANSION.md`.

## Second source: the owner's UTR database (2026-11-21, staging only)
The sheet "College Tennis UTR Database" is a person's hand check, team by
team, of the official roster page against each player's public UTR
profile, with every rating marked reliable or not and a "Last Verified"
date (2026-11-02/03). It covers 36 teams: 34 ACC (16 men, 18 women;
Pittsburgh women not started) and 2 SEC men. `scripts/import-utr-database.ts`
turns it into `programs` + class counts + one `hand_curated` team range per
team, by a written rule (`RANGE_RULE` in `lib/catalog/utr-database.ts`):
**floor = lower quartile of the reliable singles UTRs on the official
roster, middle = their median, top = highest, and (since 2026-11-29)
average = their arithmetic mean**, stored in `team_ranges.mean` (migration
056) and the one team number printed exactly — the owner's choice on
2026-11-21, over "lowest player" (one walk-on set the floor: on average 0.9
below the team mean, up to 2.1) and "singles lineup" (6th-best / top-6
average). Quartiles use the inclusive method, as Google Sheets' `QUARTILE()`,
so any range can be re-checked in the sheet with `=QUARTILE(r,1)`,
`=MEDIAN(r)`, `=MAX(r)`; cents round half up. The sheet's own team average
must still equal the mean of the same ratings, as a read check. Players the sheet marks "UTR only" (not on the
official roster) or "not on roster page yet" are left out of everything, as
the sheet's own team columns do. A team is held when its "Leaving by" counts
disagree with its player rows; a range is held when the sheet's average
disagrees with the reliable ratings (California women: 10.47 vs 10.31).
No player name, profile link or note is stored.
**Open for the owner before production:** (1) UTR licensing (below) —
these are UTR ratings, read by hand and cited, not fetched; (2) 15 of these programs are already in the
legacy catalog with unverified estimates, and phase 1 shows the legacy row
and hides the imported one, so the real numbers replace the estimates only
when rated imported programs feed `/schools`' bands (the next phase).

## Third source: UTR Power 6 lineup averages (2026-12-14)

UTR publishes one number per college team, Power 6: the sum of the team's
six highest UTRs. Divided by six it is the **lineup average**, the average
UTR of the six best players. The owner pulled it for every D1, D2 and D3
team on 2026-12-13; the site stores the number, the team's UTR page and the
date (HANDOFF §J Step 37). It is a team number, never one player's rating.

- A team with a lineup average is **not an estimate**: no "est." mark. Its
  source line is "UTR Power 6, <date>".
- A team with a hand-checked roster keeps that roster's floor, middle and
  top (whole numbers). A team with only the number has none: its row says
  "Lineup avg 8.13", its page says "Roster coming soon", and nothing prints
  or draws a floor, top or band (`numberOnly`, `lib/catalog/power6.ts`).
- Fit is judged on the lineup average through the one rule.
- Rows under 3.0 or with a blank Power 6 are not loaded. Some loaded
  numbers look low for their division (a short or partly rated roster on
  UTR's side); they are listed in `docs/overnight-progress.md`.
- Freshness: the number is as old as its `source_date`. Re-reading it is a
  new pull by the owner and a new Step 37 run.

## The sync: the sheet feeds the catalog (2026-11-22, staging)
Since `feat/sheet-sync`, a rated program from the sheet is part of the one
catalog (`lib/catalog/merge.ts`): a legacy school that is the same team keeps
its slug, location and US News rank and takes the sheet's floor/middle (with
`School.utrRange` carrying the source and date); any other rated program is
added with no US News rank ("Not tracked") and the location from Program Info
or "Not tracked". Every list note and tile says which numbers are checked and
which are estimates (`teamRangeNote`, `schoolRangeNote`, `utrSourceLabel` in
`lib/db/schools.ts`). The flag `NEXT_PUBLIC_CATALOG_PHASE1_ENABLED` is the
off switch: off = the legacy list exactly.
**Program Info** (migration 053, `program_details`): city, state, cost of
attendance (school or Scorecard, with COA year), acceptance rate and
undergraduate enrollment (College Scorecard), coaches page and questionnaire
links. A number without its source is dropped by the importer, refused by a
CHECK and dropped again by the loader. Coach names and published emails are
not in `program_details`; since 2026-11-22 (Niran's decision) they are
imported into `program_staff` (migration 054, below), each with its official
source page. Some Scorecard
rates in the sheet are rounded to whole percent (e.g. 0.06); the page shows
them as "6%", never "6.0%".

## Roster pages (2026-11-22, Niran's decision — DECISIONS.md)
Migration 054: `program_roster` (official-roster players by name: class,
grad year, singles UTR + reliable flag + the UTR profile link it was read
from, hometown, read date) and `program_staff` (head coach and assistants
with titles; an email only where the official page prints it; every row with
its source page and date). Written by `scripts/import-utr-database.ts
--roster`; that SQL file contains real names — keep it outside the repo.
Since migration 055 (staging 2026-11-27; production on Niran's go) a visitor
cannot read `program_roster.utr` or `hometown` at all; the school page reads
`program_roster_page()`, which returns the whole number only, and `hometown`
is null. Niran's rule, DECISIONS 2026-11-27.

Since 2026-11-29 (Niran's brief) a checked team's **average** prints exactly,
to two decimals, everywhere its level appears (Schools list and compare, the
school page, Plan's target list, the pre-auth table, the range bar tooltip):
it is the mean of all the reliable ratings, so it is no one player's. The
stored `middle` is a median, not a mean, so it is never shown as the average.
Floor, middle and top stay whole numbers: each equals one player's rating.
Since 2026-11-30 fit is judged on this average (for an unchecked team, on
its estimate): the label is the gap between the player's number and the team
number on the row (DECISIONS 2026-11-30). So an exact gap to the average
prints too; an exact distance to a floor, middle or top still never does
(`lib/fit-words.test.ts` guards which number may print exactly).

An **unchecked** team (no `utrRange`) has none of those numbers: its
`avgRosterUTR` / `minCompetitiveUTR` are Seeded's own legacy estimates, no
player's rating. Since 2026-11-29 the Schools list prints that estimate to
one decimal with an "est." label, "Team est. 10.5" (`formatTeamEstimate`,
`schoolsListTeamLine`), the compare drawer's "(est.)" rows do the same, and
so do the range bar's hover tooltip ("Floor est. 9.5 · Average est. 10.5 ·
Top of range est. 11.5") and every fit sentence ("0.50 below the estimated
team average of 10.5. Good match (est.).").
Banding an estimate "10.xx" would present a guess as a read roster figure.
The guard allows `formatTeamEstimate` only on those two fields.

## Reliability classes

| Class | Meaning | Allowed in fit math? | UI treatment |
|---|---|---|---|
| `verified` | From an official roster page or UTR profile, checked by a human within the freshness window, with source URL + date | Yes | Number + its source and date (never "Verified" — see below) |
| `reliable` | Official/UTR source, automated or older check, within window | Yes | Number + source date |
| `partially_reliable` | Team aggregate built from < 70% of roster with known UTR | Yes, low confidence | Number + "Partial roster" |
| `provisional` | Self-reported or single unconfirmed source | Player's own UTR only | Number + "Self-reported" |
| `stale` | Past freshness window | No (show, don't compute) | Greyed, "Last checked {date}" |
| `suspicious` | Failed a validation rule | No | Hidden, queued for review |
| `unavailable` | No data | No | "Not tracked" — never a placeholder number |

**Wording rule (2026-11-21):** a team range is never labelled "Verified" in
the UI, whatever its class. Seeded cannot verify a range — it can only say
where it came from and when. The label names the source and its date — the
phase-1 code renders `"{source type}: {source}, {date}"` with the source link
(`lib/catalog/programs.ts`), e.g. "Hand-curated from public sources: …" —
"Level not rated yet" (`LEVEL_NOT_RATED`) when a program has no range, and "Unverified estimate"
(`UTR_RANGE_SOURCE_LABEL`) for today's unsourced catalog numbers. The
dev-only design-system preview still shows a "Verified" chip; no real range
uses it.

## How unreliable UTRs distort outputs
- **Team averages:** one missing or inflated top player moves a 6-player
  average by ~0.3–0.5.
- **Team average / estimate (`utrRange.mean`, else `avgRosterUTR`):** the
  one number every fit label is judged on since 2026-11-30. A wrong average
  moves labels directly: 0.1 of error moves every boundary by 0.1.
- **Team floor (`minCompetitiveUTR`):** drawn on the range bar only. It
  decides no label since 2026-11-30.
- **Today actions / recommendations:** built on bands, so they inherit every
  error.
- **Probability:** Seeded shows bands, never percentages. Keep it that way.
- **Projections:** one bad self-reported entry can dominate the trend. Fit
  bands already plan with `min(own pace, 1.5/yr)` (`lib/fit.ts`), which
  limits the damage upward; flagging an entry that jumps > 1.0 within 30
  days is still not built.

## Validation rules (for imports)
- UTR between 1.00 and 16.50; flag (don't reject) men's floors outside 6–14
  and women's outside 4–12.
- `class_year` within current season − 1 … + 4.
- A team aggregate changing by > 1.0 between imports → `suspicious`, hold.

## Freshness
- Rosters: re-verify every season (Aug–Oct); `stale` after 240 days.
- Team UTR ranges: `stale` after 120 days.

## Licensing — REQUIRES ADULT/LEGAL REVIEW
- Official athletics roster pages are public, but check each site's terms
  before automated collection; manual entry with citation is safest.
- UTR: "profile link + manual check-in only, never fetch or scrape". Team
  UTR numbers must come from a permitted source.
- Never present any data source as an official partner.
