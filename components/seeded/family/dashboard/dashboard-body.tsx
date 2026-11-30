"use client";

import { NumText } from "@/components/seeded/ui/num";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, CalendarDays, Eye, School, TrendingUp, Wallet, type LucideIcon } from "lucide-react";
import { Pill } from "@/components/seeded/ui/pill";
import { ChangeFigure } from "@/components/seeded/ui/change-figure";
import type { BudgetBar, ParentDashboardModel, WeekAction } from "@/lib/parent-dashboard";
import { formatMoney } from "@/lib/parent-dashboard";
import { cn, formatPlayerUtr } from "@/lib/utils";
import { GOOD_MATCH_GAP_UTR } from "@/lib/school-fit";
import { SeededButton, seededButtonVariants } from "@/components/seeded/ui/button";
import { EmptyState } from "@/components/seeded/ui/empty-state";
import { FitBadge } from "@/components/seeded/ui/fit-badge";
import { DataNote, EstimateChip } from "@/components/seeded/ui/data-note";
import { PARENT_FIT_BASIS_LINE } from "@/lib/parent-fit-basis";
import { ProjectionNote } from "@/components/seeded/ui/projection-note";
import { UtrTrendChart, UtrTrendLegend } from "./utr-trend-chart";
import * as L from "./layout";

// Board 22, drawn from a ParentDashboardModel (lib/parent-dashboard.ts).
// This file decides nothing: every number and sentence arrives in `model`.
//
// The same body renders the paywall's Example preview (`preview`), with
// sample rows run through the same builders — so the preview IS the layout,
// and in preview every control is an inert look-alike: a locked family can
// neither send a note nor edit a budget from it.

const TARGET_ROWS_SHOWN = 6;

export interface DashboardBodyProps {
  model: ParentDashboardModel;
  /** "Wednesday, November 18", or "Example" in the preview. */
  eyebrow: string;
  /** The paywall's sample — every control inert, no green button. */
  preview?: boolean;
  /** Said when the family has more than one player (multiPlayerNote). */
  playerNote?: string | null;
  canEditBudget?: boolean;
  onSendNote?: () => void;
  onEditBudget?: () => void;
  seasonLabel: string;
}

export function DashboardBody({
  model,
  eyebrow,
  preview = false,
  playerNote,
  canEditBudget = false,
  onSendNote,
  onEditBudget,
  seasonLabel,
}: DashboardBodyProps) {
  const child = model.childFirst;
  // The preview sits under the paywall's own H1.
  const Title = preview ? "p" : "h1";
  return (
    <>
      <div className={L.HEADER}>
        <div className="min-w-0">
          <p className={L.EYEBROW}>{eyebrow}</p>
          <Title className={L.H1}>{child}&rsquo;s season</Title>
          <div className={L.PILL_ROW}>
            {/* The H1 already names the player (22 Nov copy cut). */}
            <Pill tone="neutral" icon={<Eye className="h-3.5 w-3.5 text-grass" aria-hidden />}>
              Read-only{model.classYear != null && <> · Class of {model.classYear}</>}
            </Pill>
            {playerNote && <span className="text-sm text-stone">{playerNote}</span>}
          </div>
        </div>
        {preview ? (
          <InertButton>Send {child} a note</InertButton>
        ) : (
          <SeededButton variant="secondary" onClick={onSendNote}>
            Send {child} a note
          </SeededButton>
        )}
      </div>

      <div className={L.KPI_ROW}>
        <KpiCard label="UTR" icon={TrendingUp} tint="green">
          <p className={cn("mt-2 text-ink", model.utr.hasUtr ? "font-mono text-[30px] leading-9" : "font-seeded text-2xl font-semibold leading-9")}>
            {model.utr.value}
          </p>
          <p className="mt-auto pt-3 text-sm text-stone">
            {model.utr.deltaText ? (
              <span className={cn("inline-flex flex-wrap items-center gap-x-1", model.utr.direction === "up" && "font-semibold text-grass")}>
                {model.utr.direction === "up" && <ArrowUpRight className="h-4 w-4" aria-hidden />}
                {model.utr.direction === "down" && <ArrowDownRight className="h-4 w-4" aria-hidden />}
                {/* Percent leads, raw change beside it (ChangeFigure). "No
                    change" has no percent and shows as itself. */}
                {model.utr.deltaAmount && model.utr.direction !== "flat" ? (
                  <ChangeFigure amount={model.utr.deltaAmount} percent={model.utr.deltaPercent} />
                ) : (
                  <span className="font-mono">{model.utr.deltaAmount}</span>
                )}
                <span>since {model.utr.since}</span>
              </span>
            ) : model.utr.hasUtr ? (
              // Fewer than two dated ratings: there is no change to report,
              // which is not the same as "no change" (that is utrKpi's flat
              // case, said above as "No change since …").
              "Needs two logged ratings to show a change."
            ) : (
              `${child} hasn't logged one.`
            )}
          </p>
        </KpiCard>

        <KpiCard label="Target schools" icon={School} tint="sage">
          <p className="mt-2 font-mono text-[30px] leading-9 text-ink">{model.targets.value}</p>
          <p className="mt-auto pt-3 text-sm text-stone">
            <NumText text={model.targets.sentence} />
          </p>
        </KpiCard>

        <KpiCard label="Season spend" icon={Wallet} tint="gold">
          <p className="mt-2 font-mono text-[30px] leading-9 text-ink">{model.spend.value}</p>
          <p className="mt-auto flex flex-wrap items-center gap-2 pt-3 text-sm text-stone">
            {/* Digits mono, words Inter, in every state (was all mono only
                when near or over the limit). */}
            <NumText text={model.spend.detail} />
            {model.spend.status === "near" && <StatusChip tone="near">Near limit</StatusChip>}
            {model.spend.status === "over" && <StatusChip tone="over">Over budget</StatusChip>}
          </p>
        </KpiCard>

        <KpiCard label="Next event" icon={CalendarDays} tint="neutral">
          {model.nextEvent ? (
            <>
              <p className="mt-2 line-clamp-2 font-seeded text-lg font-semibold leading-6 text-ink">{model.nextEvent.name}</p>
              <p className="mt-auto pt-3 text-sm text-stone">
                <NumText text={model.nextEvent.dateLabel} />
                {model.nextEvent.place && <> · {model.nextEvent.place}</>}
              </p>
            </>
          ) : (
            <>
              <p className="mt-2 font-seeded text-lg font-semibold leading-6 text-ink">Nothing coming up</p>
            </>
          )}
        </KpiCard>
      </div>

      <section className={L.CHART_CARD} aria-labelledby="utr-trend-title">
        <div className={L.CHART_HEAD}>
          <h2 id="utr-trend-title" className="flex items-center gap-2 text-lg font-semibold text-ink">
            UTR trend
            {model.chart?.projection && <EstimateChip />}
          </h2>
          {model.chart && (
            <UtrTrendLegend showEstimate={model.chart.projection != null} showFloor={model.chart.targetStart != null} />
          )}
        </div>
        <div className={L.CHART_PLOT}>
          {model.chart && model.chartAriaLabel ? (
            <UtrTrendChart model={model.chart} ariaLabel={model.chartAriaLabel} />
          ) : (
            <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-input px-6 text-center">
              <p className="max-w-sm text-sm text-stone">
                <strong className="text-ink">No UTR yet.</strong> The trend shows once {child} logs a rating.
              </p>
            </div>
          )}
        </div>
        <div className={L.CHART_FOOT}>
          {model.chart && <p className="text-[15px] text-ink">{model.chartCaption}</p>}
          {model.chart?.targetStart != null && (
            <DataNote className="mt-2">
              The line is {GOOD_MATCH_GAP_UTR.toFixed(1)} below the lowest team average on the target list: a hand-checked roster&apos;s average
              for some programs, our estimate for the rest.
            </DataNote>
          )}
        </div>
      </section>

      <div className={L.GRID}>
        <section className={L.GRID_CARD} aria-labelledby="budget-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="budget-title" className="text-lg font-semibold text-ink">
              Season budget <span className="font-normal text-stone">· {seasonLabel}</span>
            </h2>
            {canEditBudget &&
              (preview ? (
                <InertButton>Edit budget</InertButton>
              ) : (
                <SeededButton variant="secondary" className="min-h-11 px-4 sm:min-h-10" onClick={onEditBudget}>
                  Edit budget
                </SeededButton>
              ))}
          </div>
          {model.budget.hasBudget ? (
            <>
              {/* The total's near/over state is already the KPI chip above and
                  the sentence below; saying it a third time here was noise. */}
              <BudgetRow bar={model.budget.total} strong hideStatus />
              <ul className="mt-2 flex flex-col">
                {model.budget.categories.map((c) => (
                  <li key={c.key}>
                    <BudgetRow bar={c} />
                  </li>
                ))}
              </ul>
              {model.budget.message && (
                <p
                  className={cn(
                    "mt-auto rounded-lg border px-3.5 py-3 text-sm",
                    model.budget.message.tone === "over"
                      ? "border-error/25 bg-error-bg text-error-strong"
                      : "border-[rgb(var(--c-gold-tint-border))] bg-[rgb(var(--c-gold-tint-bg))] text-[rgb(var(--c-gold-tint-text))]"
                  )}
                >
                  {model.budget.message.text}
                </p>
              )}
            </>
          ) : (
            <EmptyState
              className="mt-4"
              title="No season budget yet."
              description={
                canEditBudget
                  ? "Set a total to track spend."
                  : "A parent can set a total to track spend."
              }
            />
          )}
        </section>

        <section className={L.GRID_CARD} aria-labelledby="expenses-title">
          <div className="flex items-center justify-between gap-3">
            <h2 id="expenses-title" className="text-lg font-semibold text-ink">
              Recent expenses
            </h2>
            {preview ? (
              <span className="text-sm font-semibold text-grass">See all</span>
            ) : (
              <Link href="/family/budget" className="inline-flex min-h-11 items-center text-sm font-semibold text-grass underline-offset-2 hover:underline sm:min-h-6">
                See all
              </Link>
            )}
          </div>
          {model.expenses.length ? (
            <ul className="mt-3 flex flex-col">
              {model.expenses.map((x) => (
                <li key={x.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b border-line py-2.5 text-sm last:border-0">
                  <span className="inline-block min-w-[3.6rem] whitespace-nowrap font-mono text-stone">{x.dateLabel}</span>
                  <span className="min-w-0 truncate text-ink">
                    {x.item} <span className="text-stone">· {x.category}</span>
                  </span>
                  <span className="font-mono text-ink">{x.amount}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState className="mt-4" title="No spend logged yet." />
          )}
        </section>

        <section className={L.GRID_CARD} aria-labelledby="targets-title">
          <h2 id="targets-title" className="text-lg font-semibold text-ink">
            Target schools
          </h2>
          {model.targets.rows.length ? (
            <>
              {/* Judged on the estimate, not the player's Plan UTR (D3). */}
              <p className="mt-1 text-sm text-stone">{PARENT_FIT_BASIS_LINE}</p>
              <ul className="mt-3 flex flex-col">
                {model.targets.rows.slice(0, TARGET_ROWS_SHOWN).map((r) => (
                  <li key={r.slug} className="flex items-center justify-between gap-3 border-b border-line py-2.5 text-sm last:border-0">
                    <span className="min-w-0 truncate text-ink">{r.name}</span>
                    <FitBadge band={r.band} estimated={r.estimated} />
                  </li>
                ))}
              </ul>
              {model.targets.rows.length > TARGET_ROWS_SHOWN && (
                <p className="mt-2 text-sm text-stone">And {model.targets.rows.length - TARGET_ROWS_SHOWN} more.</p>
              )}
              <div className="mt-auto pt-3">
                {model.targets.judging?.isProjected ? (
                  <ProjectionNote utr={model.targets.judging} who={child} />
                ) : model.targets.judging ? (
                  <DataNote>
                    Fit uses {child}&rsquo;s UTR today:{" "}
                    <span className="font-mono text-ink">{formatPlayerUtr(model.targets.judging.value)}</span>.
                  </DataNote>
                ) : null}
              </div>
            </>
          ) : (
            <EmptyState className="mt-4" title="No target schools yet." description={`${child} saves them from Schools.`} />
          )}
        </section>

        <section className={L.GRID_CARD} aria-labelledby="week-title">
          <h2 id="week-title" className="text-lg font-semibold text-ink">
            For you this week
          </h2>
          {model.actions.length ? (
            <ul className="mt-3 flex flex-col">
              {model.actions.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 border-b border-line py-3 text-sm last:border-0">
                  <span className="min-w-0 text-ink">{a.text}</span>
                  <ActionButton action={a} preview={preview} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState className="mt-4" title="Nothing needs you this week." />
          )}
        </section>
      </div>
    </>
  );
}

// Design polish round 1 (Figma 03 Stat tile): a tinted icon tile beside the
// label, from the palette's existing tints.
const KPI_TINT = {
  green: "border-grass-100 bg-grass-50 text-grass",
  sage: "border-[rgb(var(--c-sage-tint-border))] bg-[rgb(var(--c-sage-tint-bg))] text-[rgb(var(--c-sage-tint-text))]",
  gold: "border-[rgb(var(--c-gold-tint-border))] bg-[rgb(var(--c-gold-tint-bg))] text-[rgb(var(--c-gold-tint-text))]",
  neutral: "border-line bg-panel text-stone",
} as const;

function KpiCard({
  label,
  icon: Icon,
  tint,
  children,
}: {
  label: string;
  icon: LucideIcon;
  tint: keyof typeof KPI_TINT;
  children: ReactNode;
}) {
  return (
    <div className={L.KPI_CARD}>
      <p className="flex items-center gap-2 text-sm font-semibold text-stone">
        <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border", KPI_TINT[tint])}>
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        {label}
      </p>
      {children}
    </div>
  );
}

function StatusChip({ tone, children }: { tone: "near" | "over"; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-pill border px-2 py-0.5 text-xs font-semibold",
        tone === "over"
          ? "border-error/30 bg-error-bg text-error-strong"
          : "border-[rgb(var(--c-gold-tint-border))] bg-[rgb(var(--c-gold-tint-bg))] text-[rgb(var(--c-gold-tint-text))]"
      )}
    >
      {children}
    </span>
  );
}

/** One budget line: label, mono amounts, a bar, and — whenever the colour
 *  means something — a chip that says it in words. */
function BudgetRow({ bar, strong = false, hideStatus = false }: { bar: BudgetBar; strong?: boolean; hideStatus?: boolean }) {
  const fill = bar.status === "over" ? "bg-error" : bar.status === "near" ? "bg-gold" : "bg-grass";
  return (
    <div className={cn("py-2", strong && "mt-3")}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
        <span className={cn("flex items-center gap-2", strong ? "font-semibold text-ink" : "text-ink")}>
          {bar.label}
          {!hideStatus && bar.status === "near" && <StatusChip tone="near">Near limit</StatusChip>}
          {!hideStatus && bar.status === "over" && <StatusChip tone="over">Over by {formatMoney(bar.overBy ?? 0)}</StatusChip>}
        </span>
        <span className="font-mono text-stone">
          <span className="text-ink">{formatMoney(bar.spent)}</span>
          {bar.limit != null && <> / {formatMoney(bar.limit)}</>}
        </span>
      </div>
      <div
        className={cn("mt-1.5 w-full overflow-hidden rounded-pill bg-line", strong ? "h-2.5" : "h-1.5")}
        role="presentation"
      >
        <div className={cn("h-full rounded-pill", fill)} style={{ width: `${bar.widthPct}%` }} />
      </div>
    </div>
  );
}

function ActionButton({ action, preview }: { action: WeekAction; preview: boolean }) {
  if (preview) return <InertButton>{action.label}</InertButton>;
  return (
    <Link
      href={action.href}
      className={cn(seededButtonVariants({ variant: action.primary ? "primary" : "secondary" }), "min-h-11 shrink-0 px-4 sm:min-h-10")}
    >
      {action.label}
    </Link>
  );
}

/** What a button looks like in the Example preview: the secondary style,
 *  not focusable, not clickable. Never green — the paywall's "Choose
 *  Family" is that screen's one primary. */
function InertButton({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden className={cn(seededButtonVariants({ variant: "secondary" }), "pointer-events-none min-h-11 shrink-0 px-4 sm:min-h-10")}>
      {children}
    </span>
  );
}
