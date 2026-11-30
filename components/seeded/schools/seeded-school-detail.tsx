"use client";

import Link from "next/link";
import { useMemo } from "react";
import useSWR from "swr";
import { ArrowLeft, Star } from "lucide-react";
import type { School } from "@/lib/types";
import { usePlayer } from "@/lib/context/player-context";
import { explainSchoolFit, fitGaps, schoolUtrRange, utrToPct } from "@/lib/school-fit";
import { StaffDirectoryHint } from "@/components/seeded/ui/staff-directory-hint";
import { loadCoachOutreach } from "@/lib/db/outreach";
import { loadUtrEntries, loadUtrEntriesFor } from "@/lib/db/plan";
import { loadFamilyMembers, type FamilyMember } from "@/lib/db/family";
import {
  missingPlayerUtrPhrase,
  pickFamilyPlayer,
  resolveFamilyPlayerFacts,
  rosterStatsLocked,
} from "@/lib/family-view";
import { loadFamilyPlanStatus, type FamilyPlanStatus } from "@/lib/db/family-plan";
import { useFitReport } from "@/lib/hooks/use-fit-report";
import { formatPacePerYear, projectionTargetLabel } from "@/lib/fit";
import { fitComparisonSentence, judgingRatingFor, rangeCaption, ratingBasisLabel, schoolPageUtrRow, teamRangeCaption, todayRatingFor } from "@/lib/fit-copy";
import { ProjectionNote } from "@/components/seeded/ui/projection-note";
import { DataNote, EstimateChip } from "@/components/seeded/ui/data-note";
import { PARENT_FIT_BASIS_LINE } from "@/lib/parent-fit-basis";
import { formatDate, parseLocalDate } from "@/lib/time";
import { FitBadge } from "@/components/seeded/ui/fit-badge";
import { RangeBar } from "@/components/seeded/ui/range-bar";
import { SeededButton, seededButtonVariants } from "@/components/seeded/ui/button";
import { Toast } from "@/components/seeded/ui/toast";
import { SUPPORT_EMAIL } from "@/lib/config/contact";
import { SchoolMark } from "@/components/seeded/ui/school-mark";
import { seniorSummerPhase, seniorSummerVerb } from "@/lib/senior-summer";
import { useStarSchools, STAR_TOAST_DURATION_MS } from "@/lib/hooks/use-star-schools";
import { cn, formatPlayerUtr, formatUtrEstimate, hasRealUtr } from "@/lib/utils";
import { formatIsoDate } from "@/lib/catalog/programs";
import { schoolRangeNote } from "@/lib/db/schools";
import type { SchoolDetails } from "@/lib/types";
import type { ProgramRosterPage } from "@/lib/db/roster";
import { SchoolRosterCard, SchoolStaffList } from "@/components/seeded/schools/school-roster";
import { academicRankSentence } from "@/lib/school-academics";
import { Num, NumText } from "@/components/seeded/ui/num";
import { seededCardPad, seededPanelHeading, seededSectionHeading } from "@/components/seeded/ui/heading";

interface Props {
  school: School;
  nationalRank: number;
  stats: { label: string; value: string }[];
  programType: string;
  inState: boolean;
  /** Full catalog (both genders) — the real candidate pool for "Why this
   * band"'s alternative-school suggestion (lib/school-fit.ts's
   * explainSchoolFit), only used when the gap here turns out unreachable. */
  allSchools: School[];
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
export function SeededSchoolDetail({ school, programType, allSchools, roster }: Props) {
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
  const subjectUtr = facts.currentUtr;
  const subjectFirst = isParent ? (familyPlayer?.name ?? "").trim().split(/\s+/)[0] || "Your player" : null;
  const subject = {
    currentUTR: subjectUtr ?? 0,
    graduationYear: facts.graduationYear ?? player.graduationYear,
    gender: facts.gender ?? player.gender,
  };
  const historyUserId = isParent ? (familyPlayer?.id ?? null) : null;

  // The SAME report /schools, /today and /family read, for this one school.
  // It decides which rating judges fit (the estimate for the summer before
  // senior year until then, today's rating after), so the band here is the
  // band on the /schools row. explainSchoolFit() below only explains it.
  const oneSchool = useMemo(() => [school], [school]);
  const report = useFitReport({ player: subject, schools: oneSchool, historyUserId });
  const reportBand = report?.bandBySlug.get(school.slug);
  const judging = report?.utr ?? null;

  const { data: utrEntries } = useSWR(
    historyUserId ? ["utr-entries", historyUserId] : "utr-entries",
    () => (historyUserId ? loadUtrEntriesFor(historyUserId) : loadUtrEntries())
  );
  const explanationInput = useMemo(
    () => ({
      utrHistory: (utrEntries ?? []).map((e) => ({ date: parseLocalDate(e.recordedAt), utr: e.utr })),
      graduationYear: subject.graduationYear,
      gender: subject.gender,
      catalog: allSchools,
      subjectName: subjectFirst,
      ratingHidden: statsLocked === true && subjectUtr == null,
    }),
    [utrEntries, subject.graduationYear, subject.gender, allSchools, subjectFirst, statsLocked, subjectUtr]
  );

  // The fit card waits for WHO (a parent's family roster) and for the
  // logged history that splits Reach from Out of range. Rendering before
  // either arrived judged the parent's own empty profile, then the child;
  // and banded Reach, then Out of range — visible as rows vanishing and
  // reappearing (measured CLS 0.13 at 320 for persona f).
  const fitReady =
    (!isParent || (familyMembersData !== undefined && plan !== undefined)) && utrEntries !== undefined;

  // `estimate`: the Pace row prints the report's own projection — ONE
  // number for the summer before senior year on this card (C8).
  const explanation = explainSchoolFit(subjectUtr, school, {
    ...explanationInput,
    band: reportBand,
    estimate: report?.utr ?? null,
    planUtr: report?.utr.source === "plan" ? report.utr.value : null,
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
  const utrRow = judgingRating ? schoolPageUtrRow(judgingRating, todayRatingFor(subjectUtr), school, subjectWho) : null;
  const gaps = judgingValue != null ? fitGaps(judgingValue, school) : null;
  const range = schoolUtrRange(school);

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

  // C8: this row used to extend a regression through the logged ratings
  // and print "8.5 by Jun 1, 2028" two lines above the ProjectionNote's
  // "7.5 for summer 2028" — two projections for one date. It now prints the
  // report's estimate (the same number), and says what the logged pace
  // means for THIS school's band in words: that is what splits Reach from
  // Out of range, and it never needs a second number.
  const whose = subjectFirst ? `${subjectFirst}'s` : "your";
  const Whose = subjectFirst ? `${subjectFirst}'s` : "Your";
  const pace = explanation.pace;
  // THE pace number (the report's logged pace, lib/fit.ts) through the one
  // pace formatter. The "we plan with at most 1.5 a year" upside sentence
  // no longer repeats here: the plan's one realism note lives on /plan
  // (2026-11-27).
  const ownPace = judging?.source === "logged-pace" && judging.pace ? judging.pace.perYear : null;
  const paceSentence = ownPace != null ? ` ${Whose} pace: ${formatPacePerYear(ownPace)}.` : "";
  const paceDescription =
    judging?.source === "plan"
      ? // A Plan UTR is judged on itself, all four tiers (Niran, 2026-11-29):
        // no logged pace decides Stretch or Long shot, so none is claimed.
        `Judged on ${whose} plan UTR: ${formatPlayerUtr(judging.value)} by ${projectionTargetLabel(judging.year)}.` +
        paceSentence
      : pace.status !== "ready"
      ? subjectFirst
        ? `${missingPlayerUtrPhrase(subjectFirst, statsLocked)}.`
        : "Log a UTR to see your pace."
      : !pace.isProjected
        ? `Judged on ${whose} rating today, ${formatPlayerUtr(pace.projectedUTR)}: the summer before senior year ${seniorSummerVerb(seniorSummerPhase(parseLocalDate(pace.byDate).getFullYear()))}.`
        : `Estimated ${formatUtrEstimate(pace.projectedUTR)} by ${formatDate(pace.byDate)}` +
          (pace.loggedPaceReachesFloor === true
            ? `; at the pace we plan with, ${whose} logged ratings reach this team's floor.`
            : pace.loggedPaceReachesFloor === false
              ? `; at the pace we plan with, ${whose} logged ratings don't reach this team's floor.`
              : explanation.band === "reach" || explanation.band === "out-of-range"
                ? subjectFirst
                  ? `; with fewer than three logged ratings we plan with 1.5 UTR a year — three will show ${whose} own pace.`
                  : "; with fewer than three logged ratings we plan with 1.5 UTR a year — log 3 to use your own pace."
                : ".") +
          paceSentence;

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
          plan={judging?.source === "plan"}
          estimated={!school.utrRange}
        />
      </div>
      {/* The real comparison, said plainly as a realistic shot or not
          (2026-11-27): the rating fit was judged on against this team's
          actual range. The no-rating sentence otherwise — except to a
          visitor with no account, who has logged nothing because there is
          nowhere to log it yet (Niran, 2026-11-30, D10). */}
      <p className="mb-3 mt-2 text-sm text-stone">
        {!isAuthed && explanation.band === "unverified" ? (
          <>
            <Link href="/login" className="font-semibold text-grass hover:text-grass-700">
              Sign in
            </Link>{" "}
            to see your fit.
          </>
        ) : (
          fitComparisonSentence(judgingRating, school, explanation.band, subjectWho) ?? explanation.summary
        )}
      </p>
      {/* A parent's label is judged on the estimate, not the player's Plan
          UTR (D3), so it can differ from what the player sees. */}
      {isParent && explanation.band !== "unverified" && (
        <p className="mb-3 text-sm text-stone">{PARENT_FIT_BASIS_LINE}</p>
      )}

      {gaps && judging && explanation.band !== "unverified" && (
        <FitDriverRow
          label="UTR"
          description={utrRow?.description ?? ""}
        />
      )}
      <FitDriverRow label="Pace" description={paceDescription} />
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
      {judging?.isProjected || judging?.source === "plan" ? (
        <ProjectionNote utr={judging} who={subjectFirst} className="mt-4" />
      ) : (
        <DataNote className="mt-4">Roster openings and academics aren&apos;t part of this fit.</DataNote>
      )}
    </div>

    <div className={cn("flex min-w-0 flex-col rounded-card border border-line bg-card", seededCardPad)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={seededPanelHeading}>
          {subjectFirst ? `${subjectFirst} vs team range` : "You vs team range"}
        </h2>
        {school.utrRange ? (
          <span className="text-[13px] text-stone">
            <NumText text={`Roster checked ${formatIsoDate(school.utrRange.sourceDate)}`} />
          </span>
        ) : (
          <EstimateChip />
        )}
      </div>
      <div className="mt-4">
        <RangeBar
 checked={Boolean(school.utrRange)}
          rangeStartPct={utrToPct(range.min)}
          rangeEndPct={utrToPct(range.max)}
          medianPct={utrToPct(school.avgRosterUTR)}
          youPct={judgingValue != null ? utrToPct(judgingValue) : null}
          caption={
            judgingValue != null
              ? judgingRating
                ? rangeCaption(judgingRating, subjectWho, range, school.utrRange?.mean)
                : teamRangeCaption(range, school.utrRange?.mean)
              : subjectFirst
                ? `${teamRangeCaption(range, school.utrRange?.mean)} · ${missingPlayerUtrPhrase(subjectFirst, statsLocked)}`
                : `${teamRangeCaption(range, school.utrRange?.mean)} · add your UTR to compare`
          }
          low={range.min}
          median={school.avgRosterUTR}
          mean={school.utrRange?.mean}
          high={range.max}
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

        {roster ? <SchoolRosterCard page={roster} rosterUrl={school.rosterUrl} /> : null}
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
