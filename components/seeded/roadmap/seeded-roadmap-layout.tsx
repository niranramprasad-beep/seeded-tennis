"use client";

import { NumText, Num } from "@/components/seeded/ui/num";
import { seededCardHeading, seededSectionHeading } from "@/components/seeded/ui/heading";
import Link from "next/link";
import useSWR from "swr";
import { useCallback, useEffect, useMemo, useState } from "react";
import { seededLinkButtonClass } from "@/components/seeded/ui/button";
import { EmptyState } from "@/components/seeded/ui/empty-state";
import { Toast } from "@/components/seeded/ui/toast";
import { PlanUtrControl } from "@/components/seeded/ui/plan-utr-control";
import { GoalCard } from "./momentum/goal-card";
import { PaceCard } from "./momentum/pace-card";
import { PlanPath } from "./momentum/plan-path";
import { PlanTop } from "./momentum/plan-top";
import { SeededDialog } from "@/components/seeded/ui/dialog";
import {
  buildPlanMomentum,
  formatCheckpointDate,
  goalCardNumbers,
  goalRange,
  loggedRatingCount,
  loggedTile,
  planPace,
  GOAL_PREVIEW_TEAMS_NOTE,
  type GoalPaceStatus,
} from "@/lib/plan-momentum";
import { TargetSchoolsList } from "./target-schools-list";
import { ClosestSchoolsCard } from "./closest-schools";
import { RecruitingChecklistCard } from "./recruiting-checklist";
import { opponentLine } from "@/components/matches/result-display";
import { summerBeforeSeniorYear } from "@/lib/school-fit";
import {
  closestSchoolsFromReport,
  goalMoreTeamsLine,
  isRealisticTarget,
} from "@/lib/fit";
import { lastMonthsNote } from "@/lib/plan-last-months";
import { useProjectionCap } from "@/lib/context/projection-caps-context";
import { formatShortDate, parseLocalDate } from "@/lib/time";
import { loadUtrEntries } from "@/lib/db/plan";
import { loadMatches } from "@/lib/db/events";
import { loadCoachOutreachDated } from "@/lib/db/outreach";
import { useFitReport } from "@/lib/hooks/use-fit-report";
import { ProjectionNote } from "@/components/seeded/ui/projection-note";
import { useStarSchools, STAR_TOAST_DURATION_MS } from "@/lib/hooks/use-star-schools";
import { useRecruitingChecklist } from "@/lib/hooks/use-recruiting-checklist";
import { usePlayer } from "@/lib/context/player-context";
import { winLossRecord } from "@/lib/plan-stats";
import { utrProfileLinkHref } from "@/lib/utr-profile-link";
import { cn, formatUtrOrNotTracked, hasRealUtr } from "@/lib/utils";
import { closestSchoolsMeasuredFrom, judgingRatingFor, recruitingUtrLine, todayRatingFor } from "@/lib/fit-copy";
import type { RoadmapLayoutProps } from "@/components/roadmap/roadmap-view";

function initialOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

/** How long /plan's top, chart and cards stay hidden waiting for the saved
 * goal and the logged ratings before showing what they have. */
const PLAN_LOAD_WAIT_MS = 4000;


// Pixel-exact to PlayerProfile.dc.html — real profile stats, real UTR-plan
// trajectory (lib/utr-projection.ts, wired into Plan for the first time —
// previously only /today used it), a real recruiting-timeline checklist,
// and real match history. The old "what if I targeted…" picker and
// year-by-year tournament-volume timeline aren't part of this mockup at
// all — dropped here rather than bolted on beside content the mockup
// doesn't show; see the Phase 4b report for that call. (Redesign Phase 7
// adds editable target schools, a goal-pace warning, a "closest schools"
// section, and the real recruiting checklist, all around the existing
// pixel-exact structure.)
export function SeededRoadmapLayout({ player, targetSchools, pickerSchools, planGoal, now, previewEntries }: RoadmapLayoutProps) {
  const { updatePlayer } = usePlayer();
  const { data: loadedEntries, isLoading: entriesLoading } = useSWR("utr-entries", () => loadUtrEntries());
  // The dev preview (404 in production) hands in clearly-fake ratings.
  const utrEntries = previewEntries ?? loadedEntries;
  // The top of the page, the chart and the two cards wait for the saved goal
  // and the logged ratings (found on the live page, 2026-12-14: a player with
  // a goal saw "No goal set" and an empty chart for a moment on every load).
  // A load that never answers must not leave the page blank, so the wait
  // ends by itself after PLAN_LOAD_WAIT_MS.
  const [waitedLongEnough, setWaitedLongEnough] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaitedLongEnough(true), PLAN_LOAD_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);
  const planReady = waitedLongEnough || (planGoal.loaded && (previewEntries != null || !entriesLoading));
  const { data: matches } = useSWR("matches", () => loadMatches());
  const { data: outreach } = useSWR("coach-outreach-dated", () => loadCoachOutreachDated());

  // Every tier on this page comes from the SAME fit report /schools,
  // /today and /family read: judged on the Recruiting UTR for the summer
  // before senior year (THE public projection rule; Niran, 2026-12-12).
  // The report covers every target as well as the picker's list: a target
  // outside the picker (the other team's side) used to get no report label,
  // fall back to one judged on today's rating, and sit beside a gap measured
  // from the plan (independent verifier, 2026-11-30).
  const reportSchools = useMemo(() => {
    const seen = new Set(pickerSchools.map((s) => s.slug));
    return [...pickerSchools, ...targetSchools.filter((s) => !seen.has(s.slug))];
  }, [pickerSchools, targetSchools]);
  const fitReport = useFitReport({ player, schools: reportSchools });
  // "If you reach 8.0: 12 more teams in range." Counted over the player's
  // own team type (the picker's list), not a target on the other side.
  const moreTeamsLine = useMemo(
    () => goalMoreTeamsLine(fitReport, new Set(pickerSchools.map((s) => s.slug))),
    [fitReport, pickerSchools]
  );
  const reportBandBySlug = fitReport?.bandBySlug;
  const judging = judgingRatingFor({ report: fitReport });

  const { isStarred, toggleStar, toast, dismissToast } = useStarSchools();

  // The full catalog (explainSchoolFit only needs it for its
  // alternative-school suggestion). The tier itself is the report's, passed
  // per row, so a target's explanation never disagrees with the chip above it.
  const explanationInput = useMemo(
    () => ({
      graduationYear: player.graduationYear,
      catalog: pickerSchools,
    }),
    [player.graduationYear, pickerSchools]
  );
  const record = useMemo(() => (matches ? winLossRecord(matches) : null), [matches]);
  // How many ratings the player has logged: the chart's own count.
  const loggedCount = useMemo(() => loggedRatingCount(utrEntries), [utrEntries]);
  // The most recent UTR the player typed in. P0-7: this was named
  // `lastVerified` and rendered as "UTR · verified {date}". Nothing verifies
  // it — Seeded never fetches or checks UTR, by design. It is simply the date
  // they last told us a number.
  const lastLoggedUtr = useMemo(() => {
    if (!utrEntries || utrEntries.length === 0) return null;
    return [...utrEntries].sort(
      (a, b) => parseLocalDate(b.recordedAt).getTime() - parseLocalDate(a.recordedAt).getTime()
    )[0];
  }, [utrEntries]);
  // A profile whose current_utr is empty but which has logged ratings read
  // "Not tracked" on the profile card (Niran, 2026-12-05). The UTR tile and
  // the "last 12 months" note read the latest logged rating in that case.
  // Display only: the plan, its checkpoints and the fit report still read
  // player.currentUTR exactly as before.
  const tileUtr = hasRealUtr(player.currentUTR) ? player.currentUTR : lastLoggedUtr?.utr ?? null;
  // "Your last 12 months: +0.38" (lib/plan-last-months.ts): what the rating
  // did, as a small note under the chart. It was the profile card's "your
  // pace" tile (Niran, 2026-12-13). Null, and so hidden, with fewer than two
  // logged ratings.
  const lastMonths = useMemo(() => lastMonthsNote({ currentUtr: tileUtr, entries: utrEntries }), [tileUtr, utrEntries]);
  const contactedOrReplied = useMemo(() => {
    if (!outreach) return 0;
    return targetSchools.filter((s) => outreach[s.slug]).length;
  }, [outreach, targetSchools]);
  const recentMatches = useMemo(() => (matches ?? []).slice(0, 5), [matches]);

  // The real display/reorder order for the target list: player.
  // targetSchoolSlugs, resolved to school objects. `targetSchools` (the
  // prop) is filtered from the full catalog so it's in CATALOG order, not
  // the player's own saved order — resolving through the real slug array
  // here is what makes drag-to-reorder meaningful at all.
  const orderedTargetSchools = useMemo(() => {
    const bySlug = new Map(targetSchools.map((s) => [s.slug, s]));
    return player.targetSchoolSlugs
      .map((slug) => bySlug.get(slug))
      .filter((s): s is (typeof targetSchools)[number] => Boolean(s));
  }, [targetSchools, player.targetSchoolSlugs]);

  const addableSchools = useMemo(
    () => pickerSchools.filter((s) => !player.targetSchoolSlugs.includes(s.slug)),
    [pickerSchools, player.targetSchoolSlugs]
  );

  // THE roadmap. Everything from the top of the page to the goal card is
  // lib/plan-momentum.ts (Niran, 2026-12-14): the player's own goal, their
  // own logged pace and THE public projection rule, each as a line to the
  // summer before senior year. All read today's rating, so a new rating (an
  // edit or a logged result) redraws them.
  const { goal } = planGoal;
  const goalDate = useMemo(() => summerBeforeSeniorYear(player.graduationYear), [player.graduationYear]);
  const realUtr = hasRealUtr(player.currentUTR) ? player.currentUTR : null;
  const cap = useProjectionCap(player.gender);
  const savedGoal = goal?.value ?? null;
  // The goal card's preview: a goal the player is trying, saved nowhere. The
  // chart, the track and the pace card draw it; the top of the page, the
  // "more teams" line and every fit label stay on the saved goal. Null: the
  // saved goal is on show. A preview equal to the saved goal is no preview.
  const [previewGoal, setPreviewGoal] = useState<number | null>(null);
  const range = useMemo(() => (realUtr == null ? null : goalRange(realUtr, cap, savedGoal)), [realUtr, cap, savedGoal]);
  // A goal is only tried, and so only ever saved from the card, while it is
  // one the slider can reach: above today's rating, on the scale. A preview
  // left over from before a new rating was logged falls away.
  const previewInRange = previewGoal != null && range != null && previewGoal >= range.min && previewGoal <= range.max;
  const previewing = previewInRange && (savedGoal == null || Math.round(previewGoal * 100) !== Math.round(savedGoal * 100));
  const shownGoal = previewing ? previewGoal : savedGoal;
  // The Plan page's own numbers (lib/plan-momentum.ts): the status, the
  // checkpoints every 3 months, the next one, and what the chart draws. Null
  // without a real rating today. `now` lets the dev preview pin the date.
  const today = useMemo(() => now ?? new Date(), [now]);
  const momentumFor = useCallback(
    (goalUtr: number | null) =>
      realUtr == null
        ? null
        : buildPlanMomentum({ today, goalDate, currentUtr: realUtr, goalUtr, entries: utrEntries, gender: player.gender, cap }),
    [today, goalDate, realUtr, utrEntries, player.gender, cap]
  );
  // The saved goal's numbers: the top of the page.
  const savedMomentum = useMemo(() => momentumFor(savedGoal), [momentumFor, savedGoal]);
  // The goal on show: the chart, the track, the pace card and the goal card.
  const momentum = useMemo(() => (previewing ? momentumFor(shownGoal) : savedMomentum), [previewing, momentumFor, shownGoal, savedMomentum]);
  const pace = useMemo(() => (momentum ? planPace(momentum, utrEntries) : null), [momentum, utrEntries]);
  const goalNumbers = useMemo(() => (momentum ? goalCardNumbers(momentum.input) : []), [momentum]);
  // A parent reads the plan and cannot change the goal (CLAUDE.md: parents
  // write the budget and encouragement notes, nothing else).
  const canEditGoal = player.role !== "parent";
  const [goalDialogOpen, setGoalDialogOpen] = useState(false);

  // "In range only": the targets that are a Good match or Strong fit on the
  // SAME report every tier here reads (lib/fit.ts isRealisticTarget) — the
  // Recruiting UTR. Only offered when it would hide something.
  const realisticCount = useMemo(
    () => orderedTargetSchools.filter((s) => isRealisticTarget(fitReport, s.slug)).length,
    [orderedTargetSchools, fitReport]
  );
  const canFilterRealistic = fitReport != null && orderedTargetSchools.length > 0 && realisticCount < orderedTargetSchools.length;
  const [showRealisticOnly, setShowRealisticOnly] = useState(false);
  const filtering = showRealisticOnly && canFilterRealistic;
  const visibleTargetSchools = useMemo(
    () => (filtering ? orderedTargetSchools.filter((s) => isRealisticTarget(fitReport, s.slug)) : orderedTargetSchools),
    [filtering, orderedTargetSchools, fitReport]
  );

  // Point 4: the 5 real catalog schools closest to the rating fit was
  // judged on — read off the SAME report as every tier on this page.
  // No rating → no report → no list.
  const closestSchools = useMemo(
    () => (hasRealUtr(player.currentUTR) ? closestSchoolsFromReport(fitReport, pickerSchools, 5) : []),
    [player.currentUTR, fitReport, pickerSchools]
  );

  // Point 5: the real recruiting-timeline checklist.
  const checklist = useRecruitingChecklist({
    graduationYear: player.graduationYear,
    targetSchoolCount: player.targetSchoolSlugs.length,
    utrProfileLink: player.utrProfileLink,
    contactedOrRepliedCount: contactedOrReplied,
  });

  return (
    <div className="mx-auto max-w-content container-px py-10">
      {/* C24: the page had no title — the player's name was the H1. */}
      <h1 className={cn(seededSectionHeading, "mb-6")}>Plan</h1>
      {/* The page top and the chart (Niran, 2026-12-14): where the player
          is, where they are going, the next checkpoint, and one chart of the
          way there. Every number is lib/plan-momentum.ts's. */}
      {momentum && savedMomentum ? (
        <div data-plan-momentum className={cn(!planReady && "invisible")} aria-busy={!planReady || undefined}>
          <PlanTop
            status={savedMomentum.status}
            currentUtr={savedMomentum.input.currentUtr}
            goalUtr={savedGoal}
            nextLine={savedMomentum.next?.line ?? null}
            note={planTopNote(savedMomentum.status)}
            canEditGoal={canEditGoal}
            onChangeGoal={() => setGoalDialogOpen(true)}
            quiet={previewing}
          />
          <section aria-labelledby="plan-path-heading" className="mt-6 rounded-card border border-line bg-card p-5 sm:p-6">
            <h2 id="plan-path-heading" className="text-lg font-semibold text-ink">
              {momentum.status === "senior" ? "Your UTR" : "Your path to senior summer"}
            </h2>
            {/* The player's number, said the way every page says it (Niran,
                2026-12-14): "Recruiting UTR 10.9 (10.00 today)". It is where
                the typical-pace line ends. */}
            {fitReport && (
              <p className="mt-1 text-[15px] font-semibold text-ink">
                <NumText text={recruitingUtrLine(fitReport.utr, realUtr)} />
              </p>
            )}
            <PlanPath momentum={momentum} className="mt-4" />
            {lastMonths && (
              <p className="mt-3 text-[13px] text-stone">
                <NumText text={lastMonths} />
              </p>
            )}
          </section>
          <div className={cn("mt-5 grid gap-5", pace && momentum.status !== "senior" && "lg:grid-cols-2")}>
            {/* The pace against the goal on show, and the offer to raise the
                goal when the pace is ahead of it. The offer is for the SAVED
                goal only: none while another goal is being tried. Saving
                goes through the one save path (planGoal.setGoal); no fit
                label reads the goal. */}
            {pace && <PaceCard pace={pace} canEditGoal={canEditGoal && !previewing} onRaise={planGoal.setGoal} />}
            {/* "Try a different goal": a preview until Save goal. The "more
                teams in range" line is the fit report's, worked out for the
                saved goal, so a preview says the count waits for the save. */}
            {momentum.status !== "senior" && (
              <GoalCard
                savedGoal={savedGoal}
                shownGoal={shownGoal}
                previewing={previewing}
                range={range}
                numbers={goalNumbers}
                teamsLine={previewing ? GOAL_PREVIEW_TEAMS_NOTE : moreTeamsLine}
                when={`by ${formatCheckpointDate(goalDate)}`}
                canEditGoal={canEditGoal}
                onPreview={setPreviewGoal}
                onSave={planGoal.setGoal}
              />
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-card border border-line bg-card p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-ink">Your plan to senior summer</h2>
          {/* No rating yet: the control says to log one first. */}
          <PlanUtrControl
            id="plan-page-utr-empty"
            planUtr={goal?.value ?? (planGoal.loaded ? null : undefined)}
            loaded={planGoal.loaded}
            currentUtr={realUtr}
            estimate={planGoal.estimate}
            seniorSummerYear={goalDate.getFullYear()}
            onSave={planGoal.setGoal}
            className="mt-4"
          />
        </div>
      )}

      {/* "Change goal" opens the one Plan UTR editor (the same control as
          /schools) in a dialog. Nothing is saved until Save. */}
      <SeededDialog open={goalDialogOpen} onClose={() => setGoalDialogOpen(false)} title={goal ? "Change goal" : "Set a goal"}>
        <PlanUtrControl
          id="plan-page-utr"
          planUtr={goal?.value ?? (planGoal.loaded ? null : undefined)}
          loaded={planGoal.loaded}
          currentUtr={realUtr}
          estimate={planGoal.estimate}
          seniorSummerYear={goalDate.getFullYear()}
          onSave={planGoal.setGoal}
          defaultOpen
          onEditorClose={() => setGoalDialogOpen(false)}
          className="border-0 p-0"
        />
      </SeededDialog>

      <div className="mt-5 flex flex-wrap items-center gap-6 rounded-card border border-line bg-card p-5 sm:p-6">
        <div className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-full bg-grass-50 font-seeded text-[26px] font-bold text-grass">
          {initialOf(player.name)}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className={seededCardHeading}>{player.name || "Your profile"}</h2>
          <p className="mt-1 text-stone">
            Class of <Num>{player.graduationYear}</Num> · {player.gender === "female" ? "Women's" : "Men's"}
            {player.utrProfileLink && (
              <>
                {" · "}
                <a
                  href={utrProfileLinkHref(player.utrProfileLink)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-grass hover:text-grass-700"
                >
                  UTR profile ↗
                </a>
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-7">
          <StatTile
            value={formatUtrOrNotTracked(tileUtr)}
            label={
              lastLoggedUtr
                ? `UTR · self-reported ${formatShortDate(lastLoggedUtr.recordedAt)}`
                : "UTR"
            }
          />
          {/* "0–0" is not a record (final-check A10). */}
          {/* The win–loss record, or with no results logged, how many
              ratings are (it read "Not tracked" beside a full chart). */}
          <StatTile {...loggedTile(record, loggedCount)} />
        </div>
        <div className="flex gap-2">
          <Link href="/settings" className={seededLinkButtonClass("secondary")}>
            Edit profile
          </Link>
        </div>
      </div>


      {/* Recent results gets its own full-width row (D7). It sat in a
          flex row beside the recruiting timeline, which is many times
          taller, so at 1440 it was a short card stretched into a tall empty
          box; on a phone it fell below the whole timeline. Its rows now flow
          into two columns from md up, and the timeline below it is its own
          card (it used to be a card nested in a second card). */}
      <section aria-labelledby="recent-results-heading" className="mt-5 rounded-card border border-line bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="recent-results-heading" className="text-lg font-semibold text-ink">
            Recent results
          </h2>
          <Link href="/matches" className={seededLinkButtonClass("secondary")}>
            Log a result
          </Link>
        </div>
        {recentMatches.length === 0 ? (
          <div className="mt-3">
            <EmptyState title="No matches logged yet." />
          </div>
        ) : (
          <ul className="mt-3.5 grid gap-x-8 gap-y-2.5 text-sm md:grid-cols-2">
            {recentMatches.map((m) => (
              <li key={m.id} className="flex min-w-0 items-center justify-between gap-2 border-b border-line pb-2.5">
                {/* The shared opponent line: the opponent's name when the
                    player gave one ("vs Alex Kim (8.20)"). This card read
                    "vs opponent 6.10" over a named opponent (C14). */}
                {/* Wraps instead of truncating: at 375 the ellipsis hid the
                    opponent's UTR and the event (final-check B17). */}
                <span className="min-w-0 text-ink [overflow-wrap:anywhere]">
                  <NumText
                    text={`${m.result === "win" ? "W" : m.result === "loss" ? "L" : "—"} ${opponentLine(m) ?? "vs —"}${m.tournamentName ? ` · ${m.tournamentName}` : ""}`}
                  />
                </span>
                <span className="shrink-0 font-mono text-stone">{m.score || "—"}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="mt-5">
        <RecruitingChecklistCard
          items={checklist.items}
          onToggleCompleted={checklist.toggleCompleted}
          onToggleHidden={checklist.toggleHidden}
          onAddItem={checklist.addItem}
          onRemoveItem={checklist.removeItem}
        />
      </div>

      <div className="mt-5 rounded-card border border-line bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-ink">Your target schools</h2>
          {canFilterRealistic && (
            <button
              type="button"
              aria-pressed={showRealisticOnly}
              onClick={() => setShowRealisticOnly((v) => !v)}
              className={cn(
                "inline-flex min-h-11 items-center whitespace-nowrap rounded-pill border px-3 text-xs font-semibold sm:min-h-8",
                showRealisticOnly ? "border-grass bg-grass-50 text-grass" : "border-line bg-card text-stone"
              )}
            >
              {showRealisticOnly ? "Show all targets" : `In range only (${realisticCount})`}
            </button>
          )}
        </div>
        <ProjectionNote utr={fitReport?.utr} today={todayRatingFor(player.currentUTR)} className="mt-1.5" />
        <div className="mt-3.5">
          {orderedTargetSchools.length === 0 ? (
            <EmptyState title="No target schools yet." description="Search below to add your first one." />
          ) : filtering && visibleTargetSchools.length === 0 ? (
            <p className="text-sm text-stone">
              None of your targets is a Good match or Strong fit at{" "}
              {closestSchoolsMeasuredFrom(judging) ?? "your rating"}.{" "}
              <Link href="/schools" className="font-semibold text-grass">
                Find schools in range
              </Link>
            </p>
          ) : null}
          <TargetSchoolsList
            targetSchools={visibleTargetSchools}
            addableSchools={addableSchools}
            todayUtr={hasRealUtr(player.currentUTR) ? player.currentUTR : null}
            judging={judging}
            explanationInput={explanationInput}
            reportBandBySlug={reportBandBySlug}
            isStarred={isStarred}
            toggleStar={toggleStar}
            onReorder={(newOrder) => void updatePlayer({ targetSchoolSlugs: newOrder })}
            reorderable={!filtering}
          />
        </div>
      </div>

      <ClosestSchoolsCard
        results={closestSchools}
        isStarred={isStarred}
        onToggleStar={toggleStar}
        judging={judging}
      />

      <Toast open={!!toast} onDismiss={dismissToast} action={toast?.action} duration={STAR_TOAST_DURATION_MS}>
        {toast?.message ?? " "}
      </Toast>
    </div>
  );
}

/** The line under the headline when there is no next checkpoint to state. */
function planTopNote(status: GoalPaceStatus): string | null {
  if (status === "no-goal") return "Set a goal to see your checkpoints and whether your pace gets you there.";
  if (status === "reached") return "Set a higher goal to keep a path in front of you.";
  if (status === "senior") return "The summer before senior year has passed, so your number is your UTR today.";
  return null;
}

function StatTile({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      {/* Digits in mono, words ("a year", "Not tracked") in Inter, at one
          size (docs/LAYOUT_RULES.md §3). */}
      <span className="text-2xl font-semibold leading-tight text-ink">
        <NumText text={value} />
      </span>
      <span className="text-[13px] text-stone">
        <NumText text={label} />
      </span>
    </div>
  );
}
