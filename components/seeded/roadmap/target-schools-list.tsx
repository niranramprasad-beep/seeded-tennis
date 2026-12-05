"use client";

import { teamRangeNote } from "@/lib/db/schools";
import { useMemo, useState } from "react";
import Link from "next/link";
import { GripVertical, Search } from "lucide-react";
import type { SchoolLite } from "@/lib/types";
import { explainSchoolFit, schoolRangeBar, schoolUtrRange, utrToPct, type SchoolFitBand, type SchoolFitExplanationInput } from "@/lib/school-fit";
import { DataNote } from "@/components/seeded/ui/data-note";
import { FitBadge } from "@/components/seeded/ui/fit-badge";
import { PILL_COLUMN_WIDTH } from "@/components/seeded/ui/pill";
import { RangeBar } from "@/components/seeded/ui/range-bar";
import { StarButton } from "@/components/seeded/ui/star-button";
import { cn, hasRealUtr } from "@/lib/utils";
import { nextTierSuffix, ratingBasisLabel, targetRowGapSentence, type JudgingRating } from "@/lib/fit-copy";

interface TargetSchoolsListProps {
  /** Real order from player.targetSchoolSlugs, resolved to school objects
   * by the caller (see seeded-roadmap-layout.tsx) — NOT catalog order. */
  targetSchools: SchoolLite[];
  /** Full same-gender catalog minus whatever's already targeted, for the
   * "add a target school" search. */
  addableSchools: SchoolLite[];
  /** TODAY's real rating, or null. Only the "what would move it" read uses
   *  it; it is never printed as anything but today's. */
  todayUtr: number | null;
  /** The rating the bands were judged on (the fit report's: the estimate,
   *  or the what-if once the slider moved) and which one it is. The gap on
   *  every row is measured from it and says so (final-check A2): Plan said
   *  "8.20 · 2.3 below" while /schools said "8.7 · 1.8 below" for one school. */
  judging: JudgingRating | null;
  explanationInput: SchoolFitExplanationInput;
  /** Bands from the shared fit report (lib/fit.ts). Every row's badge reads
   * these, so /plan and /schools cannot band the same school differently. */
  reportBandBySlug: ReadonlyMap<string, SchoolFitBand> | undefined;
  isStarred: (slug: string) => boolean;
  toggleStar: (slug: string, label: string) => void;
  /** Writes the real new slug order via updatePlayer(). */
  onReorder: (newSlugOrder: string[]) => void;
  /** Drag-to-reorder is disabled while a temporary filter (the pace
   * warning's "Show realistic targets") is narrowing what's visible —
   * reordering a partial view would silently scramble the real full
   * order, so it only runs against the complete list. */
  reorderable: boolean;
}

function insertBefore(order: string[], draggedSlug: string, dropSlug: string): string[] {
  if (draggedSlug === dropSlug) return order;
  const without = order.filter((s) => s !== draggedSlug);
  const dropIndex = without.indexOf(dropSlug);
  if (dropIndex === -1) return order;
  return [...without.slice(0, dropIndex), draggedSlug, ...without.slice(dropIndex)];
}

// Point 3 of the redesign spec: the target-schools list, made directly
// editable on /plan. "Add" and "remove" both reuse the exact same
// star-to-target mechanism (lib/hooks/use-star-schools.ts) every other
// school row in the app already uses — no second concept of "target."
// Drag-to-reorder writes a real new `targetSchoolSlugs` order via the
// caller's updatePlayer() path; nothing here invents its own ordering
// field. Each row's band/gap/what-would-change-it text is unchanged from
// the prior task (explainSchoolFit) — this component only adds list
// management around it.
export function TargetSchoolsList({
  targetSchools,
  addableSchools,
  todayUtr,
  judging,
  explanationInput,
  reportBandBySlug,
  isStarred,
  toggleStar,
  onReorder,
  reorderable,
}: TargetSchoolsListProps) {
  const [draggingSlug, setDraggingSlug] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return addableSchools
      .filter((s) => s.name.toLowerCase().includes(q) || s.shortName.toLowerCase().includes(q))
      .slice(0, 6);
  }, [addableSchools, query]);

  const currentOrder = targetSchools.map((s) => s.slug);

  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-light" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Add a target school…"
          aria-label="Search schools to add to your target list"
          className="h-11 w-full rounded-md border border-input bg-card pl-9 pr-3 text-base text-ink focus:outline-none focus:ring-2 focus:ring-focus sm:h-10 sm:text-sm"
        />
        {matches.length > 0 && (
          <ul className="absolute z-10 mt-1 w-full rounded-md border border-line bg-card py-1 shadow-card">
            {matches.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => {
                    toggleStar(s.slug, s.shortName);
                    setQuery("");
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-ink hover:bg-grass-50"
                >
                  <StarButton
                    starred={false}
                    onToggle={() => {
                      toggleStar(s.slug, s.shortName);
                      setQuery("");
                    }}
                    label={s.shortName}
                    className="h-6 w-6"
                  />
                  {s.shortName}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {targetSchools.length > 0 && (
        // The team UTR band in every row below is an unverified estimate with
        // no source or date (P0-3). Stated once here rather than on each row.
        <DataNote className="mt-3.5">{teamRangeNote(targetSchools)}</DataNote>
      )}

      <ul className="mt-3.5 flex flex-col gap-3 text-sm">
        {targetSchools.map((s) => {
          const reportBand = reportBandBySlug?.get(s.slug);
          // Judged on the plan only when the report banded this school.
          const onPlan = judging?.basis.kind === "plan" && reportBand != null;
          const explanation = explainSchoolFit(todayUtr, s, {
            ...explanationInput,
            band: reportBand,
            planUtr: onPlan ? judging.utr : null,
          });
          const range = schoolUtrRange(s);
          const bar = schoolRangeBar(s);

          // "0.47 below the team average of 9.97", never a signed "+0.3 to
          // their roster average" (A-007; it could print "+0.0"): the gap
          // the label was decided by (teamGapPhrase).
          // The report's label or none: never one classified here on a
          // different rating from the gap printed under it.
          const band = reportBand ?? "unverified";
          const gapLabel = targetRowGapSentence(judging, s, band);

          return (
            <li
              key={s.id}
              draggable={reorderable}
              onDragStart={reorderable ? () => setDraggingSlug(s.slug) : undefined}
              onDragEnd={reorderable ? () => setDraggingSlug(null) : undefined}
              onDragOver={reorderable ? (e) => e.preventDefault() : undefined}
              onDrop={
                reorderable
                  ? () => {
                      if (draggingSlug) onReorder(insertBefore(currentOrder, draggingSlug, s.slug));
                      setDraggingSlug(null);
                    }
                  : undefined
              }
              className={cn(
                "flex flex-col gap-1.5 border-b border-line pb-3 last:border-b-0 last:pb-0",
                reorderable && "cursor-grab active:cursor-grabbing",
                draggingSlug === s.slug && "opacity-50"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1">
                  {reorderable && (
                    <GripVertical className="h-4 w-4 shrink-0 text-stone-light" aria-hidden />
                  )}
                  <StarButton
                    starred={isStarred(s.slug)}
                    onToggle={() => toggleStar(s.slug, s.shortName)}
                    label={s.shortName}
                    className="sm:h-7 sm:w-7"
                  />
                  {/* 44px tall on phones (C29); the star keeps its 44px too. */}
                  <Link href={`/schools/${s.slug}`} className="flex min-h-11 min-w-11 items-center truncate text-ink hover:text-grass sm:block sm:min-h-6 sm:min-w-0 sm:leading-6">
                    {s.shortName}
                  </Link>
                </div>
                <FitBadge band={band} plan={onPlan} estimated={!s.utrRange} className={PILL_COLUMN_WIDTH} />
              </div>
              <RangeBar
 checked={Boolean(s.utrRange)}
                rangeStartPct={bar.rangeStartPct}
                rangeEndPct={bar.rangeEndPct}
                medianPct={bar.tickPct}
                youPct={judging ? utrToPct(judging.utr) : null}
                low={bar.low}
                median={bar.middle}
                mean={s.utrRange?.mean}
                high={bar.high}
                you={judging?.utr ?? null}
                youIsEstimate={judging?.basis.kind === "estimate"}
                youBasis={judging ? ratingBasisLabel(judging.basis) : null}
              />
              <p className="text-xs text-stone">
                {/* The gap, then the next label and the rating it starts at; no
                    pace verdict (D2). One sentence: "… of 10.30 · Good match
                    at 9.80." (it read "… of 10.3. · Good match at …"). */}
                {explanation.nextBand && reportBand ? `${gapLabel.replace(/\.$/, "")}${nextTierSuffix(explanation.nextBand)}.` : gapLabel}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

