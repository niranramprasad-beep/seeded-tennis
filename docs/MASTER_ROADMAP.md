# Seeded: Master Roadmap

Where things stand, what blocks launch, and the next ten tasks.
Read [`/CLAUDE.md`](../CLAUDE.md) first.

- Open work, all of it: [`TODO.md`](TODO.md)
- History (dated log, old audits): [`archive/ROADMAP_HISTORY.md`](archive/ROADMAP_HISTORY.md)
- The long version of this page (2026-11-24): [`archive/MASTER_ROADMAP_2026-11-24.md`](archive/MASTER_ROADMAP_2026-11-24.md)
- Why a call was made: [`DECISIONS.md`](DECISIONS.md)
- Ideas for after launch: [`GROWTH.md`](GROWTH.md)

**Rule:** when you finish, find or change something, update this file in the
same commit and add a dated entry at the top of `archive/ROADMAP_HISTORY.md`.
Status lines are claims about live systems. Re-check the source each one names.

---

## Status (2026-12-05)

- **Plan momentum (2026-12-14, Niran's brief; in parts):** the Plan page is
  being rebuilt around one question, "am I moving fast enough for my goal?".
  Part 1 (data only, no screen change): `planCheckpoints`
  (`lib/plan-momentum.ts`) returns a checkpoint at each Mar 31, Jun 30,
  Sep 30 and Dec 31 from today to the goal date, then the goal date as
  "Senior summer". Each carries the goal path's rating (a straight line from
  today's rating to the Plan UTR), its step, the projection rule's rating
  on that date (`projectUtrToDate`, the same growth loop as `projectUtr`)
  and the player's own logged pace carried forward. None of it decides a fit
  label. Tests: `lib/plan-momentum.test.ts`.
  Part 2 (the page top and the chart): `/plan` opens with one status chip
  ("On goal pace" / "Behind goal pace", from where the logged pace lands on
  the goal date), the headline "5.95 today. 9.00 by senior summer.", the next
  checkpoint in one line, and two buttons, "Change goal" (the one Plan UTR
  editor, in a dialog) and "Log a result". Under it one card holds a
  hand-drawn SVG chart (`components/seeded/roadmap/momentum/`): the player's
  logged ratings (real points only; under two, "Log results to see your
  trend"), the goal path, their pace and the typical pace, with a hover card.
  `buildPlanMomentum` is the one place the page's numbers come from. The old
  road chart (`road-chart.tsx`, `lib/road-chart.ts`) is deleted.
  Part 3 (milestone track): under the chart, in the same card, one stop for
  today and each checkpoint (season, goal-path rating, step), "You are here"
  on today's and "next" on the first checkpoint's. Pointing at, tabbing to or
  tapping a stop selects it; the chart marks that point and the track shades
  from today to it; pointing at a checkpoint on the chart selects its stop.
  A tinted bar under the track gives the selected stop's name and date, one
  line ("Reach 6.50 to stay on the path.") and four numbers. Words and
  numbers: `planStops`. Components: `milestone-track.tsx`, `plan-path.tsx`.
  Part 4 (pace card and pace goal): "Are you moving fast enough?" states
  where the player's logged pace lands on the goal date (always worked out,
  never the goal's own number), three yearly rates on one scale (You, Goal
  needs, Typical at today's rating) and the two landings. When the pace
  lands at least 0.01 above the goal, and the player logged 3 ratings in the
  last 6 months, "Raise goal to X" (X capped at the projection cap) saves X
  as the Plan UTR after one confirm step, through `planGoal.setGoal`. Below
  the goal: an amber note, no button. A parent gets no button. No fit label
  reads any of it. `planPace` (`lib/plan-momentum.ts`), `pace-card.tsx`.
  Part 5 (goal card and two bugs): "Try a different goal", a slider and
  minus/plus buttons that PREVIEW a goal; the chart, the track and the pace
  card redraw from it and nothing is saved until "Save goal"
  (`planGoal.setGoal`); "Reset" returns to the saved goal. The "more teams
  in range" line shows for the saved goal only; a preview reads "Team count
  updates when you save." The profile card's last tile shows the real count
  of logged ratings when no results are logged (`loggedTile`). The three
  expected-path boxes under the chart are gone (`expected-path.tsx`
  deleted). `goal-card.tsx`, `goalRange` / `stepGoal` / `goalCardNumbers`.
  Part 6 (the check): six Plan states and Schools at 1440 and 390, light
  and dark; eleven edge states (no goal, no logged ratings, neither, goal
  date 42 days out, a parent, ahead, reached, a senior, no rating, a 16.45
  goal) with no page error, blank number, clipped text or sideways scroll;
  every control reached by Tab with a visible focus ring; the independent
  verifier's findings on the pace goal fixed in Part 4. **Not possible from
  here:** the signed-in live /plan (needs Niran's sign-in), so the live
  check is the deploy, /plan's sign-in redirect and the public pages.
  **Later the same day** Chrome was signed in, the live /plan was read, and
  one fix followed: the new sections wait for the saved goal and the logged
  ratings instead of flashing "No goal set" on every load (4-second ceiling).
- **Lineup averages (2026-12-14, Niran's overnight brief):** every team
  UTR publishes a Power 6 number for is in the catalog with its lineup
  average (Power 6 / 6): 1,357 teams, D1 536, D2 303, D3 518
  (`lib/catalog/power6.ts`, HANDOFF §J Step 37, DATA_QUALITY "Third
  source"). 202 keep their checked roster's floor and top; 1,155 are number
  only ("Roster coming soon"). No "est." on any of them. The Schools list
  draws 60 rows at a time; school pages carry only their "Consider instead"
  candidates. Staging and production loaded 2026-12-14 (production: 1,357
  programs, 1,601 range rows, roster unchanged at 1,842; progress and
  counts: `docs/overnight-progress.md`). The roster import from the workbook
  (Part 1) did not run: the .xlsx was not in ~/Downloads.
- **Premium polish (2026-12-14, Part 6):** the system is written down in
  one place, `docs/LAYOUT_RULES.md` §10: one type scale, a 4px spacing
  unit, five corner sizes, one border weight, two shadows (`shadow-rest`,
  `shadow-raise`), two timings (150ms, 300ms), every control's states and
  a "never" list. The pages follow it: the scroll bar and the fade-in of
  each home section are gone, the home page's three tinted cards and the
  parents page's four icon cards are one surface each, the founder card no
  longer draws a person where a photo is missing, and "you" is one lime
  ball on every scale. Contrast is checked by `scripts/contrast-audit.mjs`
  (AA on every page, light and dark). Guard: `lib/design-tokens.test.ts`.
  Before and after: `docs/overnight-design/`. A hidden, unlinked, noindex
  page at `/design-preview` shows a bolder direction for Niran to judge.
  Calls: DECISIONS 2026-12-14. Merged as PR #141; the whole run's live
  proof (team counts, home counts, school pages, source check) is in
  `docs/overnight-progress.md`, Part 7.
- **After Division 2 and 3 (2026-12-14, Part 5):** the home scale's caption
  no longer says more Division 2 and 3 teams are coming (it states the mix
  only, behind the same 60% rule, and does not show on tonight's mix). The
  Schools list opens **closest first** (teams nearest the player's level),
  on a first visit and on every hand-off from the home page; "Fit (best
  first)" is one tap away. Niran to confirm the default (TODO).
- **One fit method in plain words (2026-12-14, Part 4):** "Safe bet" is
  now **"Strong fit"** everywhere (screens, tests, docs, /methodology; the
  old `?fit=safe-bet` link still opens the filter). Every label carries its
  meaning beside it or one tap away (`FitMeaning` / `FitKey`), and one line
  says fit is about rating only. The player's number is **"Recruiting
  UTR"**, printed one way on every page: "Recruiting UTR 10.9 (10.00
  today)". The Plan goal changes no label; under the roadmap chart it adds
  "If you reach X: N more teams in range." Guard:
  `lib/fit-plain-words.test.ts`. Calls: DECISIONS 2026-12-14.
- **One team number, one name (2026-12-14):** every screen calls the team's
  number "Lineup average" with the hint "The average UTR of the team's six
  best players." (`LINEUP_AVERAGE_LABEL` / `LINEUP_AVERAGE_HINT`); fit
  sentences say "below the lineup average of 8.13". The Schools toolbar has
  a division switch (All · D1 · D2 · D3) in place of the Filters panel's
  group. The home page sends the hero five fields per team (`heroTeams`).
  Open: "Fit (best first)" lists the weakest teams first for a strong
  player now that 1,350 teams are in (a decision for Niran, TODO); Today,
  Plan and Family still carry the whole catalog (TODO).
- **One projection rule in the signed-in app (2026-12-12, Niran):** the app
  now uses the public rule, `lib/projection-rule.ts` `projectUtr`, with the
  server's caps (`projectionCaps` → `ProjectionCapsProvider` on /today,
  /plan, /schools, /schools/[slug], /family). Target: August 1 of graduation
  year − 1 (was June 1); past it, today's rating and "Coaches are deciding
  now". The main fit label is judged on that expected number for players and
  parents alike; a saved Plan UTR is the player's own goal and only adds a
  second, smaller line where it gives a different label ("If you reach your
  goal of 10.5: Good match", `goalLabelLine`). /plan's card is now one
  status (`lib/pace-check.ts`: On pace / Close / Needs a faster pace / no
  goal / senior; "Needs a faster pace" was "Ahead of the typical pace
  needed" until 2026-12-13) over ONE chart, "The road to X"
  (`road-chart.tsx`, 2026-12-13: the expected path with a dot at each
  checkpoint and a dashed "Your goal 8.0" line; X is the goal, else the last
  expected number; none for a senior past the date), a small note "Your last
  12 months: +0.38" (`lib/plan-last-months.ts`; it was the profile card's
  "your pace" tile; hidden under two logged ratings) and the checkpoint
  tiles (today, then each August 1, `expectedPath`; today's UTR at two
  decimals like the profile card). The quarterly milestones and the realism
  note are gone. Deleted: the logged-pace estimate, the 1.5/yr
  planning cap, the low/high range, `computeUtrProjection`, `buildRoadmap`,
  `lib/what-if-utr.ts`, the parent "Based on current pace" line. Guards:
  `lib/app-public-projection-parity.test.ts` (five cases, app = public; no
  number below today), `lib/pace-check.test.ts`,
  `lib/projection-caps-pages.test.ts`.
- **Home page top: the headline is the calculator, kept calm (2026-12-12,
  Niran, two briefs the same day):** the old hero and its white "Check your
  fit" card are gone. The hero (`components/seeded/home/fit-hero.tsx`, on
  the fixed token `--c-court-deep` #12432F, used only there) is one sentence
  with a real input in it: "A [9.4] UTR is in range at 99 college teams."
  **In range = Strong fits + Good matches together.** With nothing in range it
  falls back to "… is a Stretch at 9 college teams.", then "… is a Long shot
  at every team we track, for now." Two small outlined selectors above it
  (Women's / Men's teams, Class of 20XX); under it one white button ("See
  the 99 teams", which opens Schools on Strong fit and Good match together)
  and ONE muted line ("Projected 9.7 by the summer before senior year. An
  estimate, not a promise. How we calculate fit"). The headline is 44px at
  390, 72px at 1440 and stops at 92px (the brief's ceiling was 96; at 93 the
  longest sentence needs a third line), two lines from a tablet up. Right
  under it, on cream, "See where your UTR gets you." (card-title size): one
  28px bar that is a number line of team average UTR (lowest team rounded
  down to highest rounded up), cut into four solid fit colours by the fit
  rule from the projected rating, widths to scale; one dark marker labelled
  "You 9.7" above the bar, whole-UTR numbers below it; then one row of four
  ("Strong fit 73", "Good match 26", "Stretch 23", "Long shot 2"; 2 by 2 on a
  phone), each a link to Schools filtered to that fit. One caption, only
  while true: more than 60% of the chosen team type's teams are Division 1
  (`heroDivisionLine`).
  - Every word and number is a pure function in `lib/landing-fit.ts`
    (`heroAnswer`, `heroSentence`, `heroBasisLine`, `heroScale`,
    `divisionMix`), on the one fit rule and `lib/projection-rule.ts`, both
    unchanged. Solid fills: `FIT_BAND_SOLID` in the one fit-colour file
    (sage has the new token `--c-sage-solid`; the Long shot band is grey,
    never white).
  - `lib/fit-inputs.ts`: the UTR, team type and grad year are kept for the
    visit in sessionStorage and shared by the hero, the Schools fit form and
    the header's "Fit report" link.
    `/schools?utr=9.4&gradYear=2028&gender=women&fit=in-range` (or
    `strong-fit` / `good-match` / `stretch` / `long-shot`) fills the Schools
    form, sets the fit filter and is then removed from the address. On
    Schools "in-range" lights both chips; choosing one narrows to it.
  - Header: one filled "Check my fit" on `/` only (scrolls up and focuses
    the UTR); "Tournament checker" was already there.
  - Removed: the white card, its three teams, "Get my free fit report" at
    the top (the closing band keeps its own), "Or check a tournament", the
    hero paragraph, "Free · no card · Takes about 90 seconds.", the court
    lines, and in the second brief the hint beside the selectors, the "Plus
    … out of N teams" line, "Or get my full fit report", the icons in the
    bands, the count under each band with its leader lines, and the "Team
    average UTR. Estimates are included…" caption.
  - Calls made without asking: DECISIONS 2026-12-12 (two entries). Guards:
    `lib/home-hero.test.tsx`, `lib/landing-fit.test.ts`,
    `lib/fit-inputs.test.ts`, `lib/honest-zero-state.test.ts`,
    `lib/home-single-h1.test.tsx`,
    `lib/design-system-v2.test.ts` (the header's cap is 1, on `/` only).
  - 2026-12-13 (home and Schools hand-off): with only Long shots the
    headline reads "A 6.0 UTR is below the Division 1 teams we track."
    ("the teams we track" unless more than 60% of that team type's list is
    Division 1, `heroBelowLine`) and the button "See the closest teams"
    opens Schools closest first (`/schools?sort=closest`). The scale does
    not draw a Good match or Stretch band that has no team and runs off an
    end of the line; a rating off the line shows its marker at that end,
    "You 7.9, below this range". Four lines are held for the headline on a
    narrow phone. **No link carries the visitor's UTR, grad year or team
    type** (`schoolsFitHref` is `/schools?fit=…`; the quiz link is plain
    `/onboarding`): they travel in the visit's sessionStorage and Schools,
    a school page and the quiz read it in the browser. Vercel Web Analytics
    and Speed Insights are mounted through `VercelAnalytics`, whose
    `beforeSend` cuts every URL to its path (`lib/analytics-url.ts`). A
    signed-out school page has the Schools list's "Enter your UTR and grad
    year" form in its fit card, prefilled from the visit. Guards:
    `lib/fit-inputs.test.ts`, `lib/analytics-url.test.ts`,
    `lib/signed-out-fit-prompt.test.ts`. Calls: DECISIONS 2026-12-13
    (second entry).
- **Big screens (2026-12-14):** one container variable (`--content-max`:
  1160 / 1320 / 1480 / 1680px of text at up to 1535 / 1536 / 1920 / 2400px
  wide) for every public page, the header and the footer; signed-in pages
  use up to 1480px beside the sidebar (`main.app-frame`). Type grows with
  the window through `postcss/seeded-type-grow.cjs` (17px body at 1440, 20px
  at 2560, floor 13px / 15px); the home hero headline keeps its own clamp.
  Section gaps 64 to 88px, capped at 12vh. 390 to 1440 unchanged. Compare
  shares the phone toolbar row from 390px. The founder card shows
  `public/founder.jpg` when it exists (not yet). Rule: LAYOUT_RULES §8.
  Guard: `lib/big-screens.test.ts`. Calls: DECISIONS 2026-12-14.
- **Landing and Schools polish (2026-12-06, Niran's 14-item brief):**
  (its hero and fit card were replaced on 2026-12-12, above) the
  hero has court lines only inside the green, faint and masked behind the
  copy and the card; one filled button with "Or check a tournament" as a
  text link; a new paragraph with the counted team number (232). The fit
  card is live (no Estimate tag, nothing under 13px, one-line footnote,
  "Get my full fit report" carries its answers into the quiz). The ball
  lives only on the net divider. One content container (1208px less 24px
  padding = 1160px) on every page, 17px body text, section gaps cut by a
  third. Numbers in sentences and rows are tabular Inter; mono only for
  large standalone stats (LAYOUT_RULES §3). The Today preview is a browser
  frame with the app's sidebar and buttons. The parents card shows three
  big numbers. "Who built this" has a neutral, labelled photo slot (no
  photo yet: Niran to supply one). Schools: no grey two-letter tile,
  checkboxes only in Compare mode, blank Openings, "Estimate" once in
  Checked, and an inline UTR + grad year form fills the fit column for a
  signed-out visitor on the public projection rule (nothing saved).
- **One public projection rule (2026-12-06, Niran):** the home page fit
  card, the /onboarding quiz's side panel and its fit report project a UTR
  with one pure function, `projectUtr` in `lib/projection-rule.ts`: a yearly
  gain of clamp(2.25 − UTR/6, 0.5, 1.5) for men and max(0.35, 0.7 × that)
  for women, worked out again each year, to August 1 of the summer before
  senior year (one line, `projectionTargetYear`), capped at the highest
  whole-number team top for the gender + 1 (the server sends only those two
  whole numbers), never below today. Fit is judged on it as printed (one
  decimal). Every label reads "projected for the summer before senior
  year". The quiz still asks for the ratings 6 months and a year ago and
  shows them as context ("up 0.6 in the last year"); they no longer move the
  number. **Open:** the signed-in app's estimate (`recruitingTimeUtr`, which
  does use a logged pace) was left alone, so a player's number can change at
  sign-up. `lib/fit-onboarding-consistency.test.ts` now checks what sign-up
  carries (the rating, the dated history) rather than that the two numbers
  match. Deciding whether the app should use the public rule too is Niran's
  call.
- **Google sign-in after the quiz (2026-12-06, Niran):** a person who
  finished `/auth/complete` (Google, or any account with no Seeded profile
  yet) was navigated on WITHOUT `beginSession`, so the app still said
  "signed out": /today's AuthGate sent them to /login, and the email sign-up
  they tried next got Supabase's 422 "user_already_exists" (production auth
  log, 21:20–21:21 UTC; an email+password account from May with no profile
  row, linked to Google at 21:20:10). Old bug (2026-11-21), not from #115–#125.
  Now one pure decision, `postSignInRoute` (`components/auth/post-sign-in.ts`),
  carried out by `landAfterSignIn` for Google's callback, `/auth/complete`
  and password sign-in: quiz done → Today (or `?next=`); quiz not done → the
  quiz answers kept from before sign-in are saved, else the quiz with them
  filled in; no profile → finish it. Every path starts the session before it
  navigates. `signUp()` refuses to run with a live session; a session with no
  profile goes to `/auth/complete` from AuthGate, /login and /signup (never to
  /login); a password account with no birth year finishes its profile instead
  of "could not load your profile"; the quiz keeps its answers when the
  address already has an account, so signing in saves them. A real Google
  sign-in is still Niran's hand test (four cases in the PR).
- **UI round 3 (2026-12-06, Niran's re-run of the A–D brief):**
  - Plan at 320/390: "Closest schools to you" kept its gap sentence ("0.20 below the estimated team average of 10.5") and pill on one unshrinkable line, 444px wide, so the whole signed-in Plan page scrolled sideways on a phone. The sentence now shrinks and wraps; desktop is unchanged.
  - Pressed states the 2026-12-06 audit missed (its guard only looked at `min-h-11`): the Schools Filters button and the tournament checker's − / + steppers. The guard now covers `h-11`/`h-12` framed buttons too.
  - Hero ball: its 1.6 s entrance hops 45px up as it rolls in from the left, and resting 32px under the copy it crossed "Free · no card · Takes about 90 seconds." at 1440 and 2560 (checked frame by frame on production). It rests 64px under the copy now; no frame touches text, and at 1440 × 900 it is still in the first screen.
  - Schools, nothing matching: "No programs match your search and filters." with a 44px ghost Reset filters button (was 20px bare text with no focus or pressed state).
- **Audit of the 2026-12-05/06 UI runs (2026-12-06, Niran):** #116–#123 re-checked on seededtennis.com (fit card at 390/1440, first paint light and dark, ball at 62 s and with reduced motion, no sideways scroll at 390/768/1440, Illinois redirect, console clean, no exact roster/floor/middle/top number in the home page source). One gap: #118 gave every SeededButton a pressed state, but twenty framed buttons and links typed the secondary shape by hand (Settings account and privacy cards, the parent settings report link, the family budget and note modals, the Schools sign-in and UTR links, pre-auth onboarding, the sample report header, the header's Sign in, the home fit card's "Check my own fit") with a hover and no pressed state; the privacy downloads also had their own disabled look. They use `seededLinkButtonClass` now; the court-green hero CTAs, the night panel link and the onboarding fit tabs gained a pressed state. Guard: `lib/button-states.test.ts` ("no hand-typed framed button").
- **UI round 2 (2026-12-06, Niran):**
  - Hero full width: a browser holding a saved session got the app frame on `/` before the session check (header hidden, `<main>` 248px right of a blank band), so at 2168px the green hero was 1910px wide, the "stops at ~1920px" report. `/` now always paints the public frame first (`appFrameBeforeSession`); other public routes keep the app frame. Guard: `lib/home-hero-frame.test.ts`.
  - Console error on every page: Vercel adds its toolbar script (`vercel.live/_next-live/feedback/feedback.js`) to every page for a signed-in member of the Vercel team, and the CSP blocked it. The CSP now allows the hosts Vercel documents for the toolbar (`VERCEL_TOOLBAR` in `next.config.mjs`); `frame-ancestors` stays `none`. Guard: `lib/csp-header.test.ts`.
  - Old men's Illinois URL: `/schools/university-of-illinois-men` (live for a day before #98) now redirects to `/schools/illinois-m`. Any program listed under an older catalogue slug answers at its own slug too (`lib/school-slugs.ts`). Prerendered, so it is an immediate meta-refresh redirect, not an HTTP 308 (next.config redirects are pinned to host rules). Guard: `lib/school-slugs.test.ts`.
  - Signed out on /schools: the banner and an expanded row now say "Sign in to see your fit." with a Sign in button (to `/login?next=/schools`), as a school page has since 2026-11-30; before the session check a browser with no saved session shows that sentence (`.pre-session-signedout-text`). Guard: `lib/signed-out-fit-prompt.test.ts`.
  - Plan profile card: with logged ratings but no profile `current_utr`, its UTR and pace tiles read "Not tracked" beside a chart of those ratings. They now read the latest logged rating; the plan math still reads `player.currentUTR`. Guard: `lib/plan-profile-tiles.test.ts`.
  - Error pages: Today's "Back home" led to `/`, which sends a signed-in player straight back to the failing /today (now "Go to Plan"); /schools' default "Back to Today" sent a signed-out visitor to sign-in (now "Back home").
- **Landing fit card: no "Today" row (2026-12-06, Niran):** the card's
  answer is judged on the projected rating only. The "Today (x.xx)" row of
  four counts is gone; one line of context stays, "Today 9.4 → fall 2028
  projected 10.2". "Nearest in range" now takes the nearest teams on both
  sides of the projection (at most two Strong fits, the rest above), so it
  shows a mix of levels when one exists, never five Strong fits. With no Safe
  bet or Good match it lists the closest teams by gap and says what Seeded
  covers (counted from the catalogue: "only Division 1" when every program on
  the list is). New footnote: "Projection assumes players improve faster at
  lower UTRs and slower at higher ones…". The unused `heroFitCta` (the old
  homepage card's helper) is deleted with its tests, and its TODO item with
  it. The fit rule judges the projection as the card prints it (one decimal,
  never below today's rating), so "projected 10.2" and a team averaging 10.18
  cannot disagree. Guards: `lib/landing-fit.test.ts`,
  `lib/honest-zero-state.test.ts`.
- **Landing projection: the final rule (2026-12-06, Niran):** the home
  page fit card's projection now gains less as the rating rises: base =
  clamp(2.25 − UTR/6, 0.50, 1.5), men gain the base, women max(0.35, 0.70 ×
  base), stepped a year at a time to August 1 of the grad year (the gain
  worked out again each year, the last step a part year). It stops at the
  highest checked team top for the gender, a whole number worked out on the
  server (`landingProjectionCaps` in `app/page.tsx`; production today: men 15,
  women 11), and never drops below today's rating. A past grad year changes
  nothing. Printed to one decimal; the fit rule judges the unrounded value.
  The flat 1.25 a year and the 13.0 cap are gone. Landing page only.
  Guard: `lib/landing-fit.test.ts` (the seven cases in the brief).
- **Alignment (2026-12-05, Niran):** every count and date in the Schools
  list is tabular (filter chip counts, roster check date, conference counts,
  the leaving lines of programs not yet listed); the collapsed sidebar's nav
  icons stay on the logo's centre line when the nav scrolls. Fit labels were
  audited: one order (`FIT_BAND_ORDER`), one wording (`SCHOOL_FIT_BAND_LABEL`),
  one colour map (`FIT_BAND_TONE`) everywhere; nothing to change. Guard:
  `lib/alignment-rules.test.ts`.
- **Scrolling checked (2026-12-05, Niran):** no sideways scroll and no
  nested scroll areas on the 12 public pages at 390, 768 and 1440; the
  Schools list scrolls at a steady frame time with no long tasks; a new page
  opens at the top. Fixed: a new page now starts at the top without gliding
  (`data-scroll-behavior="smooth"` on `<html>`), and anchor jumps land below
  the signed-in phone top bar (`scroll-padding-top` 3.5rem under lg). Guard:
  `lib/scroll-rules.test.ts`.
- **One button shape, every state (2026-12-05, Niran):** main, second, plain
  text and destructive are SeededButton's four kinds (44px tall, 18px
  padding, 8px radius, 15px semibold), each with hover, pressed, focus,
  disabled and loading. The older `components/ui/button` is SeededButton
  underneath; Delete and Leave use the destructive kind. Guard:
  `lib/button-states.test.ts`. Kept apart on purpose: the landing page's
  52px court-coloured hero buttons (mockup), and chips/choices
  (`CHOICE_*`, `PILL_BASE`), which are not buttons in this sense.
- **Landing hero ball bounces for ever (2026-12-05, Niran):** the idle loop
  was one 12px hop in the last 28% of every 4 s, so after the entrance the
  ball read as stopped. It is now a continuous 1.1 s bounce whose 0% and 100%
  are one frame (no jump at the loop point), transform and opacity only, off
  under reduced motion. Guard: `lib/hero-ball-loop.test.ts`.
- **Landing fit checker projects to college (2026-12-05, Niran):** the
  home page card shows two answers from the one fit rule: "Today (6.00)" and
  "By fall 2029 (projected 9.3)", each with its four counts, the nearest
  teams at the projection, and "Projection assumes you gain 1.25 UTR a year.
  That is an assumption, not a promise." (`lib/landing-fit.ts`: current +
  1.25 × years to August 1 of the grad year, cap 13.0, one decimal). With
  nothing in range by fall it lists the closest teams by gap and says the list
  is mostly Division 1 (counted). Landing page only: the fit report and the
  signed-in app still judge the summer-before-senior-year estimate, so the
  card's button names no count. Guard: `lib/landing-fit.test.ts`.
- **Exact team numbers leave no page (2026-12-05, Niran):** the catalog
  every page is built from carries a checked team's floor, middle and top as
  WHOLE numbers only (`lib/catalog/merge.ts`), `avgRosterUTR` is the exact
  team average, the range bar runs between whole-number edges (floor rounded
  down to top + 1) with its tick on the average
  (`lib/school-fit.ts` `schoolRangeBar`), and the tooltip's side is judged
  against the average. Labels unchanged (judged on the average since
  2026-11-30). Guard: `lib/team-numbers-whole.test.ts`. Production's
  `backup_import_20261129` schema (exact ratings) was dropped the same day
  after a byte-verified disk backup (`~/seeded-data/backups/prod-2026-12-05/`).
  The database lock and the roster-line change follow (TODO §2).
  Database read (2026-12-05): the catalog reads each program's current
  range through `team_ranges_public()` (migration 058, on staging and
  production): whole numbers and the exact average only. Migration 059 then
  revokes `team_ranges.low`, `middle`, `high` and `mean` from `anon` and
  `authenticated` (HANDOFF §J Steps 34–35). Both on production 2026-12-06.
  Migration 060 (on production the same night): the "Below everyone on this
  roster today" line now needs the player's number below the lowest
  player's WHOLE number, so nudging a plan 0.01 at a time finds nothing.
  The line now shows on 3 of 202 teams (33 before). HANDOFF §J Step 36.
- **Week of 2026-11-24:** Herdy is the main developer. Niran is away.
- **Homepage no longer bounces an unfinished signup (2026-12-01, Herdy):** a
  signed-in player who has not finished onboarding stays on `/` instead of
  being sent to `/today` and on to `/onboarding`. Onboarded players still go
  to `/today`, parents to `/family`
  (`components/home/authed-home-redirect.tsx`,
  `lib/home-redirect-onboarding.test.ts`).
- **Production** is seededtennis.com, deployed from `main`. Everything through
  PR #61 is live. Gate was green on 2026-11-24 (170 test files, 2,744 tests).
- **Plan UTR is a deliberate setting (2026-11-30, Niran):** the card on
  Schools and Plan shows "Plan UTR 9.47 · by June 2028" and one button,
  "Change plan UTR" ("Set your plan UTR" with none saved). The editor (box,
  slider, "Use my estimate", "Clear", Save, Cancel) changes nothing until
  Save; Cancel keeps the old plan. Fit logic and storage unchanged
  (`components/seeded/ui/plan-utr-control.tsx`, `lib/plan-utr.test.ts`).
  Later the same evening: "Change plan UTR" moved to the card's top-right
  corner as a small framed button ("Change" with a pencil on phones), and
  /plan's checkpoint strip became a milestone track
  (`components/seeded/roadmap/plan-milestones.tsx`): one rail, "Next" and
  "Plan" marked, each step's gain, and a bar per milestone rising to the
  plan. Same `planCheckpoints` numbers; nothing new decided.
- **PR #80 closed unmerged (2026-11-30, Niran):** the canceling-past-period-end
  billing fix and its staging check script; last commit `f902f2b`, restore
  steps in TODO §3.
- **Database:** every migration through 060 is on production (058
  `team_ranges_public()`, 059 the revoke of `team_ranges.low/middle/high/mean`,
  060 the roster line on whole numbers, applied 2026-12-05/06 on Niran's go,
  §J Steps 34–36; 057, `program_roster_lowest_if_below()`, 2026-11-30, §J
  Step 33; re-checked with `list_migrations` 2026-12-12). Check
  `list_migrations` on `tfpjssmhiptbwigarxpx`, not this line. Runbook:
  [`HANDOFF.md`](HANDOFF.md) §J.
- **Catalog:** phase 1 is on in production, fed by the owner's College Tennis
  UTR Database sheet.
  - 202 D1 teams in 10 conferences (ACC, SEC, Big Ten, Big 12, American, Big
    East, Atlantic 10, ASUN, Big Sky, Big South) with a sourced range: floor =
    lower quartile, middle = median of reliable singles UTRs on the official
    roster. Imported to production 2026-11-29 on Niran's go (HANDOFF §J Step
    31): 139 new programs on top of the 63 ACC/SEC ones, 1,842 roster players,
    506 staff (394 with a published email), 202 Program Info rows.
  - Held, not imported (2026-11-29): 19 teams with fewer than 5 reliable
    ratings (11 CAA teams whose UTR pass has not run, Monmouth women included;
    St. Bonaventure W, Xavier W, Northern Arizona W, Weber State M,
    Presbyterian W one or two short) and Pittsburgh women (no roster; the
    program was discontinued). Saint Louis and Gardner-Webb are stale
    (2025-26 rosters) and never reached the Teams tab. The UAA's D3 rosters and
    Carnegie Mellon are collected but have no UTR rows yet.
  - A program without a range never reaches /schools (lib/catalog/merge.ts
    rule 1), so the 20 held teams are invisible, not "Level not rated yet".
  - Other legacy programs still carry labelled, unsourced estimates.
  - Rules: [`DATA_QUALITY.md`](DATA_QUALITY.md).
- **Roster pages are live:** class and singles UTR, plus staff with the emails
  each school publishes. Since PR #64 (2026-11-27): a college player's UTR
  shows only as its whole number ("12.xx") with a link-out button to their
  UTR profile, the exact rating is cut on the server, and Hometown is gone.
  Since migration 055 and PR #65 (production 2026-11-28 UTC, HANDOFF §J
  Step 30) the database API no longer gives anyone the exact `utr` or a
  hometown either: hometowns are nulled and the page reads
  `program_roster_page()`, which returns whole numbers only. Team floors, middles and tops are
  whole numbers on screen too, but exact in the page source (TODO §2). Still open: the privacy policy's
  wording for these names, and a takedown path (TODO §5).
- **The exact team average is back (2026-11-29, Niran):** a checked team's
  average — the mean of its reliable ratings, `team_ranges.mean` (056),
  checked against the sheet's "Team Avg UTR (reliable only)" for all 202 —
  prints to two decimals on the Schools list caption and compare table, the
  school page (tile, range bar caption and tooltip, range note), Plan's
  target list and the pre-auth table. The stored middle is a median, so it
  was never the average. Floor, middle and top stay whole numbers; since
  2026-11-30 fit is judged on this average. DECISIONS 2026-11-29;
  `lib/fit-words.test.ts` says which number may print exactly.
- **Unchecked teams' estimates print as estimates (2026-11-29, Niran):** a
  team with no checked roster carries Seeded's own legacy estimate, not any
  player's rating, so the Schools list no longer bands it "Team 10.xx" like a
  roster number. It reads "Team est. 10.5" (one decimal, labelled;
  `formatTeamEstimate`, `schoolsListTeamLine`), and the compare drawer's
  "Team average UTR (est.)" / "Team floor UTR (est.)" rows (renamed 2026-11-30) print the same
  way. Checked teams still read "Team avg 10.60" (`formatTeamAverage`,
  `team_ranges.mean`). Fit labels and fit math are untouched.
  `lib/fit-words.test.ts` allows `formatTeamEstimate` only on the two legacy
  estimate fields. PR #72, merged 2026-11-29. Follow-up the same day
  (`claude/estimate-tooltip-sentence`): the range bar's hover tooltip
  ("Floor est. 9.5 · Average est. 10.5 · Top of range est. 11.5") and the
  school page's comparison sentence ("estimated range (floor est. 9.0,
  middle est. 10.2)") print an unchecked team's estimates the same way;
  checked teams' tooltip and sentence are byte-identical.
- **Schools list rows are three things (2026-11-29, Niran):** the name, the
  fit label, and one readable line under the bar, "Team avg 13.07" for a
  checked roster or "Team est. 10.5" for an estimate (`schoolsListTeamLine`).
  The division/state sub-line, the player's rating and the full banded range
  moved to the bar's tooltip (which now opens without a rating too), the
  name's hover title and the school page. Nothing was deleted.
- **Filters panel (2026-11-29, Niran):** the Schools list's Division, Region
  and Academics dropdowns became one "Filters" button and side panel, with the
  active choices as removable pills. Choices are remembered in this browser
  (`seeded.schools.filters`), as before.
  Second pass the same day: the panel uses the shared choice pills
  (LAYOUT_RULES §5b), says how many programs a ranking or region filter
  leaves out, shows a count instead of pills on phones, and the search box
  now matches city, state and conference as it says (`schoolMatchesQuery`).
- **Openings column (2026-11-29, Niran):** the Schools list shows "2 leaving"
  — players in their final season on the current season's checked roster
  (`School.leaving`, `leavingFor`), with season and read date in the hover
  title. Blank without class data. A count, never "open spots".
  Second pass the same day: unread class labels make it a floor ("3+
  leaving") or, with nobody counted, a dash, never "0 leaving"; and the
  catalog loader pages its reads, so nothing past the API's 1,000-row cap is
  dropped (`selectAllRows`).
  /methodology section 4 now describes the count (it used to say no screen
  shows one), and its storage rows match the roster pages.
- **One banded number when floor and top match (2026-11-29, Niran):** a
  team whose floor and top share a whole number reads "Team 8.xx", not
  "Team 8.xx–8.xx" (`formatTeamUtrRange`, every caption and sentence that
  prints the banded range).
- **Schools list blanks (2026-11-29, Niran):** where the Academics or Data
  column would say "Not tracked", the cell is empty (`schoolsListAcademicsCell`;
  the Data chip shows only for a checked roster). School pages already left
  untracked fields out.
- **A paid plan survives sign-up (2026-11-29, Niran):** a signed-out "Choose
  Family" (or Player) now carries the plan and interval through /signup (and
  /login?next=) back to /pricing's "Continue to checkout" (`lib/plan-intent.ts`).
  Second pass the same day: sign-up names the plan and its price above both
  sign-up routes instead of "free account", and the Google button carries
  the plan too (unit-tested; a real Google sign-in is still the owner's
  open test).
- **Whop "canceling" keeps access (2026-11-29, Niran):** a membership set to
  cancel at period end keeps its paid tier until Whop says it has ended
  (`ACCESS_GRANTING_STATUSES`, lib/whop-sync.ts). Unit-proven; not run against
  staging.
- **Plan UTR and fit wording (PR #64, merged 2026-11-27):** one stored Plan UTR (`planGoalUtr`, no migration) judges fit on
  Schools, Plan, Today, school pages and the tournament checker. It replaced
  the "what if" slider. /plan shows quarterly checkpoints and one realism
  note. The 1.5-a-year banners are gone from /plan and /today. Tiers are
  named Strong fit / Good match / Stretch / Long shot (Niran, 2026-11-27), and
  "band" is gone from every screen. See DECISIONS 2026-11-27. Since
  2026-11-28 the Schools table opens sorted by fit (Strong fit first), not by
  the US News "Default" order; without a fit it still falls back to Default.
  The saved sort moved to a new localStorage field so the old auto-saved
  "default" is ignored once (Niran, 2026-11-28).
- **The fit label is the gap to the number on the row (2026-11-30, Niran's
  brief):** one rating against the team number the school's row shows — a
  checked roster's exact average, an unchecked team's estimate
  (`teamFitNumber`). At or above = Strong fit, up to 0.5 below = Good match,
  up to 1.5 below = Stretch, more = Long shot (`classifySchoolFit`,
  `fitGap`), on the Plan UTR when it applies, else the summer estimate or
  today's rating; parents on the estimate. Floors and middles decide
  nothing (the range bar still draws them). Same shown number, same label;
  a higher number, never a better label (`lib/fit-gap-rule.test.ts`).
  Every explanation states the gap ("0.47 below the team average of 9.97.
  Good match."), "Fit (best first)" sorts by it, and /methodology says it.
  It replaced the floor-and-middle rule below, D1 and D2. DECISIONS
  2026-11-30 (top entry).
- **(Superseded later on 2026-11-30 by the entry above.) One rule for all four tiers, on every rating (Niran, D2):**
  Strong fit = at or above the middle, Good match = at or above the floor,
  Stretch = 1.0 or less below the floor, Long shot = more than 1.0 below
  (`classifySchoolFit`, `STRETCH_GAP_UTR`), judged on the Plan UTR when it
  applies (since 2026-11-29), else the summer estimate (recruiting view) or
  today's rating (today view). No projection decides any label: until D2,
  without a plan, a projection of the logged ratings split Stretch from Long
  shot, so a player with 3+ ratings almost never saw a Stretch (and, before
  2026-11-29, a player with fewer saw Stretch for every school above them).
  The old guard "never pass `undefined` as the projection" is replaced by
  one pinning that the label reads only the rating and the two team lines
  (`lib/fit-band-consistency.test.ts`). No pace verdict sits beside a label:
  "What would move it" names the line and date only, and alternatives show
  only on Long shots. DECISIONS 2026-11-30.
- **(Superseded 2026-11-30 by the gap rule above.) A Plan UTR judges all four tiers (2026-11-29, Niran):** before, with a
  plan, Stretch/Long shot were judged on today's rating grown at 1.5 a
  year, so a 9.50 plan had Stretch 0 and a team averaging 9.97 read Long
  shot beside estimated 10.5 teams reading Good match. A label on a team whose roster isn't checked
  reads "est." and says so in its row; each expanded row names the line the
  label turns on. Consistency then meant "a higher floor never gets a
  better label, except a Strong fit on its middle"; it is now "a higher team
  number never gets a better label", with no exception
  (`lib/fit-gap-rule.test.ts`, `lib/fit-plan-labels.test.ts`).
- **Overnight sweep (2026-11-29, Niran's brief part 2):** every page signed
  out, as a player and as a parent, on staging. Fixed and merged one per PR:
  "Use my estimate (8.20)" spacing (#92), the tournament checker's tab title
  (#93), the pricing table's removed what-if slider row (#94), an estimated
  target floor on the parent dashboard (#95), /plan's next-tier read naming
  its tier (#96), school names squeezed to 0px at 1024 (#97), men's Illinois
  listed twice (#98). Twelve product decisions are written up in TODO §4
  "Overnight sweep 2026-11-29"; D2 (the estimate's Stretch / Long shot) was
  decided and shipped 2026-11-30.
- **Home calculator (2026-11-30, D5):** the tiles, the button and the "By
  summer …, est." line read one set of counts, the summer estimate.
- **Niran's decisions on the sweep (2026-11-30):** the Schools team-UTR
  header lost its estimate chip (D4) and the fit labels are listed Strong fit →
  Long shot everywhere (D7, `FIT_BAND_ORDER`).
- **Copy from the sweep (2026-11-30, D3/D8/D9/D10):** parent fit screens say
  they're on the estimate; the coach-contacts line is true where it shows;
  Share waits for a verdict; signed-out school pages say "Sign in to see your
  fit."
- **Player estimates (2026-11-30, D6):** a player's estimated rating prints
  two decimals on every screen ("8.20"); team estimates stay one ("est. 9.4").
- **D6 follow-up (2026-11-30):** the onboarding sidebar's typed ratings print
  two decimals too.
- **Staging** (`gnlcpnsweqbtwpaqhqqg`) has the same schema and, since
  2026-11-29, the same 202 programs, rosters and staff as production (the
  import ran there first). Local dev and Preview read it.
- **UI:** design polish rounds 1 and 2, the hard-court landing page, school
  logos (11 of 37 schools) and the other UI fixes from 22–23 Nov are merged.
  Three colour directions sit behind a preview-only switch. "Blue Court" is the
  pick to show Niran on 27 Nov. Making it the default waits for his OK.
  Collapsed sidebar (2026-11-29, PR #70, merged): the logo now sits on the same
  x=38 centre line as the chevron, search, the five nav icons, Tools and the
  avatar; it used to hug the left edge. The expanded sidebar is untouched.
- **Sign-in and domain:** every `*.vercel.app` production name now redirects to
  seededtennis.com (#59).
- **Monitoring:** sanitised server logs, `/api/health` and an hourly uptime
  check. Nothing alerts yet.
- **Branches:** GitHub holds `main`, Herdy's `herdy-work` and `herdy-colours`,
  and docs branches. Never touch Herdy's.

## Open blockers

Before a public launch or taking real money. Detail in [`TODO.md`](TODO.md).

1. **Privacy policy not reviewed by an adult or lawyer.** COPPA parental
   consent is the central question.
2. **Production checkout never run end to end.** The $0 promo test
   (HANDOFF §K) is Niran's. The post-checkout Whop re-check is decided, not
   built.
3. **No alerting.** Errors are logged and uptime is checked, but nobody is
   paged.
4. **Parent emails may not arrive.** Production SMTP and a real Google verify
   test are unchecked. Seeded sends no other email.
5. **Plan settings before real money:** Supabase and Vercel Pro (auth rate
   limits and leaked-password protection are plan settings, not code). Revoke
   the old Gemini and Stripe keys at the provider.

Known and accepted, not blockers:
- A player can still create a fake first parent (migration 052's residual risk).
- `Player.currentUTR` uses an in-memory `0` for "no rating". It is guarded by
  `lib/utr-sentinel.test.ts` (NEXT 10 #3).

---

- **Layout rules (2026-11-29, Niran):** [`LAYOUT_RULES.md`](LAYOUT_RULES.md)
  is the one short rulebook for spacing, type, numbers, tables, pills and
  school tiles. The Schools list follows it first: each row is one line (the
  team line sits beside its bar), "5 leaving" / "Team avg 13.20" / "Top 25"
  set their digits in JetBrains Mono, fit pills are one fixed size, the
  Checked column is a plain date (mockup 03), empty cells are a quiet dash,
  every school has the same initials tile (logos off: 11 of 202 had one), and
  phones show program + fit (or the team line). No number, label or fit rule
  changed. Before/after: `~/seeded-evidence/design-revamp/`.

## NEXT 10 TASKS

Updated 2026-11-27. Previous lists are in `archive/ROADMAP_HISTORY.md`.

1. **Exact team numbers: closed 2026-12-06 (TODO §2).** Pages carry whole
   numbers and the average only; `team_ranges.low/middle/high/mean` are not
   readable by any client role (059); the roster line compares whole
   numbers (060). Left: the public repo's history and tests still hold real
   exact ratings (TODO §2, "Real ratings in the public repo"). Parents now
   see the player's labels (2026-12-12: both judged on the expected UTR);
   only the goal line is the player's alone, because the Plan UTR lives in
   their own `user_settings` (TODO §4).
2. **Family follow-ups.**
   - Settings → Family shows who approved whom and each parent's home family.
     This needs a new `family_members()` column, so 038's shape test and
     `/privacy`'s column list change too.
   - Decide `deny_family_join()`.
   - Then build the post-checkout Whop re-check: idempotent, rate-limited, never
     downgrades.
3. **Catalog: sourced ranges everywhere.**
   - Privacy wording for published roster names, plus a takedown path.
   - The 20 held teams (CAA UTR pass, the five one-or-two short) when the
     sheet has 5 reliable ratings for them; the UAA/Carnegie Mellon rosters
     once they have UTR rows. (Big Ten and the other 8 conferences landed
     2026-11-29, HANDOFF §J Step 31; staging has the same rows.)
   - Show a stale range as stale.
   - Owner decides UTR licensing (DATA_QUALITY "Second source").
   - Close the phase-1 follow-ups (importer atomicity, weak source CHECKs).
   - Then structured data on public school pages.
4. **`Player.currentUTR: number | null`.** Removes the `0` sentinel (139 uses in
   38 non-test files, counted 2026-11-21).
5. **UI revamp, one screen per PR.** Since 2026-11-29 every screen follows
   [`LAYOUT_RULES.md`](LAYOUT_RULES.md) (one spacing/type scale, mono numbers,
   one pill size, one line per table row, a dash for an empty cell, one school
   tile). Done 2026-11-29: Schools list, school page, Today, Plan, and site-wide one card shell, card title, page title, choice-chip style, framed header Sign in, mono number inputs. Open: the home page's own sections, the compare drawer's tiles, tournament verdict layout, parent popover overlap (see `~/seeded-evidence/design-revamp/AUDIT.md`), the cuts in
   [`COPY_CUTS.md`](COPY_CUTS.md), signup field order, the family page, a visual
   check. The Figma file (DECISIONS 2026-11-22) beats
   [`DESIGN_MOCKUP_SPEC_V2.md`](DESIGN_MOCKUP_SPEC_V2.md) where they differ.
6. **AI goal coach.** Player goals become year, month and week goals. V1 ships no
   AI. It needs its own privacy-policy section first.
7. **Wire the recruiting checklist into Today.**
8. **Parent email delivery.** Check production SMTP and do a real Google verify
   test. "Verify with Google instead" works only when
   `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED` is exactly `true`, the Google provider is
   set up in that Supabase project, and the Google address matches.
9. **Weekly email.** Needs a real sending path first. Copy must not promise it
   before then.
10. **File splits:** `lib/auth.ts`, the schools browser, `signup-flow.tsx`, the
   Today layout (see [`REVIEWER_GUIDE.md`](REVIEWER_GUIDE.md) §9).
    Alerting (was #10) moves to the list after this one: choose a Vercel log
    drain or Sentry (Niran), then alert on error lines and on the uptime check.

Owner-only steps (dashboards, keys, decisions) are at the top of
[`TODO.md`](TODO.md).
