import { FIT_BAND_RULE, FIT_ESTIMATE_SUFFIX, FIT_TEAM_AVERAGE_RULE, FitBadge, type FitBand } from "@/components/seeded/ui/fit-badge";
import { FIT_RATING_ONLY_NOTE, GOOD_MATCH_GAP_UTR, SCHOOL_FIT_BAND_MEANING, STRETCH_GAP_UTR } from "@/lib/school-fit";
import { RangeBar } from "@/components/seeded/ui/range-bar";
import { seededButtonVariants } from "@/components/seeded/ui/button";
import { utrToPct } from "@/lib/school-fit";
import { SUPPORT_EMAIL } from "@/lib/config/contact";
import { cn, formatTeamAverage, formatTeamUtr } from "@/lib/utils";
import { TOURNAMENT_CHECKER_TOC, TournamentCheckerMethod } from "./tournament-checker-section";

// Illustrative example for the Team ranges section — not a live school, just
// the same low/median/high numbers the mockup shows, run through the real
// utrToPct() scale so the bar's fill/tick/dot positions are mathematically
// consistent with every other RangeBar in the app (not hand-picked percents).
// Illustrative only (no real team): an example of the bar's parts.
const RANGE_EXAMPLE = { low: 8.8, median: 9.7, mean: 9.64, high: 10.6, you: 9.5 };

// Layout from Methodology.dc.html. The COPY is not the mockup's any more.
//
// The mockup documented a target-state system — per-player roster
// reliability, dated rosters, a players-leaving count, academics and
// preferences moving a band, a confidence level — and this page presented
// it in the present tense. Its opening sentence read "we compare your UTR to
// real, dated rosters, count who's graduating, add academics, and give you a
// band with a confidence level": four claims, none true of the code. Found
// in the 2026-11-15 overnight pass by reading the page against
// lib/school-fit.ts. Every sentence below now describes classifySchoolFit()
// (the gap to the team average on the school's row; Niran, 2026-11-30),
// schoolUtrRange() and lib/fit.ts as they are. lib/copy-honesty.test.ts
// holds the phrasings that were removed.
const REPORT_ERROR_HREF = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
  "Error on Seeded's methodology page"
)}`;

const TOC: { id: string; label: string }[] = [
  { id: "data-source", label: "Where the data comes from" },
  { id: "ratings-count", label: "Your rating" },
  { id: "team-ranges", label: "Team ranges" },
  { id: "players-leaving", label: "Players leaving" },
  { id: "how-fit-is-judged", label: "How fit is judged" },
  { id: "confidence", label: "Confidence" },
  { id: "what-we-cant-know", label: "What we can't know" },
  TOURNAMENT_CHECKER_TOC,
  { id: "fixing-mistakes", label: "Fixing mistakes" },
];

const DATA_SOURCE_ROWS: { label: string; body: string }[] = [
  // This table described a pipeline Seeded does not have. `School`
  // (lib/types.ts) stores a team's avgRosterUTR, minCompetitiveUTR and
  // usNewsRanking and nothing else — no roster rows, no per-player
  // ratings, no coach record, no source, no check date. The school pages
  // have said so all along ("Individual roster data isn't tracked yet",
  // "Coaching staff: Not tracked"); only this page claimed otherwise.
  // Both rows said "not stored" until 2026-11-29. Since the roster pages
  // (migration 054, 2026-11-22) a hand-checked team's roster and staff ARE
  // stored and shown on its school page, so the rows said the opposite of
  // the product. They now say what is kept, for which teams.
  {
    label: "Rosters",
    body:
      "For a hand-checked team, Seeded keeps the official roster as the school publishes it (each player's name, class and the link to their UTR profile), the range worked out from it (floor, middle, top and average), how many players are in each graduating class, the roster link and the date it was read. Every other team has its lineup average, the link to its UTR team page and the date that was read; no roster is stored for it yet.",
  },
  {
    label: "Coaches",
    // An unchecked team's page still shows the phrase to search for and
    // links nowhere (StaffDirectoryHint): the difference between "we looked
    // it up" and "we hand you a search".
    body:
      "For a hand-checked team, the coaching staff as listed on the school's own staff page: name, title and an email address only where the school publishes one, with the date it was read. Seeded never guesses or builds an address. For every other team none is stored, and the team page gives you the exact phrase to search for to find that school's staff directory.",
  },
  // Was "...with the date we checked it." There is no check date: no
  // source field and no date field exists on `School`, every team range
  // renders as "Unverified estimate", and the Confidence section of THIS
  // PAGE says there is no published source or check date behind any of
  // them. The page was contradicting itself, and a visitor reads this row
  // as a statement of fact rather than of intent. Caught by widening
  // lib/copy-honesty.test.ts to scan for check-date claims.
  { label: "Ratings", body: "For a hand-checked team, each listed player's singles UTR is held to work out the team's range, and a school page shows it only as its whole number (12.xx), with a link to the player's own UTR profile. For every other team no player rating is held: only UTR's team number, the lineup average." },
  { label: "Academics", body: "A U.S. News academic rank for the schools first entered in our catalogue (no edition year recorded; school pages leave it out where there is none), and, for hand-checked programs, cost of attendance, acceptance rate and undergraduate enrollment, each with its College Scorecard or school source and read date. None of it is part of your fit." },
];

// The legend's words are the pill's tooltip words (FIT_BAND_RULE in
// components/seeded/ui/fit-badge.tsx), worded to classifySchoolFit — one
// place, so the legend and the pills cannot drift apart.
const FIT_BAND_ROWS: Exclude<FitBand, "unverified">[] = ["likely", "target", "reach", "out-of-range"];

export function SeededMethodologyView() {
  return (
    <div className="text-ink">
      {/* No bespoke header here any more: this page renders under the shared
          SeededNav like every other public page (see
          components/layout/app-shell.tsx). The old one had a logo and a CTA
          and no navigation, which left a visitor arriving from search with
          no way to reach Schools or Pricing. */}
      <div className="mx-auto max-w-content px-6 py-10">
        <p className="m-0 text-[13px] font-semibold uppercase tracking-[0.08em] text-grass">
          Methodology
        </p>
        <h1 className="mt-3 max-w-[720px] font-seeded text-[28px] font-bold leading-[1.1] tracking-[-0.02em] text-balance text-ink sm:text-4xl">
          How Seeded decides which teams are realistic for you.
        </h1>
        <p className="mt-4 max-w-[720px] text-lg leading-[1.55] text-stone">
          Short version: we compare your UTR to each team&apos;s lineup average (the average UTR of its six best
          players, the number on its row) and say plainly how far apart they are: Strong fit, Good match, Stretch or Long shot. We judge you at your Recruiting UTR, your projected UTR for
          the summer before senior year, from one projection that is the same before and after you sign in, labelled
          as an estimate &mdash; and top D1 programs often decide earlier, during junior year. If you set a goal, we
          show whether you&apos;re on pace for it.
          Every lineup average is UTR&apos;s own team number, shown with the date we read it. We never show a
          percent chance, because nobody can know that.
        </p>

        <div className="mt-10 flex flex-wrap items-start gap-10 lg:flex-nowrap">
          <nav aria-label="On this page" className="w-full flex-none lg:sticky lg:top-6 lg:w-[220px]">
            <ol className="flex flex-col gap-3.5 text-[15px] text-ink">
              {TOC.map((item, i) => (
                <li key={item.id}>
                  <a href={`#${item.id}`} className="inline-flex min-h-11 items-center hover:text-grass sm:min-h-6">
                    {i + 1}. {item.label}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div className="min-w-0 max-w-[760px] flex-1">
            <Section id="data-source" number={1} title="Where the data comes from">
              <p className="text-stone">
                Each team has one number that decides how you fit: its lineup average, the number on its row. It is
                the average UTR of the team&apos;s six best players. UTR publishes a team number called Power 6, the sum
                of a team&apos;s six highest UTRs; we divide it by six and keep the number, the link to the team&apos;s UTR
                page and the date it was read. It is a team number, never one player&apos;s rating.
                For about 200 Division 1 teams a person has also read the program&apos;s official roster page and each
                listed player&apos;s public UTR profile and kept only reliable singles ratings. Those ratings give the
                range the bar draws: the lower quartile, the median and the highest. A team with a lineup average and
                no checked roster says &ldquo;Roster coming soon&rdquo; and shows no range.
                For a hand-checked team we keep the roster and staff as the school publishes them (the table
                below says exactly what); for every other team no player or coach is stored.
              </p>
              <div className="mt-4 rounded-card border border-line bg-card">
                {DATA_SOURCE_ROWS.map((row, i) => (
                  <div
                    key={row.label}
                    className={cn(
                      "grid grid-cols-[120px_minmax(0,1fr)] gap-6 px-5 py-4",
                      i > 0 && "border-t border-line"
                    )}
                  >
                    <strong className="text-[15px] text-ink">{row.label}</strong>
                    <span className="text-[15px] leading-[1.5] text-stone">{row.body}</span>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[13px] text-stone-light">Seeded is independent and not affiliated with UTR Sports.</p>
            </Section>

            <Section id="ratings-count" number={2} title="Your rating">
              <p className="text-stone">
                Your fit uses the UTR you enter yourself. Seeded never fetches,
                checks or scrapes a rating from anywhere, so everything about you here is self-reported &mdash; and
                the coach emails Seeded drafts say so.
              </p>
              <p id="public-projection" className="text-stone">
                <strong className="text-ink">Your Recruiting UTR.</strong> This is the one number your fit is judged on,
                and every page shows it the same way: &ldquo;Recruiting UTR 10.9 (10.00 today)&rdquo;. The home page fit card, the free fit report,
                the Schools page&apos;s fit form and every screen after you sign in use one simple projection, so they
                give you one answer. It starts from today&apos;s UTR and adds a yearly gain that is bigger at lower
                ratings and smaller at higher ones: 2.25 minus a sixth of your UTR, never less than 0.5 a year and never
                more than 1.5, for men, and 70% of that (never under 0.35) for women. It works the gain out again at the
                start of each year and stops at August 1 of the summer before senior year. It never goes past the highest
                team top on our list for your gender plus 1, and never below today&apos;s rating. If that summer has
                passed, it is today&apos;s rating, because coaches are deciding now. Your past ratings are shown as
                context, not used. Fit is judged on the projection as printed, to one decimal. Projection is an
                estimate, not a promise.
              </p>
              <p className="text-stone">
                <strong className="text-ink">Your goal.</strong> You can set one number, your plan UTR: the UTR
                you&apos;re aiming for by the summer before senior year. Seeded never sets it or changes it for you.
                Your plan shows the path to your Recruiting UTR &mdash; today, then each August 1 up to that summer &mdash; and one
                status: On pace (your Recruiting UTR is at or above your goal), Close (up to 0.3 below it), or Needs a
                faster pace, with the yearly gain your goal needs beside the typical gain at your level.
                Your goal never changes a fit label. Under the chart, your plan says how many more teams would be in
                range if you reach it (&ldquo;If you reach 8.0: 12 more teams in range.&rdquo;). Where it would give
                one school a different label, Schools and the school page show that on a second, smaller line. Your
                goal is your own setting, so a parent sees your Recruiting UTR and the same labels, without the goal
                line.
              </p>
            </Section>

            <Section id="team-ranges" number={3} title="Team ranges">
              <p className="text-stone">
                For a hand-checked team the bar runs from the roster&apos;s floor to its top, and the tick is the
                lineup average. A team with no checked roster has no floor or top to draw, so its bar shows the tick
                alone.
                Your yellow dot is your rating. The floor, middle and top are printed as whole numbers, like
                &ldquo;10.xx&rdquo;: a checked team&apos;s top is its best player&apos;s rating, and its floor and middle
                can be one player&apos;s, so the exact figure would give a college player&apos;s rating away. The lineup
                average is printed exactly, to two decimals: it is the average of six players, so it is no
                one player&apos;s. The bar shows where a team&apos;s players sit; your label is read from the
                lineup average alone (section 5).
              </p>
              <div className="mt-4 rounded-card border border-line bg-card p-5 sm:p-6">
                <RangeBar
                  rangeStartPct={utrToPct(RANGE_EXAMPLE.low)}
                  rangeEndPct={utrToPct(RANGE_EXAMPLE.high)}
                  medianPct={utrToPct(RANGE_EXAMPLE.median)}
                  youPct={utrToPct(RANGE_EXAMPLE.you)}
                  low={RANGE_EXAMPLE.low}
                  median={RANGE_EXAMPLE.median}
                  mean={RANGE_EXAMPLE.mean}
                  high={RANGE_EXAMPLE.high}
                  you={RANGE_EXAMPLE.you}
                  checked
                  lineup
                />
                <div className="mt-2 flex items-center justify-between text-[13px] tabular-nums text-stone">
                  <span>floor {formatTeamUtr(RANGE_EXAMPLE.low)}</span>
                  <span>lineup average {formatTeamAverage(RANGE_EXAMPLE.mean)}</span>
                  <span>top {formatTeamUtr(RANGE_EXAMPLE.high)}</span>
                </div>
              </div>
            </Section>

            <Section id="players-leaving" number={4} title="Players leaving">
              <p className="text-stone">
                For a hand-checked team, the Schools list&apos;s Openings column shows how many players are in
                their final season on this season&apos;s roster: seniors, graduate students and fifth-years,
                counted from the class years the roster page prints, with the date it was read. Where some class
                years could not be read, the number is a floor and reads like &ldquo;3+ leaving&rdquo;; where
                nobody we could read is leaving and some could not be read, the cell shows a dash, not a zero.
                Teams without a checked roster show a dash too.
              </p>
              <p className="mt-3 text-stone">
                It is a count of who is leaving, never places available: coaches also fill them with transfers and
                international players, and some are already promised to committed recruits. None of it feeds your
                fit.
              </p>
            </Section>

            <Section id="how-fit-is-judged" number={5} title="How fit is judged">
              <div className="rounded-card border border-line bg-card">
                {FIT_BAND_ROWS.map((band, i) => (
                  <div
                    key={band}
                    className={cn(
                      "grid grid-cols-[120px_minmax(0,1fr)] items-center gap-6 px-5 py-4",
                      i > 0 && "border-t border-line"
                    )}
                  >
                    <FitBadge band={band} className="justify-self-start" />
                    {/* What it means, then the rule that decides it. */}
                    <span className="text-[15px] leading-[1.5] text-ink">
                      <strong className="font-semibold">{SCHOOL_FIT_BAND_MEANING[band]}</strong>{" "}
                      <span className="text-stone">{FIT_BAND_RULE[band]}</span>
                    </span>
                  </div>
                ))}
              </div>
              {/* One rule for every team and every rating (Niran, 2026-11-30): the
                  gap between the rating fit is judged on and the team average on
                  the school's row. Until then a team's floor and middle decided
                  the label while the row showed its average. */}
              <p className="mt-5 text-stone">
                One subtraction decides every label: the lineup average on the school&apos;s row, minus your rating. At
                or above it is a Strong fit. Up to {GOOD_MATCH_GAP_UTR.toFixed(1)} below is a Good match. More
                than {GOOD_MATCH_GAP_UTR.toFixed(1)} and up to {STRETCH_GAP_UTR.toFixed(1)} below is a Stretch. More
                than {STRETCH_GAP_UTR.toFixed(1)} below is a Long shot. The same rule for every team, so two teams
                showing the same number always get the same label, and a team with a higher number never gets a
                better one.
              </p>
              <p className="mt-3 text-stone">
                &ldquo;Your rating&rdquo; is the one rating your fit is judged on, your Recruiting UTR: your projected
                UTR for the summer before senior year (section 2), or your rating today once that summer has passed or when you switch
                your fit report to today. A parent&apos;s screens use the same number. Your goal never decides a
                label.
              </p>
              <p className="mt-3 text-stone">{FIT_TEAM_AVERAGE_RULE}</p>
              <p className="mt-3 text-stone">
                A label on a team with no lineup average would rest on our own estimate, and would say so: the pill
                reads &ldquo;{FIT_ESTIMATE_SUFFIX}&rdquo; after the label. Each school&apos;s row states the
                gap its label came from, like &ldquo;0.47 below the lineup average of 9.97. Good match.&rdquo; The
                &ldquo;Fit (best first)&rdquo; sort on the Schools list orders teams by that gap, smallest first.
              </p>
              {/* Niran, 2026-11-30. The row asks the database (migration 057, on
                  production since 2026-11-30) and shows nothing if it cannot. */}
              <p className="mt-3 text-stone">
                A Good match is measured against the lineup average, so on some hand-checked teams it can still be
                below every player on the roster whose rating is reliable. When your number is below the lowest
                player&apos;s whole number (under 9.00 when the lowest is 9.xx), the school&apos;s row and page say so
                under the label: &ldquo;Below everyone on this roster today (lowest 9.xx).&rdquo; The label stays a
                Good match. Roster ratings are only ever compared as whole numbers, so the line never reveals a
                player&apos;s exact rating.
              </p>
              <p className="mt-3 text-stone">
                Nothing else changes your fit. Players leaving, academics and your preferences don&apos;t factor
                in &mdash; each school page says so under &ldquo;Your chances here&rdquo;.
              </p>
              <p className="mt-3 font-medium text-ink">{FIT_RATING_ONLY_NOTE}</p>
            </Section>

            <Section id="confidence" number={6} title="Confidence">
              {/* P0-7: this described a three-level confidence model keyed on
                  roster verification dates. No roster has been verified and no
                  date is stored, so every school would be "Low" — describing
                  the model as if it were running overstated the data. State
                  where we actually are. */}
              <p className="text-stone">
                Every lineup average carries its source (the team&apos;s UTR page) and the date it was read; a number
                more than a year old stops deciding fit and says so. It is UTR&apos;s count of a team&apos;s six
                highest-rated players on that day, so a team with a short or partly rated roster can show a number
                lower than it plays. A hand-checked team&apos;s floor, middle and top carry the date its roster was
                read. Treat any number as a starting point for a conversation with a coach, not as a roster you
                can plan around.
              </p>
              <p className="mt-3 text-stone">
                Rosters change through the year. A lineup average and a checked range are snapshots on their
                dates, and rosters are added as they are checked.
              </p>
            </Section>

            <Section id="what-we-cant-know" number={7} title="What we can't know">
              <p className="text-stone">
                A coach&apos;s private recruiting board, walk-on spots, injuries, scholarship money left, how much a
                coach values your style of play or your character. Seeded helps you aim. It can&apos;t promise a
                spot. Talk to coaches directly.
              </p>
            </Section>

            <Section id={TOURNAMENT_CHECKER_TOC.id} number={8} title={TOURNAMENT_CHECKER_TOC.label}>
              <TournamentCheckerMethod />
            </Section>

            <Section id="fixing-mistakes" number={9} title="Fixing mistakes" last>
              {/* P0-7: "within 48 hours" and "note the fix date on the page"
                  were both promises with nothing behind them — no ticketing,
                  no on-call, and no fix-date field on a school. */}
              <p className="text-stone">
                Every school page has a &quot;Report an error&quot; link. Reports go to a real
                person who reads them — there&apos;s no guaranteed turnaround, and I&apos;d
                rather say that than promise one I can&apos;t keep.
              </p>
              <a href={REPORT_ERROR_HREF} className={cn(seededButtonVariants({ variant: "secondary" }), "mt-4")}>
                Report an error
              </a>
            </Section>
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({
  id,
  number,
  title,
  last = false,
  children,
}: {
  id: string;
  number: number;
  title: string;
  last?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className={cn("scroll-mt-6", !last && "mb-12")}>
      <h2 className="font-seeded text-2xl font-bold text-ink">
        {number}. {title}
      </h2>
      <div className="mt-3 flex flex-col gap-3 text-[15px] leading-[1.55]">{children}</div>
    </section>
  );
}
