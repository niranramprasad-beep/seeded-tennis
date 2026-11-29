"use client";

import Link from "next/link";
import { useState } from "react";
import type { SeasonBudgetSummary } from "@/lib/family-budget";
import type { BudgetExpenseCategory } from "@/lib/db/family";
import { cn } from "@/lib/utils";
import { SeededButton } from "@/components/seeded/ui/button";
import { EmptyState } from "@/components/seeded/ui/empty-state";
import { BudgetChip, SavedChip } from "./budget-chip";
import { AddExpenseModal, EditBudgetModal } from "./budget-modals";
import { formatShortDate } from "@/lib/time";

function money(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

// Progress-bar segment colors sampled off "18 Parent view + budget.png":
// entries/camps turn out to exactly match --c-primary/--c-leaf, and travel
// matches --c-primary-300 (the same mid-tone the range bar uses for its
// "team range" fill) — so these reference those CSS vars directly rather
// than hardcoding the light-mode hex, letting the chart actually repaint in
// dark mode instead of keeping light-mode-only colors on a dark bg.
const SEGMENT_COLOR = {
  entries: "rgb(var(--c-primary))",
  travel: "rgb(var(--c-primary-300))",
  camps: "rgb(var(--c-leaf))",
};

export function SeasonBudgetCard({
  seasonLabel,
  summary,
  compact = false,
  canEdit,
  onSaveBudget,
  onAddExpense,
}: {
  seasonLabel: string;
  summary: SeasonBudgetSummary;
  /** Overview's condensed card shows only the 3 most recent line items and
   * links out to the full /family/budget table; the Budget page itself
   * passes compact=false for the complete list. */
  compact?: boolean;
  /** Mirrors canEditBudget(player.role) from lib/family-budget.ts, which
   * RLS also enforces server-side (is_parent_member, role-aware since
   * migration 050) — a player account can view the real spend data below but
   * never mutate it. Required (no default) so every call site has to
   * decide explicitly rather than silently inheriting "editable". */
  canEdit: boolean;
  onSaveBudget: (input: { seasonLabel: string; totalBudget: number }) => Promise<void>;
  onAddExpense: (input: {
    category: BudgetExpenseCategory;
    label: string;
    amount: number;
    expenseDate: string;
  }) => Promise<void>;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const { totalBudget, spent } = summary;
  const hasBudget = totalBudget > 0;
  const pct = (value: number) => (hasBudget ? Math.min(100, (Math.max(0, value) / totalBudget) * 100) : 0);
  const remainingPct = hasBudget
    ? Math.max(0, 100 - pct(summary.entriesSpent) - pct(summary.travelSpent) - pct(summary.campsSpent))
    : 100;

  const rows = compact ? summary.lineItems.slice(0, 3) : summary.lineItems;

  return (
    <div className="rounded-card border border-line bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-ink">Season budget · {seasonLabel}</h2>
        {canEdit ? (
          <div className="flex items-center gap-2.5">
            <SeededButton variant="secondary" className="min-h-11 sm:min-h-[38px] px-4" onClick={() => setEditOpen(true)}>
              Edit budget
            </SeededButton>
            <SeededButton className="min-h-11 sm:min-h-[38px] px-4" onClick={() => setAddOpen(true)}>
              Add expense
            </SeededButton>
          </div>
        ) : (
          <p className="text-sm text-stone">Only a parent can edit the season budget.</p>
        )}
      </div>

      {!hasBudget ? (
        <div className="mt-4">
          <EmptyState
            title="No season budget set yet."
            description="Set a total to start tracking spend against it."
          />
        </div>
      ) : (
        <>
          <div className="mt-4 flex items-baseline justify-between gap-2 font-mono text-sm">
            <span className="font-semibold text-ink">{money(spent)} spent</span>
            <span className="text-stone">of {money(totalBudget)}</span>
          </div>
          <div className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-pill bg-line">
            <div style={{ width: `${pct(summary.entriesSpent)}%`, background: SEGMENT_COLOR.entries }} />
            <div style={{ width: `${pct(summary.travelSpent)}%`, background: SEGMENT_COLOR.travel }} />
            <div style={{ width: `${pct(summary.campsSpent)}%`, background: SEGMENT_COLOR.camps }} />
            <div style={{ width: `${remainingPct}%` }} />
          </div>
          <p className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-stone">
            <span>
              <span aria-hidden className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full" style={{ background: SEGMENT_COLOR.entries }} />
              Entries {money(summary.entriesSpent)}
            </span>
            <span>
              <span aria-hidden className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full" style={{ background: SEGMENT_COLOR.travel }} />
              Travel {money(summary.travelSpent)}
            </span>
            <span>
              <span aria-hidden className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full" style={{ background: SEGMENT_COLOR.camps }} />
              Camps {money(summary.campsSpent)}
            </span>
          </p>
        </>
      )}

      {rows.length > 0 || summary.skippedBadFitCount > 0 ? (
        <div className="mt-5 overflow-x-auto" tabIndex={0} role="region" aria-label="Season expenses">
          {/* Headers match both kinds of row (final-check B3): a tournament
              shows its fit, a logged expense its category — the description
              sat under "Event" and "Camp" under "Fit". No min width: at 375
              the table scrolled sideways; the item wraps instead. */}
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs font-semibold uppercase tracking-wide text-stone">
                <th scope="col" className="py-2 pr-3">Date</th>
                <th scope="col" className="py-2 pr-3">Item</th>
                <th scope="col" className="py-2 pr-3">Fit / type</th>
                <th scope="col" className="py-2 text-right">Cost</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-line last:border-0">
                  <td className="whitespace-nowrap py-3 pr-3 font-mono text-stone">{formatShortDate(row.date)}</td>
                  <td className="py-3 pr-3 text-ink [overflow-wrap:anywhere]">{row.label}</td>
                  <td className="py-3 pr-3">
                    <BudgetChip chip={row.chip} />
                  </td>
                  <td className="whitespace-nowrap py-3 text-right font-mono text-ink">{money(row.cost)}</td>
                </tr>
              ))}
              {summary.skippedBadFitCount > 0 && (
                <tr className="last:border-0">
                  <td className="py-3 pr-3 text-stone">—</td>
                  <td className="py-3 pr-3 text-ink">
                    Skipped: {summary.skippedBadFitCount} bad-fit event{summary.skippedBadFitCount === 1 ? "" : "s"}
                  </td>
                  <td className="py-3 pr-3">
                    <SavedChip />
                  </td>
                  <td className="whitespace-nowrap py-3 text-right font-mono text-grass">
                    -{money(summary.skippedBadFitSaved)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          {compact && summary.lineItems.length > rows.length && (
            <Link href="/family/budget" className="mt-3 inline-flex min-h-6 items-center text-sm font-semibold text-grass">
              See full budget →
            </Link>
          )}
        </div>
      ) : (
        <div className={cn(hasBudget && "mt-5")}>
          <EmptyState
            title="No spend logged yet."
            description="Entered tournaments and logged expenses will show up here."
          />
        </div>
      )}

      {canEdit && (
        <>
          <EditBudgetModal
            open={editOpen}
            onClose={() => setEditOpen(false)}
            initialLabel={seasonLabel}
            initialTotal={totalBudget}
            onSave={onSaveBudget}
          />
          <AddExpenseModal open={addOpen} onClose={() => setAddOpen(false)} onSave={onAddExpense} />
        </>
      )}
    </div>
  );
}

