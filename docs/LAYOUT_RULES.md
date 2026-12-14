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
(`node scripts/design-audit.mjs <label> <page>`), the contrast audit
(`node scripts/contrast-audit.mjs`), and the full gate.

## 10. The system in one place (2026-12-14)

Sections 1 to 8 say what each piece is. This section is the whole set of
tokens on one screen, and the rules a page must not break. Guards:
`lib/design-tokens.test.ts`, `lib/design-system-v2.test.ts`,
`lib/big-screens.test.ts`.

### Type scale

Two faces: Inter Tight for headings, Inter for everything else. JetBrains
Mono only for a large number standing alone (§3). Sizes are at a 1440px
window; `--type-grow` (§8) scales every step above that.

| Step | Size | Line height | Weight | Tracking | Where |
|---|---|---|---|---|---|
| Display | 44 → 72 → 92 max (`clamp`) | 1.05 | 700 | −0.03em | The home headline only (`.home-hero-title`) |
| Page title | 36 (28 phone) | 1.1 | 700 | −0.02em | One per page (`seededSectionHeading`) |
| Card title | 24 (20 phone) | 1.2 | 700 | −0.01em | A marketing card, a school page card (`seededCardHeading`) |
| Panel title | 18 | 1.375 | 600 | 0 | A card inside the app (`seededPanelHeading`) |
| Body | 16 | 1.5 (1.55 to 1.6 in a marketing paragraph) | 400 | 0 | Sentences |
| Dense | 15 | 1.5 | 400 | 0 | Table rows, buttons (600) |
| Small | 14 | 1.43 | 400 | 0 | Secondary lines |
| Note | 13 | 1.5 | 400 | 0 | Sources, data notes, captions (`DataNote`) |
| Label | 12 | 1.33 | 600 | uppercase, 0.08em (column heads) or 0.12em (eyebrows) | Column heads and eyebrows only |

Text for reading is never under 12px (13px is the floor from 1440 up). Two marks use 10px: a count badge and a four-letter school tile.

### Spacing

One base unit, 4px. The scale: 4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 64 · 96
(§1 says where each goes). Nothing in between.

### Corners

| Radius | Class | Where |
|---|---|---|
| 4 | `rounded` | A tick, a tag inside a control |
| 6 | `rounded-md` | A small control inside another (a chip in a field) |
| 8 | `rounded-lg` | Buttons, fields, menus, tooltips |
| 14 | `rounded-card` | Cards, dialogs, tables, the product preview |
| full | `rounded-pill` / `rounded-full` | Pills, switches, the scale, the ball, avatars |

No other value. There were twelve (4, 6, 8, 10, 12, 14, 16, 18, 20, 24…).

### Borders

One weight, 1px. `border-line` for a surface's edge and a divider,
`border-input` for something you type in or press. A dashed border means
one thing: empty or missing (an empty state, an unchecked number). No
coloured side stripe on a card, ever.

### Shadows: two levels

| Level | Class | Where |
|---|---|---|
| Rest | `shadow-rest` | A surface that sits on the page and needs separating from it: a switch's thumb, the recommended plan |
| Raise | `shadow-raise` | Something above the page: a menu, a dialog, a toast, a drawer, a tooltip, the home page's product preview |

A plain card has a border and no shadow. There were eight shadow styles
and one of them glowed green; both are gone.

### Motion: two timings

| Timing | Value | Where |
|---|---|---|
| Small | 150ms, `cubic-bezier(0.4, 0, 0.2, 1)` | Hover, press, focus, a chevron, a switch, the scale moving as you type |
| Page | 300ms, `cubic-bezier(0.22, 1, 0.36, 1)` (`ease-page`) | A drawer, a dialog, a sheet |

**Motion answers something the person did.** Nothing fades in as you
scroll, there is no scroll progress bar, and no card lifts on hover unless
it is a link. The one decoration is the ball on the home page's net
(Niran, 2026-12-06). Everything stops under `prefers-reduced-motion`.

### The signature: the fit scale

Seeded's one recognisable element is the scale: a pill-ended track, the
four fit colours (Strong fit, Good match, Stretch, Long shot, always in
that order where they are drawn), and **the ball for "you"**: one lime dot
with a dark ring, 18px (`YOU_MARKER`, `components/seeded/ui/you-marker.ts`).
The home scale, a Schools row, a school page's range bar and the two
charts all draw the same ball. Lime is "you" and nothing else (§7).

### Hierarchy

Each screen has one most-important thing: the sentence on the home page,
the table on Schools, the fit sentence on a school page, the next steps on
Today, the roadmap on Plan. Things that explain it are stone and smaller.
**Fewer boxes:** a list of points is one surface split by hairlines, not a
row of matching cards; a box inside a card needs a reason.

### States

Every control has all of these, from its shared piece and not per page:

| State | Rule |
|---|---|
| Rest | As drawn |
| Hover | One step darker fill or `bg-subtle-hover`; only on something clickable |
| Focus | 2px outline, 2px offset, court green on light and lime on dark (`--c-focus`); every keyboard stop shows it |
| Pressed | One more step darker, 1px press (`SeededButton`) |
| Disabled | Line fill, light stone text, no pointer |
| Loading | Spinner in the button, `aria-busy`, the label stays |
| Error | The field's border and message in the error colour, the message says what to do |
| Empty | `EmptyState` (a dashed frame, one sentence, one action) or the table dash |

### Never

Purple, pink or blue gradients. Glow or blob backgrounds. Glass or blur.
The same rounded card with a big shadow for everything. A centered hero
over three feature cards. Coloured left-border cards. Emoji as icons. Pill
buttons everywhere (a pill is a label or a choice, a button is 8px).
Animation with no purpose. A drawing standing in for a missing photo.
Stock photos, testimonials, user counts, school logos.

Old tokens for a gradient, a glass surface and a third, glowing shadow are
still defined in `app/globals.css` and `app/palettes.css` (`--s-accent-gradient`,
`--s-glass-*`, `--s-elevation-3`). Nothing uses them and nothing may
(`lib/design-system-v2.test.ts`, `lib/design-tokens.test.ts`).

### Contrast

Every text and background pair passes WCAG AA, measured in a browser on
the real pages in light and dark: `node scripts/contrast-audit.mjs`
(`AUDIT_MIN=5` proves the script can fail). Run it after any colour change.
