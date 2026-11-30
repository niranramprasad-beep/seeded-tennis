"use client";

import Link from "next/link";
import useSWR from "swr";
import { useMemo } from "react";
import { CalendarCheck } from "lucide-react";
import { FitBadge } from "@/components/seeded/ui/fit-badge";
import { SeededButton, seededButtonVariants } from "@/components/seeded/ui/button";
import { EmptyState } from "@/components/seeded/ui/empty-state";
import { UtrVsPlanChart } from "./utr-vs-plan-chart";
import {
  buildNextSteps,
  buildThisWeekItems,
  buildTodayActions,
  todayHeadline,
  type NextStep,
  type TodayAction,
} from "@/lib/today-actions";
import { projectionPath } from "@/lib/fit";
import { useFitReport } from "@/lib/hooks/use-fit-report";
import { ProjectionNote } from "@/components/seeded/ui/projection-note";
import { ChartLegend } from "@/components/seeded/ui/chart-legend";
import { JoinRequestsCard } from "@/components/seeded/family/join-requests-card";
import { loadFamilyRoster, type FamilyRosterMember } from "@/lib/db/family-join";
import { loadCoachOutreachDated } from "@/lib/db/outreach";
import { loadMatches } from "@/lib/db/events";
import { currentSeason, formatDate, getCurrentGrade, parseLocalDate } from "@/lib/time";
import { gradeStandingName } from "@/lib/utr-projection";
import { cn, formatCheckpointUtr, formatPlayerUtr, hasRealUtr } from "@/lib/utils";
import { DataNote } from "@/components/seeded/ui/data-note";
import { PILL_BASE, PILL_COLUMN_WIDTH, Pill } from "@/components/seeded/ui/pill";
import { NumText } from "@/components/seeded/ui/num";
import { seededCardPad, seededPanelHeading, seededSectionHeading } from "@/components/seeded/ui/heading";

// docs/LAYOUT_RULES.md: one card shape on Today — the rows, the check-in
// bar and the rail cards share the radius, border, surface and padding.
const CARD = "rounded-card border border-line bg-card";
const ROW = cn(CARD, "flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5");
import { doneThisWeekLine, onTrackPill } from "@/lib/empty-state-copy";
import type { DashboardLayoutProps } from "@/components/dashboard/dashboard-view";
import { chartLegendItems } from "@/lib/chart-legend";

function seasonLabel(graduationYear: number, now: Date): string {
  const standing = gradeStandingName(getCurrentGrade(graduationYear, now));
  return `${standing.charAt(0).toUpperCase()}${standing.slice(1)} ${currentSeason(now)}`;
}

// Pixel-exact to Today.dc.html: a real rules-based action list (not static
// mockup copy — see lib/today-actions.ts), fed by the props
// dashboard-view.tsx builds (DashboardLayoutProps). The old glass/bento
// "command center" treatment is gone; this matches the mockup's flat
// two-column layout.
export function SeededDashboardLayout({
  player,
  actualPoints,
  targetPoints,
  targetSchools,
  setUtrDrawerOpen,
  setCheckinDrawerOpen,
  sundayCheckinDue,
  setSundayCheckinOpen,
  planGoal,
}: DashboardLayoutProps) {
  const now = useMemo(() => new Date(), []);

  const { data: outreach } = useSWR("coach-outreach-dated", () => loadCoachOutreachDated());
  const { data: matches, isLoading: matchesLoading } = useSWR("matches", () => loadMatches());
  // Same key JoinRequestsCard reads, so this costs no extra request. The
  // card sits at the top of the page and appeared ~0.5s after everything
  // below it, pushing the whole dashboard down 318px at 375 (CLS 0.30,
  // measured as persona (a), whose family has a member waiting on consent).
  // Holding the page until the roster has answered lets both appear at once.
  const { isLoading: rosterLoading } = useSWR<FamilyRosterMember[]>("family-roster", () => loadFamilyRoster());

  // actualPoints already carries the player's real UTR history (or the
  // single current-UTR fallback point when there's none yet — see
  // dashboard-view.tsx), so the full 4-band projection is real here, not
  // fabricated: a lone fallback point still fails computeUtrProjection's
  // 3-point minimum and classifySchoolFit falls back to "reach" honestly.
  const projection = useMemo(
    () => ({ utrHistory: actualPoints, graduationYear: player.graduationYear, gender: player.gender, now }),
    [actualPoints, player.graduationYear, player.gender, now]
  );

  const actions = useMemo(
    () => buildTodayActions(player.currentUTR, targetSchools, outreach ?? {}, now, projection),
    [player.currentUTR, targetSchools, outreach, now, projection]
  );
  const thisWeek = useMemo(
    () => buildThisWeekItems(targetSchools, outreach ?? {}, now),
    [targetSchools, outreach, now]
  );
  // Bands come from the one report (lib/fit.ts) like every other screen,
  // so Today and Schools cannot disagree about what a school is.
  const fitReport = useFitReport({ player, schools: targetSchools });
  const onTrackCount = useMemo(
    () =>
      targetSchools.filter((s) => {
        const fit = fitReport?.bandBySlug.get(s.slug);
        return fit != null && fit !== "reach" && fit !== "out-of-range";
      }).length,
    [targetSchools, fitReport]
  );
  const trackPill = onTrackPill(onTrackCount, targetSchools.length, fitReport?.utr.source === "plan");
  const matchesThisWeek = useMemo(() => {
    if (!matches) return 0;
    const weekAgo = now.getTime() - 7 * 86_400_000;
    // A match date is a LOCAL date: `new Date("YYYY-MM-DD")` is UTC
    // midnight, the previous evening in the US.
    return matches.filter((m) => parseLocalDate(m.matchDate).getTime() >= weekAgo).length;
  }, [matches, now]);

  // targetPoints[0] is "today" (dashboard-view.tsx always anchors it there);
  // [1], if present, is the nearest future roadmap checkpoint.
  const rawCheckpoint = targetPoints.length > 1 ? targetPoints[1] : null;
  const nextCheckpoint = rawCheckpoint && rawCheckpoint.date.getTime() > now.getTime() ? rawCheckpoint : null;

  // C12: honest next steps when there are no actions or the player is off
  // track, and a headline that does not say "caught up" over them.
  const nextSteps = useMemo(
    () =>
      buildNextSteps({
        hasUtr: hasRealUtr(player.currentUTR),
        targetCount: targetSchools.length,
        onTrackCount,
        matchesThisWeek,
        actionCount: actions.length,
      }),
    [player.currentUTR, targetSchools.length, onTrackCount, matchesThisWeek, actions.length]
  );

  // The fit report's estimate (report.utr) drawn dotted — the same number
  // the ProjectionNote under "Your targets" prints. Only while there is no
  // plan line: with one, the chart shows the plan instead (2026-11-27), and
  // the legend never names both.
  const hasPlanLine = targetPoints.length > 1;
  const estimatePath = useMemo(
    () =>
      hasPlanLine
        ? []
        : projectionPath({ estimate: fitReport?.utr, currentUtr: player.currentUTR, graduationYear: player.graduationYear }),
    [hasPlanLine, fitReport, player.currentUTR, player.graduationYear]
  );

  const hasLoggedUtr = actualPoints.some((p) => hasRealUtr(p.utr));

  const dateLine = seasonLabel(player.graduationYear, now);

  if (rosterLoading || matchesLoading) {
    return (
      // A distinct key: without it React reuses these skeleton nodes for the
      // real page, and Chrome counts the reused bar "moving" 340px as a
      // layout shift (it did — CLS 0.18 after the first fix).
      <div key="today-skeleton" className="flex flex-col gap-4" aria-busy="true">
        <p className="sr-only" role="status">Loading your week…</p>
        <div className="h-5 w-48 animate-pulse rounded bg-line/50 motion-reduce:animate-none" aria-hidden />
        <div className="h-10 w-full max-w-xl animate-pulse rounded-lg bg-line/50 motion-reduce:animate-none" aria-hidden />
        <div className="min-h-[50vh] animate-pulse rounded-xl bg-line/40 motion-reduce:animate-none" aria-hidden />
      </div>
    );
  }

  return (
    <div key="today-page" className="flex flex-wrap gap-5">
      {/* Renders nothing unless someone is actually waiting on approval, so
          it costs no space on a normal day. Approved members only — the
          roster RPC returns nothing to anyone else (migration 026). */}
      <div className="w-full">
        <JoinRequestsCard compact />
      </div>
      <div className="w-full">
        <p className="seeded-eyebrow">{dateLine}</p>
        <h1 className={seededSectionHeading}>
          {todayHeadline(actions.length, nextSteps.length)}
        </h1>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {/* The same 24px pill as the one beside it; on phones an
              invisible layer grows the tap area to 44px without growing
              the pill (docs/LAYOUT_RULES.md §5). */}
          <button
            type="button"
            onClick={() => setUtrDrawerOpen(true)}
            className={cn(
              PILL_BASE,
              "relative border-line bg-card text-ink hover:bg-subtle-hover after:absolute after:-inset-x-1 after:-inset-y-2.5 after:content-[''] sm:after:hidden"
            )}
          >
            <NumText text={`${hasRealUtr(player.currentUTR) ? `UTR ${formatPlayerUtr(player.currentUTR)}` : "No UTR yet"} · Update`} />
          </button>
          {/* Green only for a real count: "On track for 0 of 3" in green sat
              beside "3 of your 3 targets are a Reach" (final-check A9). */}
          {trackPill && (
            <Pill tone={trackPill.tone === "good" ? "green" : "neutral"}>{trackPill.text}</Pill>
          )}
        </div>

        {/* The "a stretch" / "1.5 UTR a year" warning that sat here is gone
            (2026-11-27): the plan's one realism note lives on /plan. */}

      </div>

      <section aria-labelledby="actions-heading" className="flex min-w-0 flex-[999_1_560px] flex-col gap-3">
        <h2 id="actions-heading" className={seededPanelHeading}>
          Your actions
        </h2>

        {actions.map((a) => (
          <TodayActionRow key={a.id} action={a} />
        ))}
        {nextSteps.map((s) => <NextStepRow key={s.id} step={s} onLogUtr={() => setUtrDrawerOpen(true)} />)}
        {actions.length === 0 && nextSteps.length === 0 && (
          <EmptyState
            title="Nothing urgent right now."
            description="New actions show up here as your UTR changes or an outreach follow-up comes due."
          />
        )}

        <div className={cn(
          ROW,
          "text-[15px] text-stone",
          sundayCheckinDue && "border-grass-100 bg-grass-50"
        )}>
          <div className="min-w-0 flex-1 basis-56">
            {sundayCheckinDue && (
              <>
                <p className="text-sm font-semibold text-ink">Sunday check-in</p>
                <p>Your UTR, plus a match result if you played one.</p>
              </>
            )}
            <p>{doneThisWeekLine(matchesThisWeek)}</p>
          </div>
          {sundayCheckinDue && (
            <SeededButton className="min-h-11 sm:min-h-[38px]" onClick={() => setSundayCheckinOpen(true)}>
              <CalendarCheck aria-hidden className="h-3.5 w-3.5" />
              Start check-in
            </SeededButton>
          )}
          {/* One button style beside the one green button, and one link
              style (docs/LAYOUT_RULES.md): it was a green text button and
              an ink underlined link side by side. */}
          <button
            type="button"
            onClick={() => setCheckinDrawerOpen(true)}
            className={cn(seededButtonVariants({ variant: "secondary" }), "min-h-11 shrink-0 sm:min-h-[38px]")}
          >
            Log check-in
          </button>
          {/* Was "History" → /events, which shows no check-ins. */}
          <Link href="/today/check-ins" className="inline-flex min-h-11 items-center font-semibold text-grass underline-offset-4 hover:underline sm:min-h-6">
            Check-in history
          </Link>
        </div>

        {/* In the main column since PR-POLISH (2026-11-20): in the 320px rail
            the chart was ~280px wide while ~400px of this column stood empty
            under the actions at 1440. Phones are unchanged — the rail stacks
            after this column, so the order is the same. ONE note under it
            (design system v2, rule 2): the upside sentence when the player's
            pace beats the planning cap, otherwise one short line. */}
        <div className={cn(CARD, seededCardPad, "mt-2")}>
          <h2 className={seededPanelHeading}>UTR vs plan</h2>
          <div className="mt-3">
            <UtrVsPlanChart
              actualPoints={actualPoints}
              nextCheckpoint={nextCheckpoint}
              goalValue={planGoal?.value}
              estimate={estimatePath}
            />
          </div>
          {hasLoggedUtr ? (
            <>
              {/* One vocabulary with /plan's chart (lib/chart-legend.ts,
                  final-check A3): swatches for exactly what is drawn. */}
              <ChartLegend
                items={chartLegendItems({
                  estimate: estimatePath.length > 1,
                  planUtr: nextCheckpoint ? "next-checkpoint" : null,
                })}
              />
              {nextCheckpoint && (
                <DataNote className="mt-2">
                  Next checkpoint:{" "}
                  <span className="font-mono tabular-nums">{formatCheckpointUtr(nextCheckpoint.utr, planGoal?.value)}</span> by{" "}
                  {formatDate(nextCheckpoint.date)}.{" "}
                  <Link href="/plan" className="font-semibold text-grass underline-offset-2 hover:underline">
                    See every checkpoint
                  </Link>
                </DataNote>
              )}
            </>
          ) : null}
        </div>
      </section>

      <section className="flex min-w-0 flex-1 flex-col gap-5" style={{ flexBasis: "320px" }}>
        <div className={cn(CARD, seededCardPad)}>
          <h2 className={seededPanelHeading}>Your targets</h2>
          <ProjectionNote utr={fitReport?.utr} className="mt-1.5" />
          {targetSchools.length > 0 ? (
            <ul className="mt-3 flex flex-col gap-0.5 text-[15px] sm:gap-2.5">
              {targetSchools.slice(0, 6).map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2">
                  {/* 44px tall on phones, the full row wide (C29). */}
                  <Link href={`/schools/${s.slug}`} className="inline-flex min-h-11 min-w-0 flex-1 items-center truncate text-ink hover:text-grass sm:min-h-6 sm:flex-none">
                    {s.shortName}
                  </Link>
                  {fitReport?.bandBySlug.get(s.slug) && <FitBadge band={fitReport.bandBySlug.get(s.slug)!} plan={fitReport.utr.source === "plan"} estimated={!s.utrRange} className={PILL_COLUMN_WIDTH} />}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-[15px] text-stone">
              No target schools yet. <Link href="/schools" className="inline-flex min-h-11 items-center font-semibold text-grass sm:min-h-0">Browse schools</Link>
            </p>
          )}
        </div>

        <div className={cn(CARD, seededCardPad)}>
          <h2 className={seededPanelHeading}>This week</h2>
          <ul className="mt-3 flex flex-col gap-2.5 text-[15px]">
            {thisWeek.map((item) => (
              <li key={item.id} className="flex gap-3">
                {/* A day name is a label, not a number: the label step. */}
                <span className="w-9 shrink-0 pt-0.5 text-xs font-semibold uppercase tracking-[0.08em] text-stone">{item.day}</span>
                <span className="text-ink">{item.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

function NextStepRow({ step, onLogUtr }: { step: NextStep; onLogUtr: () => void }) {
  const cls = cn(seededButtonVariants({ variant: "secondary" }), "min-h-11 shrink-0 sm:min-h-[38px]");
  return (
    <div className={ROW}>
      <div className="min-w-0 flex-1 basis-56">
        <strong className="font-semibold text-ink">{step.title}</strong>
        <div className="text-[15px] text-stone">{step.description}</div>
      </div>
      {step.href ? (
        <Link href={step.href} className={cls}>
          {step.cta}
        </Link>
      ) : (
        <button type="button" onClick={onLogUtr} className={cls}>
          {step.cta}
        </button>
      )}
    </div>
  );
}

function TodayActionRow({ action }: { action: TodayAction }) {
  return (
    <div className={ROW}>
      <div className="min-w-0 flex-1 basis-56">
        <strong className="font-semibold text-ink">{action.title}</strong>
        <div className="text-[15px] text-stone">{action.description}</div>
      </div>
      {/* A link styled as a button — it used to be a <button> nested inside
          a <Link>, two interactive elements announced as one. Secondary:
          a list of these is a list of greens otherwise (design system v2
          rule 1); the Sunday check-in, when due, is the screen's one. */}
      <Link
        href={`/outreach?school=${action.school.slug}`}
        className={cn(seededButtonVariants({ variant: "secondary" }), "min-h-11 shrink-0 sm:min-h-[38px]")}
      >
        {action.kind === "email" ? "Open draft" : "Review follow-up"}
      </Link>
    </div>
  );
}
