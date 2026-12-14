# Seeded layout rules (2026-11-29)

One short rulebook for every screen. It sits on top of the design system's
tokens and eight rules in `docs/DESIGN_MOCKUP_SPEC_V2.md` (board 23) and the
approved mockups in `~/seeded-mockups`. Where a page differs from these rules,
the page is wrong. Each rule names the one piece of code that carries it, so a
page uses the piece instead of re-typing the classes.

## 1. Spacing: one scale

4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 64 · 96 px. Nothing in between.

| Where | Value |
|---|---|
| Between page sections | 96 desktop, 64 phone (`.seeded-stack`, `.seeded-section-y`) |
| Page title → first content | 24 |
| Section heading → its content | 16 inside the app, 40 on marketing pages |
| Between cards | 20 (`gap-5`) |
| Card padding | 24 desktop, 20 phone (`seededCardPad`) |
| Table cell | 12 vertical, 16 horizontal; row at least 56 tall |
| Label → value | 4 |

## 2. Type: one scale

| Step | Size | Face |
|---|---|---|
| Display (home hero, the calculator sentence) | 44 at 390 → 72 at 1440 → never above 92, one `clamp()` (`.home-hero-title`), line height 1.05, lines balanced | Inter Tight 700 |
| Page title (H1) — every app, legal and error page | 36 / 28 phone | Inter Tight 700 (`seededSectionHeading`) |
| Card title (H2) | 24 / 20 phone | Inter Tight 700 (`seededCardHeading`) |
| Card title (inside the app) | 18 | Inter 600, no icon (`seededPanelHeading`) |
| Body | 16; 15 inside tables and dense cards | Inter 400 |
| Small | 14 | Inter 400 |
| Note (data notes, sources, footnotes) | 13 | Inter 400, stone (`DataNote`) |
| Label / column head / eyebrow | 12, uppercase, 0.08em | Inter 600, stone |

Two text colours: ink for what you read, stone for what explains it. A third
(stone-light) only for the empty-cell dash and disabled text.

## 3. Numbers: one face, digits that line up

Every data number inside a sentence, a label or a table row (UTR, team
numbers, prices, dates and counts) is set in Inter with tabular figures, so
a column of numbers lines up without a second typeface mid-line. `<Num>` sets
one number; `<NumText>` sets a phrase ("5 leaving", "Team avg 13.20",
"Top 25") with its digit runs tabular. (Not on `body`: Inter's tabular set
also widens the hyphen, so "check-in" read "check - in".) JetBrains Mono is
kept only for large standalone stats (a fit-count tile, the parents' card
figures, the projected-UTR panel). Niran, 2026-12-06; until then every data
number was mono.

A number typed into a field (UTR, GPA, a year, a fee) is Inter with tabular
figures too (`app/globals.css`).

This changes no number: UTR display rules stay where they are
(`formatTeamUtr`, `formatTeamAverage`, `formatTeamEstimate`, `utrSourceLabel`).

## 4. Tables and rows: one line per row

- Every cell in a row sits on the same line: rows are `items-center`, and a
  cell holds one line. A caption under a bar, a second line under a number:
  move it beside, or into the cell's tooltip.
- Column heads are the label step (12, uppercase, stone).
- An empty cell is a quiet dash: `<EmptyCell />` (stone-light "—", read aloud
  as "Not tracked"). Never "Not tracked" spelled out in a table. The one
  exception is the Schools list (Niran, 2026-12-06): an empty Openings or
  Checked cell is left blank (still read aloud as "Not tracked"), and a team
  whose roster is not checked says "Estimate" once, muted, in Checked.
- A column is at least as wide as its widest content. Nothing is cut off at
  the table edge; the table scrolls sideways on a phone instead.

## 5. Pills: one size

`PILL_BASE` (`components/seeded/ui/pill.tsx`): 24 tall, 10 side padding,
12 semibold, 14 icon, never wraps. `Pill`, `FitBadge`, `DataChip` and
`EstimateChip` all use it. In a table column a pill takes the column's fixed
pill width (`PILL_COLUMN_WIDTH`, 144: the longest is "Good match est.", a
fit label on a team whose roster isn't checked) so every pill in the column is the same
width and none is clipped. At most two pills in a row (Figma 03).

### 5a. Fit labels: the words that go with them (Niran, 2026-12-14)

Wherever a fit pill shows, three things are within reach, always in the
same form:

- **The player's number, said one way:** "Recruiting UTR 10.9 (10.00
  today)" (`recruitingUtrLine`, `lib/fit-copy.ts`). Ink, semibold, numbers
  in mono. It leads the one note under the labels (`<ProjectionNote>`), the
  roadmap card, the free fit report and the home hero's line.
- **What the label means.** One line under a single label (`<FitMeaning>`:
  the school page, an expanded Schools row, the open tab of the free
  report, each legend entry on the home page), or "What the labels mean"
  one tap away where a screen lists many (`<FitKey>`, a `<details>`; 44px
  to tap on a phone). The pill's tooltip leads with the meaning too.
- **The rating-only line:** "Fit is about rating only. Coaches also weigh
  grades, results and character." 13px, stone, once per screen
  (`FIT_RATING_ONLY_NOTE`; inside `<FitKey>`).

No screen writes these words itself: they come from `lib/school-fit.ts` and
`lib/fit-copy.ts` (guard: `lib/fit-plain-words.test.ts`).

### 5b. Choices: one look

A choose-one control (team level, travel, theme, Player / Parent, grad
year) is a row of pills, ink-filled when chosen, outlined when not, one
height (`CHOICE_BASE` / `CHOICE_ON` / `CHOICE_OFF`, mockup 03). A two-way
switch (Men's / Women's, Yearly / Monthly) is the track toggle, and so is a
short always-on filter (the Schools list's Division: All · D1 · D2 · D3,
`DivisionSwitch`, 2026-12-14). On a phone the Schools toolbar keeps Men's /
Women's, Filters and Compare on one row; the Division track takes the next
line. A team's number is named once per table, in the column header
("Lineup average"), and rows show the number alone. Buttons: one
green primary per screen (the header's Sign in is a framed secondary), the
secondary always framed, back links stone with an arrow.

## 6. School tiles: one style

Every school shows the same tile: its initials on the division tint, 36 in
lists, 48 on the school page (`SchoolMark`). Three letters at 12 px; a
four-letter name ("UCLA") at 10 px so it never crowds the edge. Logos are off
(only 11 of 202 schools had one, so the list mixed white logo tiles with
letter tiles). The logo files and their sources stay; turning them back on is
one constant in `school-mark.tsx`.

## 7. Colour

Tokens only (`tailwind.config.ts` → `app/globals.css`), never a raw hex in a
component. One green button per screen. Lime marks "you" only. Every page is
checked in light and dark.

## 8. Big screens (Niran, 2026-12-13)

Up to a 1440px-wide window nothing in this section does anything: 390 to
1440 look as they did. Above it:

- **One container.** `max-w-content` is `--content-max` of text plus its 24px
  sides. Every public page, the header and the footer use it. 1160px up to
  1535px wide, 1320px from 1536, 1480px from 1920, 1680px from 2400
  (`app/globals.css`, "Big screens"). A page that reads as one column
  (privacy, terms, contact) keeps that column to 1535px and uses the
  container from 1536px (`2xl:max-w-content`), title on the left, text on the
  right. The sign-in card stays a card.
- **Signed-in pages** (`main.app-frame`) use the width beside the sidebar, up
  to 1480px, from 1536px. The sidebar keeps its width.
- **Type grows with the window.** `--type-grow` is a `clamp()`: 0 at 1440,
  3px at 2560. `postcss/seeded-type-grow.cjs` adds it to every font size and
  line height in proportion to 17px, so body text is 17px at 1440 and 20px at
  2560 and a 36px heading is 42px. Write sizes as before (`text-[15px]`,
  `text-sm`); do not add per-breakpoint sizes for big screens. Nothing is set
  under 13px at 1440 or under 15px at 2560 (`--type-floor` lifts smaller
  text). A size in `em` is not rewritten: give it the floor by hand
  (`text-[length:max(0.85em,var(--type-floor,0px))]`).
- **The home hero headline is the exception**: its own `clamp()` and 92px cap
  (PR #133). The root font size is never scaled, because that would move it.
- **Section gaps** (`.seeded-section-y`) go from 64px at 1440 to 88px at
  2560 and are never more than 12% of the window's height.
- **Nothing keeps a pixel width inside a wider column.** Cards, tables and
  previews fill their grid cell; a `max-w-[…px]` is for a line of text only.

Guard: `lib/big-screens.test.ts`.

## 9. Checked before a page ships

Light and dark, 1440 and 375 (and 1920 and 2560 when the layout changed),
before and after screenshots
(`node scripts/design-audit.mjs <label> <page>`), and the full gate.
