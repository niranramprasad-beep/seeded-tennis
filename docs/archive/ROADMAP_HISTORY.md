# Roadmap history (append-only, newest first)

The dated status log behind [`../MASTER_ROADMAP.md`](../MASTER_ROADMAP.md).
**Read it as "what was true on that date".** For what is true now, read
`MASTER_ROADMAP.md` (status, blockers, NEXT 10) and [`../TODO.md`](../TODO.md)
(the open list).

How to add to it: when you finish or find something, put a dated entry
(`**YYYY-MM-DD — what (branch / PR; migration or not).**` and a paragraph)
at the top of **Log** below, newest first, in the same commit as the work.
Never edit or delete an older entry; correct it with a newer one.

## Log

*(Entries after 2026-11-22 go here, newest first, above the snapshot.)*

**2026-12-14 — Plan momentum, after the live check: the page waits for the goal (claude/plan-loading; no migration).**
The first signed-in look at the live /plan found one thing the no-sign-in
preview could not show: for a moment on every load a player with a saved
goal saw "No goal set", "Set a goal for senior summer." and a chart with no
logged ratings, then the real page. The preview hands the goal and the
ratings in already loaded; the live page reads both after it draws. **Fix:**
the top of the page, the chart and the two cards stay hidden (`invisible`,
`aria-busy`) until the saved goal and the logged ratings have loaded, the
way the old goal card did (`!loaded && "invisible"`). A load that never
answers shows what the page has after 4 seconds (`PLAN_LOAD_WAIT_MS`), so a
failed read cannot leave the page blank. `/dev/plan-preview?loading=1`
holds the goal loading to look at it. Two tests in
`lib/plan-momentum.test.ts`. The rest of the live page read as built: the
status chip, the headline, nine checkpoints, the pace sentence, the goal
card with its slider, and "If you reach …: N more teams in range."

**2026-12-14 — Plan momentum, Part 6: the check (claude/plan-check; no migration).**
What was checked, on the no-sign-in preview (`/dev/plan-preview`, 404 in
production) with clearly-fake players. **Screens:** six Plan states (goal,
no goal, ahead, no logged ratings, goal date 42 days out, a parent) and
Schools at 1440 and 390, light and dark (28 shots,
`~/seeded-evidence/2026-12-14-plan-momentum/after-local/`). **Edge states:**
eleven (those six plus neither goal nor ratings, a goal already reached, a
senior past the goal date, no rating at all, a 12.87 with a 16.45 goal), 44
shots: no page error, no "NaN" or "undefined", no blank number, no clipped
text, no sideways page scroll. On a phone the milestone track scrolls
sideways inside its own row, by design; the next stop shows at the edge.
**Keyboard:** all 15 controls on the page are reached by Tab in order (two
at the top, nine track stops, Raise goal, minus, plus, the slider; then Save
goal and Reset while a goal is tried), each with a visible focus ring; arrow
keys move the slider; Save goal and Reset hand focus back to the slider.
**Other pages:** the local Schools page before and after is pixel-identical
(4 of 4). The live public pages (Home, Schools, a school, Pricing, the
tournament checker; 20 shots) are compared with the shots taken before Part
1 after each merge. **One fix from the check:** the line under the headline
could print "+0.01 · 17 days left · 0.00 a week"; a step too small for a
weekly figure reads "under 0.01 a week". **Independent verifier:** run on
Part 4 before it merged; three bugs found and fixed there (above).
**`lib/copy-honesty.test.ts`:** one entry changed in Part 2 ("typical pace"
is allowed in `lib/plan-momentum.ts` only, where it names the projection
rule's line and says it is Seeded's estimate); nothing else on the page
makes a claim that test tracks. **Not checked:** the live /plan signed in.
Chrome on this Mac is not signed in to Seeded and Claude does not type
passwords into production; Niran's hand check covers it.

**2026-12-14 — Plan momentum, Part 5: the goal card and the two Plan bugs (claude/plan-goal-card; no migration).**
A card beside the pace card, "Try a different goal": the goal as a big
number, a slider and minus and plus buttons (0.05 a step) that PREVIEW a
goal, and three small numbers (Total to gain, Needed a year, Days left). The
preview is plain page state: the chart, the milestone track and the pace
card are rebuilt from it (`buildPlanMomentum` with the goal on show), and
nothing is stored. "Save goal" appears only while a different goal is on
show and is the card's one call to the save path (`planGoal.setGoal`);
"Reset" returns to the saved goal. The slider runs from the first 0.05 above
today's rating to the projection cap for the player's gender (or the saved
goal, when that is higher), so every goal it can reach is one the editor
accepts (`goalRange`); a preview outside that range is not a preview. The
top of the page, every fit label and the "more teams in range" line stay on
the SAVED goal: that line is the fit report's (`goalMoreTeamsLine`), moved
from under the chart into this card, and while a goal is being tried the
card reads "Team count updates when you save." The pace card offers no
"Raise goal" while a goal is being tried. A parent reads the goal and the
three numbers and gets no control. **Bug 1:** the profile card's last tile
read "Not tracked · logged record" beside a chart of logged ratings; it
counted match results only. It now shows the win–loss record when results
are logged, otherwise the real count of logged ratings ("4 · logged
ratings"), and "Not tracked" only with neither (`loggedTile`). **Bug 2:** "the
summer estimate can sit below today's rating". Not reproduced in the code
as it stood: the projection rule has held every estimate at or above today's
rating since 2026-12-12. A second hold now sits in `typicalUtrAt`, and a
sweep test checks every printed estimate on the page (each checkpoint, both
landings, the Recruiting UTR) across ratings 1.00 to 16.50, both genders,
five graduation years, four caps and four dates. **Removed:** the three
"Expected path" boxes under the chart and their heading
(`components/seeded/roadmap/expected-path.tsx` deleted; /today's own
expected path is untouched). No "what each number means" section existed on
/plan to remove; the chart's legend stays. Five guard tests that pinned the
boxes now pin what replaced them (`fit-plain-words`, `plan-last-months`,
`plan-profile-tiles`, `projection-single-source`, `target-utr-format`).

**2026-12-14 — Plan momentum, Part 4: the pace card, two fixed labels and the pace goal (claude/plan-pace; no migration).**
A card under the chart, "Are you moving fast enough?": one plain sentence,
three bars on one scale (You, Goal needs, Typical; UTR gained a year) and
two numbers, where the player's pace lands and where the typical pace lands
on the goal date. **Fix 1:** the landing is always worked out, today's
rating plus the logged pace for the time left (`paceUtrAt`), and printed as
its own number; the old text said keeping the pace "hits" the goal's
number. **Fix 2:** the typical rate is `projectionYearlyGain` at today's
rating and is labelled "Typical, at your rating today" (the rule slows as a
rating rises), and its landing is the projection rule's own answer for the
goal date, the Recruiting UTR. **The pace goal** (`planPace`): the pace
landing at least 0.01 above the goal, compared in hundredths, reads "You are
ahead. At your pace you finish at X." with a button "Raise goal to X". The
button opens one confirm step ("Raise your goal from 7.00 to 7.42?"); only
the confirm's own tap saves, through the page's one save path
(`planGoal.setGoal`), and a tap within 400 ms of the step opening is
ignored, so a double tap cannot save. The button exists only with 3 logged
ratings on 3 different days in the last 6 months
(`recentLoggedRatingCount`); with fewer the words stay and a line says how
many are logged. X is capped at the projection cap for the player's gender
and is offered only when it is above the saved goal and a goal the editor
would accept. Below the goal: an amber note, "Your goal needs 0.97 a year
more than your pace.", no button. Equal: "Your goal matches your pace." No
branch suggests a lower goal. A parent (`canEditGoal` false) reads the
words and gets no button. Raising the goal changes no fit label: the fit
engine imports nothing from `lib/plan-momentum.ts`, and a test compares the
labels with no goal, the old goal and the raised one. `lib/pace-check.ts`
is no longer read by any screen; it stays because four parity tests pin it.
**Independent verifier pass** (a fresh agent that did not write the code,
before merge): three bugs confirmed and fixed. (1) A failed save was silent:
the save path shows the new goal at once and takes it back on failure, which
closed the confirm step and cleared its message; the message is the card's
now. (2) The amber note could read "needs 0.00 a year more" (one hundredth
behind, years out); it reads "less than 0.01 a year", and under three months
out it states the gap and the days left instead of a yearly rate. (3) "The
last 6 months" was 1 to 3 days short at month ends, so the button came and
went around Aug 31; it uses `shiftLocalMonths`. One risk closed without
being reproduced: a held Enter reaching the autofocused save button; focus
goes to the question now (checked in a browser: eight Enter presses on the
first button saved nothing). Held up under 420,000 generated cases: an offer
only when ahead with 3 recent days, always above the saved goal and today's
rating, at or under the cap, a goal the editor accepts; no fit label moved.
Tests: 91 in `lib/plan-momentum.test.ts` for this part and the three before.

**2026-12-14 — Plan momentum, Part 3: the milestone track and its detail bar (claude/plan-track; no migration).**
Under the chart, inside the same card: `MilestoneTrack`, one horizontal
track with a stop for today and one for each checkpoint. A stop prints its
season ("Winter '27"), the goal path's rating and the step ("+0.46");
today's says "You are here", the first checkpoint's "next". Each stop is a
real `<button>` with `aria-pressed`, a spoken label ("Winter '27, Mar 31,
2027. Goal path 6.50, +0.46.") and the site's focus outline. Pointing at a
stop, tabbing to it or tapping it selects it: the chart marks that date with
a line and a dot, and the track's rail turns green from today to the stop.
Pointing at a checkpoint on the chart selects its stop (`PlanPath` holds the
one selected index; the next checkpoint is selected to begin with). Below
the track a tinted bar states the selected stop: name and date, one plain
line ("Reach 6.50 to stay on the path."), then four numbers: this step, days
from today, at your pace, at typical pace. On a phone the track scrolls
sideways (`overflow-x-auto`, stops never wrap), and a stop selected from the
chart is scrolled into view sideways. With no goal, or a goal already
reached, the stops carry the typical-pace rating and the bar says to set a
goal. The chart's card of numbers now shows for the pointer only; the
selected stop gets the line and dot. All words and numbers come from
`planStops` (`lib/plan-momentum.ts`). Tests: 55 in
`lib/plan-momentum.test.ts`.

**2026-12-14 — Plan momentum, Part 2: the page top and the chart (claude/plan-chart; no migration).**
`/plan` now opens with `PlanTop`: a status chip (`goalPaceStatus`: the
logged pace's landing on the goal date against the Plan UTR, compared in
hundredths), the headline "5.95 today. 9.00 by senior summer." with the goal
in green, the next checkpoint in one line (`nextCheckpoint`: value, date,
gain, days left, gain a week) and two buttons, "Change goal" (opens
`PlanUtrControl` in a `SeededDialog`; the control gained `defaultOpen` and
`onEditorClose`, nothing else) and "Log a result". Below it one card holds
`MomentumChart`, drawn as SVG by hand: logged ratings through the player's
real points of the last 12 months (`loggedTrend`; fewer than two and only
today's point shows with "Log results to see your trend"), the goal path
(thick green line, soft fill), the player's pace (thin dashed), the typical
pace (dotted, the one projection rule sampled monthly), a today marker, a
goal marker, a dot at each checkpoint, "Today" and "Goal" chips, faint
horizontal gridlines with ratings on the right and a few dates along the
bottom. Moving the pointer (or a tap) shows a vertical line and a small card
with the three values on that date, snapping to a checkpoint when close.
All text 13px or more, Inter, no monospace. The profile card moved below
the chart. Deleted: `road-chart.tsx`, `lib/road-chart.ts` and its test, and
`RoadmapStatus`. The three expected-path boxes stay until Part 5. The dev
preview (`/dev/plan-preview`, 404 in production) takes `today`, `entries`
and `role` so every state can be looked at without an account. Calls made:
`docs/DECISIONS.md` 2026-12-14 "Plan momentum". Tests: 39 in
`lib/plan-momentum.test.ts`.

**2026-12-14 — Plan momentum, Part 1: checkpoints every 3 months (claude/plan-checkpoints; no migration, no screen change).**
`lib/plan-momentum.ts` `planCheckpoints`: from today to the goal date
(August 1 of the summer before senior year), one checkpoint at each Mar 31,
Jun 30, Sep 30 and Dec 31, named by the season that ended ("Winter '27"),
then the goal date as "Senior summer". Each carries the date, days from
today, the goal path's rating and its step, the projection rule's rating
on that date and the player's logged pace carried forward (never below
today's rating). `lib/projection-rule.ts` gained `projectUtrToDate`; it and
`projectUtr` share one growth loop, so `projectUtr`'s answers are unchanged
(its tests pass untouched). Nothing here feeds a fit label.

**2026-12-14 — the overnight run's record (claude/overnight-record; docs only).**
PR #141 (premium polish) merged as `0debae2` and passed its live check.
Part 7's proof, on production: 1,357 teams (202 before), all with a
lineup average; men's 6.0, women's 5.0 and men's 10.0 for 2029 show 169,
300 and 431 teams in range; D1, D2 and D3 pages load with "Roster coming
soon" where there is no roster; no player rating in a school page's
source; no "Safe bet", "are being added" or "est." on 13 public pages; no
sideways scroll at six widths. Numbers: `docs/overnight-progress.md`.

**2026-12-14 — premium polish (claude/premium-polish; no migration).**
PR #140 (after Division 2 and 3) merged as `20d7062` and passed its live
check: men 6.0 / 2029 opens Schools on "Gap (closest first)" with 169 of
652 programs, a 1.0 senior reads "below the teams we track" and gets the
60 closest, no division caption shows, and analytics still receive the
page path only (0 requests carrying the rating). This PR writes the design
system into `docs/LAYOUT_RULES.md` §10 and makes the pages follow it: two
shadows, five corner sizes, two timings, one "you" marker
(`components/seeded/ui/you-marker.ts`), no scroll bar, no fade-in on
scroll, fewer boxes on home, parents and the Plan roadmap, no drawn
stand-in for the founder photo. New: `scripts/contrast-audit.mjs` (6,240
pieces of text, 0 below AA), `lib/design-tokens.test.ts`, the before and
after screenshots in `docs/overnight-design/`, and the hidden
`/design-preview` page.

**2026-12-14 — after Division 2 and 3 (claude/after-division-2-3; no migration).**
The copy the 2026-12-13 run wrote for a site with almost no Division 2 or 3
teams. The sentence the brief names ("…are being added.") never shipped;
the home scale's caption that did promise more teams now states the mix
only and, on production's mix (men 233 of 652 Division 1, women 303 of
705), does not show. The Schools list's default order and the home page's
hand-off change from "Fit (best first)" to "Gap (closest first)": with
1,350 teams the old order opened on the weakest teams in the country.
Tests: the real mix in `lib/landing-fit.test.ts`; the retired promise and
the new default in `lib/fit-plain-words.test.ts`.

**2026-12-14 — one fit method in plain words (claude/one-fit-method; no migration).**
PR #138 (one team number) merged as `e031e18` and passed its live check:
Schools shows "YOU VS LINEUP AVERAGE" and the All · D1 · D2 · D3 switch, no
"est." anywhere, home counts unchanged. This change renames the top label
"Safe bet" to "Strong fit" in 53 files (entries in this log dated before
today keep the old word: they record what the screens said then). Each
label now has one meaning (`SCHOOL_FIT_BAND_MEANING`), shown under a single
label (`FitMeaning`: school page, expanded Schools row, free fit report,
home legend) or one tap away where many are listed (`FitKey`, inside the
one note under the labels). The rating fit is judged on is "Recruiting UTR"
on every page, printed "Recruiting UTR 10.9 (10.00 today)"
(`recruitingUtrLine`); "expected UTR" and "by summer 2027, expected" are
gone from the screens. The roadmap card leads with that line and, under
the chart, says what the goal would add: "If you reach 9.0: 65 more teams
in range." (`goalMoreTeamsLine`; seen on staging for a 5.95 class-of-2029
player). "Fit is about rating only. Coaches also weigh grades, results and
character." shows once per fit screen. Gate: tsc, lint, Vitest (212 files),
both time zones, production build.

**2026-12-14 — one team number, one name (claude/one-team-number; no migration).**
Production took the Power 6 data on 2026-12-14 (06:07 to 06:11 UTC, insert
only, after PR #137 was live; 1,357 programs, 1,601 range rows, roster rows
unchanged at 1,842; one rebuild for the new school pages). This change
makes every screen call the number "Lineup average" with one hint ("The
average UTR of the team's six best players."): the Schools column, the
compare panel, the school page, the range notes, the pill legend,
/methodology, the home page and the fit sentences ("0.50 below the lineup
average of 8.13. Good match."). The Schools toolbar gets a division switch
(All · D1 · D2 · D3); the Filters panel loses its copy. The home page sends
the hero five fields per team in place of the whole catalog row. Tests:
`lib/catalog/power6.test.ts` (label, hint, sentences, no "est.", the
switch, the lean row).

**2026-12-14 — UTR Power 6 lineup averages (claude/lineup-averages; data, no migration).**
The catalog takes a second kind of sourced team number: UTR's Power 6 (the
sum of a team's six highest UTRs) divided by six, read from three files the
owner pulled on 2026-12-13. 1,357 teams have one (D1 536, D2 303, D3 518);
143 rows were skipped (111 under 3.0, 31 blank, 1 test row). It is stored
as a `team_ranges` row, `hand_curated` with a source that starts "UTR Power
6" (`lib/catalog/power6.ts`); the 202 teams with a checked roster keep its
floor, middle and top, and the 1,155 new teams are "number only": the
Schools row says "Lineup avg 8.13", the page says "Roster coming soon", and
nothing draws or prints a floor, a top or a band for them. Fit is judged on
the lineup average through the same one rule. The Schools list draws 60
rows at a time and a school page carries only its possible "Consider
instead" teams (1.2 MB a page before). Staging loaded and checked
2026-12-14; production follows the deploy (HANDOFF §J Step 37).

**2026-12-14 — big screens and leftovers (claude/big-screens; no migration).**
The page container is one variable: 1160px of text up to a 1535px window,
1320px from 1536, 1480px from 1920 and 1680px from 2400, on every public
page, the header and the footer; signed-in pages use up to 1480px beside
the sidebar. Type grows with the window through one PostCSS step
(`postcss/seeded-type-grow.cjs`): 17px body text is 20px at 2560, every
other size in proportion, nothing under 13px at 1440 or 15px at 2560; the
home hero headline keeps its own clamp and cap. Section gaps grow from 64px
to 88px and never pass 12% of the window's height. Privacy, terms and
contact use the container from 1536px. On a 390px phone the Schools
"Compare" button shares the row with Men's/Women's and Filters (it moves
into the Filters panel under 390px). The "Who built this" card shows
`public/founder.jpg` when the file exists (it does not yet, so the
placeholder stays). PR #128's "for later" list is closed: the "Example"
caption is 13px, the trust strip's repeated "How we calculate fit" link is
gone, and the other items were already done here or in #131 and #135.
Measured on a local build: content 1160 / 1480 / 1680px and body text 17 /
18.3 / 20px at 1440 / 1920 / 2560. Rule: `docs/LAYOUT_RULES.md` §8. Guard:
`lib/big-screens.test.ts`.

**2026-12-13 — home page and Schools hand-off (claude/home-schools-handoff; no migration).**
With only Long shots the home headline says "A 6.0 UTR is below the Division
1 teams we track." (or "the teams we track" when that team type's list is
not more than 60% Division 1) and its button, "See the closest teams", opens
Schools closest first. The scale no longer draws an empty Good match or
Stretch band that runs off the end of the line, and a rating below the line
shows "You 7.9, below this range" at the left end. Four lines are held for
the headline at 390px. The visitor's UTR, grad year and team type left every
link: they travel in the visit's sessionStorage, and the Schools list, a
school page and the quiz read it in the browser (`lib/fit-inputs.ts`;
`lib/home-calculator.ts` is deleted). Vercel Web Analytics and Speed
Insights now send the path only (`components/shared/vercel-analytics.tsx`,
`lib/analytics-url.ts`). A signed-out school page has the "Enter your UTR
and grad year" form in its fit card with a "Sign in to save schools" link.

**2026-12-13 — roadmap follow-ups from #131 (claude/roadmap-followups; no migration).**
The pace status "Ahead of the typical pace needed" reads "Needs a faster
pace" (code, tests, /methodology; the two yearly numbers stay). One chart is
back on /plan's roadmap card, "The road to X": the expected path with a dot
at each checkpoint and, with a goal saved, a dashed line labelled "Your goal
8.0" (`components/seeded/roadmap/road-chart.tsx`, words in
`lib/road-chart.ts`). The profile card's "your pace" tile became a small
note under the chart, "Your last 12 months: +0.38"
(`lib/plan-last-months.ts`), hidden with fewer than two logged ratings.
Today's UTR prints at two decimals in the checkpoint tile, as on the profile
card. Parent view checked by hand on staging (fake parent persona f and its
already-linked fake player a): the expected number (11.0) and all three
target labels matched. The projection rule and the fit rule are unchanged.

**2026-12-12 — home page top, calmer: the headline counts every team in range (claude/hero-calm; no migration).**
Follow-up to #132 the same day. The headline now reads "A [10] UTR is in
range at 18 college teams." (Safe bets + Good matches; then a Stretch, then
a Long shot), and its button opens Schools on both groups
(`fit=in-range`). The hero lost its hint, its "Plus … out of N teams" line
and "Or get my full fit report"; the headline went from 124px at 1440 (150
on big screens) to 72px, stopping at 92. The scale became one 28px bar in
four solid colours, one marker ("You 10.9") and one row of four counts that
are the links; the leader lines, the icons and the old caption are gone.
New: `FIT_BAND_SOLID`, `--c-sage-solid`, `divisionMix` /
`heroDivisionLine` (a Division 1 line shown only above 60%). Removed:
`heroOthersLine`, `scaleLabelLayout`. The fit rule, the projection rule and
every number are unchanged.

**2026-12-12 — home page top rebuilt: the headline is the calculator (claude/hero-calculator; no migration).**
The hero and its white "Check your fit" card were replaced by a hero whose
headline holds the UTR input ("A [9.4] UTR is a Good match at 26 college
teams.") and a scale section under it (a number line of team average UTR
cut into the four fit groups, each band a link to Schools filtered to that
fit). New: `components/seeded/home/fit-hero.tsx`, `lib/fit-inputs.ts`, the
token `--c-court-deep`, a home-only "Check my fit" in the header. The
Schools page reads `?utr=&gradYear=&gender=&fit=` and the visit's inputs.
Removed: the card, its team list, the hero's "Get my free fit report" and
"Or check a tournament", the hero paragraph, the court lines,
`lib/home-fit-card.test.ts`. The fit rule, the projection rule and every
number are unchanged. The simpler card of earlier the same day (#130) is
what this replaced.

**2026-12-06 — landing and Schools polish (claude/landing-polish; no migration).**
Fourteen items from Niran's brief: hero court lines masked and confined to
the hero, one hero action, a counted hero paragraph, a live fit card that
hands its answers to the quiz, the hero ball removed (NetBall keeps the
loop), one 1160px container, 17px body, a third less section spacing,
tabular Inter instead of mono inside sentences and rows, a framed Today
preview, a three-number parents card, a founder photo slot, and on
/schools a Compare mode, blank Openings, one muted "Estimate", and an
inline UTR + grad year form for signed-out visitors (`SchoolsFitForm`,
judged by `buildDiagnosticFitReport` with `projectionCaps`). Guards moved
with them: `lib/net-ball-loop.test.ts`, `lib/signed-out-fit-prompt.test.ts`,
`lib/home-calculator.test.ts`.

**2026-12-06 — one public projection rule (claude/one-projection-rule; no migration).**
The home fit card, the quiz's side panel and its fit report now project with
`projectUtr` (`lib/projection-rule.ts`): a gain that shrinks as the rating
rises (women 70% of men's, at least 0.35), stepped a year at a time to
August 1 of the year before graduation, capped at the highest whole-number
team top + 1 per gender, never below today. Past ratings are context only.
The fit engine's diagnostic (`lib/fit/diagnostic.ts`) changed on purpose, so
`lib/fit/__split-manifest.json` was re-recorded with
`FIT_SPLIT_MANIFEST_FROM=engine`. The signed-in estimate is unchanged; the
quiz and the app can now give different numbers after sign-up (open, in
MASTER_ROADMAP).
**2026-12-06 — Google sign-in after the quiz (Niran; branch `claude/google-signin-after-quiz`; no migration).**
Cause: `/auth/complete` created the profile and navigated without
`beginSession`, so the app showed a signed-in person as signed out and sent
them to /login; their next email sign-up got 422 "already registered". Fixed
with one routing function (`postSignInRoute`) for every sign-in path, a
`signUp()` guard against a live session, and AuthGate/login/signup sending a
profile-less session to finish its profile. Present since 2026-11-21.

**2026-12-06 — UI round 3 (Niran; branch `claude/ui-round-3`; no migration).**
Found while re-checking the earlier runs signed in on staging: the Plan page
scrolled sideways at 320 and 390 (the closest-schools gap sentence would not
shrink), and the Schools empty state's Reset filters was 20px bare text.

**2026-12-06 — Audit of the 2026-12-05/06 UI runs (Niran; branch `claude/audit-run2`; no migration).**
Re-checked #116–#123 on production against Niran's A–D brief. Everything held
except button states: twenty hand-typed framed buttons and links had no
pressed state (and the privacy downloads their own disabled look). Moved onto
`seededLinkButtonClass`; the court-green CTAs, the night panel link and the
onboarding fit tabs gained a pressed state; a guard test stops a hand-typed
framed button coming back.

**2026-12-06 — UI round 2 (Niran; branch `claude/ui-round-2`; no migration).**
D1: `/` no longer takes the pre-session app frame (components/layout/app-shell.tsx `appFrameBeforeSession`). Reproduced on production with a saved-session key and scripts held back: main margin 248px, hero 1910px of a 2168px window, no header; after, margin 0 and the hero the full width.
D9: the CSP allows the Vercel toolbar hosts (script, connect, img, frame, style, font). Confirmed in Niran's browser: feedback.js present on /pricing and /schools, blocked (status 0) by script-src. The other error seen there once, "Invalid Refresh Token", was a dead saved session; supabase-js cleared it on that load.
D10: program slugs that differ from their page slug are prerendered and redirect (`movedSchoolSlug`, page and metadata). Checked on a production build: the old URL lands on /schools/illinois-m; an unknown slug is still a 404.
D7: /schools signed-out banner and expanded row ask to sign in; school pages already did.
D11: Plan profile tiles fall back to the latest logged rating (display only).
D12/D13: error-page back links on /today and /schools.

**2026-12-06 — Landing fit card: no "Today" row (Niran; branch `claude/landing-no-today-row`; no migration).**
`landingFit` returns one answer, judged on the projected rating
(`counts`, `inRange`, `list`, `coverageNote`) plus `currentUtr` for the
context line (`landingContextLine`: "Today 9.4 → fall 2028 projected 10.2";
the visitor's own number as typed, one decimal at least). `nearestBothSides`
picks up to two Safe bets at or below the projection and the rest above it,
nearest first, returned in fit order. `landingCoverageNote` says "only
Division 1" when every listed program is. `heroFitCta` and
`inRangeButtonLabel` (lib/fit-copy.ts), unused since 2026-12-05, are deleted
with their tests. `LandingProjection.shown` (one decimal, never below today's
rating) is what the card prints and what the fit rule judges: judging the
unrounded value let "projected 10.2" sit beside a 10.18 team marked Good match.

**2026-12-06 — Landing projection: the final rule (Niran; branch `claude/landing-projection-rule`; no migration).**
`projectLandingUtr` (lib/landing-fit.ts) replaced current + 1.25 a year, cap
13.0, with a yearly gain that shrinks as the rating rises (base = clamp(2.25 −
UTR/6, 0.50, 1.5); men = base, women = max(0.35, 0.70 × base)), stepped one year
at a time with a partial last step, capped at the highest whole-number top
of a checked team of the same gender. The cap is computed in app/page.tsx
from the public ranges, whose tops are already whole numbers (058), and
handed to the card as two numbers. It is a pure function of `today` and
`cap`. On 2026-12-05 with test caps 14/13: men 9.4/2028 → 10.5, men
6.0/2029 → 8.9, women 9.4/2028 → 10.2, women 6.0/2029 → 8.1, men 13.2/2030 →
14, women 12.6/2030 → 13, a past year → unchanged.

**2026-12-05 — Alignment: tabular Schools numbers, collapsed sidebar centre line (Niran; branch `claude/alignment`; no migration).**
A computed-style sweep of /schools at 390 and 1440 found the band and Saved
chip counts, the roster check date (`font-mono` without `tabular-nums`), the
conference counts and the "N seniors on the … roster" lines in proportional
figures; they now go through `Num` / `NumText`. The collapsed sidebar's logo
was already centred (2026-11-29), but on a short screen with classic
scrollbars the nav's 10px scrollbar pulled its icons to x=32.5 against the
logo's 37.5; the collapsed nav now reserves the gutter on both edges.
Fit labels: one order, wording and colour map everywhere (the Long shot
filter chip's dark "on" state is a selection state, kept).
`lib/alignment-rules.test.ts`.

**2026-12-05 — Scrolling checked; two fixes (Niran; branch `claude/scroll-fixes`; no migration).**
Measured on `next dev`: no page is wider than the screen at 390, 768 or 1440
(12 public pages), there are no scroll areas inside the page, and scrolling
the Schools list (150 rows, ~5,500 nodes) gave a steady ~20 ms frame and no
long tasks; its one scroll-linked effect (`ScrollProgress`) is transform
only. Found and fixed: signed in on a phone, the sticky 56px top bar
covered headings reached by anchor links (/methodology's contents) or
`scrollIntoView` (the outreach editor), which landed 24px from the top;
`html[data-session]` now has `scroll-padding-top: 3.5rem` below lg, so they
land at 80px. And `<html>` now carries `data-scroll-behavior="smooth"`, so
Next.js keeps turning smooth scrolling off for route changes and a new page
starts at the top at once. `lib/scroll-rules.test.ts`.

**2026-12-05 — One button shape with every state (Niran; branch `claude/button-states`; no migration).**
Before: two button systems (SeededButton, 8px radius and 15px text; the
older `components/ui/button`, a pill with 14px text) plus hand-rolled
buttons, and red buttons drawn five ways. No kind had a pressed state, two
raw buttons had no focus ring, and an "Undo" was 32px tall on phones. Now
SeededButton has four kinds (primary, secondary, ghost, destructive) with
one size and hover, pressed, focus, disabled and loading; the older Button
and the hand-rolled ones use it. Existing colour tokens only.
`lib/button-states.test.ts`.

**2026-12-05 — The landing hero ball bounces for ever (Niran; branch `claude/hero-ball-loop`; no migration).**
"The ball bouncing animation stops." It never stopped: `seeded-ball-idle`
ran `4s 2s infinite` but held still for 72% of each cycle and then hopped
12px, so it read as stopped. Now a continuous 1.1 s bounce (peak at 50%,
0% and 100% one frame) with a matching shadow, transform and opacity only,
still behind `prefers-reduced-motion: no-preference`. Also, the taller fit
card from the same day pushed the ball below the fold on a 900px-tall
screen, where its IntersectionObserver pauses it; it now sits under the
hero copy. Guard: `lib/hero-ball-loop.test.ts`.

**2026-12-05 — Landing fit checker projects forward to the fall of college (Niran; branch `claude/landing-fit-projection`; no migration).**
Before: 6.0, class of 2029 saw the zero sentence for men's ("None of our 108
men's programs are in range at 6.00 yet") and, for women's, counts at the
fit report's summer-2028 estimate (7.5, at 0.75 a year) with no word on
where the player could be by college. Now the card runs `classifySchoolFit`
(through `buildFitReport`'s today view) at today's rating and at a landing-only
projection to August 1 of the grad year (1.25 a year, cap 13.0, one decimal),
shows both sets of counts, the nearest teams at the projection, the
assumption sentence, and, when nothing is in range, the closest teams by gap
with a counted "mostly Division 1" note. `lib/landing-fit.ts` + test;
`lib/honest-zero-state.test.ts` now pins the new card.

**2026-12-06 — The team-number lockdown finished: 059 and 060 on production (Niran; branch `claude/roster-line-whole-number`; migrations 059 and 060 on staging and production).**
059 (revoke `team_ranges.low/middle/high/mean` from `anon`/`authenticated`)
went on staging after PR #113 merged and on production at 00:16 UTC once it
was live; every exact column, a filter on `low` and an order by `high` are
refused through the API (HANDOFF §J Step 35). 060 replaced
`program_roster_lowest_if_below()`'s comparison: the line needs the player's
number below the lowest reliable player's whole number, so its answer flips
only at an integer or the Good match window's public edges. Swept on both
projects (202 teams × 91 ratings): 3 teams show the line (33 under 057), 0
wrong. /methodology's sentence says when it shows.

**2026-12-05 — Team ranges read through `team_ranges_public()` (Niran; branch `claude/team-ranges-db-lock`; migrations 058 on staging and production, 059 written).**
The catalog loader no longer selects `team_ranges.low/middle/high/mean`: it
calls `team_ranges_public()` (058, SECURITY DEFINER), which returns each
program's CURRENT range with floor, middle and top floored to whole numbers,
the exact mean and the source, and nothing for old ranges (two averages of
one team a player apart would give that player away). `fromPublicRange`
floors again on the way in. The admin form prints whole numbers. 059 revokes
the four number columns from `anon` and `authenticated`; it is applied after
this code is live (HANDOFF §J Step 35). Guards in
`lib/team-numbers-whole.test.ts`. The service-role importer keeps reading
the table (`TEAM_RANGE_COLUMNS`).

**2026-12-05 — Exact team floors, middles and tops leave no page (Niran; branch `claude/exact-team-numbers-lockdown`; no migration in this PR).**
Niran's goal: no visitor, signed in or not, can find a player's exact rating
or a team's exact floor, middle or top; the exact team AVERAGE stays public.
Measured before, on production `/schools` signed out: all 202 checked teams'
`utrRange` carried exact floor/middle/top, and the bar positions were drawn
from them. Now `mergeCatalog` floors the three and sets `avgRosterUTR` to the
exact mean; `schoolRangeBar` draws whole-number edges (floor down, top's
whole number + 1) with the tick on the average; the tooltip compares with
the average; the imported-programs preview headline prints whole numbers.
Checked locally against staging: /schools, /, /onboarding and five school
pages, 0 of 579 distinctive exact values found, 202 of 202 checked teams
whole (the same search on today's production /schools finds 765). The same
day, before any code: the six catalog tables were backed up from production
to `~/seeded-data/backups/prod-2026-12-05/` (md5 equal to the database's,
per table) and `backup_import_20261129` was dropped on production.

**2026-11-30 — PR #80 closed without merging (Niran; branch `claude/close-pr-80-note`; docs only).**
Niran's instruction before the demo: close PR #80 (a `canceling` Whop
membership past its known period end treated as Free, plus a staging billing
check script; held since 2026-11-29 because it was never proven on staging),
record its number and last commit, and delete its branch. Last commit
`f902f2bf4e77ab3895c74ee3135775b8cec756d5`; restore steps in TODO §3. No
billing code changed on main.

**2026-11-30 — "Below everyone on this roster today (lowest 9.xx)." (Niran; branch `claude/below-roster-line`, PR #107; migration 057, on staging and production).**
A Good match on a checked team whose number is below every reliable player
on its roster keeps its label and adds that line on the expanded Schools row
and the school page. The comparison needs the lowest player's exact rating,
which no client reads (055), so migration 057 adds
`program_roster_lowest_if_below(p_slug, p_utr)`: it answers only inside the
Good match window, only to signed-in callers, and only with the whole
number. Staging, 2026-11-30: 202 teams, 33 with a window; just below the
lowest rating returns its whole number on all 33; at the lowest rating, more
than 0.5 below the average, and at or above the average return NULL on all
202; `anon` cannot execute it; `program_roster.utr` is still unreadable.
Seen on a local preview against staging as a fake player moved to 11.03:
Creighton men's (avg 11.53) reads Good match with the line, Georgetown
(11.50) Good match without it, Duquesne Safe bet, Emory "(est.)" without it.
Production: 057 applied 2026-11-30 23:02 UTC on Niran's go ("Yes, run and
merge"), the same all-teams check giving 202 / 33 / 0 wrong; Step 33 in
HANDOFF §J has the run.

**2026-11-30 — The fit label is the gap to the team number on the row (Niran's brief; branch `claude/fit-gap-to-shown-number`; no migration).**
The label was decided by a team's floor and middle while the row showed its
average, so "est. 10.5" and "avg 10.5" gave one player two labels. Now, for
every team: the player's number (Plan UTR, else the estimate; parents the
estimate) against the number on the row (a checked roster's exact mean, an
unchecked team's estimate): at or above = Safe bet, up to 0.5 below = Good
match, more than 0.5 and up to 1.5 below = Stretch, more = Long shot
(`teamFitNumber`, `fitGap`, `classifySchoolFit`). It replaces the
floor-based plan rule, the no-plan rule (D2, the entry below) and D1. One
function on Schools, the school page, compare, Plan, Today, the home
calculator, the pre-auth report and the parent screens; the tournament
checker never used school fit. "Fit (best first)" sorts by the gap. Every
explanation states the gap ("0.47 below the team average of 9.97. Good
match."); estimated teams keep "est.". The range bar is unchanged.
`lib/fit-gap-rule.test.ts`: same shown number, same label; a higher number,
never a better label. /methodology and the docs are rewritten.

Label counts on production's catalog (232 teams: 202 checked, 30 estimated;
snapshot 2026-11-30), judged rating fixed at each UTR, Safe bet / Good match
/ Stretch / Long shot:

| | UTR | Before | After |
|---|---|---|---|
| Men (108) | 5 | 0 / 0 / 0 / 108 | 0 / 0 / 0 / 108 |
| Men | 7 | 0 / 0 / 0 / 108 | 0 / 0 / 0 / 108 |
| Men | 9 | 0 / 0 / 4 / 104 | 0 / 0 / 3 / 105 |
| Men | 11 | 8 / 15 / 29 / 56 | 8 / 13 / 36 / 51 |
| Women (124) | 5 | 0 / 0 / 0 / 124 | 0 / 0 / 0 / 124 |
| Women | 7 | 0 / 1 / 21 / 102 | 1 / 3 / 19 / 101 |
| Women | 9 | 38 / 15 / 53 / 18 | 37 / 25 / 48 / 14 |
| Women | 11 | 121 / 3 / 0 / 0 | 121 / 2 / 1 / 0 |

The 30 estimated teams moved down, as intended (their guessed floors no
longer hand out Good matches): men at 11, Good match 9 → 4; women at 9,
8 → 2. The checked teams moved up a little, because a mean sits about 0.26
above a lower quartile on average and the Good match window is 0.5: women
at 9, Good match 7 → 23. On 33 of the 202 checked teams (10 men's, 23
women's) a player below that team's lowest reliable rostered player is now
a Good match (26 counting every listed rating): the lowest player is within
0.5 of the average. Also fixed on the way: a parent's expanded Schools row
asked the parent for a UTR instead of explaining the child's fit.

**2026-11-30 — Without a Plan UTR, the same 1.0 rule on the estimate (Niran, D2; branch `claude/fit-estimate-gap`; no migration).**
Every label is now one rating against the team's floor and middle: Stretch
= 1.0 or less below the floor, Long shot = more (`STRETCH_GAP_UTR`, renamed
from `PLAN_STRETCH_GAP_UTR`). The plan, the summer estimate and today's
rating all use it; which rating each view judges is unchanged. The
projection branch in `classifySchoolFit`, its "no projection → Stretch"
fallback, `whatIfProjectionFor` and the Pace row's "your logged ratings
reach this team's floor" are gone. A made-up no-plan player (class of 2028,
four logged ratings 7.6 → 8.35) on the test catalog's 37 men's teams went
from Long shot 37 to Stretch 2 · Long shot 35 (summer estimate 8.6).
After the verifier's review, "What would move it" names only the line and
the date (no "within our planning limit"), /plan's suffix reads " · Good
match at est. 10.6", and alternatives show only on Long shots
(`lib/fit-words.test.ts` guards a grid of players and floors).
DECISIONS 2026-11-30.

**2026-11-30 — The fit report's "Your profile so far" echoes a typed rating at two decimals (branch `claude/onboarding-utr-two-decimals`; no migration).**
Found in the live check of D6: the onboarding sidebar echoed "UTR today 8.2"
as typed beside "Projected UTR … 9.70". A usable typed rating now prints
through `formatPlayerUtr` ("8.20"); anything else is echoed as typed.

**2026-11-30 — A parent's fit screens say what they're judged on; the coach-contacts line, Share and the signed-out school page tell the truth (branch `claude/sweep-copy-fixes`; no migration).**
Niran's decisions D3, D8, D9 and D10. D3: the parent's Schools list, school
page and family dashboard carry "Based on current pace, not the player's own
plan." (`PARENT_FIT_BASIS_LINE`). D8: "Seeded doesn't store coach contacts"
is gone; a school page with no staff says it doesn't list them yet, and
Outreach says Seeded doesn't fill in the To line and points to the school
page. D9: "Share with my coach" is disabled until there is a verdict, like
"Add to my events". D10: a signed-out visitor on a school page reads "Sign in
to see your fit." Guards: `lib/sweep-decisions-copy.test.ts`.

**2026-11-30 — A player's estimated rating prints two decimals, everywhere (branch `claude/player-utr-two-decimals`; no migration).**
Niran's decision D6. The same summer estimate printed "8.2" (ProjectionNote,
the parent dashboard, the fit sentences, the plan chart's end label) and
"8.20" (the "Use my estimate" button). `formatUtrEstimate` now prints two
decimals; the estimate is still rounded to 0.1 where it is made. Team
estimates stay one decimal (`formatTeamEstimate`), and a tournament draw's
average keeps one through the new `formatDrawUtr`. DECISIONS 2026-11-30.

**2026-11-30 — The home calculator's tiles show the summer estimate, the same counts as the line under them (branch `claude/home-tiles-summer`; no migration).**
Niran's decision D5. The tiles were today's counts ("Stretch 37 · Good match
18 · Safe bet 56") under "By summer 2027, est.: 98 in range". The tiles, the
button and that line now read one set of counts: the fit report's first view
(`report.counts`), the summer estimate while one is projected. The line shows
whenever the tiles are the estimate, so they always say their date. The tiles
run Safe bet first (D7). Pinned in `lib/honest-zero-state.test.ts`.

**2026-11-30 — Schools: no estimate chip in the team-UTR header; fit labels listed Safe bet first everywhere (branch `claude/schools-header-pill-order`; no migration).**
Niran's decisions D4 and D7 (TODO §4 "Overnight sweep 2026-11-29"). The
"Estimate unless roster checked" chip is gone from the "You vs team UTR"
header, which it pushed to three lines; each estimated row already says
"est." on its team line and its fit pill. One order for the four labels,
`FIT_BAND_ORDER` (Safe bet, Good match, Stretch, Long shot), now drives the
Schools filter pills and the fit report's tabs. `lib/fit-band-order.test.ts`
pins both.

**2026-11-29 — Overnight contradiction sweep: seven fixes, twelve decisions written up (PRs #92–#98, branch `claude/overnight-sweep-notes`; no migration).**
Niran's brief, part 2: every page signed out, as a player and as a parent,
on staging with a disposable account (`fake-night-*@example.com`, scrambled
afterwards). Each clear bug shipped on its own PR: #92 estimate button
spacing, #93 tournament checker title, #94 pricing row, #95 parent target
floor "est.", #96 /plan next-tier wording, #97 Schools program column
minimum, #98 men's Illinois listed once. The product calls are in TODO §4
"Overnight sweep 2026-11-29".

**2026-11-29 — A Plan UTR judges all four tiers; estimated labels say so; the expanded row names its line (branch `claude/fit-labels-from-plan`; no migration).**
Niran's overnight brief, part 1. With a 9.50 Plan UTR the men's Schools
list read Good match 2 · Stretch 0 · Long shot 107 on the production
catalog: Stretch/Long shot were judged on today's rating grown at 1.5 a
year, which reached no floor. `classifySchoolFit` now takes a plan basis
(`fitBasis(…, { plan: true })`, minted only in `buildFitReport`): at or
above the middle Safe bet, at or above the floor Good match, 1.0 or less
below Stretch, more Long shot. No Plan UTR: unchanged. New
`lib/fit-plan-labels.test.ts` (rules, boundaries, a higher floor never
better on random teams and the legacy catalog). Fit pills on unchecked
teams read "est."; /methodology section 2 and 5 state the plan rule. An
independent verifier found the next-step lines still read today's pace
beside a plan label; they now read the plan (`planNextBandChange`).

**2026-11-29 — Run notes: where exact team numbers leak (measured) with a staged plan; a parent's fit-report answers (branch `claude/run-notes-fit-server-plan`; docs only).**
Second pass on Niran's run list, items 8 and 10, neither shipped as code.
Item 10: measured on production signed out. The exact floor, middle and top
of all 202 checked teams are in the page source of /schools, /, /onboarding
and every school page (each ships the whole catalogue), and
`team_ranges.low/middle/high` are granted to `anon`. TODO §2 now holds the
table, a four-stage plan (server fit proven equal by a golden test, a public
school shape, migration 057 closing the read, standing guards) and the three
decisions that are Niran's. Item 8: re-checked end to end; a parent's answers
are discarded at sign-up by a recorded decision, which the owner now wants
changed; TODO §4 says why it was not changed unattended and the shape to
build.

**2026-11-29 — /methodology says what the product does about players leaving, rosters and coaches (branch `claude/methodology-players-leaving`; no migration).**
Second pass on Niran's run list, fix 4, found by reading /methodology against
the live Schools list. Section 4 still read "Not tracked yet … no Seeded
screen shows a players-leaving number" while the Openings column shows "5
leaving" on that list. It now says what the number is (final-season players
on this season's checked roster, with the read date), when it is a floor
("3+ leaving") or a dash, that it is never places available, and that none of
it feeds fit. The copy-honesty entry that banned "count who's graduating"
because no count existed is deleted, as CLAUDE.md asks when a claim becomes
true, and a test pins the new wording. In the same section-1 table, three
statements had been untrue since the roster pages (migration 054,
2026-11-22): "Individual players aren't stored", coaches "Not stored … we
have none on file", and "We do not store individual players or coach
records". They now say what is kept for a hand-checked team (the roster as
published, staff with an email only where the school publishes one) and that
nothing is kept for any other team. The privacy policy is untouched: its
wording for published roster names is still the open owner/lawyer item
(TODO §5). No number, label or fit rule changed.

**2026-11-29 — A picked plan on sign-up: honest words, a price, and the Google button carries it (branch `claude/plan-signup-clarity`; no migration).**
Second pass on Niran's run list, fix 7 (PR #78), read as the visitor would.
(1) With a paid plan picked, the sign-up card still said "Create your free
account. Free. No card." directly above "You picked the Family plan". It now
says "Create your account" and, as the card's subtitle above BOTH sign-up
routes, "Then checkout for the Family plan, $19 a month. Nothing is charged
until you confirm there. Change plan" (price from `TIER_PRICE_USD` via
`planIntentPrice`; step 3's button reads "Create account"). (2) "Continue
with Google" dropped the plan: the button now passes the checkout path as
`next`, which `/auth/callback` and `/auth/complete` already carry, so a new
Google account lands on the same "Continue to checkout" banner. An under-13
Google sign-up is not sent on to checkout (`isResumeCheckoutPath`). (3) The
/pricing resume banner was an ink button beside the green "Choose Player":
it is now the page's one green button and says the price, and the plan
cards step back to framed while it shows. Checked on localhost against
staging in light and dark at 1440 and 375. NOT proven end to end: a real
Google sign-in (the open owner item); the Google path is covered by unit
tests over the real `landAfterOAuth` / `completePathFor`. Guard:
`lib/plan-intent-second-pass.test.ts`.

**2026-11-29 — Filters panel onto the layout rules; search does what its box says (branch `claude/filters-panel-layout-rules`; no migration).**
Second pass on Niran's run list, fix 5 (the panel from PR #77), judged
against `docs/LAYOUT_RULES.md`, which was written after it. (1) The panel's
options were a local copy of pill classes at their own size; they are now
the one choose-one pill (§5b, `CHOICE_*`), spacing is on the scale, the
notes are the 13px note step, and "Show N programs" is the primary button
like every other drawer's action. (2) A ranking filter dropped every program
with no U.S. News rank, and a region filter every program with no state,
without saying so. The panel now says how many it leaves out ("72 programs
have no rank on record, so a ranking filter leaves them out."), and says
nothing when none are (`leftOutNote`; mockup 03: a filter never hides a
school silently). (3) On phones three 44px removable pills pushed the table
a screen down; phones now show the count on the Filters button, and the
pills start at `sm`, sized like the fit chips beside them. (4) Found in the
same toolbar: the search box reads "School, city or conference" but matched
the school's name alone, so "ACC" and "Durham" found 0 programs on the live
site. It now matches name, short name, city, state and conference, every
word typed (`schoolMatchesQuery`, lib/school-search.ts). Checked on
localhost against staging in light and dark at 1440 and 375: "ACC" finds 16
men's programs, "Durham" finds Duke. Choices are still remembered in this
browser (`seeded.schools.filters`) and cleared at sign-out with the rest of
the account's local state. Guard: `lib/schools-filters-panel.test.ts`.

**2026-11-29 — Openings: every class count is read, and an unread class label never prints as "0 leaving" (branch `claude/openings-honest-counts`; no migration).**
Second pass on Niran's run list, fix 4. Two defects in what PR #76 shipped.
(1) The catalog loader's four reads (`programs`, `program_class_counts`,
`team_ranges`, `program_details`) were unpaged selects, and the database API
returns at most 1,000 rows to one without an error. Staging holds 1,402
class-count rows, so 49 of its 92 checked men's teams showed a dash under
Openings although their counts exist. Production (739 rows) was about 70
programs short of the same silent loss, and `team_ranges` keeps its history,
so every re-import moved current ranges toward the cap too. All four reads
now page with an exact count and a stable order (`selectAllRows`,
lib/db/programs.ts). (2) A team with some unreadable class labels printed a
plain count: Clemson men read "0 leaving" with 2 of 9 labels unread. Now a
count with unread labels is a floor, "3+ leaving" ("At least 3 …" in the
title), and nobody counted with unread labels is the empty-cell dash, never
"0 leaving" (6 production teams). A real zero with every label read still
prints "0 leaving". Checked on localhost against staging: 89 of 92 checked
men's teams show a count (was 43), Villanova "5 leaving", Tulsa "3+ leaving",
Clemson a dash. Tests: `lib/catalog/programs.test.ts`, `merge.test.ts`.

**2026-11-29 — The rest of the site on the layout rules (branch `claude/design-rest`; no migration).**
Every app, legal and error page title is the H1 step (21 files had 30, 32,
38 or 40px, light or semibold). The header's Sign in is framed, not green,
so each public page has one green button (`design-system-v2.test.ts` now
allows nav.tsx zero). One choice-chip look (`components/seeded/ui/choice.ts`)
for the tournament level and travel, Settings → Appearance and sign-up's
Player/Parent (rectangles and joined boxes before). Number fields are mono,
placeholders Inter. Pricing: per-month notes and table values with mono
digits, table cells vertically centred. Diagnostic: quiet dashes in "Your
profile so far", an edge on the night card. Parent stat tiles: digits mono,
words Inter in every state. Back links one style. Visual only.

**2026-11-29 — Plan on the layout rules; one card shell site-wide (branch `claude/design-plan`; no migration).**
Site-wide: every app card is `rounded-card border border-line bg-card p-5
sm:p-6` (57 shells had p-5, p-6, p-[22px], rounded-xl or rounded-card in
mixed pairs) and every card h2 is the 18px panel step (8 were 16px). Plan:
H1 step title, card-step profile name; stat tiles set digits in mono and
words in Inter ("+0.32 a year" was all mono); "Closest schools" relation
lines and checklist dates the same; checklist division tags are the one
pill; fit pills one width. The paywall Plan, Events and Outreach show a
free player (`PaidGate`) is rebuilt from the Seeded pieces: H1-step title
(was light Inter with a Cormorant italic word), green pill (was terracotta),
standard card, standard buttons (were 52px pills). Visual only.

**2026-11-29 — Today on the layout rules (branch `claude/design-today`; no migration).**
One card shape for the action rows, the check-in bar and the rail cards
(radius, border, surface, padding); every card title the panel step, no
icons (the family join card too); the date line is the eyebrow and the
headline the H1 step; the "UTR · Update" chip is the same 24px pill as the
one beside it (a hidden layer keeps a 44px tap on phones); the check-in bar
has one primary, one secondary and one link; day names are labels, not mono.
Shared: links inside data notes no longer push their line down on phones,
the Estimate chip no longer stretches its line, and the phone footer wraps
its links into rows. Visual only.

**2026-11-29 — The school page on the layout rules (branch `claude/design-school-page`; no migration).**
Every card has the same title style (`seededPanelHeading`, no icons) and
padding (`seededCardPad`); the page title is the H1 step. Notes and source
lines are one 13px note step (`DataNote` and the footnotes). The range bar's
caption sets words in Inter and digits in mono (every page's range bar). The
coaching staff is a three-column list under one header row with "Draft a
coach email" beside the title; the roster's UTR column has a fixed number
slot so every profile icon lines up, "not reliable" after the icon, a dash
for no rating. Cost, acceptance and enrollment figures in mono. Visual only.

**2026-11-29 — Layout rules, and the Schools list rebuilt on them (branch `claude/design-schools-list`; no migration).**
Niran's design run: make the site one designed product. `docs/LAYOUT_RULES.md`
sets one spacing scale, one type scale, mono tabular numbers, one pill size
(`PILL_BASE`, shared by Pill, FitBadge, DataChip, EstimateChip), one line per
table row, a quiet dash for an empty cell (`EmptyCell`) and one school tile.
The Schools list is the first screen on it: the team line moved beside its
bar so it shares the row's line with "5 leaving"; digits in mono via
`NumText`; fixed-width fit pills; the Data column became "Checked" with a
plain date (mockup 03) instead of pills that clipped; dashes for blank
cells; initials tiles for every school (SHOW_LOGOS off); team, filters and
sort in one toolbar; a phone layout of program + fit. Visual only: no number,
fit label, fit rule or UTR display rule changed.

**2026-11-29 — A Whop "canceling" membership keeps its paid tier until the period ends (branch `claude/whop-canceling-keeps-access`; no migration).**
Niran's run list item 9, approved after the run ("Yes, fix it"). Whop's SDK
has a `canceling` status (cancel at period end; paid through that date).
`ACCESS_GRANTING_STATUSES` held only `active`, `trialing`, `completed`, so a
`membership.updated` webhook or a `/api/whop/sync` call carrying `canceling`
for the membership on record ran the revoke branch and moved a paying user
to Free early. `canceling` is now access; the revoke still comes with
`canceled`/`expired`, scoped by `whop_membership_id`. `past_due` stays
non-access (a failed payment, tested). `/settings/billing`'s `planStatus`
shows `canceling` as "canceling", not "ended". Proof: `lib/whop-sync.test.ts`
fails without the change and passes with it. Not run against staging (no
staging service-role key on this machine).

**2026-11-29 — A signed-out visitor who picks a paid plan keeps it through sign-up to checkout (branch `claude/family-plan-through-signup`; no migration).**
Niran's run list, fix 7. It was broken: `usePlanCheckout().choose()` sent a
signed-out "Choose Family" to a bare `/signup`, and every finished sign-up
landed on `/onboarding` or `/family`, so the choice was lost. Now the pick
travels in the URL only (`lib/plan-intent.ts`): `/signup?plan=family&interval=monthly`
(sign-up says what was picked and that nothing is charged until checkout),
then `/pricing?checkout=family&interval=monthly` once there is a session —
directly, through the new-family card's "Continue to checkout", or through
`/login?next=` when the address must be confirmed first (the sign-up's
"Sign in" link carries it too). /pricing preselects the interval and shows
"You picked the Family plan … Continue to checkout", which calls the same
checkout as the card's own button. An under-13 sign-up is never sent to pay.
Checked on localhost against staging: signed-out Monthly + Choose Family →
/signup with the note; a disposable `fake-claude-fix7-…@example.com` user
(seeded in SQL, because staging Auth refused the address at sign-up) signed in
through that `next` → the resume banner → Whop's "Subscribe to Family Access,
per month" page; nothing was paid. The test user was removed with
`delete_my_account()`. Not covered: the Google sign-up path (`/auth/complete`).
Guard: `lib/plan-intent.test.ts`.

**2026-11-29 — Schools list: a Filters panel replaces the row of dropdowns; choices are remembered (branch `claude/schools-filters-panel`; no migration).**
Niran's run list, fix 5. The Division, Region and Academics dropdowns are
gone from the filter bar. In their place: one "Filters" button (with a count
of active filters) that opens a side panel (`SchoolsFiltersPanel`, the shared
`Drawer`) where each choice is a row of buttons, a "Reset filters" link and
a "Show N programs" button. Every active choice shows as a removable pill
beside the button, with "Clear all" for two or more, so nothing is filtered
silently. The gender toggle, search, fit chips and Sort are unchanged. The
choices persist through the existing `seeded.schools.filters` localStorage
write, checked in the browser on staging: D1 + Southeast survived a reload.
Guard: `lib/schools-filters-panel.test.ts`.

**2026-11-29 — Schools list: an Openings column, "2 leaving", from the checked roster's class counts (branch `claude/schools-list-openings`; no migration).**
Niran's run list, fix 4. `mergeCatalog` now carries `School.leaving`
(`leavingFor`, lib/catalog/programs.ts): the players in their final season
on the current season's checked roster, from `program_class_counts` — the
same grad-year math as the school page's seniors line. The cell reads
"N leaving" (a real 0 reads "0 leaving"); its hover title names the season
and the date the roster was read, says it is a count and not a promise of a
spot, and flags unreadable class labels. Blank where there is no class data:
no players listed, every label unreadable, a roster from an earlier season,
or a legacy team with no checked roster. On production all 202 imported
programs have current-season class data. Fit is untouched. Tests:
`lib/catalog/programs.test.ts`, `lib/catalog/merge.test.ts`.

**2026-11-29 — A team whose floor and top share a whole number reads "Team 8.xx", not "Team 8.xx–8.xx" (branch `claude/team-range-same-whole`; no migration).**
Niran's run list, fix 3. The school page's range caption, `rangeCaption`,
`fitComparisonSentence` and the pre-auth table built "floor–top" by hand
from two `formatTeamUtr` calls, so a tight roster printed the same banded
number twice. They all go through `formatTeamUtrRange` now, which prints
the number once when both ends band the same. Nothing exact prints; fit is
untouched. Guard: `lib/fit-words.test.ts`.

**2026-11-29 — Schools list: an untracked Academics or Data cell is left blank (branch `claude/schools-list-blank-untracked`; no migration).**
Niran's run list, fix 2. The Academics cell printed "Not tracked" for every
sheet program without a U.S. News rank, and the Data cell printed "Not
tracked" for every team without a checked roster. Both cells are now empty
in that case (`schoolsListAcademicsCell`, and the Data chip renders only for
a `utrRange`). The column headers, the Academics filter, the school page and
fit are unchanged. Guard: `lib/school-academics.test.ts`.

**2026-11-29 — Range bar tooltip and school-page sentence: an unchecked team's estimates read "est. 10.5" (branch `claude/estimate-tooltip-sentence`; no migration).**
After PR #72 the Schools list said "Team est. 10.5", but the range bar's
hover tooltip still said "Floor 9.xx · Average 10.xx · Top of range 11.xx"
and `fitComparisonSentence` on the school page still said "estimated range
(floor 9.xx, middle 10.xx)" for a team with no checked roster. Both now use
`formatTeamEstimate`: "Floor est. 9.5 · Average est. 10.5 · Top of range
est. 11.5" and "estimated range (floor est. 9.0, middle est. 10.2)". The
range bar names its unchecked lines `estimatedFloor/Middle/Top` (null for a
checked team), which the `lib/fit-words.test.ts` guard allows and pins to
`checked ? null : low/median/high`. A checked team's tooltip and sentence
are unchanged; fit labels and fit math untouched.

**2026-11-29 — Schools list: an unchecked team's estimate prints as "Team est. 10.5" (branch `claude/schools-list-team-estimate`; no migration).**
Teams with no checked roster showed "Team 10.xx", banded like a roster
number. Those numbers are the legacy catalog's own estimates
(`avgRosterUTR` / `minCompetitiveUTR`, "Unverified estimate"), no player's
rating, so the banding dressed a guess as a read figure. New
`formatTeamEstimate` (`lib/utils.ts`) prints an estimate to one decimal;
`schoolsListTeamLine` uses it with an "est." label for a school with no
`utrRange`, and the compare drawer's two "(est.)" rows print the same way.
Checked teams are unchanged: "Team avg 10.60" from `team_ranges.mean`, and a
checked roster with no stored mean keeps its median as a whole number. Fit
labels and fit math untouched. `lib/fit-words.test.ts` covers both lines and
allows `formatTeamEstimate` only on the two legacy estimate fields, never a
checked floor/middle/top/mean or a player's rating.

**2026-11-29 — Schools list rows cut to name, fit label and one team line (branch `claude/schools-list-one-line`).**
Niran: too much small text under each school. Each row now shows the name,
the fit label and one 14px line under the bar: "Team avg 13.07" for a
checked roster, "Team 12.xx" for an estimate (`lib/fit-copy.ts`
`schoolsListTeamLine`). The "You 11.50 by summer 2027, plan · team
12.xx–13.xx · average 13.07" caption and the "D1 · CA" sub-line are gone
from the row; the same facts stay in the bar's tooltip (hover or tap; it now
opens for a visitor with no rating, the "You" line only with one), the
name's hover title and the school page. `RangeBar` gained `captionClassName`.
Other screens' captions are unchanged.

**2026-11-29 — Collapsed sidebar: centre the logo (`claude/collapsed-sidebar-align`; no migration).**
In the 76px collapsed panel the Seeded mark sat at x=11 while the expand
chevron, the ⌘K search, the five primary icons, the two Tools icons and the
avatar were all centred at x=38: the logo link spans the panel (`flex-1`) but
left-aligned its content. One class, `justify-center` when collapsed, puts the
mark on the shared line; measured in the dev preview (`/dev/sidebar-preview`)
before and after, with the nav icons already pitched evenly at 46px. The
expanded sidebar's class list, mark (x=16) and wordmark (x=48) are unchanged.
One file: `components/seeded/layout/sidebar.tsx`.

**2026-11-29 — The exact team average is shown again (migration 056 `team_ranges.mean`; staging, then production 14:50 UTC on Niran's go; PR #69).**
Niran's brief: show each team's exact UTR average, to two decimals, wherever
a team's level appears; players, floor and top stay whole numbers. The
stored `middle` turned out to be a median (the importer's inclusive 0.5
quantile), not a mean, so a `mean` column was added and backfilled from the
reliable `program_roster` ratings of each program's current range: all 202
equal the sheet's "Team Avg UTR (reliable only)" to the cent (counts and
medians match too; four means sit below the lower quartile, a real outlier
effect). The average prints through `formatTeamAverage` on the Schools list
caption and compare table, the school page tile, caption, tooltip and range
note, Plan's target list and the pre-auth table; the importer writes the
column from now on. Fit is unchanged (floor and median). Guard:
`lib/fit-words.test.ts` allows a `mean` argument only and still fails an
exact floor, top, middle or player rating. Detail: HANDOFF §J Step 32.

**2026-11-29 — 139 programs imported to production, and the Long shot rule for players without a history (direct to `main`; data only, no migration).**
On Niran's written go, which set aside the branch/PR rule for this run, the
sheet's 139 usable programs were imported in SQL units to staging first and
then production, each table verified by count and an md5 over its rows that
matched the local file and staging byte for byte: 202 programs in 10
conferences, 739 class-count rows, 202 current ranges, 202 Program Info rows,
1,842 roster players (1,748 rated, 0 hometowns), 506 staff (394 emails). The
20 held teams were skipped (19 under 5 reliable ratings, Pittsburgh women no
roster). Production checks after the load: `utr` and `hometown` refused for
`anon` and `authenticated`, `program_roster_page()` integers only. Backup:
schema `backup_import_20261129` on production plus
`~/seeded-data/backups/prod-2026-11-29/`. Same commit: `classifySchoolFit`
gives a player with fewer than three logged ratings the Long shot test with
the 1.5-a-year planning cap as their pace (DECISIONS 2026-11-29). Detail:
HANDOFF §J Step 31.

**2026-11-28 — Migration 055 on production, then PR #65 merged (`claude/record-055-production`; docs only).**
Niran gave the go and ran 055 in the production SQL editor
(ledger `20261128005638`), after a fresh backup
(`prod-20261127-1625-pre055.dump`) and a pre-flight showing the ledger ended
at 054. Verified as `anon` and `authenticated`: `utr`, `hometown`, `*`, a
`utr` filter and a `utr` sort are all 42501 in SQL and 401 through
PostgREST; `program_roster_page()` returns integers only (587 players, 63
programs, 3..15); 0 hometowns left. Fingerprint: only functions, function
grants and table grants moved. PR #65 merged at once (`c7a40b4`), and
production served it about two minutes later with the Vanderbilt roster in
whole numbers. Detail: HANDOFF §J Step 30.

**2026-11-27 — Roster ratings locked in the database (`claude/roster-utr-lockdown`; migration 055, staging only).**
054 granted `anon`/`authenticated` SELECT on every column of `program_roster`,
so the exact `utr` and old hometowns were readable through the REST API
(staging: 27 of 27 rows, as anon). 055 revokes the table grant, grants seven
columns back (no `utr`, no `hometown`), nulls `hometown`, and adds the SECURITY
DEFINER `program_roster_page(p_slug)` that returns `floor(utr)::int` only;
`lib/db/roster.ts` reads through it. Verified on staging as anon and
authenticated in rolled-back transactions and through PostgREST: `select=utr`,
`hometown`, `*`, `utr=gt.12` and `order=utr.desc` all 42501; the function
returns integers only. Fingerprint: only functions, function grants and table
grants moved. Also fixed: PR #64 left the roster importer's insert selecting 9
columns into 8 (`table "v" has 8 columns available but 9 columns specified` on
staging), so a roster import would have failed. Guard:
`lib/db/roster-private-ratings.test.ts`. Production NOT migrated; Niran's go,
HANDOFF §J Step 30. Evidence: `~/seeded-evidence/roster-utr-lockdown/`.

**2026-11-24 — Week tidy-up after the Cursor overnight run (`fix/week-polish`).**
Merged #59 (every production vercel.app name → seededtennis.com; checked first
that the Whop webhook and every external caller use seededtennis.com and that
there are no Vercel crons). An independent review of #54–#60 found no blocking
defect and 8 LOW ones; fixed: the coach email now says "an opponent I logged
at UTR 10.05" (a coach read "(self-reported)" as the opponent's own claim);
`/api/matches` bounds the opponent UTR to 1–16.5 (a direct POST got 500); the
Tournament checker refuses a cost over $50,000 at the field instead of in the
"Add to my events" drawer; the landing says a range is a hand check of the
roster against UTR profiles; the redirect covers the two other production
vercel.app names with escaped dots. Checked and left: no production
tournament entry exceeds the new limits (0 rows), so no saved row became
uneditable. The stray nested clone in the repo root was moved out (it doubled
every test run). Gate: 170 files / 2,744 tests, both time zones, clean build.

**2026-11-24 — The vercel.app alias moves to seededtennis.com
(`cursor-night/vercel-app-host-redirect`; config only, no migration; left
for Niran to merge because it touches the sign-in path).** `www` and `http`
already redirect to `https://seededtennis.com`, but
`seeded-tennis.vercel.app` served the whole site (200), so a Google sign-in
could start there and ask Supabase to come back to a callback not on its
allow-list — the 2026-11-21 failure. `next.config.mjs` now sends every page
on that host to the same path on seededtennis.com (temporary redirect);
Preview hosts are different names and unaffected.
`google-signin-paths.test.ts` pins the rule.

**2026-11-24 — Overnight findings recorded in TODO
(`cursor-night/todo-findings`; docs only).** The vercel.app alias serves the
whole site, so a Google sign-in can start on a host that may not be on
Supabase's allow-list (PR #59, left for Niran). 14 ACC ranges were corrected
by the 2026-11-23 re-import under the same "Roster checked" date. The full
staging roster load is extracted and ready to paste (outside the repo).

**2026-11-24 — Landing "How fit works" no longer calls every range an
estimate (`cursor-night/landing-fit-copy`; copy only, no migration).** Its
first line still read "Each team has an estimated UTR range, labelled as an
estimate wherever it appears", two days after 63 teams got a range from
their checked official roster. It now reads "Each team has a UTR range: from
its official roster where we've checked one (shown with the date), otherwise
our estimate, labelled as one." — the hero's rule. `honest-zero-state.test.ts`
pins it.

**2026-11-24 — Tournament entries: upper limits on cost, travel and distance
(`cursor-night/tournament-cost-limits`; no migration).** The family-budget
overflow fixed on 2026-11-21 (A5) had a twin: `tournament_entries.entry_cost`
and `travel_cost` are numeric(8,2), `travel_hours` numeric(5,2) and
`distance_miles` numeric(6,1) (read from production), but
`validateTournamentEntryInput` only refused negatives, so a huge number
passed and the database answered 22003 ("Try again" for ever). It now
refuses travel hours over 200, distance over 25,000 miles and either cost
over the $50,000 single-expense limit (`MAX_BUDGET_EXPENSE_USD`), with a
sentence naming the limit. `lib/db/events.test.ts` pins each limit under its
column.

**2026-11-24 — Coach email: an opponent's UTR is labelled self-reported
(`cursor-night/coach-email-opponent-utr`; no migration).** A logged win over
a higher-rated opponent went into the draft as "I beat a UTR 10.05
opponent" — a number the player typed into the match form, stated to a coach
with no label, while the player's own rating two sentences later carries
"(self-reported)". The phrase now comes from one tested helper,
`coachEmailWinPhrase` (lib/db/schools.ts): "beat an opponent rated UTR 10.05
(self-reported)", and still "picked up a win" without a real current UTR or
a higher-rated opponent. TODO §4 item moved to `archive/TODO_DONE.md`.

**2026-11-24 — The importer's SQL header says when it carries names
(`cursor-night/importer-header`; script only, no migration).** With
`--roster`, `scripts/import-utr-database.ts --emit-sql` writes every
official-roster player by name, but the file's first line still read "No
player names." (production's 2026-11-22 roster file says it). That line is
what a person checks before deciding where a file may go. It now reads
"CONTAINS REAL PLAYER NAMES (--roster): keep this file outside the repo."
whenever `--roster` is on, for both targets; `utr-database.test.ts` pins
both headers. The generated-types comment that said "No player names are
stored anywhere" now names 054's `program_roster`.

**2026-11-24 — Docs catch-up: 053 + 054 and the sheet sync are on production
(`cursor-night/docs-catchup`; docs only, no migration).** CLAUDE.md "Current
state", MASTER_ROADMAP status and NEXT 10 #2, HANDOFF §J Step 28 (053, now
marked run) and a new Step 29 (054), TODO §5, DATA_QUALITY (coach names and
published emails ARE imported, into `program_staff`), TECHNICAL_ARCHITECTURE
and DATABASE_SPEC still said 052/051 was the latest and the sync was
staging-only. Re-checked read-only before writing: production's ledger ends
at `054_program_roster_and_staff` (56 rows); 63 programs, 63 with a range,
43 details rows, 587 roster rows across 63 programs, 141 staff; all three
new tables RLS on with one public SELECT policy and `anon`/`authenticated`
SELECT only. Staging: 242 programs, 3 official rosters (27 players, 9 staff).
Return point for the night's changes: tag `pre-cursor-2026-11-24` (`83da8b2`).

**2026-11-23 — PR #52 merged and live: eight UI fixes, colour directions, school
logos (Herdy; on Niran's go; no migration).** One commit carried the three
pieces described in the next three entries, which were written before the
merge. `verify` passed on the PR and on `main`. Checked on seededtennis.com the
same day. Signed out and read-only, 19 of 19 in Edge and in Safari's engine: 28
page loads without an error, no full-page redraw in 30, the 11 logos load on
/schools, and opening, framing, fetching or embedding a logo's address is
refused on Vercel too. The eight fixes on the live pages with a made-up session
and every data call answered locally, nothing sent to the backend: 44 of 44 in
Edge. Still open: the trademark check, the public repository (the logo files
can be downloaded from GitHub) and the "not affiliated" line
(`SCHOOL_LOGOS.md`).

**2026-11-23 — School logos (Herdy; `herdy-logos`, not merged; no
migration).** The school tile shows a logo where Wikimedia Commons has a
public-domain vector, with the initials underneath (`SCHOOL_LOGOS.md`): 11 of
37 schools. 22 more have such a file, but the file server kept answering "too
many requests" to a slow, obedient script that day, so they were left; 4 have
none. Copying is made awkward, not blocked; checked in Edge and in Safari's
engine.

**2026-11-23 — Colour directions (Herdy; `herdy-colours`, not merged; no
migration).** Three palettes (Blue Court, Red Clay, Club Lawn) as token sets
in `app/palettes.css`, applied only by a preview build; Blue Court picked to
show Niran. Every signed-in screen was rendered in it with a stubbed network
and a made-up player and parent, no account: 73 screens in light and dark at
375 and 1440, 0 contrast failures; 11 of the pages again in Safari's engine,
0 there too. Fixed in the palette: a leftover green gradient, a range bar
under 3:1 and a blue-tinted grey in dark mode.

**2026-11-23 — Eight older UI issues fixed (Herdy; its own commit, not merged;
no migration).** Found while rendering every signed-in screen with a stubbed
network and a made-up player and parent, no account. (1) The /schools compare
bar sat under the phone tab bar, so "Compare side by side" could not be
tapped; (2) a parent's confirm-email card covered the same button, so the card
now publishes its height and the bar sits above it. (3) React error 418
redrew the page: 61 of 400 signed-in and 11 of 160 signed-out loads on a busy
machine. Cause: the page reached AppShell as a payload chunk that had not
landed, directly inside a `<div>`, and React replayed that `<div>` while
hydrating without stepping back out of it. The page now sits behind a
component (`PageSlot`): 0 of 560. (4) Delete account, Send a note, Edit budget
and Add expense used `bg-ink/50`, which is near-white in dark mode. (5) The
cost calculator's pill was white on a gradient (2.1:1 to 2.5:1 in dark mode)
and its cards were glass; the folder was outside the design-system guard and
is now inside. (6) "Recovery" and "Mental work" were nearly the same grey.
(7) `bg-subtle` is not a token: five boxes had no background. (8) The hero
ball's seams were light ink on lime in dark mode. Each was checked in Edge
on a production build, all but (3) also in Safari's engine, and each guard was
proved by putting the old bug back (13 of 13 caught).

**2026-11-22 — Overnight run: every open branch merged, Herdy's action items
done (PRs #36–#45, `chore/dead-code`, `chore/docs-organize`; migration 052 on
production).** #36 UTR database import (also run against production after a
backup; `NEXT_PUBLIC_CATALOG_PHASE1_ENABLED=true` on Vercel Production). #26
052 applied to production after a backup, probe 35/35, then merged. #37
Herdy's `herdy-work` (archived as tag `archive/herdy-work`) merged with main's
review fixes kept. #38 clean deploys. #39 Google sign-in + profile form.
#40 `.ics` Add to calendar. #41–#45 active nav, clickable affordances,
percent change, one fit pill (an independent review caught a legend that
claimed imported quartile ranges feed bands — they don't yet; the wording
says "estimated floor/average" and a test pins it), landing/logo. Every
merge was followed by a production deploy check (all key routes 200, no
runtime errors). Branches were archived as `archive/<name>` tags and deleted.

**2026-11-22 — Dead-code sweep (branch `chore/dead-code`; no migration, no
behaviour change).** `knip.json` + `npm run deadcode` added. Removed: 11 unused
exports (the five unused `Card*` sub-components, `seededLede`,
`GROWTH_ESTIMATE_CHIP`, `D3_UNOFFICIAL_VISITS_UNRESTRICTED`,
`PARENT_CONSENT_POLICY_NOTE`, `BILLING_INTERVALS`, the deprecated
`WHOP_PLAN_IDS` object — the legacy plans still resolve via `tierForPlanId`),
28 module-private constants/functions un-exported, and the five unreferenced
photos in `public/images/` (~2.7 MB). Kept on purpose and still reported by
knip: `components/seeded/ui/card.tsx` / `pill.tsx` (SeededCard/Pill migration
is open), exports a guard test or doc names, the fit barrel's exports
(`lib/fit/__split-manifest.json`), and unused exported *types*.

## Snapshot — `docs/MASTER_ROADMAP.md` as it stood on 2026-11-22

Moved here verbatim on 2026-11-22 (branch `chore/docs-organize`, from
`main` @ `00ba20f`), when `MASTER_ROADMAP.md` was cut down to its current
section. Nothing below was edited. Its own "Executive status" is already
newest first and its top entry (2026-11-22, design polish round 1) is the
newest entry in this file; the P0–P3 lists and task tables are the
2026-11-10 audit with each outcome marked inline; its "NEXT 10 TASKS" at the
end is the list the current one replaced. The history of these lines
before the move is `git log -p -- docs/MASTER_ROADMAP.md`.

---

# Seeded — MASTER ROADMAP

> The command center. Read `/CLAUDE.md` first, then this file. Every task
> below was found by inspecting the code, the live Supabase project
> (`tfpjssmhiptbwigarxpx`), Vercel, and the running app on `localhost:3000`
> on **2026-11-10**. Where something was confirmed live, it says so.
>
> Rule: when you finish, discover, or change anything, update this file in
> the same commit. A task is COMPLETE only when it is implemented, tested,
> integrated, reviewed, documented, and production-safe.

---

**How to read this file (2026-11-20).** *Executive status* below is a
dated log, newest first — the top entry is current. **NEXT 10 TASKS** at the
very end is the current plan. Everything between them (scores, P0–P3 lists,
task tables) is the 2026-11-10 audit's task list with each item's outcome
marked inline; treat it as the record of how V1 was made safe, not as the
open list. Open items live in NEXT 10 and `docs/TODO.md`.

## Executive status

**2026-11-22 — Design polish round 1 (branch `herdy-work`, from the 22 Nov
consult; no migration, no setting, palette unchanged).** Fit badges get an
icon per band; the sidebar's active item gets a green left bar and the
tennis-ball mark replaces the lime dot; the phone tab bar marks the active
tab; yearly pricing shows twelve monthly payments struck through, derived
from `TIER_PRICE_USD`; the family UTR tile shows the percent beside the
change (`formatUtrPercentChange`); landing feature cards get tinted icon
tiles and shorter copy; school rows and the school header get an initials
tile. Reference: Figma "WD — NiranRamprasad — Seeded" (DECISIONS 2026-11-22).
Open from that file: SeededCard/Pill primitives and their migration, the
copy cuts in `docs/COPY_CUTS.md`, signup field order, the family page, the
sample-report header when signed in, section motion, a visual check.
Merged with `main` on 2026-11-22 (design kept, main's review fixes kept):
Today's "UTR · Update" button keeps main's tone-aware track pill
(`onTrackPill`) and `doneThisWeekLine`; the chart note is main's one-vocabulary
`chartLegendSentence` in a `DataNote`, with the next checkpoint's value and
date (formerly the header chip) appended; the home hero keeps main's copy
naming all four bands; FitBadge keeps the band icon and main's `label`
override; the onboarding zero-state card keeps `rounded-card` and main's
`leadIsZeroSentence` logic.
Review of the merge (2026-11-22): /plan's collapsed what-if now says on its
summary when a moved slider is re-banding the rows; the family UTR tile says
"Needs two logged ratings to show a change." instead of "No change yet." for a
single rating; the struck yearly price is read as "12 months at the monthly
price", never "Was" (copy-honesty guard); landing feature cards lost a hover
lift they had without being links; the school-page initials tile is sm+ only
(320px overflow); "NC State" → "NCS"; the % helper rounds gains and losses
alike; the collapsed sidebar's home link and the phone tab bar's active tab are
named for screen readers.

**2026-11-21 — Parent-approval rule (migration 052, branch
`feat/parent-approval-rule`; P-015 / S-005). Built and probed on staging
2026-11-21; applied to PRODUCTION 2026-11-22 on Niran's go, after a fresh
backup, and the 35-case probe re-run there (rolled back).** Niran's decision: a player may approve only a
family's FIRST parent; once the family has a parent of its own, only such a
parent approves another parent (42501 `parent_approval_requires_parent`), and
only such a parent removes one (42501 `parents_only_remove_parent`). Player
joiners keep today's rule. "A parent of the family" is one helper,
`parent_acts_for_family(user, code)` = role parent AND home family
(`home_family_code()`, what `my_family_code()` answers) = code, used for the
approver, the "already has a parent" test and the removal target. An
independent review of the first version found a lockout — a parent approved
in A whose home is C counted as A's parent but can never act in A, so A
froze — and a race (remove ran its check outside 045's per-family lock);
both fixed before production, folded into the same 052 file. 043's email
proof, 045's cap and `profile_required`, 030's consent and 037's
account-holder rule are unchanged and in the same order. Probed on staging as
`authenticated`, 35/35 cases incl. the multi-family scenario (rolled back, 0
residue); the documented rollback was rehearsed inside an aborted
transaction (bodies byte-identical to pre-052, helper dropped, gap reopens). Client: `lib/db/family-join.ts` words both codes. Guard
`lib/db/parent-approval-rule.test.ts` (mutation-tested; pins the full bodies
of every helper the rule relies on). **Accepted residual
risk:** a player can still create a fake FIRST parent — which then gatekeeps
later parents and cannot be removed by a player. Follow-ups: production
(GO-SEQUENCE row 27, HANDOFF §J Step 27); the "approved by" line in Settings
→ Family; `deny_family_join()` still lets any member decline a pending
parent (TODO).

**2026-11-21 (night) — The owner's "College Tennis UTR Database" imported
(branch `feat/utr-database-import`, PR #36; no migration). Staging first;
PRODUCTION on 2026-11-22 on Niran's go (`--target production`, after a
backup): 35 programs, 135 class-count rows, 34 ranges, current ranges
checksum-identical to staging; `NEXT_PUBLIC_CATALOG_PHASE1_ENABLED=true` set
on Vercel production.** Mentor-meeting action item. `scripts/import-utr-database.ts` +
`lib/catalog/utr-database.ts` read the sheet's Teams and Players tabs (CSV
exports kept outside the repo) and write `programs`, class counts and the
first `hand_curated` `team_ranges`: staging went from 179 programs / 0
ranges to 214 / 34 (35 programs, 33 ACC + 2 SEC men; Pittsburgh women and
California women's range held — see DATA_QUALITY "Second source"). Rows on
staging checksum-identical to the importer's output. No player data stored
(test). The phase-1 section now renders on Vercel PREVIEW builds (they read
staging) and, with the flag, on production.
`legacy-match` learned UNC ("… at Chapel Hill"). Range rule (owner's
decision, same night): floor = lower quartile, middle = median, top =
highest, inclusive quartiles as in Google Sheets — see DATA_QUALITY. Still open
for the owner: UTR licensing, and replacing the 15 legacy estimates these
duplicate.

**2026-11-21 — Google sign-in shows the signed-in app without a refresh
(branch `fix/google-header-signin`; no migration, no setting).** Reported in
the 2026-11-21 review call: after "Continue with Google", a returning user
could land on /today under the public "Sign in" header until they refreshed.
`/auth/callback` (and `/auth/complete`, for a profile that already exists)
only navigated. The first `hydrate()` normally sees the session, but if it was
still in flight at navigation, or ended in "can't reach" on a transient
failure, the header stayed public — and PlayerProvider ignores a SIGNED_IN
while the tab shows nobody (`authEventAction`, by design). Now both pages load
the player and call `beginSession` before navigating, and `beginSession` is
authoritative: it marks the app hydrated, clears a connection error and
discards any in-flight `hydrate()` (`components/auth/oauth-landing.ts`, tested
in `oauth-landing.test.ts`). Not
verified with a real Google account by Claude (no disposable Google account
exists, and signing in as a real person is out of bounds) — Niran's one-click
check is in the PR.

**2026-11-21 — Final-check UI polish, PR B (branch `fix/ui-polish-b`; no
migration, no setting, no new route).** The Low items the final-check sweep
bucketed "B". Honest empty states from one pure module
(`lib/empty-state-copy.ts`): Today's pill is green only for a real count
("None of your 3 targets on track yet" otherwise) and "Done this week: no
matches logged yet"; Plan's record reads "Not tracked" until a win or loss
exists (no "0–0"); Outreach says "4 programs · no emails marked sent yet"
instead of three zeros, Researching cards no longer offer "Follow up in 14
days" (it set a reminder for an email that did not exist), and below 640px
the board's stages stack instead of scrolling off-screen. Coach email:
`coachEmailCountry()` — no "from US", "from Other" or bare codes. Plan
chart readout: a log's date always carries its year, and checkpoint labels
hide while the readout box is open (it covered "Jun '27 · 9.30" at 375).
Home: dark-mode UTR/GPA inputs get the card fill; "Example output" and the
button's example count only while the visitor has changed nothing
(`heroOutputNote` / `heroButtonLabel`); the zero state links to the fit
report; hero + meta name all four bands. Fit report rows print an estimate
with one decimal. Tournament checker: "Assumes ~3 matches at this level ·
$95 total" under cost per match; "Share with my coach" settles within 2 s
(`copyWithTimeout`) and the button says "Link copied". UTR dialog is a real
`<form>` (Enter saves). Budget table headers read Item / Fit / type, no
sideways scroll at 375; Add expense defaults to the first category shown.
School page (parent on Free): "Locked on Free", not "No UTR yet". A
signed-out visitor at the star cap is no longer told to upgrade "Free".
Settings → Profile no longer repeats the Privacy + data block. Pricing
table's feature column is wider on phones. Not done here, by design: the
estimate-vs-rating decimals ("5.5" beside "UTR 5.00" — the house format),
A15 (zod text in write routes PR A / PR E own), B10 (React #418, not
reproduced). Guards: `lib/empty-state-copy.test.ts`,
`lib/db/coach-email-country.test.ts`, `lib/star-limit.test.ts`, additions to
`lib/home-calculator.test.ts`, `lib/tournament-fit-share.test.ts`,
`plan-trajectory-values.test.ts`, `lib/honest-zero-state.test.ts`. Row by
row: `~/seeded-evidence/final-check/prB/SUMMARY.md`.

**2026-11-21 — Uptime schedule + the red Supabase check (final-check PR F,
branch `fix/uptime-f`; workflow and docs only).** (1) The hourly uptime
workflow had **never run on schedule**: merged 19:29 UTC with cron `:17`,
and by 21:50 UTC the only run was the 19:32 manual one (GitHub API,
`event=schedule` → 0 runs). GitHub sometimes does not register a new
workflow's schedule until the file changes again, so the cron is now
`23 * * * *` (still hourly); the file and TECHNICAL_ARCHITECTURE
"Monitoring" say the notification goes to whoever lands a change to the
cron line, and how to check that scheduled runs exist (about weekly) —
silence proves nothing. **Not proven until a scheduled run appears after
this merges.** (2) The red "Supabase Preview" check on every merge to
`main` is Supabase's GitHub integration on the PRODUCTION project trying to
deploy `supabase/migrations/` (its `main` branch entry is
`MIGRATIONS_FAILED`); it fails only because ledger versions are timestamps
and the files are `001_…`. Not a required check (only `verify` is).
DEPLOYMENT_CHECKLIST now says: leave it red, never rename files to make it
pass (that would auto-apply migrations to production on merge). Turning the
integration's deploy off is Niran's dashboard step (final-check
`prF/SUPABASE_CHECK.md`).

**2026-11-21 — Billing honesty (final-check PR E, #30, merged 2026-11-21, branch `fix/billing-e`;
no migration, no Whop/Vercel change).** (1) `/api/whop/checkout`: billing
not configured and plan not configured are **503**, not 500, with fixed
sentences that say nothing was charged (`lib/checkout-messages.ts`); on a
Vercel Preview — where `WHOP_API_KEY` is a production-only variable, so
this is the normal state — it says "Checkout is off on preview builds".
Whop answering without a URL is 502. (2) Every 400 from a JSON route is our
own sentence, never zod's default text ("Invalid input: expected object,
received null"): `lib/api-body.ts` `parseRequestBody()` passes zod 4 a
per-parse error map, so a schema-written message (`Unknown plan.`, `Type
DELETE to confirm.`) survives and anything else gets the route's fixed
fallback; it fails closed on zod-like wording. All 9 body-reading routes use
it. (3) `/pricing`: a failed Choose shows its sentence under THAT card's
button (was a banner at the top), and the client no longer surfaces a JSON
parser error from an HTML error page. (4) A18: the entries into
`/settings/billing` say "Plan and billing" / "Your plan and billing" instead
of promising "Manage billing" to someone who may not be the payer; the
not-payer state adds, as text only, where a payer's plan lives (an
unsynced purchase looks like a non-payer). B27: on a **Free** account the
Settings Account cards (player and parent) offer **See plans** (/pricing)
instead of a billing link with nothing behind it (`lib/billing-links.test.ts`).
**Review fix (same PR):** those cards keyed on the viewer's OWN tier, so a
parent whose family is unlocked by another member's Family plan saw "Plan:
Free · See plans", and /pricing then offered "Choose Family" — a second
Family checkout. `lib/plan-entry.ts` now decides from the tier AND
`my_family_has_tier('family')` (`loadFamilyPlanStatus`): that parent sees
"Included in your family's plan" and no button; /pricing disables Family
("Included in your family's plan") for any member of an unlocked family,
and `choose()` re-checks before calling the API. A player on Free in an
unlocked family keeps "See plans" (a Family plan does not raise their own
tier — 040's cap is `has_tier` on the caller's row) with a note that the
family tools are covered. Neither button shows until the tier (and on Free
the family's status) is known. Also: the 502 sentences live in
`lib/checkout-messages.ts` and say nothing was charged; Choose is
`aria-describedby` its inline error, which clears on the Monthly/Yearly
toggle; the body-reader guard catches `.json()` on any handler parameter
and `JSON.parse(… .text())` (webhook allow-listed, signed payload) and the
behaviour test's route list comes from the file walk; a test exercises the
per-parse error map alone (removing it fails a test). **Round 2:** the
second-Family guard is server-side too — `/api/whop/checkout` asks
`my_family_has_tier('family')` as the caller for a Family checkout and
answers **409** with the same sentence; an RPC error fails OPEN (logged
`whop.checkout.family_check_failed`) so the only purchase path never
disappears. `choose()` always re-reads the status fresh for Family; the
cached `family-plan-status` is dropped on sign-out / account change; the
"Included in your family's plan" button is `aria-disabled` (focusable,
inert), not natively disabled. Tests: `lib/checkout-family-guard.test.ts`
(409, first purchase unchanged, fail-open, Player never asks) and source
pins for the wiring in `lib/plan-entry.test.ts`. Two LOWs left in
`docs/TODO.md` (detector edge cases; Player offered to a Free parent).
Guards: `lib/api-body.test.ts`
(static: no `safeParse`/`.issues` in `app/`; behaviour: all 9 routes ×
7 garbage bodies; checkout 503s; webhook not-configured stays a fixed 500 so
Whop retries) and `lib/billing-view-render.test.tsx` (renders each
`/settings/billing` state: free → only `/pricing`; payer → plan name +
`TIER_PRICE_USD` price + only Whop portal links; not-payer → the sentence
and **no** link; unreachable → Try again). The $0 production checkout test
is written for Niran (final-check `prE/PROD_CHECKOUT_TEST.md`): production
checkout has still never been run end to end by us.

**2026-11-21 — Parents can verify with Google (final-check PR D; branch
`fix/parent-verify-google-d`; no migration, no setting, no env var).** Read-only
checks found production has not sent a magic-link/recovery email since
2026-10-22 and 0 profiles have `email_verified_at`, so a parent may never
receive 043's link (whether production has custom SMTP is not readable from
here). 043 already accepts a second proof — a Google identity whose VERIFIED
email equals the CURRENT auth email (`mark_email_verified()` and
`email_is_verified()`, re-read live on production: amr methods
`otp`/`magiclink` only, plus the Google-identity half). Production has 0
Google identities yet, so the linking half is unproven until Niran's test.
- Every parent verify prompt (join step, approve/consent card on Family and
  Settings → Family, the banner) gains a secondary **"Verify with Google
  instead"** with one line: it works when the Google account uses the same
  email address. Flag-guarded inside `GoogleVerifyButton` (auth-card.tsx),
  like `GoogleButton`. It remembers the return screen (and a join's code),
  remembers WHICH account asked, and Google returns to `/auth/verified` —
  the page the emailed link already uses — which runs the existing
  `mark_email_verified()`. No new redirect URL.
- If Google comes back as a DIFFERENT account (different address), the page
  signs it out through PlayerProvider and says why in plain English; a
  cancel says nothing changed. The database still decides; who must verify
  is unchanged.
- A failed "Send the link" now points to "Verify with Google instead"
  (`sendFailureMessage`) instead of only "try again".
- Review fixes (PR #29): the different-account path signs out with scope
  "local" only (PlayerProvider `signOutLocal`) and checks no session is left
  before saying so; the decision after the code exchange is the pure
  `verifiedActionFor()` / `verifiedScreenFor()`; a stale marker is ignored
  unless the session came from OAuth (JWT amr); a network blip on
  `mark_email_verified()` is "unreachable" with Try again, never "not
  confirmed"; `#error=` is read as well as `?error=`; the mismatch copy says a
  sign-in may have been created for that Google address and that a pending
  family code is lost. Mutation-checked (prD/mutation.txt).
- Review round 2: both sign-outs run one tested sequence
  (`lib/sign-out-steps.ts`: invalidate in-flight hydrate, reset, clear
  storage, forget user, then Supabase with the scope); "still signed in"
  offers Try again (local) instead of the menu's global sign-out; the
  session's OAuth-ness is mapped by the tested `verifiedSessionFrom()`
  (access-token amr, never app_metadata); an emailed link's own error
  (`otp_expired`) shows the link copy even with a leftover Google marker;
  `markEmailVerified()` is tested with a stubbed rpc.
- Tests: `lib/email-verify-google.test.ts` (return path, marker TTL,
  same/different account, error mapping, and a real render proving the
  option is empty unless the flag is exactly "true");
  `google-button-flag.test.ts` gains the new guard.
- Niran's dashboard steps (SMTP, redirect URLs, a real Google test,
  optional staging Google): `~/seeded-evidence/final-check/prD/STEPS.md`.

**2026-11-21 — Final-check PR A: known bugs A1–A5 (branch
`fix/known-bugs-a`; no migration, no env var, no setting).**
(A1) The Schools "Why this band" panel printed the what-if slider's value as
"You're 8.99 today" for a 8.20 player. `explainSchoolFit()` now only ever
gets TODAY's real rating (`useWhatIfUtr().todayUtr`, hasRealUtr-gated); the
what-if gets its own line, "You 8.99 by summer 2027, what-if at +1.50 a
year: …", with the year from the summer before senior year. Its "what would
move it" read returns nothing when today's rating is already past the line
(no "needs about -0.30 a year").
(A2) One school showed two unlabelled gaps (Plan from today's 8.20, the
school page and Schools list from the 8.7 summer estimate). Every gap and
rating beside a team line now goes through `lib/fit-copy.ts`
(`ratingBasisLabel` / `ratingWithBasis` / `teamGapSentence`) and says its
basis: "today", "by summer {year}, estimate" or "…, what-if". Plan's target
list now measures from the same rating its bands use (the fit report's),
so Plan and the school page print the same gap. The range-bar tooltip
(`youBasis`), the fit report's row captions and Plan's "Closest schools"
(which said "your current UTR" over gaps from the estimate) use it too.
(A3) The two chart legends gave green dashes two meanings. One vocabulary in
`lib/chart-legend.ts` — Logged (solid), Planning estimate (dotted), Your
plan (dashes + gold), Estimate at your own pace (grey dashes) — for both
legends and Plan's readout; /today's and /family's estimate lines are now
drawn dotted like /plan's so the legend is true.
(A4) The fit report's zero state: the lead is the homepage hero's own zero
sentence (`fitReportLead` → `nothingInRangeSentence`: catalogue count,
closest program, its gap, "(estimate)"); the "0 Target and 0 Likely" and
"0 today → 0" lines only render when non-zero; the tab opens on the first
non-empty band (`defaultFitTab`, Out of range when that is all); an empty
tab says what the band means (`emptyBandSentence`). "Today, 0 programs are
in range." now reads "Today, no program is in range."
(A5) Budget limits: season budget ≤ $250,000, one expense ≤ $50,000
(`lib/budget-limits.ts`; staging's columns are numeric(9,2) and
numeric(8,2)), enforced in both routes' zod schemas, `lib/db/family.ts` and
both forms, with a message naming the limit. On the five S-10 write routes a
permission refusal (a `DatabaseWriteError` with SQLSTATE 42501) is now HTTP
403 "You don't have permission to do that." (`clientWriteErrorStatus`), our
own validation sentence is 400, everything else stays a 500 with the
route's fallback — still fail-closed: no Postgres text reaches the client,
and a raw PostgrestError is not trusted. Tests: `lib/final-check-a.test.ts`,
`lib/budget-limits.test.ts`, new cases in `lib/api-logging.test.ts`; guards
in `lib/honest-zero-state.test.ts` and `plan-trajectory-values.test.ts`
updated to the new call sites and words. Also folded in from the sweep:
(B4) a blank budget total or expense cost no longer saves as $0 and closes
(`Number("")` is 0) — "Enter a budget amount." / "Enter a cost."; (B24)
/today's logged-only legend ("The line is the UTRs you've logged.") now
uses the same `chartLegendSentence` as every other case.
Verifier follow-up on PR #32: (M1) the screen wiring is now pure helpers in
`lib/fit-copy.ts` — `judgingRatingFor`, `todayRatingFor`, `whyBandGapLines`,
`targetRowGapSentence`, `schoolPageUtrRow`, `rangeCaption`,
`closestSchoolsMeasuredFrom`, `rangeBarYouLine` — unit-tested for the
what-if / estimate / today / sentinel cases; every screen's call is pinned;
19 wiring mutations (the verifier's nine and more) all fail the suite. (M2)
a 42501 on the five S-10 routes now reads its reason from the caller's own
profile (`lib/db/write-refusal.ts`, the training route's lookup):
consent-pending → "Your account can't save changes until a parent in your
family gives consent.", Free on outreach → "Tracking coach outreach is part
of the Player plan.", other RLS/trigger refusals → 403 "You don't have
permission to do that."; a GRANT/config fault ("permission denied for
function/table/schema …", matched server-side only) → the route's fallback
and 500. (LOW) a what-if below today's rating says so; no pace text once no
year remains; captions capitalise "Your player"; amount fields take a plain
decimal only ("$50", "1,000", "0x10", "1e5" → "Enter a valid cost." /
"Enter a valid budget amount."). Merged 2026-11-21 (#32).

**2026-11-21 — Sign-up checks and GA off the auth pages (final-check PR C,
branch `fix/signup-onboarding-c`; no migration, no setting).** (1) **A6:**
a bad email is caught on the email field itself — on blur, and before
step 1 of /signup or /parent-signup is left, and on the onboarding
"Save it with a free account" form (player and parent). The message names
the field ("Email: that address doesn't look right. Check it for a typo."),
the input gets `aria-invalid` and points at it with `aria-describedby`, and
focus moves to it. A server refusal of the address (`email_address_invalid`
/ `_not_authorized`, which until now arrived as an unnamed banner on step 3
of 3) sends the person back to step 1 with the message on the field.
Addresses are trimmed before they are sent (a pasted trailing space was
refused on the last step). Once a message shows, blur never clears it for
an empty field (that moved Continue out from under the pointer). Pure checks: `lib/signup-checks.ts`; hook:
`components/auth/email-field.ts`. (2) **A16:** /signup's name placeholders
describe the field ("First name and last initial" / "First and last name")
instead of reading like a person's name, and a birth year that is two or
more years from usual for the grade picked (e.g. 2008 with 10th grade)
gets a gentle, non-blocking hint. (3) **A7:** GA never loads on /login,
/signup, /parent-signup, /reset-password (and /parent-login), as on
/auth/* already — `GA_EXCLUDED_PATH_PREFIXES` in `lib/ga-privacy.ts`. A
client navigation onto one of them after gtag.js loaded on an earlier page
sets `ga-disable-<ID>` while the route RENDERS (`GaRuntime.guardPath`),
before Next pushes the history entry, so GA's own history listener cannot
count it either; `update()` re-enables only on an allowed page. Guards:
`lib/signup-checks.test.ts` (new) and `lib/ga-privacy.test.ts`, which now
walks `app/` and fails the build if an auth page route (login / signup /
password / auth / verify / callback …) is not excluded, or an excluded
prefix has no page. (4) **Found on the walk, fixed (pre-existing on main
d3bc348, so on production too): the onboarding sign-up never worked.** The
diagnostic's question card was a `<form>` and its save step rendered the
sign-up form — another `<form>` — inside it; React does not prevent a
submit from a nested form, so "Create free account" / "Create parent
account" did a native GET of `/onboarding`: the page reloaded, every answer
was lost, no request reached Supabase and no account was made. Reproduced on
local builds of main and of this branch; the card is now a `<div>` on the
save step (`QuestionShell`). Guard: `lib/onboarding-no-nested-form.test.ts`.
The fit report's own "Save your report" form was not nested and was not
affected. (5) **B20:** the summer before senior year now has one tense,
from the real date (`lib/senior-summer.ts`: upcoming before June 1,
"has started" until the Aug 1 school-year rollover, "has passed" after).
For the class of 2027 in November 2026 the onboarding result said "We'll
measure you at summer 2026", the report "has started", the school page
"has begun" beside "has already passed"; all four now say "has passed"
(result heading, report note, school page, Schools/Plan pace messages).
Wording only — the band logic is unchanged. Guard:
`lib/senior-summer.test.ts`; `lib/fit/__split-manifest.json`'s hash for
`diagnosticProjection` re-recorded (its note now comes from the helper).
**Review fixes (independent verifier on PR #33, same day; it confirmed the
nested-form bug on production):** the /signup send-back-to-step-1 is a
pure decision (`signupFailureSendBack`) plus an exact source pin on the
block that acts on it (disabling it used to pass); the nested-form guard
now walks every file in app/ and components/ that renders
`<DiagnosticSaveForm` or `<SignupFlow`, and their hosts up the tree, and
fails on any enclosing `<form>` or form-rendering component (wrapping the
fit report's save host used to pass); the B20 heading drops "so we measure
you at today's rating" when no UTR was given; punycode TLDs
(`.xn--p1ai`) are accepted; `signUp()`'s trim has its own test
(`lib/auth-signup-trim.test.ts`); the onboarding name hint gives no sample
name. All mutation-checked. `SUMMER_STARTED_NOTE` stays (pinned by the fit
split manifest and the barrel's export list).
Onboarding walks (player 14+, under-13 on /signup and
on /onboarding, parent) on the branch Preview: evidence and PASS/FAIL in
`~/seeded-evidence/final-check/prC/SUMMARY.md`.

**2026-11-21 — Monitoring, part 1 (P1-OPS-2 PARTIAL; branch
`feat/monitoring`; no migration, no new service, no env var).** Built only
from what already exists — Vercel runtime logs and GitHub Actions:
(1) `lib/server-log.ts`: `logServerError` / `logServerEvent` write one
sanitised JSON line (`level, event, route, message, code, context, ts`) —
first line of the message only, emails / JWTs / Bearer values / provider
keys / `api_secret=` / UUIDs / long tokens / Postgres DETAIL values
stripped, sensitive context keys redacted by name, never a stack or body.
Used at every `app/api` failure point (all 13 routes), the Whop webhook
(`whop.webhook.signature_invalid`, `.event_ignored`,
`.membership_unmatched`, `.sync_failed`, `.unhandled`, …), account
deletion (`account.deletion.failed`) and the GA4 purchase send
(`ga4.purchase.send_failed`). (2) `GET /api/health` → `{ ok, commit,
checks: { app, database } }`, no-store, anonymous; `database` = Supabase
Auth's public health endpoint (publishable key, 2 s timeout, per-instance
cache 30 s after a success and 5 s after a failure), 503 when it does not
answer. (3)
`.github/workflows/uptime.yml`: hourly (:17) + manual, curls `/` and
`/api/health`, fails unless both are 200 and health says `"ok": true`; a
failed scheduled run is reported only by GitHub's own Actions notification
to whoever last edited the cron line (~720 billed minutes/month once
private). (4) **S-10 fixed:** the five write routes that still sent raw
Postgres text now send their generic sentence (`DatabaseWriteError` +
`clientWriteErrorMessage`, `lib/db/write-error.ts`), fail-closed: only a
`UserFacingError` (our validation sentences) or 034's rate-limit / "Sign in
first." sentence (by SQLSTATE + exact wording) is shown; status codes
unchanged; the raw text goes to the log. Guards: `lib/server-log.test.ts`, `lib/health.test.ts`,
`lib/api-logging.test.ts` (no `console.*` in `app/api`, every answering
catch logs, no route sends `err.message`, health reads no table, workflow
stays hourly/secret-free) — 31 mutations, all caught. **Review fixes
(same day, independent verifier on PR #28):** three probes beat the first
S-10 guard (`e.message` under another name, `String(err)`, a raw `throw
error;` of a PostgrestError, which extends Error); `clientWriteErrorMessage`
now fails closed and the guard checks every caught-value name for
`.message`/`String()`/templates/concatenation/the object itself. Those
three probes (four variants) and 14 more new mutations fail the build; the
27 earlier mutations that still apply were re-run and are all caught. Also: logger input cut to 2,000 chars
before any regex; `name`/`ip`/`tel`/`uid`/`buyer` keys redacted as whole
words; E.164 phones stripped; health caches a failure only 5 s and the
workflow retries 10 s apart (job limit 4 min), so one blip no longer fails
the uptime run. **Still not done:**
no alert on a 5xx rate, webhook failure or deletion failure (logged, nobody
told), no error grouping, no roster-freshness check. The honest path to
alerts is a Vercel log drain or Sentry; both need an account/plan decision
from Niran.

**2026-11-21 — `lib/fit.ts` split (branch `refactor/fit-split`; pure move,
no behaviour change, no migration, NEXT 10 item 8's first file).** The
1,345-line fit engine is now `lib/fit/pace.ts` (the planning pace cap,
logged pace), `projection.ts` (`recruitingTimeUtr` and the chart paths),
`goal.ts` (the plan goal and its pace banner), `bands.ts` (`buildFitReport`,
what is read off the report) and `diagnostic.ts` (onboarding). `lib/fit.ts`
only re-exports the same 56 names (39 values, 17 types), so no importer
changed; imports run one way (pace → projection → goal/bands → diagnostic).
Proof: before anything moved, all 62 top-level statements of the original
were hashed with their leading comments into
`lib/fit/__split-manifest.json`; `lib/fit-split-purity.test.ts` asserts each
is byte-identical in exactly one new file, nothing else is declared, the
barrel's export list (source and loaded module) is the original's, no
cycles, and nothing imports `lib/fit/*` directly. That test is a snapshot:
changing a fit declaration on purpose means re-recording it
(`FIT_SPLIT_MANIFEST_FROM=engine`, see the test). The guards that read or
allow-listed `lib/fit.ts` (fit-single-source, projection-single-source,
pace-honesty, plan-goal) now use `FIT_ENGINE_FILES`
(`lib/fit/engine-files.ts`), each mutation-tested against the moved code and
against a new file outside the set.

**2026-11-21 — Honest zero state and pace copy (PR fix/honest-zero-state;
no migration, copy and zero-state logic only; audit A-001/002/005/006/007/
008/022/035).** The homepage card no longer shows "0 / 0 / 0" or "See my —
schools": its button says "See my N Target and Likely schools" (Target +
Likely, FitReport.inRange's meaning), and with nothing in range it says
"None of our {N} programs are in range at {UTR} yet. Closest: {school}, about
+{gap} away (estimate)." with "See all programs" (N = the gender's catalogue
length; closest = smallest gap from today's UTR to a program's estimated
floor, programs without a range skipped; nothing without a real UTR). The fit
report leads with "Today, n programs are in range. If you gain about {pace}
UTR a year ({source}), that could be m by summer {year}." (pace =
report.utr.planningPacePerYear, m = recruitingInRange — no second
projection). "Most players improve 0.5–1.5 a year" is gone everywhere
(`PLANNING_RULE_SENTENCE`: "We plan with at most 1.5 UTR a year. That's our
planning rule, not a measured average."); a goal needing within 0.05/yr of
the cap is an amber "stretch", red only above 1.55; "Gap to team average
+0.3" reads "0.3 below the team average"; "Takes 60 seconds" → "about 90";
home subhead and meta description name "our estimated range for {N} college
teams" (counted). Pure builders in `lib/fit-copy.ts`, tested in
`lib/honest-zero-state.test.ts`; four new `lib/copy-honesty.test.ts` guards,
each mutation-tested. **Verifier follow-up (same day):** the card now counts
TODAY (button and tiles) with a labelled "By summer {year}, est.: N" line only
when higher, and says "UTRs run from 1.00 to 16.50" for a typed 25; the zero
sentence names the gender ("31 women's programs"); the headline's parenthesis
says where the pace came from ("your pace so far" / "our planning limit" /
"our default assumption"); `teamLineRelation(rating, line, …)` says "at" only
when equal (8.06 vs 8.1 is "0.04 below the team floor", matching the chip),
with every call site pinned by a test; "typical growth/pace" is now "our
default assumption of 1.0 UTR a year" and guarded; the next-band line uses
the goal banner's "a stretch" wording for 1.45–1.55. **Round 2:** a parent
reads "(your player's pace so far)"; a stretch-band pace is no longer
`unreachable` (no "won't realistically close" / "Consider instead" beside "a
stretch"); /plan's target list says "0.3 below the team average" instead of
"+0.3 to their roster average"; the upside reads "…you'd reach 8.90, but we
plan with 8.10. We plan with at most 1.5 UTR a year. That's our planning
rule, not a measured average."

**2026-11-21 — /plan chart readout fixed (PR fix/chart-hover; no migration).**
Hovering past "Now" on `PlanTrajectoryChart` stuck the dot at the last logged
value (the readout clamped every date to the last log), and the crosshair
drifted when the SVG scaled because the pointer offset was CSS pixels, not
viewBox units. The readout now reads each line where it is drawn
(`components/seeded/roadmap/plan-trajectory-values.ts`): Logged only from the
first log to the last and never after today; Plan along the dashed line and
nowhere past the last checkpoint (no goal → no Plan row); Estimate with its
band along `projectionPath`. Pointer events with `touch-action: pan-y`; the
chart is focusable (arrows step a month, Home/End, Escape) with an
`aria-live` readout. Guard `plan-trajectory-values.test.ts` (mutation-tested:
dropped scale factor, Logged past today, sticky last log, plan extrapolated
or held past its last checkpoint). Screenshots (375/1440, light/dark,
fake fixture) in `~/seeded-evidence/sat-prereview/pr3-chart/`.
After review: Logged now shows only a real entry (the latest log on or
before the date, with its own date, dot on that entry — never an
interpolated rating); the row is "Planning estimate", distinct from the
upside line's "Estimate"; the chart is `role="group"` +
`aria-roledescription="chart"`, announcing on keyboard steps only; series,
paths and dots all come from the helper module.

**2026-11-21 — Google Analytics kept, made safe (PR-GA-PRIVACY, branch
`fix/ga-privacy`; no migration).** Audit A-201: every page view sent
`pathname?query`, and the homepage calculator keeps UTR, GPA, grad year and
gender in the query — so the policy's "not given ... any of your tennis data"
was false. GA now gets the path only (page_path, page_location and
page_referrer all built in `lib/ga-privacy.ts`; config `send_page_view:false`,
no Google signals / ad personalization). Nothing from Google is injected
until `shouldLoadGa()` says yes: never on `/auth/*`, never for a signed-in
account whose consent_status is `pending` or `granted` (under 13 by 030's
rule), never while the session or consent check is unknown, never under
`navigator.webdriver` or with localStorage `seeded.internal=1`
(`?seeded_internal=1` sets it, `=0` clears it; the param is stripped from the
URL). Once loaded, a later "no" sets `ga-disable-<ID>`. The Whop webhook's
GA4 purchase event now sends plan + price + currency only (it sent the Whop
membership id as transaction_id) with a random client_id per event. A-033:
sign-out and account deletion clear every `seeded.*` localStorage key except
the theme keys and `seeded.internal` (`lib/local-storage-cleanup.ts`), and
drop the cached consent answer. Guards `lib/ga-privacy.test.ts` (mutation-
tested, 16 mutations) and `lib/local-storage-cleanup.test.ts`. Proposed
policy wording for the lawyer: `docs/legal/proposed-policy-edits.md` (not
live). **Follow-up commit (independent verifier, same day):** the gtag
work moved into `lib/ga-runtime.ts`, driven by the guard with a fake window
that reads back every argument gtag receives (the first version's
source-scan of the component let three wiring mutations through); the
consent cache is keyed per user id (`myConsentStateKey(userId)`), and
PlayerProvider listens to `onAuthStateChange` so a sign-out or account
switch in another tab reaches this one; an account with no birth year on
record is treated as unknown (no GA); `?seeded_internal=1` applies on the
current path; sign-out also clears `seeded.*` sessionStorage (the
onboarding answers). **Not closed by code (HIGH): GA4 enhanced measurement**
(history-change page views, outbound clicks with `link_url`, site search,
form interactions, file downloads) can still send the full address, and the
homepage calculator still puts its answers in the `/onboarding?utr=…` URL —
the code sets path-only `page_location`/`page_referrer` before every
page_view, which covers only what gtag builds from set values. Owner step
below; taking the answers out of the URL is a follow-up.
**Round 2 (verifier):** the per-user key had regressed Google sign-up
(userId left null after `/auth/complete`, so no consent-pending screen for an
under-13 and every star refused "still loading"). Fixed: `beginSession()`
records the session's id, `hydrate()` keeps a live session's id when there
is no profile row yet, and a signed-in tab with no id looks it up (retries).
The identity rules and the `onAuthStateChange` decision are pure
(`lib/session-identity.ts`, guard `lib/session-identity.test.ts`); only a
sign-out elsewhere clears storage. Settings → Family refreshes the consent
cache by matcher after leaving (the bare key matched nothing). A live
session not yet signed in counts as unknown for GA; `page_referrer` is
always sent (empty when unusable); the sidebar-collapsed preference
survives sign-out like the theme.

**2026-11-21 — The raw roster file is out of the repo (PR-ROSTER, Niran's
decision; no migration, no app change).** `docs/data/official_rosters_2026-27.tsv`
(one row per student, ~1,900 real names and hometowns) is replaced by
`docs/data/roster_counts_2026-27.tsv`: one row per team, counts per
graduating class and a total, no names/hometowns/notes. The owner keeps the
raw file outside the repo in `~/seeded-private/` (chmod 600); `.gitignore`
blocks `official_rosters_*` and `seeded-private/`. `scripts/aggregate-rosters.ts`
builds the aggregate and refuses to write unless the round trip is exact and
no personal value appears (any non-team cell, or a word of a player's name;
row-error reasons and odd class labels are redacted); the reader refuses
hand edits (missing or repeated row counts, impossible class years, totals
or labels that do not add up, junk in not-retrieved rows); the importer reads either format (same 179 teams,
10 not retrieved, 1,947 source rows; the generated report changed only its
file name). Guard `lib/catalog/roster-counts.test.ts` (strict reader, no
per-player header in any tracked .tsv/.csv, no tracked `official_rosters_*`;
mutation-tested); the raw file's tests run only where it exists. Git history
(from `f6b0ef1`) still holds the raw file, and `demo/reviewer-preview` still
has it until that branch is deleted — purge is an open owner decision (TODO).

**2026-11-21 — Migration 051 ON PRODUCTION (03:18 UTC, Niran's go; ledger
53).** Backup `~/seeded-backups/prod-20261120-2217-pre051.dump`; 0 pending
accounts at pre-flight; `probe-051.sql` identical on staging and production
(`~/seeded-evidence/review-ready/r17-051/`). Niran also decided (build after
the review, DECISIONS 2026-11-21): a player may approve only a family's
first parent, then only approved parents approve parents, with "approved
by" in Settings → Family; and the Whop re-check after checkout comes back
as a backup to the webhook. **Written 2026-11-20 (night), staging first:** The R9 sweep found a pending-consent under-13 could save target
schools: 030's own-row carve-out on `profiles` covered every column. 051 adds
a BEFORE UPDATE trigger refusing tennis/recruiting columns while
`account_active()` is false; probed on staging (refused 42501 for targets,
UTR and the upsert path; rename and unchanged re-save still allowed; active
players unaffected); rollback rehearsed. Guard
`lib/db/pending-consent-profile.test.ts`. GO-SEQUENCE row 26.

**2026-11-21 (Saturday) — docs/truth-pass (docs and comments only).**
Stale facts re-checked against evidence: test counts from a fresh run
(121 files / 1,816 tests); migration 048 is on production (empty, flag
off) in TECHNICAL_ARCHITECTURE; the `currentUTR` refactor is 139 uses in
38 non-test files, not "79 sites"; DECISIONS no longer claims `/dashboard`
keeps the checkout query (it drops it); DATA_QUALITY never says "Verified"
for a range (a range shows its source and date); next.config.mjs no longer says middleware
is the maintenance page (no middleware.ts exists), nor do MASTER_ROADMAP
and TODO; QA_CHECKLIST's test count is current. Recorded Niran's
decisions: keep GA with privacy guards (to be built in `fix/ga-privacy`), UI revamp now (screen by screen),
migration numbers at PR open, D-160–D-163 design system adopted.

**2026-11-20 (night) — Review-ready run: summary.** Merged to `main`, each
after CI `verify`, a Vercel Preview smoke test, an independent verifier
(no open HIGH) and the full local gate, then checked live (routes 200, 0
runtime errors, client on production Supabase): #13 migration 050
(parent-only budget, on production 23:20 UTC), #14 code quality, #15 docs,
#9 catalog phase 1 (048 on production 23:55 UTC; flag off), #16 visual
polish, #18 sweep fixes, #19 Legacy design deleted, plus this docs PR.
Production ledger 52. Open: #17 (migration 051, needs Niran's go). Tests:
119 files / 1,766. Report: `~/seeded-evidence/review-ready/REPORT.md`.


**2026-11-20 night — PR-LEGACY (`chore/delete-legacy-theme`; no
migration, no visual change to Seeded).** P1-UX-2 done: the opt-in Legacy
design is deleted — its home, pricing, settings, contact/terms/parents/
how-it-works, /today, /plan, /outreach, /family and tournament-fit branches,
its nav, sidebar and four-column footer, the nine `data-theme` palettes, the
palette picker and `ThemeProvider`, the Legacy/Seeded switch
(`DesignSystemId`, `html[data-design]`), the "Legacy theme" pill in Settings →
Appearance (now Light / Dark / Match system), two concept-theme fonts and 17
components reachable only from Legacy. `/dashboard`, `/roadmap`, `/coaches`,
`/cost-calculator` are server redirects (`/dashboard` keeps its query for
Whop's `?checkout=success`). A stored "legacy" choice — localStorage
`seeded.design` or `user_settings…design` — reads as Match system in code
(`lib/appearance.ts`); an optional cleanup migration is in TODO.
`lib/no-legacy-theme.test.ts` fails the build if any of it returns
(mutation-tested). Visual check: production builds of `main` and the branch
against staging, signed out / demo-player / demo-parent at 320, 375, 1440,
light and dark (102 pairs): 76 identical; the Settings → Profile pages differ only by the removed pill (54px shorter on phones); 8 pairs differ by a moving "now" (chart estimate slope, calendar time line). WebKit renders /, /pricing and /today. One pin: `html:root` keeps `--font-inter` / `--font-cormorant` as production paints them (merging the CSS chunks had flipped which rule won). Inventory and evidence:
`~/seeded-evidence/review-ready/r5-legacy/`.

**2026-11-20 night — PR-SWEEP (`fix/sweep-1`): eleven R9 QA-sweep findings fixed in the app.**
Settings → Profile refuses a blank name and a GPA outside 0–5 (DB CHECK, weighted GPAs allowed)
inline, `/api/profile` refuses both with a 400 sentence and answers any CHECK violation 400 not
500, and "Saved" shows only after a real 200 (H2/H3). The coach email never puts an email address
where the name goes — `[Your name]`, which keeps Copy/Gmail off. A consent-pending under-13 is
refused target-school adds/removes in the UI (H1, **UI half only — the database still accepts the
write from the account itself until the profiles migration lands**). Sign-in keeps `?next=`
(AuthGate and the head script; same-origin paths only, no auth pages) (M3). Also: focusable
"Collapse sidebar" visible on focus (M6), own metadata + canonical for /how-it-works, /parents,
/contact, /terms and the 404 (M7), no link-wrapped buttons (M9), "Follow up in 14 days" (L1, now
banned phrasing in copy-honesty), "1 coach emailed" (L8), disabled checklist boxes describe why
(L12). ⌘K focus return (L4) did not reproduce on this main — no change. Status per row:
`~/seeded-evidence/review-ready/r9-sweep/SWEEP.md`. No migration.

**2026-11-20 night — PR-POLISH (`fix/visual-polish`, NOT merged): low-risk
visual pass, presentation only.** No number, band or fit math changed; no
migration. (1) No entrance animations: AppShell's route fade-in is gone (the
keyed remount stays) and `Reveal`/`FadeIn` are plain `<div>`s, so nothing
server-renders at opacity 0 — `/` had 59 text nodes invisible until JS ran.
(2) /today: "UTR vs plan" moved into the main column (filled ~400px of empty
space at 1440; phone order unchanged), chart 278×150 → 714×220 with y-axis
and month ticks, a dashed estimate line (a logged-pace estimate has
low = high, so the shaded band drew nothing under a caption saying
"Shaded" — same fix, dotted, on /plan), and ONE data note with "About our
data" instead of a caption plus a second note. Body text 13–14px → 15px;
`DataNote` is 15px everywhere. (3) The slim footer sits in the app's content
column (`max-w-content container-px`) on app routes: left edge 272 → 289 at
1440 (= content), 24 → 20 at 375. (4) `formatTargetUtr` (lib/utils.ts): plan
checkpoints, the upside "Estimate" and "We plan with …" print at the nearest
0.05 (6.59 → 6.60); the final checkpoint IS the typed goal and prints as typed
(`formatCheckpointUtr`). Guard `lib/target-utr-format.test.ts`. Deviation to
review: Today.dc.html has the chart in the rail. Left alone: /events' cards
stay at their own heights (C22 chose that on purpose). Evidence:
`~/seeded-evidence/review-ready/r12-polish/`.

**2026-11-20 (night) — Migration 048 on production; PR E merging with the flag OFF.**
Backup, apply (23:55 UTC, ledger 51 → 52), fingerprint identical to staging, probed as real roles
(rolled back). No catalog data imported to production; `NEXT_PUBLIC_CATALOG_PHASE1_ENABLED`
unset in every Vercel environment. Review fix: the most recently ENTERED range is current, so a
wrong source date can be corrected. Follow-ups in docs/TODO.md (before the flag goes on).

**2026-11-20 (night) — PR-DOCS: the repo reads true for a first-time
reviewer.** README rewritten from the code and lockfile; new
`docs/REVIEWER_GUIDE.md` and `docs/README.md` (map); eleven dated reports
moved to `docs/archive/` with an index; HANDOFF §A–I archived (§J/§K stay);
CLAUDE.md gets a "Current state" block, the real branch flow (`v1` retired)
and its incident history moved below the rules; stale claims fixed across
the living docs; CI also runs the time-zone suite; PR template; `.nvmrc`;
`.gitignore` hardened. NEXT 10 rewritten for after the review.

**2026-11-20 night — PR-QUALITY (`chore/code-quality`; no
behaviour change, no migration).** Code-quality pass only. Zero `as any` left
in app/lib/components (three test stubs now `as unknown as
SupabaseClient<Database>`; the four Recharts tooltips use `TooltipProps`;
`mapProfileToPlayer` takes `Tables<"profiles">`). `eslint-disable`: 5 unused
ones removed (no-console ×4, no-control-regex), 1 fixed (tournament-fit
`blockers` memoised and listed), 9 kept with a same-line `--` reason.
`.eslintrc.json` gains `root: true`; `npm run lint` is `next lint
--max-warnings=0` and reports 0. npm scripts call `next`/`tsc`/`vitest`
directly (the `Coding:Projects` workaround is gone; README line dropped).
Dead code: 6 unused component files deleted (incl. the unused
`parent-login-form.tsx`, so its OPEN gradient allow-list entry in
`lib/design-system-v2.test.ts` is gone too), 8 dead data functions deleted
(notification/public-page prefs, `loadParentReports`, `uploadMatchVideo`,
`getSchoolsByGender`, `getTargetSchools`), 52 exports made module-private,
unused imports removed. `@axe-core/playwright` removed (zero imports).
`npm audit`: 24 → 23 (brace-expansion patch bump); `--omit=dev` reports 0 —
everything left is dev-only (vitest 1.x needs a major; lighthouse's
puppeteer chain has no non-breaking fix). `scripts/README.md` now gives a run
command and target for all 12 scripts. Report:
`~/seeded-evidence/review-ready/r6-quality/R6_REPORT.md`.

**2026-11-20 (night) — Migration 050 on production: the season budget is
parent-only.** `is_parent_member()` now requires the writer's own
`profiles.role = 'parent'` AND approved membership (033's pattern), closing
the known gap where a sibling player could write the budget. Staging
rehearsal (before/after + rollback), fresh backup, production 23:20 UTC
(ledger 50 → 51), probed as real roles in rolled-back blocks; production had
0 budget rows. Guard `lib/db/budget-parent-only.test.ts` (mutation-tested).
`/privacy` disclosure removed. PR-SEC. Evidence:
`~/seeded-evidence/review-ready/r4-rls/`.

**2026-11-20 — Rollout: 049 on production; PR #11 and docs PR #10 merged.**
Backup first, 049 in one transaction with its ledger row (production ledger
49 → 50, 2026-11-20 04:58 UTC), probed as real users before and after the
merge; post-deploy 0 stray 12s. PR #11 (`e099051`) deployed; 22 routes 200,
0 runtime errors. Report: `~/seeded-evidence/no-invented-goal/REPORT.md`.
The entry below was written before the run.

**2026-11-20 — PR E (#9): the real roster file imported to STAGING only;
not merged, nothing on production.** `docs/data/official_rosters_2026-27.tsv`
(1,947 rows, rosters read 2026-11-08): 0 row errors after fixing what the real
file broke (teams with no roster, a bare "2026" season, "Fr. '30" labels, a
roster with no class column, 18 teams already in the 68-program catalog under
longer names). 179 teams imported, 10 named in the file with no roster, 2 on
the conferences' own lists but absent (Saint Louis M/W; list with sources in
`docs/data/expected_programs_2026-27.tsv`). Staging verified by md5 against
the parser. No team ranges exist, so every imported team reads "Level not
rated yet" and none reaches a fit band; P1-DATA-1 now needs ranges entered at
`/admin/team-ranges`, starting from the 20 listed in
`docs/catalog/phase-1-import.md`. Flag off in production; 048 not there.

**2026-11-20 — fix/no-invented-goal (NOT merged; migration 049 on STAGING
only).** `profiles.tournaments_goal` was a hardcoded 12 for every account
(production 8/8 = 12/0). Migration **049** makes it nullable with no
default, clears every stored value, CHECK 0–60; `tournaments_played` is no
longer read or written (played is counted from `tournament_entries` marked
Played in the current season); a new `tournaments_planned_season` column
(same file) ties the count to the season it was set for, so last season's
plan shows as "Not set". The app calls it `tournamentsPlanned`
("Tournaments planned this season"): optional last diagnostic question
(players), Settings → Profile field, "Not set"/"Not tracked" everywhere
else — no default, no progress bar. A sweep for other invented numbers
removed the Legacy roadmap's `10 + i * 2` tournament counts, the Legacy
homepage's invented fit panel, unsourced milestone counts, the homepage
calculator's example values leaking into onboarding as answers, and
sign-up's pre-selected team/grade. Events calendar heading → "Schedule".
049 must be on production BEFORE this merges — GO-SEQUENCE §3c row 23,
HANDOFF §J Step 23. Guards: `lib/no-invented-goal.test.ts`,
`lib/tournaments-planned.test.ts`, `lib/home-calculator.test.ts`,
`lib/no-default-answers.test.ts`. Decisions: `docs/DECISIONS.md` 2026-11-20.

**2026-11-20 — Rollout: 046 + 047 on production; PR D (#8) merged.** Backup
first, then each migration in its own transaction with its ledger row
(production ledger 47 → 49), each probed as real users in a rolled-back
transaction — all passed, no residue; same result after the merge. Production
`leave_family()` matches staging byte-for-byte (comments/whitespace ignored).
PR D deployed (`dpl_7KYwcLwBUZLB1FB35YvHLQBsqcmG`), every public route 200,
0 runtime errors, signed-out app routes redirect to /login before JS. PR E
(#9, catalog phase 1) is open and NOT merged; its input roster file is
missing. Report: `~/seeded-evidence/fix-audit-2/REPORT.md`.

**2026-11-19 — PR D (fix/audit-2): the owner's signed-in production audit.**
D0 (owner-approved production cleanup: 3 test rows deleted, owner's
`current_utr` back to 5.80; JSON in `~/seeded-evidence/fix-audit-2/`).
D1 bands plan with min(own pace, 1.5/yr) (`PLANNING_PACE_CAP_PER_YEAR`),
upside shown, never banded; one pace number; no default goal. D2 signed-in
/onboarding (legacy flow + rating labels deleted). D3 coach email from sourced
parts, [brackets] block Copy/Gmail, "New email" fixed. D4 tournament
edit/remove/undo, Planning/Entered/Played, tournaments on the calendar. D5
verdict only from the draw average. D6 /settings/{profile,account,family,
billing,privacy}, Settings → Family (members, approve/decline, cap, leave).
D7 sweep. D8 perf: 10 serial auth round trips → 1, fonts 12 → 3 files,
signed-out app routes redirect before JS; signed-in content < 2 s
(`docs/archive/audit-2-perf.md`). Migrations **046** (`leave_family()`) and
**047** (status 'played') — GO-SEQUENCE §3c, HANDOFF §J Steps 21–22.
New guards: `lib/pace-cap.test.ts`, `lib/pace-honesty.test.ts`,
`lib/fit-pace-shapes.test.ts`, `lib/db/coach-email.test.ts`,
`lib/onboarding-legacy-removed.test.ts`, `lib/family-settings.test.ts`,
`lib/settings-sections.test.ts`, `lib/head-script-redirect.test.ts`,
`lib/supabase/authed-user-memo.test.ts`.

**2026-11-19 — Rollout: 041–045 on production; PR B (#6) merged.** Backup
first (pg_dump + JSON snapshot in `~/seeded-backups/`), then each migration in
its own transaction with its ledger row (production ledger 42 → 47), each
followed by GO-SEQUENCE's probe as real users in a rolled-back transaction —
all passed, nothing rolled back, no probe residue. 042 locked 5 families, of
which only NIRAN-0LK2 (the owner's test family) has more than one member.
PR B deployed (`dpl_E5AxjbACRiSmUGSBdydZ7RwC7mBZ`), every public route 200,
0 runtime errors. PR C (#7) merges next. Report:
`~/seeded-evidence/rollout-2026-11-19/REPORT.md`.

**2026-11-19 — PR B: migration 045, one Family plan = one family (owner's
decision).** A Family plan now unlocks only the payer's home family
(`home_family_code()`, the rule `my_family_code()` already used), and a family
holds at most 4 players and 2 parents — `join_family` returns `family_full`,
`approve_family_join` raises `family_full_<role>`, nobody is ever removed.
Probed on staging as real roles with two mutants that each let the refused
case through; rollback rehearsed. Production pre-flight (read-only): both
Family payers are at home, no family over a cap, so nobody's access changes on
the day. /pricing, the Family card, compare table, FAQ, paywall and /privacy
say "For one family: up to 4 players and 2 parents". Closes TODO "one plan
unlocks many families". HANDOFF §J Step 20; DECISIONS 2026-11-19.

**2026-11-18 — one-run build: PR B (#6) and PR C (#7) open, nothing merged,
nothing on production.** PR B: diagnostic onboarding (board 20), parent
dashboard (board 22), Family plan lock (042 + 044, RLS), billing page,
parent email verification (043), one projection rule shared by onboarding
and the app. PR C: production sweep C1–C30 — 29 fixed and proved by
`scripts/sweep-c.mjs`, C30 (Google end-to-end) blocked on enabling Google on
staging; catalog expansion plan (`docs/CATALOG_EXPANSION.md`). **Waiting on
Niran:** S1 (migrations 041–044 to production, GO-SEQUENCE §3b, backup
first), S2 (hide vs delete production's 28 generated workout sessions), comps
(one production parent, `025d6b77…`, will see the paywall), the nav "Tools"
group sign-off, "one Family plan unlocks many families", Supabase redirect
URL for `/auth/verified`, and Google on staging (C30).

**2026-11-18 — PR C verified by script, and the review's fixes (no
migrations, not pushed).** `scripts/sweep-c.mjs` checks C1–C30 against a
production build on staging as the sweep persona and writes
`~/seeded-evidence/production-sweep-1/SWEEP.md`: 28 fixed, C29 fixed, C30
blocked on a dashboard step (staging has no Google provider; the button and
the new-user → /auth/complete path are checked in code). The run found two
items not actually fixed and they are: /plan's Recent results said "vs
opponent 6.10" over a named opponent (C14) and its "Log a result" went to a
query nothing read (C2); the school page and /events stretched a short card
to its neighbour's height (C22). Phone sweep (320 + 375, player, Family
parent, free parent): 942 taps under 44px on 156 page loads → 0, no
sideways scroll, nothing under the tab bar; budget modals and the
delete-account dialog render on document.body like the other overlays.
Review fixes: /events shows every hand-added session (manual plan, the old
"My sessions" plan, or added a minute after its plan), not only the new
manual plan's; session-save errors are plain words; Legacy /today draws
the one projection and prints a chosen goal with two decimals; Legacy /plan
never prints a 0.00 goal; a goal at or below today's rating is rejected;
the native-dialog and local-date guards catch the bypasses the review found.
The nav Tools group was approved 2026-11-19. Still open:
the tab bar's 11px labels (mockup) and a ~0.07 CLS the harness sees on
phone /today that cls-sources.mjs cannot reproduce.

**2026-11-18 — PR C integrated (branch `fix/production-sweep-1`, on top of
PR B; not pushed, no migrations).** The three sweep branches (events/results/
check-ins/nav; numbers; tournament/outreach/schools/settings) are merged onto
PR B with PR B's rebuilt screens kept and each sweep fix re-applied to them.
One formatter per kind of number (`formatPlayerUtr` two decimals for a
logged rating, `formatUtrEstimate` one for projections and team numbers;
PR B's `formatUtr2` / `playerUtrText` and the sweep's local `utr2` /
`playerUtrText` helpers are gone) and one local-date parser
(`parseLocalDate` / `formatShortDate`; PR B's `localDateString` /
`localDate` / `shortLocalDate` and five hand-rolled `T00:00:00` copies are
gone). The parent chart draws `projectionPath(report.utr)`. /events'
Upcoming card no longer crashes for a player with no UTR and gives no verdict
for an entry saved without a fee.
**2026-11-18 — PR C, numbers (C5, C8–C12, C16, C19, C21, C24; no
migrations).** One projection: the school page's Pace row, both charts and
/plan's default goal all read the fit report's `utr` (`projectionPath`,
`resolvePlanGoal`, the report's `utr`), locked by
`lib/projection-single-source.test.ts`. A player's own rating always prints
with two decimals (`formatPlayerUtr`, lib/utils.ts — 5.95 was going to
coaches as "UTR 6.0"), guarded by `lib/player-utr-format.test.ts`.
Date-only values are local days (`toLocalDateString` / `parseLocalDate`,
lib/time.ts), guarded by `lib/local-dates.test.ts`; `npm run test:tz` runs
the suite under New York and Auckland. /plan's goal is the player's choice
(saved in `user_settings`) or the report's estimate — never the
hardest target's floor; Today shows the same pace warning. Today offers real
next steps instead of "all caught up" over "On track for 0 of 4". Decisions:
docs/DECISIONS.md 2026-11-18.
**2026-11-18 — PR C sweep, events/results/check-ins (branch
`worktree-agent-a12d20489df582ed0`, not pushed, no migrations).** The
calendar is manual-only in code: the /training planner, its generator and
templates, Match mode and `generatePrepPlan()` are deleted, `/training` and
`/match-mode` redirect, and the calendar reads only the player's manual plan
— production's 28 generated sessions are hidden, not deleted (**Niran to
decide** delete vs keep, DECISIONS 2026-11-18). Per-row
`/api/training/sessions` replaces the whole-state save that would have
deleted them. Week and Month render one date-keyed list. "Log a result"
opens the real result form; /matches rebuilt (labels, 44px, no gradients,
Seeded delete dialog + Undo); Today's check-in is one drawer with a
check-in history page; Results + Tournament checker are a "Tools" group;
overlays render in a portal (the check-in Save button was under the phone
tab bar). New guards: no-native-dialogs, plural, gradients, calendar one
source; training-no-autogen rewritten to "stays deleted".
**2026-11-18 — PR B (app side, in progress).** /family rebuilt to Board 22
(KPIs, UTR trend chart with the lib/fit.ts estimate, budget bars, recent
expenses, targets, "For you this week") and the Family paywall (B4) on the
three parent routes — the "Billing honesty" gap below closes once the
database half lands with it. Parent CLS cases from PR A addressed (one
skeleton per route at every loading stage; the school page hides player-only
controls for a remembered parent before hydration). Not yet measured with a
signed-in persona. /schools CLS for accounts with no fit (no-UTR player,
free-family parent, parent with no linked player) fixed by remembering the
page's last shape (DECISIONS, "remembered role"): 0.08–0.15 → ≤ 0.0003 on a
production build; a parent's first /schools load after sign-in can still shift.
**2026-11-18 — PR B, B6 screens + migration 044 (STAGING ONLY, branch
`b6-ui`).** 044: `family_members()` returns `current_utr`, `grade`,
`graduation_year`, `target_school_slugs`, `gender` as NULL unless the family
is on the Family plan (own row excepted) — the roster was a side door round
042's paywall. Rows and the approval/consent columns unchanged. Guarded by
`lib/db/family-roster-shape.test.ts` (structural, 8 mutants); HANDOFF §J
Step 19, GO-SEQUENCE §3b row 19. Parent /schools, /schools/[slug] and the
Settings linked-players card now say "shows with the Family plan" instead of
"hasn't logged a UTR yet" / "Class year not set" for a locked family
(`rosterStatsLocked()`), and `/privacy` says the five details need the plan.
B6 screens: the parent join step at sign-up (email + Google) treats
`verify_email_required` as a step ("Confirm your email to join your family",
Send the link, "I've confirmed — try again", code kept); /family's code
forms the same; the approval / consent card asks an unverified parent to
verify BEFORE the button and turns a 42501 into the same prompt; a
dismissible fixed-position banner for any unverified account (never on auth
pages or onboarding); `/auth/verified` finishes a remembered join and
bounces back to the stored path. Rules: `lib/email-verify-flow.ts`, tested in
`lib/email-verify-flow.test.ts`. Not verified end to end with a real inbox.
**2026-11-18 — PR B, database half (migrations 041–043; STAGING ONLY).**
041: `profiles.birth_month` (write-once, month + year only) and
`enrollment_term` for the diagnostic onboarding. 042: **the Family plan is
now enforced in RLS** — a family is unlocked when any member (parent or
player, either membership shape) is on Family; otherwise no member reads
another's rows and nobody reads/writes the budget, notes or reports
(restrictive `family_plan_required` on 10 tables; the roster and the
join/approve/consent RPCs stay open). This closes "the Family plan unlocks
nothing the code enforces" from PR A. 043: parents must prove their email
(a magic link; `email_confirmed_at` is useless because production
auto-confirms) before join/approve/consent — `42501 verify_email_required`;
players never. **043 was fixed the same day after a review broke it on
staging** (verify A by link → switch the auth email to B → mark again → B
counted as verified → under-13 consent): the proof is now bound to a
recorded request (`request_email_verification()`) for the current address,
the amr timestamp must follow it within the hour, and an email change blocks
verification for 24 h (`auth_email_changes`, via a trigger on `auth.users`).
The fixed 043 file is what production runs; staging got the delta as
`043b_fresh_email_verification`. Same review, also fixed in PR B: the
onboarding diagnostic's parent join silently dropped a
`verify_email_required` join; the banner (now parents only) claimed a
confirmed email was needed for password resets; `/api/profile` coerced an
absent `enrollmentTerm` to null and wiped the stored term; the no-math guard
missed aliased UTRs and `Math.*`; the paywall Example's budget didn't add
up; and `/auth/verified` would submit a pending join code stored by a
different account in the same browser. App contracts: `lib/db/family-plan.ts`,
`lib/db/email-verification.ts`, `/auth/verified`. Guard tests (mutation-
tested): `lib/db/family-plan-lock.test.ts`,
`lib/db/email-verification-gate.test.ts`, `lib/db/onboarding-fields.test.ts`.
Staging probes and pasteable rollbacks: HANDOFF §J Steps 16–18; order:
GO-SEQUENCE §3b. **Not on production; each needs Niran's go.** Personas:
`docs/STAGING_PERSONAS.md`.

**2026-11-16 — PR A `fix/ui-polish-1` (Design System v2, no migrations).**
Board 23's rules site-wide with guard tests (`lib/design-system-v2.test.ts`:
banned badge copy, raw hex, lime button fills, focus ring, primary-button
caps); one slim footer from AppShell on every route and Legacy only in
Settings → Appearance; one calm data note per card instead of chip stacks;
/pricing rebuilt to board 19 (table generated from FEATURE_TIER, cards gated
and tested); auth screens to board 21 with every error mapped (and a
`?authError=` text-injection closed); /schools hides the fit column until a
UTR exists and its CLS is fixed for players and parents (TODO #14 closed via a
remembered role); /today's nested buttons; pre-redesign styling on four
marketing pages. **Found, not fixed (Niran's call): the Family plan unlocks
nothing the code enforces** — see docs/TODO.md "Billing honesty". Evidence:
`~/seeded-evidence/ui-polish-1/` (before/after, BOARD-DIFFS.md).

**2026-11-16 — V1 IS LIVE.** On Niran's "go": backup to disk, then all 19
migrations applied to production in the rehearsed order (025, 022, 023,
026, 024, 027–039, then 040), each verified as a real user in rolled-back
transactions; production now has 42 migrations and matches staging 9/9
(function bodies differ only in comments). PR
niranramprasad-beep/seeded-tennis#4 merged (`main` @ `b16d85b`); the
maintenance page is gone, all 16 public routes + robots + sitemap return
200, security headers intact, the client reads production's Supabase.
**Found mid-run and fixed:** 024 refused every profile save for Free
accounts already over 3 schools (production had 2) — migration 040.
**Still Niran's (live checks needing real accounts/dashboards):** signup
confirmation email, Whop test webhook → 200, reconcile the paid bullis.org
membership, the $0 promo purchase, a parent's read-only view, and a
persona-(a) fit report signed in.

**2026-11-15 overnight "every pixel" pass (in progress — see
`docs/archive/FINAL_PASS_REPORT.md`).** A parent's Settings is now about the parent
and five player-data routes refuse parents; every family-readable loader
names its subject (the last pass's CRITICAL generalised: parent screens
pooled siblings' and parents' rows); the cost calculator's per-school
cost/aid guesses are gone; `/methodology` and the homepage stopped
describing a roster/confidence/players-leaving model the code does not
run; `/schools/[slug]` and `/plan` stopped banding pre-juniors on today's
rating; every signed-in page load no longer burns the `user_settings`
rate limit; public pages no longer shift 73px on load.

Seeded has a polished-looking UI, a real typed data layer, zod-validated
write routes, **660 passing unit tests in 51 files**, and a much more
careful RLS setup than most student projects. That's the good news.

**2026-11-15, launch UI polish (all 16 review items closed).** A premium
UI/UX + PM review of the `v1` preview found 16 issues; four of its P0s were
honesty bugs rather than cosmetics and are recorded in `docs/DECISIONS.md`:
`/schools` computed every fit band against the UTR-0 sentinel for
logged-out visitors ("Reach 37 · Target 0 · Likely 0", "You 0.0" on 37
rows); `/pricing` sold a "Weekly training plan" that the product
deliberately does not generate; `/pricing` told logged-out strangers Free
was their "Current plan"; and the program counts on `/pricing` and
`/schools` disagreed because neither said which gender it meant. The shared
header also wrapped to two rows at every desktop width — two `flex-1`
siblings splitting the row, not a space problem.

Measured after, against a **production build**, in **both light and dark**
(a first-time visitor follows their OS, so both are "the default"):
header **73px / 1 row** at 375 / 768 / 1024 / 1280 / 1440 on all 9 pages
with no horizontal overflow, **0 axe violations**, **0 console errors**,
Lighthouse **a11y 100 / SEO 100** on 7 pages, CTA contrast **14.24:1 light /
14.53:1 dark** (was 1.72:1). Evidence, including 72 before/after
screenshots and the machine-readable measurements, is in
`docs/screenshots/polish/` and reproducible with `node scripts/ui-audit.mjs`.

The bad news: **it is not launchable.** Of the three original reasons, the
first has changed shape and the other two are untouched because they need
decisions, not code.

1. **The core data was invented — now it's merely thin.** ~~Every school has
   a made-up head coach, email, recent recruits, conference rank and
   `example.com` URL.~~ Those six fields were deleted from the type and all
   68 entries (P0-3); the coach email no longer asserts anything the player
   didn't enter (P0-4); the marketing that dressed estimates up as verified
   data is gone (P0-7); and the fit bands now agree across every screen
   (P1-FIT-1/2). Four build-failing guards keep each of those from
   regressing, and each was confirmed to fail when its bug is reintroduced.
   **What remains is the real problem:** the roster UTR ranges still have no
   source or date. They're labelled "Unverified estimate" everywhere, but
   the bands, the Plan page and the email are still computed from them, and
   the catalog is 68 programs — a 5.81 player has **zero** schools in range.
   The product is now honest about its data; it just doesn't have enough of
   it. P1-DATA-1 is the single highest-value remaining task.
2. **Any signed-in user can give themselves a paid plan or join any
   family.** Confirmed live: `authenticated` has UPDATE on
   `profiles.subscription_tier`, `role`, `family_code`,
   `whop_membership_id`, `stripe_customer_id`, there is no protecting
   trigger, and `families` is readable by every signed-in user. So one
   PATCH request = Family tier for free, and two requests = read
   another kid's UTR history, matches, outreach and email, and edit their
   family's budget.
3. **Production is already broken by the shared database.** `main`
   (what seededtennis.com runs) writes `coach_outreach.status =
   'contacted'`. Migration 011, applied to the one shared Supabase
   project, replaced that value with `'emailed'` and the CHECK constraint
   now rejects `'contacted'`. "Mark contacted" on production fails today.

Everything else (UX bugs, SEO, CI, monitoring) is real but secondary — with
one exception worth promoting: there is still **no CI**, so the four honesty
guards added this session only protect the product if someone runs them.

## Current production-readiness score

**86 / 100** (31 at the 2026-11-10 audit; 52, 68 and 79 on 2026-11-14; 84 earlier on 2026-11-15)

Night 2 (2026-11-15) moved it from 79: production dependency vulnerabilities
are at zero (Next 15.5.29), rate limits are enforced by the database rather
than by our routes, two controls the product described but did not enforce
are now real (parent-only notes, required birth year), the rollout plan has
been rehearsed end to end and four defects in its rollbacks fixed, and the
launch pages went from 202 accessibility violations to zero with Lighthouse
accessibility and SEO at 100.

+2 on 2026-11-15 for migration 036: a parent can now read a joined player's
data, and — found while fixing it — a parent who joined with the code can now
write the two things parents are allowed to write, which they previously
could not do at all.

It is not higher because the two things that actually gate launch are
unchanged: **nothing is on production yet**, and the privacy policy still
needs an adult or a lawyer to review it.

Closed since: P0-3, P0-4, P0-6 (staging exists AND Preview/Development now
point at it), P0-7, P1-SEC-1, P1-SEC-5, P1-FIT-1, P1-FIT-2, P1-FIT-4,
P1-OPS-1 (CI + branch protection), P1-OPS-3 (migration drift), P1-SEC-2
(S-5), P1-SEC-4 (S-7), P1-SEC-6 (S-9), and P1-SEC-3 (S-6) in the half that
app code can reach.

**Everything database-side is written, applied and attack-tested on
staging, and none of it is on production.** **Eighteen** migrations are now
queued behind one word from Niran (025, 022, 023, 026, 024, 027, 028, 029,
030, 031, 032, 033, 034, 035, 036, 037, 038, 039). **036 does not ship without 037,
038 and 039**: an independent review found three defects in 036 within an hour of
it being written, two of which made a sentence 036 itself shipped in
`/privacy` untrue, and a third rehearsal found a fourth — the family roster
returned every double-linked member **twice** and called three removable
members "account holder" (038). **035 is not optional** — without it
032/033 break every profile write and 034 breaks account deletion for
everyone. **036 is the only step that widens what one user may read about
another**, and it is the one to read the rollback for first (§J step 13). P0-1, P0-2, P1-PRICE-1 and the P0-8 mechanisms
count as fixed only once they ship.

The whole sequence was **rehearsed end to end on 2026-11-15** against a
database rolled back to production's exact 23-migration shape and seeded
with prod-shaped data: 218 ms of database time, every pre-flight and verify
passing, and **seven** defects found and fixed in the ROLLBACK half of the plan — one
meant the highest-risk step's rollback had never been able to run at all,
and one broke every profile write in the app *while rolling back*. See `docs/HANDOFF.md` §J.

### 2026-11-22 — The spreadsheet sync (Herdy's 21 Nov action item), on staging
Herdy's notes asked for the school spreadsheet and the site to be synced; the
overnight run had imported the sheet's 35 ACC teams but left them in a
separate preview with no bands, and the 15+ teams also in the legacy catalog
still showed the old estimate (e.g. UNC women 10.9/12.1 vs the sheet's
9.77/10.43). The sheet had since grown to 63 rated teams plus a Program Info
tab. `feat/sheet-sync`: migration 053 (`program_details`), the importer reads
Program Info, staging re-imported (three checksums equal the importer's
output), and `lib/catalog/merge.ts` makes the sheet feed the one catalog —
real ranges replace estimates for 22 teams, 41 teams added, the legend and
every "our estimates" note reworded for the mix. Production waits for 053 +
the re-import on Niran's go (HANDOFF §J Step 28).

### Found Night 2, open, and not Claude's to close alone

- ✅ **A parent cannot read a JOINED player's data — CLOSED 2026-11-15 by
  migration 036**, on Niran's decision that an approved join is the player's
  opt-in. Membership has two storage shapes and only `my_family_code()` knew
  both; seven read policies required the owner's `profiles.family_code` to be
  non-null, which a joiner's never is. Fixing it surfaced a second half
  nobody had noticed: the nine tables that carry their own `family_code`
  column were stamped from that same NULL, so a joined player's matches and
  tournaments were unreadable by their own family **and a joined parent
  could not write the season budget or an encouragement note at all**.
  Attack-tested on staging in both directions — stranger, pending member,
  other family, removed member — plus the two write paths and the rollback.
  `docs/DECISIONS.md`, §J step 13.
- ~~Still open, deliberately not in 036: `is_parent_member()` grants
  season-budget writes to any approved joiner regardless of `role`.~~
  **Fixed by migration 050 (2026-11-20)**, mirroring 033's pattern.
- **`/sample-report` reports no First Contentful Paint**, so Lighthouse and
  PageSpeed score it 0 even though the page renders correctly. A measurement
  anomaly on a marketing page, with a bisect plan in `docs/TODO.md`.

What is genuinely left after the rollout is small and specific: a privacy
policy an adult has to write (P0-8's other half), two Supabase Auth
settings, and the product problem — P1-DATA-1.

| Area | Score | Why |
|---|---|---|
| Security | 8/10 | Both P0 authorization holes, the whole-row public profile read (S-5), rate limits on every write route (S-6), the RPC grant surface (S-9) and the under-13 gate are all fixed and attack-tested — **on staging only** at the time of this score (2026-11-15); all of it has been on production since 2026-11-16, when the maintenance page was also removed. Security headers (S-7) are in the code and verified against a production build. Four bugs found by the tests themselves (S-15, S-16, the dead birth-year field, the parent-first dead end). Not fixed: login/signup/reset rate limits, which app code cannot reach at all; nonce CSP |
| Data correctness | 5/10 | Fabricated coach/recruit/rank fields deleted and guarded (P0-3); the coach email states only player-entered facts (P0-4); fit bands now agree across every screen (P1-FIT-1/2). Roster UTR numbers are still unsourced estimates — labelled, but the catalog is 68 programs and a 5.81 player has zero in range (P1-DATA-1) |
| Core UX | 6/10 | Looks good, but several state bugs and theme flips |
| Reliability/Deploy | 9/10 | Staging exists and is a verified schema clone; Preview and Development read it, not production; CI runs typecheck/lint/tests/build on every PR and `verify` is a required check on `main`; production was then (2026-11-15) in a deliberate maintenance state, removed 2026-11-16, with a written, per-step rollback plan covering all eighteen migrations, **rehearsed end to end three times on 2026-11-15** (218 ms of SQL; **ten** plan defects found and fixed, every one by running the plan rather than reading it). The third rehearsal is the one that counts: it started from a staging database whose nine-category schema fingerprint matched production **9 of 9** and was seeded in production's real data shape, which is how it found a product bug (038) that no previous seed could expose. **The build no longer fetches fonts from Google** — self-hosted, three consecutive clean builds, CI retry removed. `.env.local` now points local dev at **staging** (verified 2026-11-15: the URL resolves to `gnlcpnsweqbtwpaqhqqg`, zero occurrences of the production ref). Still missing: error tracking |
| Legal/privacy | 7/10 | Deletion deletes (029). A complete JSON export exists, guarded by a test that fails the build when a new table is neither exported nor explicitly excluded. Under-13 accounts are inert until an adult in their family consents, enforced by RLS and not by the UI. Nothing about any user is visible to another signed-in user outside their family. `/privacy` now exists, every claim carries the file or migration that makes it true, and `lib/legal/policy.test.ts` fails the build when one stops being true. **Still open and not Claude's to close: a lawyer has to read it** — seven questions in TODO, headed by whether our consent mechanism satisfies COPPA's *verifiable* parental consent at all |
| Testing | 8/10 | 635 unit tests in 49 files pass, incl. **thirteen** build-failing guards (schools-catalog-honesty, copy-honesty, coach-email, fit-band-consistency, rate-limit buckets vs the SQL, the under-13 rule vs the SQL, export completeness vs the schema, family-UTR honesty, theme contrast, the UTR sentinel vs migration 006's CHECK, robots coverage, family-scope, every /privacy claim vs the code) — counted by listing the files on 2026-11-15, because this number had drifted twice and an independent review caught it both times. counted by listing the files on 2026-11-15, because this number had drifted twice. catalog, copy, coach email, fit-band agreement, rate-limit buckets vs the SQL, the under-13 rule vs the SQL, and export completeness vs the schema. The last three exist because each guards a rule written down in two places, which is the failure mode that does not announce itself. CI runs all of it on every PR. Still zero automated RLS/E2E tests: the 67 attack and happy-path checks behind P0-8 and S-5/6/9 this session, and the 30 behind P0-2 before it, were run by hand against staging |
| Observability | 1/10 | Vercel Analytics only; no error tracking, no alerts. Concretely: two real payments failed to upgrade anybody for six weeks and nothing surfaced it — it was found by reading the Whop dashboard by hand |

---

## Current P0 blockers (deployment blockers)

- [ ] **P0-1 Lock privileged `profiles` columns**

  Status: **APPLIED + ATTACK-TESTED ON STAGING (2026-11-14). Not on production.**
  Priority: P0
  Category: Security / Billing
  Staging result: 5/5. Self-upgrading `subscription_tier`, promoting to
  `role=parent`, setting own `family_code`, and repointing
  `whop_membership_id` are all rejected with `42501`; a normal `name` edit
  still succeeds. Production rollout + rollback: HANDOFF §J step 2.
  Why this matters: Any signed-in user can run
  `PATCH /rest/v1/profiles?id=eq.<own id>` with
  `{"subscription_tier":"family"}` using the public publishable key and
  their own JWT. That bypasses every paywall, including the server-side
  `has_tier()` RLS checks (they read this same column). Confirmed live via
  `information_schema.column_privileges` + `pg_trigger` (only
  `profiles_set_updated_at` exists). Same for `role`, `family_code`,
  `whop_membership_id` (lets a user point at someone else's Whop
  membership; `/api/whop/membership` would then fetch that membership's
  `manage_url` with the server Whop key), `stripe_customer_id`,
  `stripe_subscription_id`, `deletion_requested_at`.
  Dependencies: none
  Affected files: new `supabase/migrations/022_lock_privileged_profile_columns.sql`; `lib/auth.ts` (`writeCurrentPlayerProfile` must stop sending these columns); `lib/api-schemas/profile.ts`
  Affected database objects: `public.profiles` (column grants or a BEFORE UPDATE/INSERT trigger)
  Security considerations: Use a `BEFORE INSERT OR UPDATE` trigger that raises if any privileged column changes and `current_setting('request.jwt.claims', true)::json->>'role'` is not `service_role`. Column REVOKEs alone are fragile with PostgREST upserts. On INSERT, force `subscription_tier='free'`, `whop_membership_id=null`, stripe ids null. `role` and `family_code` may only change through the RPCs in P0-2.
  Testing required: SQL test as `authenticated` (set role + jwt claims) proving UPDATE of each column fails; webhook path (service role) still succeeds; normal profile edits still succeed.
  Acceptance criteria: `has_column_privilege` checks or trigger tests show a normal user cannot change any privileged column; `/settings` save still works; Whop webhook still upgrades a test account.
  Deployment impact: DB-only, but shared DB means it hits prod instantly. Prod `main` must not write these columns from the client — verify `git show main:lib/auth.ts` before applying.
  Notes: Also audit every existing row: 2 profiles are `family` tier — confirm both match real Whop memberships.

- [ ] **P0-2 Stop users from joining families they don't belong to**

  Status: **APPLIED + ATTACK-TESTED ON STAGING (2026-11-14). Not on production.**
  Priority: P0
  Category: Security / Privacy (minors)
  Written as `023_family_join_rpc.sql`. Staging result: 12/12 across the
  attack suite and the happy path — a stranger sees 0 families, a direct
  `parent_accounts` insert is rejected, `join_family()` on a valid code
  yields only `pending`, a pending link reads nothing, self-approval is
  rejected, brute force is blocked at attempt 6, and an APPROVED parent can
  read the child's UTR history while an unlinked stranger still cannot.
  Two real bugs were found and fixed in the process — see SECURITY_CHECKLIST
  S-15 (the rate limiter recorded nothing, because raising rolled back its
  own log) and S-16 (closing the hole also closed the legitimate
  parent-read path, since they were the same mechanism).
  **Code landed 2026-11-14** (migration 026 + `lib/auth.ts` rewrite + UI).
  All three `lib/auth.ts` breakages closed; `generateFamilyCode()` now uses
  `crypto.getRandomValues`. Approve/deny card on /today and /family, joiner
  waiting screen with Remind + Re-enter, declined and no-family states, and
  a roster with role/status/remove. End-to-end on staging: **30/30** across
  nine scenarios. **023 + 026 + the code ship as one unit.**
  Production rollout + rollback: HANDOFF §J steps 3 and 4b.
  Why this matters: `families` has policy `families readable` = `true` for all authenticated users (confirmed live). Any user can list every family code, set their own `profiles.family_code` + `role='parent'` (P0-1), or insert a `parent_accounts` row for any code (policy only checks `user_id = auth.uid()`). They then pass `is_family_member()` / `is_parent_member()` and can read that child's profile (incl. email, GPA, grade), UTR history, matches, outreach, check-ins, and write the family budget. Family codes are `FIRSTNAME-XXXX` with `Math.random()` — guessable even without the list.
  Dependencies: P0-1
  Affected files: `lib/auth.ts` (`generateFamilyCode`, parent signup, join flow), `components/auth/*parent*`, new migration `023_family_join_rpc.sql`
  Affected database objects: `families`, `family_codes`, `parent_accounts`, `profiles.family_code`, helper functions
  Security considerations: Replace direct writes with a `SECURITY DEFINER` RPC `join_family(code text)` that (a) looks up the code, (b) creates a *pending* parent link, (c) requires the player (or for under-13, the creating parent) to approve. Drop `families readable`; replace with members-only read. Generate codes with `crypto.getRandomValues`, ≥ 10 chars, no name prefix. Rate-limit join attempts.
  Testing required: RLS tests: stranger cannot list families, cannot read a family after guessing a code, cannot write budget; approved parent can.
  Acceptance criteria: Above tests pass; existing 6 families still work.
  Deployment impact: Changes parent signup UX. Needs prod code that uses the RPC before the old policies are dropped.
  Notes: REQUIRES ADULT REVIEW — this is minors' data.

- [x] **P0-3 Remove fabricated school/coach data from every user-facing surface**

  Status: COMPLETE (commit "P0-3: remove fabricated school and coach data from
  the product"; verified on localhost at 1440 and 390 + `/dev/outreach-preview`)
  What landed: `coachName`, `coachEmail`, `recruitingPageUrl`, `recentRecruits`,
  `programNote` and `conferenceRank` are gone from the `School` type and from all
  68 catalog entries (and the `Recruit` type is deleted) — not just hidden, so
  nothing can render them again. School detail's "Coaching staff" card now says
  "Not tracked" and links to a staff-directory **web search**
  (`staffDirectorySearchUrl`), never a guessed athletics URL. The outreach "To"
  field is a user-typed, validated input that starts empty, with the same
  directory link beside it; "Open in Gmail" is disabled until the address parses.
  Roster UTR numbers carry `UTR_RANGE_SOURCE_LABEL` ("Unverified estimate") on
  school detail, the Schools browser header and compare drawer, the Plan target
  list, and the Legacy stat tiles. `lib/db/schools-catalog-honesty.test.ts`
  fails the build on any re-add (allowlist-based, so unanticipated field names
  are caught too).
  Still open here: the *numbers* themselves are still unsourced estimates —
  P1-DATA-1 is the real fix. This task only stopped presenting them, and the
  invented coach/recruit data, as fact.

- [x] **P0-4 Rewrite the coach email draft so it only states things the player told us**

  Status: COMPLETE (commit "P0-4: the coach email only says what the player
  actually told us"; verified by unit tests + rendering both extremes — a
  brand-new account with nothing logged, and a fully-populated one)
  What landed: no coach name, no conference standing, no recruit footprint, no
  program blurb (those went with P0-3). Removed on top of that: the program's
  "competitive line" (an unverified estimate of ours, recited back to the coach
  whose roster it describes), "my roadmap has me closing that gap well before
  I'd arrive on campus", "I'll be at several events this spring and would be
  glad to play in front of your staff", and the "full sectional and national
  schedule" characterization used when the player had logged nothing. The UTR
  now travels labeled "(self-reported)" in the subject, body and signature.
  `WEAKNESS_PHRASES` were flattened from invented specifics ("turning my
  forehand into a genuine point-ending shot from the ad corner") to a plain
  rendering of the area the player actually ticked — that florid detail was
  invented data about the player, just harder to spot than an invented coach.
  Forward-looking statements now derive from `tournamentsGoal` and are omitted
  entirely when it's 0. (Superseded: D3 removed them, and 049 replaced
  `tournamentsGoal` with the player-entered `tournamentsPlanned`.) The "To" field work (empty, user-typed, validated,
  staff-directory link, Gmail gated) landed with P0-3.
  Tests: 8 cases in `lib/db/schools.test.ts` asserting the absence of each
  removed claim, plus the degenerate-input case (no orphaned punctuation or
  blank-line runs when every optional sentence drops out).
  Standing rule this leaves behind: every sentence `buildCoachEmail` emits must
  trace to a value the player entered, or to the school's name / division /
  conference. Nothing else. If a future change wants to say more about a
  program, it needs sourced data (P1-DATA-1) first, not better phrasing.

- [ ] **P0-5 Fix production (`main`) breaking against the shared live database**

  Status: READY (needs a decision)
  Priority: P0
  Category: Deployment
  Why this matters: Production runs `main@df8a2df` (Vercel, confirmed). The DB already has migrations 011–021 from the redesign branch. `main`'s `components/coaches/coaches-view.tsx` writes `status: "contacted"`; migration 011's CHECK now only allows `researching|emailed|replied|call_visit|offer|committed`. Every "Mark contacted" in production fails. Other drift likely (budget policies in 019, outreach `has_tier('family')`).
  Dependencies: none
  Affected files: `main` branch
  Affected database objects: `coach_outreach`
  Security considerations: none
  Testing required: smoke-test every write path on prod after the fix.
  Acceptance criteria: Production can create/update outreach rows; a written list of every schema change since `main` and the prod code path it touches.
  Deployment impact: Either hotfix `main` (map `contacted→emailed`) or put production in a maintenance/"beta closed" state until the redesign branch is fixed and merged.
  Notes: Root cause is P0-6.

- [ ] **P0-6 Separate development/staging data from production**

  Status: **MOSTLY DONE (2026-11-14) — staging exists; env wiring remains**
  Priority: P0
  Category: Deployment / Data safety
  Why this matters: Local dev, preview deploys, and production all use Supabase `tfpjssmhiptbwigarxpx`. A migration for an unmerged branch already broke prod (P0-5). Every local sign-in touches real users' data (this audit had to sign into a real account locally because no test project exists).
  What landed: the DB password reset fixed the tooling's own connection (no
  credential had to be copied anywhere). Verified the project was genuinely
  empty — 0 tables, 0 auth users, 0 storage, no migrations table — then
  applied all 23 of production's migrations **in production's real order**
  and confirmed a nine-category schema fingerprint matches prod exactly.
  Staging also holds three clearly-fake test users (`*@test.example`) and
  one family `TESTFAMILYA`, left as seed data.
  **Still to do:** point Vercel **Preview** and local **Development** at
  staging (Production stays put). Until that happens, local dev still reads
  real users' data — the original reason this was a P0. See TODO item 2.
  Note: staging is us-east-2, production us-west-1. Fine for correctness,
  not latency-identical.
  Dependencies: none — but it blocks P0-1 and P0-2, which must be applied to
  staging before production.
  Affected files: `.env.example`, Vercel env vars (Preview vs Production), `docs/DEPLOYMENT_CHECKLIST.md`
  Affected database objects: new Supabase project (or Supabase branching)
  Security considerations: Preview deployments must never get the prod service-role key.
  Testing required: confirm preview + local point at staging.
  Acceptance criteria: Production env vars exist only on Production; Preview + Development point at a staging project seeded with fake, clearly-labeled data.
  Deployment impact: High — env var reshuffle. Do it before any further migration.
  Notes: Use Supabase branching if the plan allows it; otherwise a free second project.

- [x] **P0-7 Remove every false claim from marketing and settings**

  Status: COMPLETE (commit "P0-7: remove claims the product can't back up";
  verified on localhost at 1440 and 390 by fetching `/`, `/pricing`,
  `/methodology`, `/sample-report`, `/schools`, `/settings` and asserting each
  removed phrase is absent from the served HTML)
  What landed, claim by claim:
  - "Rosters verified Oct 2026" → the `UTR_RANGE_SOURCE_LABEL` chip.
  - "Every team rating shows its source and date" → "Team ratings that are
    estimates are labelled as estimates."
  - "Rosters show source and date" (mobile hero) → "Estimates are labelled as
    estimates."
  - "A Sunday email with…" → "A weekly report you can open any time." The
    report is real (`/family/weekly-reports`); only the sending was fiction.
  - `/sample-report`: "Sent every Sunday to parents on the Family plan" → says
    plainly that Seeded doesn't email it. Its "Email settings" link (to the
    now-hidden notifications tab) is gone. "Verified Nov 3" → "Self-reported".
  - Settings → Notifications card **and** its left-nav tab hidden. Five
    toggles wrote real `user_settings` rows nothing ever read.
  - Settings → "Public recruiting page" toggle hidden. It claimed coaches
    could see results and video with parental approval; none of that exists,
    and the toggle wrote a real column, so a player could believe sharing was
    on (or off) when neither was true.
  - Delete account: "Removes everything within 30 days" → an accurate
    description of the only thing that happens (`deletion_requested_at` is
    set; a person actions it). Dialog and button copy likewise; the two-step
    confirmation stays.
  - Pricing: "Browse all D1 tennis programs" → "Browse 68 D1, D2 and D3
    programs" (real counts: 54/6/8, against ~1,100 real D1 programs).
  - Plan header "UTR · verified {date}" → "· self-reported {date}"; same on
    `/tournament-fit`. The `lastVerified` variable is renamed `lastLoggedUtr`
    so the next reader isn't misled by the code either.
  - Methodology: the three-level confidence model (keyed on a roster
    verification date that doesn't exist) now states where the data actually
    is. "We check reports within 48 hours and note the fix date" → no
    turnaround promise. Same for the homepage's "we fix it within 48 hours".
  - "compares you to real rosters" (hero, onboarding, and both pages'
    `metadata.description`) → "real programs". The schools are real; the
    roster numbers aren't sourced.
  - Homepage parent stat card labelled "Example", matching the Today mock.
  - Legacy: "Log a verified rating" → "Log your current rating".
  Dead code removed with it: the notification-prefs and public-page state in
  `seeded-settings-view.tsx` were fetching `user_settings` on every load for
  UI nobody renders. `lib/db/settings.ts` and `notifications-card.tsx` are
  deliberately left intact for when either feature is real (POST-V1).
  Guard: `lib/copy-honesty.test.ts` scans every shipped `.ts`/`.tsx` under
  `components/` and `app/` for all nine phrasings and fails the build.
  Comments may still quote the old copy (that's the documentation); only live
  code is checked. Confirmed the guard actually fires by reintroducing
  "Rosters verified Oct 2026" and watching it fail.
  Standing rule this leaves behind: a claim ships only once the code behind it
  does. Two of these ("Sunday email", "public recruiting page") were features
  someone intended to build, described in the present tense in the meantime —
  that's the failure mode to watch for, not deliberate overstatement. When one
  of them becomes real, delete its entry from `lib/copy-honesty.test.ts` in the
  same commit that makes it true, rather than rewording around the check.

- [ ] **P0-8 Minors' privacy, consent and deletion**

  Status: **MECHANISMS DONE + ATTACK-TESTED ON STAGING (2026-11-14). Not on
  production. The privacy POLICY is still open and REQUIRES LEGAL/ADULT
  REVIEW.**
  Built (migrations 029, 030, 031 + `v1` code):
  - **Real deletion.** `delete_my_account()` removes every row keyed on the
    account and the auth user itself. Takes no arguments — it reads
    `auth.uid()`, so it cannot delete anyone else by construction, which is
    why it needs no service-role client. The family is deleted only when the
    departing account was its LAST member, counted across BOTH shapes a
    membership takes (`profiles.family_code` and `parent_accounts`) —
    counting only the first would have deleted a parent-first family out
    from under the child. `season_budgets`/`budget_expenses` have no FK on
    `family_code`, so they are removed explicitly; everything else cascades.
    Staging: 17/17.
  - **Data export.** `GET /api/account/export` returns every row the caller
    owns plus the family budget, as JSON, read through the caller's own RLS.
    `lib/db/account-export.test.ts` fails the build if a table in the
    generated types is neither exported nor listed in
    `ACCOUNT_EXPORT_OMISSIONS` with a reason.
  - **Under-13 consent.** Birth year is stored (year only — a full DOB is a
    permanent identifier for a child, and the ambiguous year rounds TOWARD
    asking for consent). `consent_status` is derived by the trigger and
    never accepted from the request body; `birth_year` is write-once from
    the client, which is the load-bearing half (edit your birth year and the
    gate re-derives as `not_required`). A `pending` account reads and writes
    nothing but its own profile row, enforced by a RESTRICTIVE policy on 21
    tables rather than by the UI. An under-13 is offered no "create a
    family" path, because nobody in a family of one can consent. The adult
    approving the join records consent in the same action, under copy that
    says plainly that Seeded cannot verify adulthood. Staging: 24/24.
  - **Nothing about a minor is public by default.** 027 dropped the policy
    that made `privacy_level='public'` mean anything; new accounts record
    `private`.
  **Still open:** the privacy policy and terms. Mechanisms exist; the
  document that explains them to a parent, lists processors (Supabase,
  Vercel, Whop, Google Analytics) and states retention does not. Claude is
  not writing that.
  Priority: P0
  Category: Legal / Privacy
  Why this matters: Users are 13–18, and under-13s are allowed via a parent-created account. The privacy policy is one paragraph inside `/terms`. It doesn't list processors (Supabase, Vercel, Whop, Google Analytics, Google Gemini), retention, parental rights, or how deletion works. The under-13 check is client-side only (birth year isn't even stored). Account deletion doesn't delete. GPA, grade, email and UTR history of minors are stored.
  Dependencies: P0-1, P0-2
  Affected files: `app/terms/page.tsx`, new `app/privacy/page.tsx`, deletion job (Supabase scheduled function or Vercel cron), onboarding
  Affected database objects: `profiles.deletion_requested_at`, all user tables (cascade audit)
  Security considerations: Hard delete must cover `auth.users` + every table; check `NO ACTION` FKs (`season_budgets.updated_by`, `budget_expenses.created_by`).
  Testing required: deletion E2E on staging.
  Acceptance criteria: Reviewed privacy policy + terms; COPPA approach decided by an adult/lawyer; deletion job runs and is logged.
  Deployment impact: medium.
  Notes: Claude can draft; a parent/lawyer must approve. Do not present drafts as legal advice.

---

## Current P1 blockers (important before launch)

- [x] **P1-SEC-1 Remove `/api/training/copilot` (Gemini)** — COMPLETE (commit
  "P1-SEC-1 + P1-SEC-5: delete the copilot and Stripe routes"). Deleted the
  route, `components/training/training-copilot.tsx`, and the
  `applyCopilotActions`/`resolveCopilotTypeId` handlers in `training-view.tsx`
  that turned model JSON into real create/update/delete on the player's
  sessions. `@google/genai` uninstalled; the AI key removed from
  `.env.example`. Verified: `POST /api/training/copilot` → 404, `/training`
  → 200, build 134 → 130 pages.
  **Still needs Niran:** delete the AI key from Vercel **and revoke it at
  Google**. An unused key in an env var is still a live credential.
  (Niran took this on 2026-11-11 and is doing it by hand.)
- [x] **P1-SEC-2 Restrict public-profile reads** — COMPLETE on staging (027).
  Dropped `profiles_discovery_read` outright rather than narrowing it: V1 has
  no public-profile surface at all, so "your own row, plus a family that has
  approved you" is the honest rule. Deliberately NOT replaced with a narrow
  view — a mechanism for a feature that does not exist, with no reader, that
  would trip the security-definer-view advisor. Same leak fixed one table
  over: `badges_read` exposed any badge row of any 'public' profile.
  Verified: stranger sees 1 profile (their own), 0 badges, 0 friendships, 0
  families; approved parent still reads the child, the family and the UTR
  history. Rollback: HANDOFF §J step 5.
  ~~ORIGINAL:~~ — `profiles_discovery_read` lets any authenticated user read the *whole row* (email, GPA, grade, family_code, stripe ids) of any profile with `privacy_level='public'` (1 such row live). Friends feature is gone, so drop the public/friends branches or expose a narrow view. Acceptance: SQL test as stranger returns no columns beyond name/grad year (or nothing).
- [~] **P1-SEC-3 Rate limiting + abuse controls** — the half app code can
  reach is COMPLETE on staging (028). Every write route consumes a
  Postgres-backed per-user, per-bucket hourly limit and returns a friendly
  429 with `Retry-After`. Postgres, not a module-scope Map, because Vercel
  runs many instances: an in-process counter multiplies every limit by the
  instance count. The limits live INSIDE the SQL function — a signature
  taking a `limit` argument would let the caller raise its own ceiling. Fails
  closed. `lib/rate-limit.test.ts` asserts the TypeScript bucket list matches
  the migration's CASE in both directions.
  **The other half is impossible from here:** login, signup and password
  reset go from the browser straight to Supabase Auth, so no Seeded route or
  middleware is ever on that path. Supabase's own per-IP limits and
  leaked-password protection are the only controls for them, and both are
  project settings (Niran).
  ~~ORIGINAL:~~ — none exist on any API route, signup, family join, or check-in. Add Vercel Firewall rate-limit rules (cheapest) for `/api/*` and auth. Enable Supabase leaked-password protection (advisor WARN, confirmed).
- [x] **P1-SEC-4 Security headers** — COMPLETE on `v1`, verified against a
  production build (`next build && next start`): all headers present, zero
  CSP violations across `/`, `/onboarding`, `/signup`, `/parent-signup`. CSP,
  HSTS (2 years + subdomains; `preload` deliberately NOT set — close to
  irreversible and an owner's call), `X-Frame-Options: DENY`,
  `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`,
  `Cross-Origin-Opener-Policy`. Enforcing, not report-only.
  **Partial on purpose:** `script-src` keeps `'unsafe-inline'`. Removing it
  needs per-request nonces, and nonces need a middleware.ts, which `main`
  does not have (the maintenance-page middleware was removed 2026-11-16). It still blocks every off-origin script host,
  which is the realistic attack. Nonce upgrade is P2 and is recorded as such
  rather than written up as done.
  ~~ORIGINAL:~~ — `next.config.mjs` sets none. Add CSP (start report-only), `X-Frame-Options: DENY`/`frame-ancestors 'none'`, `Referrer-Policy`, `Permissions-Policy`, `X-Content-Type-Options`.
- [x] **P1-SEC-5 Remove dead billing surface** — COMPLETE (same commit).
  Deleted `/api/stripe/{checkout,portal,webhook}` and `lib/stripe.ts`;
  uninstalled the `stripe` package; removed the Stripe vars from
  `.env.example`. The `profiles.stripe_*` columns stay until a cleanup
  migration — no code reads them. Verified: `POST /api/stripe/checkout` → 404.
  **Still needs Niran:** delete the Stripe vars from Vercel and revoke the
  secret key in the Stripe dashboard.
  (Niran took this on 2026-11-11 and is doing it by hand.)
- [x] **P1-SEC-6** — COMPLETE on staging (027), with a finding worth keeping.
  Dropped `are_friends()`; revoked `current_family_code()` and
  `generate_family_code()` from `authenticated` (the latter let anyone probe
  the code space without touching 023's rate limiter). **The advisor's
  suggestion cannot be applied to the four helpers used inside RLS
  policies** — Postgres checks EXECUTE against the role running the query,
  so revoking fails the policy closed. Tested on staging, not reasoned
  about. Every remaining RPC is inventoried with who may call it and why in
  `docs/SECURITY_CHECKLIST.md`.
  ~~ORIGINAL: Revoke EXECUTE on helper functions from `authenticated` where RLS doesn't need direct RPC access** — advisor flags `are_friends`, `current_family_code`, `has_tier`, `is_family_member`, `is_parent_member` as callable via `/rest/v1/rpc/*`. Low impact (they only answer about the caller) but `is_family_member(code)` is an oracle for valid family codes until P0-2 lands. Drop `are_friends` entirely.
- [x] **P1-FIT-1 Fit bands disagree between screens** — COMPLETE (commit
  "P1-FIT-1 + P1-FIT-2: one fit band, and stop capturing a placeholder UTR").
  `whatIfProjectionFor()` now always returns a projection: real history for
  "My pace", and for "+1.5/yr"/"Custom" a synthetic straight line
  (`syntheticUtrHistoryFor`) that arrives at the hypothetical UTR on the
  senior-summer milestone, so `classifySchoolFit` can reach "out-of-range".
  The untouched panel passes the **real** projection — the same object every
  other screen passes — which makes cross-screen agreement structural rather
  than coincidental.
  Why `undefined` was wrong: it reads like abstaining, but `classifySchoolFit`
  answers "reach" for *every* below-floor school when it has no projection.
  So the "safe" option was silently making the most flattering claim about
  all 37 programs.
  Tests: `lib/fit-band-consistency.test.ts` (9) asserts classify/explain/count
  agree per school, that a hypothetical mode can still say out-of-range, that
  row bands equal the chip counters, and that a higher hypothetical never
  yields a worse band. Confirmed the suite fails (9 tests) when
  `whatIfProjectionFor` is reverted to returning `undefined`.
  Verified live at 1440 on `/schools`: untouched → Reach 37 and every row
  "Reach", matching `/schools/stanford-m`; "+1.5/yr" → 7.8 and Out of range
  37 with every row "Out of range"; custom 13.5 → Target 12 / Likely 25,
  counters summing to 37 and matching the rows; Reset → back to untouched.
- [x] **P1-FIT-2 Schools page shows the wrong UTR** — COMPLETE (same commit).
  `useWhatIfUtr` no longer seeds state from props. It stores only the
  player's explicit choice (`WhatIfOverride | null`); with no choice, the
  displayed UTR and mode are **derived** from current props, so they track
  the real player the moment it loads. That removes the whole class of bug
  rather than patching one instance — re-seeding from an effect would have
  lost the same race one tick later.
  Also fixed the second half: no pace button is highlighted until the player
  picks one (`activePaceMode`). Previously "+1.5/yr" rendered as selected
  next to a value that was just the current UTR — a pace nobody chose,
  attached to a number it didn't produce.
  The derivation was extracted to a pure `resolveWhatIfDisplay()` so it's
  testable without a DOM (the repo has no React testing setup and adding one
  wasn't justified for this). 5 tests cover it, including the exact
  regression: placeholder 7 → real 5.81 with no override.
  Verified live: `/dev/plan-preview` (a 9.42 player) shows "What if my UTR is
  9.4" and "You 9.4", not 7.0.
- [ ] **P1-FIT-3 Projection outputs are nonsense on noisy data** — Stanford page: "Pace: Projected 4.3 by Jun 1, 2028" for a 5.81 player; Plan chart band runs from ~6.2 down to ~2.0. One logged entry of ~7.0 between ~4.3 and ~5.6 dominates the regression. Fix: outlier rejection, floor projection at current UTR minus a small decay, show "not enough consistent data" instead of a falling forecast.
- [x] **P1-FIT-4 Pre-auth "Reach" is unbounded** — COMPLETE.
  `realisticPaceProjectionFor()` (lib/what-if-utr.ts) builds the synthetic
  line a visitor would be on improving at
  `REALISTIC_UTR_IMPROVEMENT_PER_YEAR.max` to the summer before senior year,
  and both pre-auth screens — the homepage calculator and `/onboarding` —
  pass it. The MAX of the range, not the middle: "could I close this gap at
  all?" deserves the most generous realistic answer, so a school still
  marked out-of-range is one that stays out of reach on the best realistic
  trajectory. Verified live on a production build: a 3.0 men's visitor who
  previously saw "Reach 37 · Out of range 0" now sees 0 in every in-range
  band. Guarded by five new cases in `lib/fit-band-consistency.test.ts`.
  **It exposed a copy bug:** the fit-report footnote said "{total} programs
  for Men's in the catalog" using the in-band total, which was only ever
  equal to the catalog size because everything below the floor counted as
  Reach. It now reads the catalog length. ~~ORIGINAL:~~ — the homepage calculator and onboarding call `classifySchoolFit` without a projection, so a 3.0 UTR player sees Stanford as "Reach". Use a fixed realistic-pace cap (0.5–1.5/yr from `REALISTIC_UTR_IMPROVEMENT_PER_YEAR`) to mark Out of range.
  **Now the last place this pattern survives.** P1-FIT-1 removed the
  `undefined` projection everywhere else; `seeded-pre-auth-onboarding.tsx:44`
  is the remaining `classifySchoolFit(utr, s)` with no third argument.
  Visible today on a signed-out `/schools`: the placeholder 7.0 user gets
  "Reach 37 · Out of range 0" — internally consistent now (every screen
  agrees), but still too generous. `syntheticUtrHistoryFor()` from
  `lib/what-if-utr.ts` is the ready-made tool: feed it a realistic-pace
  target instead of a hypothetical one.
- [ ] **P1-DATA-1 Real roster import (migration 012)** — see DATA_QUALITY.md. This is the real fix for P0-3 and the single most valuable product task. Includes coverage below D1-elite: a 5.81 UTR player currently has **zero** schools in range (closest: Middlebury, 4.7 below avg). Without D2/D3/NAIA/JUCO coverage the product has no answer for most juniors.
- [ ] **P1-UX-1 Theme flips between pages** — Today and Plan render light, Schools/Outreach/Events/Settings render dark in the same session; Settings shows "Match system" selected while localStorage has `seeded.mode=light`; the sidebar toggle label switches between "Light mode" and "Dark mode". Fix the hydration order in `lib/context/design-context.tsx`.
- [x] **P1-UX-2 Remove Legacy from the product** — DONE 2026-11-20 (PR-LEGACY): deleted, routes kept as server redirects, `lib/no-legacy-theme.test.ts` guards it. Was: users can reach "Legacy theme" (Settings → Appearance) and "Switch to Legacy" (app footer). Legacy doubles every bug surface (two contact pages, two coach views, legacy `/dashboard`, `/training`, `/coaches`, the copilot). Freeze then delete for V1; keep redirects.
- [ ] **P1-UX-3 Mobile `/schools` table is clipped** — at 390px the "Your fit" column and badge are cut off with no scroll affordance. Make rows stack on mobile.
- [ ] **P1-UX-4 Mobile `/plan` pace warning collapses** — the warning text wraps to one word per line beside "Show realistic targets". Stack the button under the text below `sm`.
- [~] **P1-OPS-1 CI** — WORKFLOW COMMITTED, BRANCH PROTECTION STILL NEEDED.
  `.github/workflows/ci.yml` runs `npm ci` → typecheck → lint → tests →
  build on every PR into `main` or `v1`, and on every push to either.
  Single job named `verify`, so there is exactly one required status check to
  configure. Node pinned to 24 to match the Vercel project's runtime —
  CI passing on a different major than production builds on is a gap worth
  not having. Needs no secrets: verified `next build` completes with
  `.env.local` removed entirely.
  The build step retries up to 3× for the `next/font` flake (see the P2 item
  on self-hosting fonts); typecheck, lint and tests get one attempt each
  because they're deterministic.
  **Still needs Niran (GitHub settings, not a file):** Settings → Branches →
  add a rule for `main` → *Require a pull request before merging* + *Require
  status checks to pass* → select **`verify`**. Without that, the workflow
  reports but blocks nothing.
- [~] **P1-OPS-2 Error tracking + uptime** — PARTIAL 2026-11-21 (`feat/monitoring`): structured, sanitised server logs (`lib/server-log.ts`) at every API failure point, `GET /api/health`, and an hourly GitHub Actions uptime check on `/` and `/api/health` (`.github/workflows/uptime.yml`). NOT done: alerting (5xx rate, webhook/deletion failures) and error grouping — needs a Vercel log drain or Sentry, Niran's call. Original: add Sentry (or Vercel's log drains + alerts) and an uptime check on `/` and `/api/health`.
- [x] **P1-OPS-3 Migration history drift** — RESOLVED 2026-11-14. Both live-only migrations accounted for: one recovered as a single real statement, the other shown to need no content (`rls_auto_enable` is a Supabase platform default, and `020` already does its revokes). Also uncovered a bigger problem — the repo did not reproduce production at all; see migration 025 and DATABASE_SPEC. Original note follows. ~~ — live history uses timestamps (`20261110205721_outreach_stages`, …) while the repo uses `011_…`; two live migrations (`rls_auto_enable_revoke_direct_grants`, `set_updated_at_revoke_authenticated_direct_grant`) exist only as comments inside `020`. Add them as real files and document the mapping in DATABASE_SPEC.md.
- [~] **P1-PRICE-1 Paywall placement** — CODE COMPLETE; MIGRATION APPLIED + TESTED ON STAGING (6/6: Free blocked from outreach, Player allowed, Free capped at 3 targets, Player unlimited, downgraded account can still prune). Not on production.
  Niran's decision (2026-11-11): **outreach belongs in Player ($19), not
  Family ($39); Free tracks 3 schools.** Outreach is the core recruiting
  loop — gating it at the top tier put the product's whole point behind the
  most expensive plan, while the tournament fit checker (already free and
  public) was advertised as a Family feature. Family is now genuinely about
  the parent side: read-only dashboard, season budget, weekly report.
  Prices unchanged ($0/$19/$39), so the Whop webhook's `TIER_PRICE_USD`
  needed no edit.
  Landed in code: `FEATURE_TIER` + `FREE_TIER_TARGET_SCHOOL_LIMIT` in
  `lib/types.ts` (one source the UI, the API route and the pricing table all
  read), `PaidGate required={FEATURE_TIER.outreach}`, a 403 with a real
  sentence in `/api/profile`, a star-button guard that explains the cap
  rather than letting the write fail, and rewritten pricing cards + matrix.
  9 tests in `lib/tier-gating.test.ts`.
  **Still open — needs the migration applied:**
  `024_tier_gating_outreach_player_free_targets.sql` moves the RLS policy to
  `has_tier('player')` and adds the Free-target trigger. Until it runs the
  gating is cosmetic: `profiles` is directly PATCHable via PostgREST, so the
  route check can be routed around (the P0-1 lesson), and `coach_outreach`
  still demands family tier. **Do not merge `v1` to `main` without it.**
- [ ] **P1-AUTH-1 Google sign-in callback** (from HANDOFF H.3) — or remove the Google button for V1.
- [ ] **P1-TRAIN-1 Remove the auto-generating training wizard** (HANDOFF H.2). Training is POST-V1 anyway.

## Current P2 tasks

- [ ] Homepage header nav wraps to two rows at ~1280–1520px widths ("Fit report · Tournament checker · Schools" / "For parents · Pricing") — give the nav `flex-nowrap` and collapse to a menu below `lg`.
- [ ] Homepage: the "UTR TELLS YOU WHERE YOU STAND…" eyebrow sits 6px from the trust band's bottom border (no top padding) — add section padding.
- [ ] Homepage: FAQ column (≈510–1003px) doesn't align with the 415–1098px content column; FAQ `<summary>` rows are ~16px tall (touch target < 24px).
- [ ] Homepage: "Who built this" card has ~70px dead space and "Seeded's founder" with no name; the parent stat card ("+0.12, 2, $1,840") isn't labeled as an example the way the Today mock is.
- [ ] Homepage: two `<h1>` elements in the DOM (desktop + hidden mobile); use one.
- [ ] Login page uses Legacy styling (slate-blue inputs, pill button, orange eyebrow) inside the Seeded shell; inputs rely on placeholders, no visible labels.
- [ ] Chart SVG text renders in a serif fallback (Today "UTR vs plan": "Mar '26", "Jun '27 · 7.10"); the right-edge label is clipped. Set `font-family` on the SVG.
- [ ] Today: first paint shows "Log a few more UTR results to unlock a projected range" and a single dot, then swaps to the real chart — wrong empty state flashes. Show a skeleton until data loads.
- [ ] Date formats disagree: "Next checkpoint: 7.10 by Jun 1" (Today pill) vs "by Jun '27" (card) vs "Jun 2027" (Plan).
- [ ] "Live data, your own account." footer text on Today/Plan reads like debug output.
- [ ] Events: week calendar squeezed into a ~225px column shows Mon–Thu only with a horizontal scrollbar; first hour label is clipped. Give it full width or default to an agenda list.
- [ ] Settings vs Billing: the "Settings" title and left nav sit 3px further right on `/settings/billing` than on `/settings` (503px vs 506px; nav 514 vs 517).
- [ ] Pricing: the "Most popular" badge pushes its card ~7px lower than the others (now the Player card, after P1-PRICE-1); gradient headline text is off-palette.
- [ ] Pricing comparison table on mobile: the table is 640px inside a 350px `overflow-x-auto` wrapper at 390px, so only the Free column is visible and there is no scroll affordance — the other two columns look missing rather than scrollable. Confirmed 2026-11-11. `origin/macbook-backup` has a pre-redesign attempt at this (commit `7972882`) if it's useful.
- [ ] Schools row: chevron + checkbox + star = three tiny unlabeled controls; the compare checkbox is a near-invisible dark square.
- [ ] Settings placeholders "Bethesda, MD" and "3.7" look like real values.
- [ ] `/schools/cornell` 404s (real slugs are `cornell-m`/`cornell-w`); redirect bare slugs to the user's gender.
- [ ] School detail: layout shifts ~15px horizontally after load; footer starts 10px right of the sidebar edge.
- [ ] SEO: every school page has the same `<title>`; add `generateMetadata`. Sitemap lists legacy/redirecting `/cost-calculator`, `/how-it-works`, `/parents` and omits `/methodology`. See SEO_CHECKLIST.md.
- [x] `.env.example` drifted from the code (listed vars nothing read, omitted vars that were read). Fixed in the audit, and again on 2026-11-11 when the AI/Stripe names were removed with their routes. It is now the authoritative list: if a name isn't in it, no code path reads it. Keep it that way.
- [ ] `tsc --noEmit` fails on stale `.next/types/app/friends/page.ts`; exclude `.next/types` of deleted routes or `rm -rf .next` in CI.
- [ ] **Self-host the `next/font` Google fonts.** `next build` fetches them at build time and intermittently dies with `Cannot read properties of null (reading '1')`. Measured 2026-11-11: several failures and several successes across otherwise identical local runs, with and without env vars — a network flake, not a code fault. CI retries the build up to 3× to stop it producing random red builds (a required check that fails at random is one people learn to force-merge past). Self-hosting removes the build-time network dependency entirely; delete the retry in `.github/workflows/ci.yml` when it lands.
- [ ] Whop checkout `redirect_url` points to legacy `/dashboard?checkout=success`.
- [ ] Recruiting checklist repeats the same NCAA disclaimer 6 times; auto-tracked items look like disabled checkboxes.
- [ ] UTR entry validation: no outlier warning when a new entry differs from the last by > 1.0.

## Current P3 tasks

- [ ] Drop `friendships`, `badges` tables and `are_friends()` (dead features).
- [ ] Delete `REVAMP_REPORT.md`, `UI_AUDIT.md`, `SUPABASE_SETUP.md`, `AGENTS.md` once their content is in docs/.
- [ ] Move dev preview harnesses behind a single `app/dev/layout.tsx` guard.
- [ ] Reconsider Framer Motion + Recharts bundle cost on mobile.

---

## V1 scope

### MUST SHIP FOR V1
- Email/password signup, login, logout, password reset
- Onboarding incl. under-13 → parent-created account (server-enforced)
- Real school catalog with source + date on every number (P1-DATA-1)
- Fit bands (Likely/Target/Reach/Out of range) that agree everywhere
- Plan: manual UTR log, trajectory, checkpoints
- Schools browse + school detail + save to targets
- Outreach tracker (stages, notes, reminders) with user-supplied coach contact and an honest draft
- Family: parent read-only view + season budget, with a safe join flow
- Billing through Whop with tiers that can't be self-assigned
- Working account deletion; reviewed privacy policy + terms

### SHOULD SHIP FOR V1
- Tournament fit checker (public, already works)
- Events: tournaments + results (calendar optional)
- Sunday check-in
- Dark mode (only once theme flipping is fixed)
- CSV data export
- Google sign-in (only if P1-AUTH-1 is done properly)

### POST-V1 (do not block launch)
- AI training copilot, training calendar/templates
- Weekly parent email, any notifications
- Public recruiting page, alerts
- Yearly pricing / pricing redesign
- Transfer portal, similar players, recruiting probability, commitment tracking, roster openings
- ~~Legacy design system (delete, don't ship)~~ — deleted 2026-11-20 (PR-LEGACY)
- Stripe

## Deferred features
Everything in POST-V1 above. "Leaving" counts and "Data/verification" columns stay hidden until P1-DATA-1 provides real class years and verification dates.

---

## Architecture tasks
- [ ] P0-6 staging project. [x] P1-UX-2 delete Legacy (2026-11-20). [ ] P1-SEC-5 delete Stripe. [ ] Move the school catalog from TS files to Postgres (P1-DATA-1). [x] Add `/api/health` (2026-11-21, `feat/monitoring`).

## Database tasks
- [ ] P0-1, P0-2, P1-SEC-2, P1-SEC-6, P1-OPS-3. [ ] Migration 012 teams/players/roster_sources. [ ] Drop dead tables (P3). [ ] RLS test suite (see QA_CHECKLIST.md).

## Data-quality tasks
- [ ] P0-3. [ ] P1-DATA-1. [ ] Reliability classification on every rating (DATA_QUALITY.md). [ ] Outlier detection on user UTR entries.

## Security tasks
- [ ] P0-1, P0-2, P1-SEC-1…6. See SECURITY_CHECKLIST.md.

## Product tasks
- [ ] P0-4, P0-7, P1-PRICE-1, P1-FIT-1…4, P1-TRAIN-1.

## UX tasks
- [ ] P1-UX-1…4 and all P2 visual items above.

## Performance tasks
- [x] **2026-11-15: measured.** Lighthouse mobile on a production build:
  performance 73–81, limited by LCP (5.1–6.0 s simulated, 4× CPU throttle).
  TBT 0–10 ms and CLS ≤ 0.09, so the pages are not janky — just slow to
  paint the largest element. Not optimised: a local `next start` is the
  wrong thing to tune against; measure the real deployment next.
- [ ] `/sample-report` reports no FCP at all, so Lighthouse scores it 0 —
  a measurement anomaly, not a broken page. Bisect plan in `docs/TODO.md`.
- [ ] The catalog still ships as a TS module to the client; after P1-DATA-1, page it from the DB. The catalog ships as a TS module to the client; after P1-DATA-1, page it from the DB. No other bottleneck was observed at current scale (8 profiles).

## Accessibility tasks
- [x] **2026-11-15: 202 axe violations → 0** across 10 pages at 375px and
  1440px, and Lighthouse mobile accessibility is 100 on every scoreable
  page. Fixed: the `--c-stone-light` contrast token (127 nodes), the
  `/schools` row's nested interactive controls (74), the unfocusable
  `/pricing` table scroller, and the footer's h4 headings (heading-order).
  332 focusable elements checked — all have a visible focus ring.
- [ ] Still open: FAQ and row-control touch targets ≥ 24px. [ ] Keyboard
  pass on the what-if slider and calendar drag (neither is on the 10 pages
  audited). [ ] Chart text alternatives (summary sentence already present —
  keep it).

## SEO tasks
- [x] **2026-11-15:** every public page now has a unique title, description
  and canonical (6 of 10 had no canonical; `/pricing`, `/schools` and all 68
  school pages shared the site-wide default title). Lighthouse SEO 100.
  robots.txt was disallowing the superseded routes (`/dashboard`,
  `/roadmap`, `/coaches`) while the live gated ones (`/today`, `/plan`,
  `/outreach`, `/events`) were crawlable — now derived from
  `lib/seo/private-routes.ts` with a test that walks the app directory. The
  sitemap was missing the privacy policy.
- See SEO_CHECKLIST.md for the rest.

## AI tasks
- [x] P1-SEC-1 — copilot removed. **V1 now ships no AI feature at all.**
- [ ] Any future AI feature must separate DATABASE FACTS from AI INTERPRETATION and pass every rule in CLAUDE.md (validated structured output, timeout, per-user rate limit, input cap, never another user's data, never an invented recruiting fact, labelled as AI interpretation, degrades when the provider is down). None of that existed in the copilot — that's why it's gone rather than patched.

## Email tasks
- [ ] P0-4. [ ] Hide weekly-digest promises (P0-7). Post-V1: pick a provider (Resend), double opt-in for parents, unsubscribe, bounce handling.

## Testing tasks
- [ ] RLS tests, API route tests, Playwright E2E for the 20 journeys in QA_CHECKLIST.md, CI (P1-OPS-1).

## Deployment tasks
- [ ] P0-5, P0-6, P1-OPS-1. See DEPLOYMENT_CHECKLIST.md.

## Legal/privacy tasks
- [ ] P0-8 (REQUIRES LEGAL/ADULT REVIEW). [ ] UTR data: the product stores self-reported numbers only — keep it that way; never scrape. [ ] Roster data licensing review before import (DATA_QUALITY.md §Licensing).

## Monitoring tasks
- [~] P1-OPS-2. Alerts: 5xx rate on `/api/*`, Whop webhook failures, deletion job failures, data freshness > 120 days on any roster.
  2026-11-21: the first three are now LOGGED (`api.*.write_failed`, `whop.webhook.*`, `account.deletion.failed` in Vercel runtime logs) but nothing alerts on them. Uptime of `/` and `/api/health` is checked hourly by `.github/workflows/uptime.yml` (failure = GitHub's Actions notification only). Roster freshness: nothing yet.

---

## Launch checklist
- [ ] Zero open P0. [ ] Zero open P1-SEC. [ ] Staging exists and every migration ran there first. [ ] CI green on `main`. [ ] 20 QA journeys pass on staging and production. [ ] Fit bands identical across screens for 3 test players. [ ] No unsourced number visible anywhere. [ ] Privacy policy + terms approved by an adult. [ ] Rollback rehearsed (Vercel "Promote previous deployment"). [ ] Error tracking + uptime alerts firing to a real inbox.

## Post-launch checklist
- [ ] Weekly: review error tracker, Whop webhook log, roster freshness. [ ] Monthly: Supabase advisors (security + performance). [ ] Each research session: re-run roster import on staging, then prod.

## Future roadmap
Post-V1 list above, in this order: weekly parent email → notifications → public recruiting page → transfer portal tracking → similar players.

---

# NEXT 10 TASKS

Rewritten 2026-11-20 (night), for after the developer review on 2026-11-21.
The launch list this replaces (production rollout, PR B, PR D, 049, Legacy)
is done; it is in git history (`git log -p -- docs/MASTER_ROADMAP.md`).
Production runs every migration through 051 (ledger 53, 2026-11-21).

0. ~~Migration 051 (PR #17)~~ — DONE 2026-11-21 (on production, merged).
1. **Ship the parent-approval rule** (Niran, 2026-11-21): the database half
   is BUILT ON STAGING as migration 052 (`feat/parent-approval-rule`) — only
   a parent approves another parent once a family has one, only a parent
   removes a parent. Left: review, then production on Niran's go
   (GO-SEQUENCE row 27, HANDOFF §J Step 27); Settings → Family showing who
   approved whom (`parent_accounts.approved_by` is already written) (docs/TODO.md
   "Who may approve a parent joiner"). Then the decided post-checkout Whop
   re-check (TODO "Post-checkout sync").
2. **Catalog team ranges from sources** (PR E #9 is phase 1, flag off):
   34 hand-curated ACC/SEC ranges from the owner's UTR database are on
   STAGING (`feat/utr-database-import`, 2026-11-21; floor = lower quartile,
   middle = median, decided). Next: the owner decides UTR licensing
   (DATA_QUALITY "Second source"), the same
   import runs on production on their go, rated imported programs feed the
   bands in place of the legacy estimates they duplicate, then the flag goes
   on. Every production band still rests on labelled estimates until then.
3. **`Player.currentUTR: number | null`** — remove the `0` sentinel (139
   uses in 38 non-test files, re-measured 2026-11-21); `lib/utr-sentinel.test.ts` keeps it safe meanwhile.
4. **Full UI revamp** against the mockups (DESIGN_MOCKUP_SPEC*) — decided
   2026-11-21: now, one screen per PR (DECISIONS).
5. **AI goal coach** — a player's goals → year/month/week goals (Claude API).
   V1 ships no AI; this needs its own privacy-policy section first.
6. **Wire the recruiting checklist into Today.** (Final-check PR B,
   `fix/ui-polish-b`, landed the sweep's Low "B" polish — open from it:
   B1/B2/B9/B15/B23 are Niran's flags, A15 belongs with the write routes.)
7. **Weekly email** — needs a real sending path (none exists; "Remind them"
   only re-sorts). Copy must not promise it before then.
8. **File splits**: ~~`lib/fit.ts`~~ (DONE 2026-11-21, `refactor/fit-split`:
   a pure move into `lib/fit/*.ts`, `lib/fit.ts` a barrel), `lib/auth.ts`,
   the schools browser, `signup-flow.tsx`, the dashboard view (boundaries in
   REVIEWER_GUIDE §9).
9. **Public SEO school pages** once ranges are sourced.
9b. **Parent email delivery** (final-check PR D): check production SMTP and
   do a real Google verify test (`~/seeded-evidence/final-check/prD/STEPS.md`).
   Until then the emailed link may never arrive. "Verify with Google instead"
   works only when `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED` is exactly "true" AND the
   Google provider is configured in that Supabase project (on for production,
   off for staging/Preview), and only for a Google account with the SAME
   address. Then the profile-less auth users it can leave (TODO, PR D review).
10. **Observability, part 2** — part 1 is done (`feat/monitoring`:
    sanitised server logs, `/api/health`, hourly uptime workflow). Still no
    alerting or error grouping: decide Vercel log drain vs Sentry (Niran),
    then alert on `"level":"error"` lines and on the uptime workflow.

Final-check (2026-11-21, `~/seeded-evidence/final-check/FINDINGS.md`): A1–A5,
B4 and B24 fixed by PR A (#32, `fix/known-bugs-a`, merged 2026-11-21). Rows closed by PR C (#33,
`fix/signup-onboarding-c`, merged 2026-11-21): A6 (email checked on its
field), A7 (no GA on the sign-in / sign-up pages), A16 (name placeholder,
birth-year/grade hint), B20 (one tense for the summer before senior year),
and the onboarding sign-up's nested form found on the walk. PR D (#29, `fix/parent-verify-google-d`, merged 2026-11-21) adds "Verify
with Google" for parents. PR E (#30, `fix/billing-e`, merged 2026-11-21) covers the billing rows; PR F (#31, `fix/uptime-f`, merged 2026-11-21) the uptime schedule and the Supabase check; PR B (#34, `fix/ui-polish-b`, merged 2026-11-21) the section-B polish. The other B/E rows are other PRs.

Still open from the R9 QA sweep after `fix/sweep-1` (row status in
`~/seeded-evidence/review-ready/r9-sweep/SWEEP.md`): H1's database half is
DONE (051, on production 2026-11-21; the sign-up INSERT is still uncovered —
TODO). Still open: M1, M2, M4, M5, M8, L2, L3, L5–L7,
L9–L11.

Niran's own list (dashboards/keys, not code): **turn off the Supabase GitHub
integration's deploy to production** (Supabase → production project →
Project Settings → Integrations → GitHub: "Deploy to production" off, or
disconnect; final-check `prF/SUPABASE_CHECK.md`) — never by renaming
migration files; confirm a scheduled Uptime run exists after PR F merges;
**run the $0 production
checkout test** (a 100%-off, one-use promo on Player monthly; steps and the
webhook API-version check in final-check `prE/PROD_CHECKOUT_TEST.md`) —
the only way to prove checkout → webhook → tier on production; revoke the old Gemini and
Stripe keys; Supabase and Vercel Pro before taking real money (Auth rate
limits and leaked-password protection are plan settings); an adult/lawyer
review of the privacy policy (with `docs/legal/proposed-policy-edits.md`);
**GA Admin → Data streams → web stream → Enhanced measurement: turn OFF
entirely** (page changes based on browser history, outbound clicks, site
search, form interactions, file downloads, video), then confirm in DebugView
that a calculator → /onboarding navigation sends no query; pick a GA
retention period. Follow-up (code): the homepage calculator still puts its
answers in the `/onboarding?utr=…&gradYear=…&gender=…` URL — move them out
of the URL (e.g. the sessionStorage hand-off the diagnostic already uses).
