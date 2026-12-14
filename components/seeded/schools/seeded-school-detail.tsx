"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { ArrowLeft, Star } from "lucide-react";
import type { School } from "@/lib/types";
import { usePlayer } from "@/lib/context/player-context";
import { explainSchoolFit, schoolRangeBar, schoolUtrRange, utrToPct, type AlternativeTeam } from "@/lib/school-fit";
import { StaffDirectoryHint } from "@/components/seeded/ui/staff-directory-hint";
import { loadCoachOutreach } from "@/lib/db/outreach";
import { loadFamilyMembers, type FamilyMember } from "@/lib/db/family";
import {
  missingPlayerUtrPhrase,
  pickFamilyPlayer,
  resolveFamilyPlayerFacts,
  rosterStatsLocked,
} from "@/lib/family-view";
import { loadFamilyPlanStatus, type FamilyPlanStatus } from "@/lib/db/family-plan";
import { useFitReport } from "@/lib/hooks/use-fit-report";
import { useBelowRosterLine } from "@/lib/hooks/use-below-roster";
import { goalLabelLine, isUsableUtr } from "@/lib/fit";
import { readFitInputs, writeFitInputs } from "@/lib/fit-inputs";
import { SchoolsFitForm, schoolsFitGradYears } from "@/components/seeded/schools/schools-fit-form";
import { fitComparisonSentence, judgingRatingFor, rangeCaption, ratingBasisLabel, teamRangeCaption, todayRatingFor, whyBandGapLines } from "@/lib/fit-copy";
import { ProjectionNote } from "@/components/seeded/ui/projection-note";
import { FitMeaning } from "@/components/seeded/ui/fit-key";
import { DataNote, EstimateChip } from "@/components/seeded/ui/data-note";
import { formatDate } from "@/lib/time";
import { FitBadge } from "@/components/seeded/ui/fit-badge";
import { RangeBar } from "@/components/seeded/ui/range-bar";
import { SeededButton, seededButtonVariants } from "@/components/seeded/ui/button";
import { Toast } from "@/components/seeded/ui/toast";
import { SUPPORT_EMAIL } from "@/lib/config/contact";
import { SchoolMark } from "@/components/seeded/ui/school-mark";
import { useStarSchools, STAR_TOAST_DURATION_MS } from "@/lib/hooks/use-star-schools";
import { cn, formatPlayerUtr, formatUtrEstimate, hasRealUtr } from "@/lib/utils";
import { formatIsoDate } from "@/lib/catalog/programs";
import { schoolRangeNote } from "@/lib/db/schools";
import type { SchoolDetails } from "@/lib/types";
import type { ProgramRosterPage } from "@/lib/db/roster";
import { RosterComingSoon, SchoolRosterCard, SchoolStaffList } from "@/components/seeded/schools/school-roster";
import { academicRankSentence } from "@/lib/school-academics";
import { Num, NumText } from "@/components/seeded/ui/num";
import { seededCardPad, seededPanelHeading, seededSectionHeading } from "@/components/seeded/ui/heading";

interface Props {
  school: School;
  nationalRank: number;
  stats: { label: string; value: string }[];
  programType: string;
  inState: boolean;
  /** The candidate pool for the "Consider instead" suggestion
   * (lib/school-fit.ts alternativeCandidates), only used when the gap here
   * turns out unreachable. Not the whole catalog: that was 1.2 MB a page. */
  alternativeTeams: AlternativeTeam[];
  /** The official roster by name and the coaching staff (migration 054);
   *  empty for a school with no imported roster. */
  roster?: ProgramRosterPage;
}

// Client Component (promoted from Server Component — needs usePlayer() for
// real personalization: fit band, UTR comparison, save-to-targets). Rebuilt
// pixel-exact to SchoolProfile.dc.html, which has NO brand-colored hero
// banner, avatar circle, rank badge, or stat-tiles grid — those were this
// file's own earlier invention, before the real mockup existed. Removed to
// match; the real ranking data they showed (US News, conference rank) now
// lives inside the "Academics" card below instead of a dedicated tile row.
export function SeededSchoolDetail({ school, programType, alternativeTeams, roster }: Props) {
  const { player, isAuthed, hydrated } = usePlayer();
  const isParent = player.role === "parent";
  const { data: outreach } = useSWR(isParent ? null : "coach-outreach", () => loadCoachOutreach());

  // WHO this page is about. For a player, themselves. For a parent, their
  // player — resolved exactly as /schools resolves it (pickFamilyPlayer +
  // resolveFamilyPlayerFacts), so the two pages cannot name different
  // people. This page used to judge a parent's own empty profile: "add your
  // UTR to compare", addressed to someone with no rating.
  const { data: familyMembersData } = useSWR<FamilyMember[]>(isParent ? "family-members" : null, () =>
    loadFamilyMembers()
  );
  const familyMembers = familyMembersData ?? [];
  const familyPlayer = isParent ? pickFamilyPlayer(familyMembers) : undefined;
  const facts = resolveFamilyPlayerFacts(familyPlayer, player);
  // 044: a free family's roster carries no player stats. Without the plan
  // status, a NULL rating would read as "no UTR logged" — untrue for
  // a child who has one.
  const { data: plan } = useSWR<FamilyPlanStatus>(isParent ? "family-plan-status" : null, () =>
    loadFamilyPlanStatus()
  );
  const statsLocked = isParent ? rosterStatsLocked(plan) : false;

  // A visitor with no account types a UTR and a grad year into the fit card
  // (the Schools list's own form, Niran 2026-12-13) and the whole card
  // answers: the same report, on the same public projection rule and cap.
  // Prefilled from what this visit already typed on the home page or the
  // Schools list; kept for the visit, saved nowhere, and never in the
  // address (lib/fit-inputs.ts).
  const [publicUtrText, setPublicUtrText] = useState("");
  const [publicGradYear, setPublicGradYear] = useState<number | null>(null);
  useEffect(() => {
    const kept = readFitInputs();
    if (kept?.utr) setPublicUtrText(kept.utr);
    if (kept?.gradYear != null && schoolsFitGradYears().includes(kept.gradYear)) setPublicGradYear(kept.gradYear);
  }, []);
  const publicUtr = parseFloat(publicUtrText.trim());
  const publicUtrUsable = isUsableUtr(publicUtr);
  const rememberPublic = (utrText: string, gradYear: number | null) => {
    const utr = utrText.trim();
    // The team type the visitor chose elsewhere stays theirs: opening one
    // school's page does not change it.
    writeFitInputs({ utr: isUsableUtr(parseFloat(utr)) ? utr : "", gradYear, gender: readFitInputs()?.gender ?? school.gender });
  };
  const visitorFit = !isAuthed && publicUtrUsable && publicGradYear != null;

  const subjectUtr = isAuthed ? facts.currentUtr : visitorFit ? publicUtr : null;
  const subjectFirst = isParent ? (familyPlayer?.name ?? "").trim().split(/\s+/)[0] || "Your player" : null;
  const subject = {
    currentUTR: subjectUtr ?? 0,
    graduationYear: visitorFit ? (publicGradYear as number) : (facts.graduationYear ?? player.graduationYear),
    // A visitor is judged as a recruit for THIS team.
    gender: isAuthed ? (facts.gender ?? player.gender) : school.gender === "men" ? ("male" as const) : ("female" as const),
  };
  const historyUserId = isParent ? (familyPlayer?.id ?? null) : null;

  // The SAME report /schools, /today and /family read, for this one school.
  // It decides which rating judges fit (the estimate for the summer before
  // senior year until then, today's rating after), so the band here is the
  // band on the /schools row. explainSchoolFit() below only explains it.
  const oneSchool = useMemo(() => [school], [school]);
  const report = useFitReport({ player: subject, schools: oneSchool, historyUserId, withGoal: isAuthed });
  const reportBand = report?.bandBySlug.get(school.slug);
  const judging = report?.utr ?? null;

  const explanationInput = useMemo(
    () => ({
      graduationYear: subject.graduationYear,
      catalog: alternativeTeams,
      subjectName: subjectFirst,
      ratingHidden: statsLocked === true && subjectUtr == null,
    }),
    [subject.graduationYear, alternativeTeams, subjectFirst, statsLocked, subjectUtr]
  );

  // The fit card waits for WHO (a parent's family roster). Rendering before
  // it arrived judged the parent's own empty profile, then the child —
  // visible as rows vanishing and reappearing (measured CLS 0.13 at 320 for
  // persona f). The Recruiting UTR reads no logged history (lib/projection-rule.ts),
  // so nothing else is waited for.
  const fitReady = !isParent || (familyMembersData !== undefined && plan !== undefined);

  // `estimate`: the Pace row prints the report's own projection — ONE
  // number for the summer before senior year on this card (C8).
  const explanation = explainSchoolFit(subjectUtr, school, {
    ...explanationInput,
    band: reportBand,
    estimate: report?.utr ?? null,
  });
  // The gaps, the chip and the range bar's marker all use the rating that
  // judged the band — the same one the /schools row shows — so the two pages
  // print the same "Gap to team average" for the same school.
  const judgingValue = judging?.value ?? null;
  // Which rating that is, said beside every number from it (final-check A2):
  // "by summer 2027, estimate" or "today", in lib/fit-copy.ts's words.
  // One pure helper for every fit screen (lib/fit-copy.ts, verifier M1):
  // the report says whether it judged on the plan, the estimate or today.
  const judgingRating = judgingRatingFor({ report });
  const judgingBasis = judgingRating?.basis ?? null;
  const subjectWho = subjectFirst ?? "You";
  // Today's gap, when the label was judged on the plan or the estimate. The
  // judging rating's own gap is the fit sentence above it, so the row never
  // repeats that sentence (it did, word for word, when judged on today).
  const todayGapLines = whyBandGapLines(judgingRating, todayRatingFor(subjectUtr), school, subjectWho);
  // A Good match below every reliable player on this roster says so (Niran,
  // 2026-11-30). The label stays; the database decides (migration 057).
  const belowRoster = useBelowRosterLine(school, reportBand, judgingRating);
  const range = schoolUtrRange(school);
  const bar = schoolRangeBar(school);


  // One text-and-star control uses the shared target mechanism, including
  // the Free cap, optimistic update, Undo toast and rollback on failure.
  const { isStarred, toggleStar, toast, dismissToast, canStar } = useStarSchools();
  const saved = isStarred(school.slug);
  // Before the session resolves, `player.role` is the default ("player"),
  // so the star, "Save to targets" and "Draft an email" render — and then
  // vanish for a parent once their role arrives. At 320px that removed a
  // wrapped header row and moved the page under the reader (PR A, persona
  // f: CLS 0.089). The head script already marks html[data-role] from the
  // remembered role, so until hydration these carry a class that CSS hides
  // for a remembered parent: they are never drawn, so nothing disappears.
  const playerOnlyUntilHydrated = hydrated ? undefined : "pre-session-player-only";

  // C8: ONE number for the summer before senior year on this card — the
  // report's Recruiting UTR from the shared rule (lib/projection-rule.ts), the
  // same number the public site shows. No pace decides a label (D2,
  // 2026-11-30), so the row says nothing about reaching a team's number.
  const whose = subjectFirst ? `${subjectFirst}'s` : "your";
  const pace = explanation.pace;
  const paceDescription =
    pace.status !== "ready"
      ? subjectFirst
        ? `${missingPlayerUtrPhrase(subjectFirst, statsLocked)}.`
        : isAuthed
          ? "Log a UTR to see your Recruiting UTR."
          : "Enter your UTR above to see your Recruiting UTR."
      : !pace.isProjected
        ? `Judged on ${whose} UTR today, ${formatPlayerUtr(pace.projectedUTR)}.`
        : `${formatUtrEstimate(pace.projectedUTR)} by ${formatDate(pace.byDate)}, the summer before senior year.`;
  // The player's own goal, when it gives a different label: one smaller line
  // under the main label (null for a parent, who has no goal to read).
  const goalLine = goalLabelLine(report, school.slug);

  const fitSkeleton = (
    <div key="fit-skeleton" className="mt-6 grid gap-5 lg:grid-cols-2" aria-busy="true">
      <div className="min-h-[420px] animate-pulse rounded-card border border-line bg-card" />
      <div className="min-h-[420px] animate-pulse rounded-card border border-line bg-card" />
    </div>
  );
  const fitCards = (
  // Equal-height columns (D7, owner's call 2026-11-19, reversing C22's
  // content-height cards, which left the two side by side at different
  // heights). The roster card is a column whose academics block sits at its
  // foot, so the extra height is space between sections, not under them.
  <div key="fit-cards" className="mt-6 grid gap-5 lg:grid-cols-2">
    <div className={cn("min-w-0 rounded-card border border-line bg-card", seededCardPad)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={seededPanelHeading}>{subjectFirst ? `${subjectFirst}'s chances here` : "Your chances here"}</h2>
        <FitBadge
          band={explanationInput.ratingHidden && explanation.band === "unverified" ? "locked" : explanation.band}
          estimated={!school.utrRange}
        />
      </div>
      {/* The real comparison, said plainly as a realistic shot or not
          (2026-11-27): the rating fit was judged on against this team's
          actual range. The no-rating sentence otherwise — except to a
          visitor with no account, who has logged nothing because there is
          nowhere to log it yet (Niran, 2026-11-30, D10). */}
      {/* No account: the Schools list's form, in the card. Before the
          session is known it is drawn only when no session is remembered
          (html:not([data-session]), globals.css), so it never flashes at a
          signed-in player. */}
      {!isAuthed && (
        <div className={cn("mb-4 mt-3", !hydrated && "pre-session-signedout-block")}>
          <SchoolsFitForm
            utrText={publicUtrText}
            setUtrText={(v) => {
              setPublicUtrText(v);
              rememberPublic(v, publicGradYear);
            }}
            gradYear={publicGradYear}
            setGradYear={(v) => {
              setPublicGradYear(v);
              rememberPublic(publicUtrText, v);
            }}
            invalid={publicUtrText.trim() !== "" && !publicUtrUsable}
            signInNext={`/schools/${school.slug}`}
            stacked
          />
        </div>
      )}
      {(isAuthed || explanation.band !== "unverified") && (
        <p className="mb-3 mt-2 text-sm text-stone">
          {fitComparisonSentence(judgingRating, school, explanation.band, subjectWho) ?? explanation.summary}
        </p>
      )}
      {/* What the label means, in plain words (Niran, 2026-12-14). */}
      {explanation.band !== "unverified" && (
        <FitMeaning band={explanation.band} who={subjectFirst} className="mb-3 text-sm font-medium text-ink" />
      )}
      {belowRoster && explanation.band === "target" && (
        <p className="mb-3 text-sm text-stone">
          <NumText text={belowRoster} />
        </p>
      )}
      {goalLine && explanation.band !== "unverified" && (
        <p className="mb-3 text-xs text-stone">
          <NumText text={goalLine} />
        </p>
      )}

      {todayGapLines.length > 0 && judging && explanation.band !== "unverified" && (
        <FitDriverRow
          label="UTR"
          description={`${todayGapLines.join(". ")}.`}
        />
      )}
      {/* With a rating, the note at the foot of this card carries the one
          line every page uses ("Recruiting UTR 10.9 (10.00 today)"), so the
          row stays only as the prompt for a missing rating. */}
      {pace.status !== "ready" && <FitDriverRow label="Recruiting UTR" description={paceDescription} />}
      <FitDriverRow label="Timing" description={explanation.timing} />

      {explanation.nextBand && (
        <div className="mt-3 rounded-[8px] bg-cream p-3.5 text-sm text-ink">
          <strong>What would move it: </strong>
          {explanation.nextBand.message}
        </div>
      )}

      {explanation.unreachable && explanation.alternatives.length > 0 && (
        <div className="mt-3 rounded-[8px] bg-cream p-3.5 text-sm text-ink">
          <strong>Consider instead: </strong>
          {explanation.alternatives.map((a) => a.shortName).join(", ")}
        </div>
      )}

      {/* Design system v2 rule 2: one calm data note per card. It used to
          carry a projection paragraph, three driver chips ("Needs data",
          "Projected", "General") and a closing two-caveat line. */}
      {judging ? (
        <ProjectionNote utr={judging} today={todayRatingFor(subjectUtr)} who={subjectFirst} className="mt-4" />
      ) : (
        <DataNote className="mt-4">Roster openings and academics aren&apos;t part of this fit.</DataNote>
      )}
    </div>

    <div className={cn("flex min-w-0 flex-col rounded-card border border-line bg-card", seededCardPad)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={seededPanelHeading}>
          {school.utrRange?.numberOnly
            ? subjectFirst
              ? `${subjectFirst} vs the lineup average`
              : "You vs the lineup average"
            : subjectFirst
              ? `${subjectFirst} vs team range`
              : "You vs team range"}
        </h2>
        {school.utrRange ? (
          <span className="text-[13px] text-stone">
            <NumText
              text={
                school.utrRange.lineup
                  ? `Lineup average read ${formatIsoDate(school.utrRange.sourceDate)}`
                  : `Roster checked ${formatIsoDate(school.utrRange.sourceDate)}`
              }
            />
          </span>
        ) : (
          <EstimateChip />
        )}
      </div>
      <div className="mt-4">
        <RangeBar
 checked={Boolean(school.utrRange)}
          rangeKnown={bar.rangeKnown}
          lineup={Boolean(school.utrRange?.lineup)}
          rangeStartPct={bar.rangeStartPct}
          rangeEndPct={bar.rangeEndPct}
          medianPct={bar.tickPct}
          youPct={judgingValue != null ? utrToPct(judgingValue) : null}
          caption={
            judgingValue != null
              ? judgingRating
                ? rangeCaption(judgingRating, subjectWho, range, school.utrRange?.mean, school.utrRange)
                : teamRangeCaption(range, school.utrRange?.mean, school.utrRange)
              : subjectFirst
                ? `${teamRangeCaption(range, school.utrRange?.mean, school.utrRange)} · ${missingPlayerUtrPhrase(subjectFirst, statsLocked)}`
                : `${teamRangeCaption(range, school.utrRange?.mean, school.utrRange)} · add your UTR to compare`
          }
          low={bar.low}
          median={bar.middle}
          mean={school.utrRange?.mean}
          high={bar.high}
          you={judgingValue}
          youIsEstimate={judging?.isProjected ?? false}
          youLabel={subjectWho}
          youBasis={judgingBasis ? ratingBasisLabel(judgingBasis) : null}
        />
      </div>
      <DataNote className="mt-4">
        {schoolRangeNote(school)}
        {school.utrRange?.sourceUrl && school.utrRange.sourceUrl !== school.rosterUrl ? (
          <>
            {" "}
            <a href={school.utrRange.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">
              {/utrsports\.net/i.test(school.utrRange.sourceUrl) ? "Team UTR page" : "Source"}
            </a>
          </>
        ) : null}
        {school.rosterUrl ? (
          <>
            {" · "}
            <a href={school.rosterUrl} target="_blank" rel="noopener noreferrer" className="underline">
              Official roster
            </a>
          </>
        ) : null}
      </DataNote>

      {/* "Academics and cost" was its own card in the row below, two
          sentences in a box sized to its taller neighbour, while this card
          held a single range bar beside the much taller "Why this band"
          (C22, board 23 rule 5). One card now carries both. */}
      {/* Takes up the extra height of the equal-height column, so the
          academics block sits at the foot of the card. */}
      <div className="hidden flex-1 lg:block" aria-hidden />
      {/* Untracked rank, cost and aid lines are left out, not printed as
          "Not tracked" (Niran, 2026-11-27); with none of them the block goes. */}
      {school.usNewsRanking !== null || school.details ? (
        <div className="mt-6 border-t border-line pt-5">
          <h3 className="text-base font-semibold text-ink">Academics and cost</h3>
          {/* C24: "#1 of the D1 men's programs in Seeded on our combined score"
              was jargon about a Seeded-only ranking. The rank a family can
              check is the U.S. News one. */}
          {school.usNewsRanking !== null ? (
            <p className="mt-2.5 text-sm text-stone">{academicRankSentence(school.usNewsRanking)}</p>
          ) : null}
          {school.details ? <ProgramFacts details={school.details} /> : null}
        </div>
      ) : null}
    </div>
  </div>
  );
  // Before the session check, a browser with a saved session gets the
  // skeleton and an anonymous one gets the cards (CSS picks, via
  // html[data-session]) — so neither swaps twice.
  const fitSection = !hydrated ? (
    <>
      <div className="pre-session-block hidden">{fitSkeleton}</div>
      <div className="pre-session-hide">{fitCards}</div>
    </>
  ) : isAuthed && !fitReady ? (
    fitSkeleton
  ) : (
    fitCards
  );

  return (
    <>
      <div className="mx-auto max-w-content container-px py-10">
        <Link href="/schools" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-stone hover:text-ink sm:min-h-6">
          <ArrowLeft className="h-4 w-4" />
          Schools
        </Link>

        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5">
              {/* Keep the tile off narrow phones, like the /schools rows. */}
              <SchoolMark slug={school.slug} name={school.shortName} division={school.division} size="lg" className="mr-1.5 hidden sm:inline-flex" />
              <h1 className={seededSectionHeading}>
                {/* Phones break before the program, not after a stray "·";
                    the separator stays for screen readers. */}
                {school.name}
                <span className="max-sm:sr-only"> · </span>
                <span className="max-sm:block">{programType} tennis</span>
              </h1>
            </div>
            {/* An untracked location is left out, not printed as "Not
                tracked" (Niran, 2026-11-27). */}
            <p className="mt-1.5 text-stone">
              {[school.division, school.conference, school.city && school.state ? `${school.city}, ${school.state}` : school.state]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/schools?compare=${school.slug}&gender=${school.gender}`}
              className={seededButtonVariants({ variant: "secondary" })}
            >
              Compare
            </Link>
            {canStar && (
              <SeededButton
                variant={saved ? "secondary" : "primary"}
                onClick={() => toggleStar(school.slug, school.shortName)}
                aria-pressed={saved}
                className={playerOnlyUntilHydrated}
              >
                <Star className={cn("h-[18px] w-[18px]", saved && "fill-current")} aria-hidden />
                {saved ? "Saved to targets" : "Save to targets"}
              </SeededButton>
            )}
          </div>
        </div>

        {fitSection}

        {/* Coaching staff is the only card left in this row, so it spans the
            width: the finder on the left, the next step on the right. The
            one-sentence "Recruiting timeline" card that once sat beside it
            is gone (design system v2 rule 5): the "Why this band" card's
            Timing row already says the same thing. */}
        {/* One header row (title left, next step right) and the list
            under it, like the roster card below (docs/LAYOUT_RULES.md). */}
        <section aria-labelledby="staff-heading" className={cn("mt-5 min-w-0 rounded-card border border-line bg-card", seededCardPad)}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="staff-heading" className={seededPanelHeading}>Coaching staff</h2>
            {/* Outreach is the player's: a parent opening /outreach is
                bounced to /family, and Seeded never writes to a coach on a
                player's behalf. */}
            {!isParent && (
              <Link
                href={`/outreach?school=${school.slug}`}
                className={cn(seededButtonVariants({ variant: "secondary" }), playerOnlyUntilHydrated)}
              >
                Draft a coach email
              </Link>
            )}
          </div>
          {roster && roster.staff.length > 0 ? (
            <SchoolStaffList staff={roster.staff} />
          ) : (
            <StaffDirectoryHint school={school} className="mt-2.5" />
          )}
        </section>

        {school.utrRange?.numberOnly ? (
          <RosterComingSoon />
        ) : roster ? (
          <SchoolRosterCard page={roster} rosterUrl={school.rosterUrl} />
        ) : null}
        <a
          href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
            `Wrong data on ${school.name}`
          )}`}
          className="mt-5 inline-flex min-h-11 items-center text-xs text-stone underline-offset-4 hover:text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          Report an error
        </a>
      </div>
      <Toast open={!!toast} onDismiss={dismissToast} action={toast?.action} duration={STAR_TOAST_DURATION_MS}>
        {toast?.message ?? " "}
      </Toast>
    </>
  );
}

function FitDriverRow({
  label,
  description,
}: {
  label: string;
  description: string;
}) {
  return (
    <div className="grid grid-cols-[72px_minmax(0,1fr)] items-start gap-x-3 gap-y-1.5 border-t border-line py-3 text-sm sm:grid-cols-[100px_minmax(0,1fr)]">
      <span className="font-semibold text-ink">{label}</span>
      <span className="min-w-0 text-stone">{description}</span>
    </div>
  );
}

/** The sheet's Program Info (migration 053). Each number shows its source
 * link; a missing one is left out (2026-11-27), never a guess. */
function ProgramFacts({ details }: { details: SchoolDetails }) {
  // As precise as the source: 0.06 -> "6%", 0.7665 -> "76.7%".
  const pctNum = details.acceptanceRate !== null ? Math.round(details.acceptanceRate * 1000) / 10 : null;
  const pct = pctNum === null ? null : `${Number.isInteger(pctNum) ? pctNum.toFixed(0) : pctNum.toFixed(1)}%`;
  const link = (href: string | null, text: string) =>
    href ? (
      <a href={href} target="_blank" rel="noopener noreferrer" className="underline">
        {text}
      </a>
    ) : null;
  return (
    <div className="mt-3 text-sm text-stone">
      {/* A figure the sheet has no value for is left out, not printed as
          "Not tracked" (Niran, 2026-11-27). */}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
        {details.costOfAttendanceUsd !== null ? (
          <>
            <dt>Cost of attendance</dt>
            <dd className="text-ink">
              <Num>${details.costOfAttendanceUsd.toLocaleString("en-US")}</Num> a year (<Num>{details.coaYear}</Num>) ·{" "}
              {link(details.coaSourceUrl, "source")}
            </dd>
          </>
        ) : null}
        {pct !== null ? (
          <>
            <dt>Acceptance rate</dt>
            <dd className="text-ink"><Num>{pct}</Num></dd>
          </>
        ) : null}
        {details.undergradEnrollment !== null ? (
          <>
            <dt>Undergraduates</dt>
            <dd className="text-ink"><Num>{details.undergradEnrollment.toLocaleString("en-US")}</Num></dd>
          </>
        ) : null}
      </dl>
      <p className="mt-2 text-[13px]">
        {details.scorecardSourceUrl ? <>Acceptance rate and enrollment: {link(details.scorecardSourceUrl, "College Scorecard")}. </> : null}
        Read {formatIsoDate(details.readDate)}. Cost of attendance is the figure on the linked source page, before
        any aid; for a public school it may be the in-state figure.
      </p>
      {details.coachesPageUrl || details.questionnaireUrl ? (
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          {link(details.coachesPageUrl, "Coaches page")}
          {link(details.questionnaireUrl, "Recruiting questionnaire")}
        </p>
      ) : null}
    </div>
  );
}
