"use client";

import { useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import type { Division } from "@/lib/types";
import { ALL_REGIONS, type SchoolRegion } from "@/lib/school-regions";
import { ACADEMIC_TIER_LABEL, type AcademicTier } from "@/lib/school-academics";
import { Drawer } from "@/components/ui/drawer";
import { cn, plural } from "@/lib/utils";

// The Schools list's Filters panel (Niran, 2026-11-29). It replaced the row
// of three dropdowns (division, region, academics): one "Filters" button
// opens a side panel with each choice as a row of buttons, and every active
// filter shows as a removable pill beside the button so nothing is hidden
// silently. The choices themselves persist through the browser's existing
// localStorage write (seeded.schools.filters), so a player's filters are
// still there next visit.

export type AcademicChoice = "all" | Exclude<AcademicTier, "unranked" | "notTracked">;

export const ACADEMIC_CHOICES: { value: AcademicChoice; label: string }[] = [
  { value: "all", label: "Any ranking" },
  { value: "top25", label: `${ACADEMIC_TIER_LABEL.top25} national` },
  { value: "top50", label: `${ACADEMIC_TIER_LABEL.top50} national` },
  { value: "top100", label: `${ACADEMIC_TIER_LABEL.top100} national` },
];

/** The rank ceiling the browser filters on, for an Academics choice. */
export function maxRankForAcademic(v: AcademicChoice): number {
  return v === "all" ? 150 : v === "top25" ? 25 : v === "top50" ? 50 : 100;
}

/** The pills beside the Filters button: one per active choice. */
export function activeFilterLabels(f: {
  division: "all" | Division;
  region: "all" | SchoolRegion;
  academic: AcademicChoice;
}): { key: "division" | "region" | "academic"; label: string }[] {
  const out: { key: "division" | "region" | "academic"; label: string }[] = [];
  if (f.division !== "all") out.push({ key: "division", label: f.division });
  if (f.region !== "all") out.push({ key: "region", label: f.region });
  if (f.academic !== "all") {
    out.push({ key: "academic", label: ACADEMIC_CHOICES.find((c) => c.value === f.academic)!.label });
  }
  return out;
}

interface Props {
  division: "all" | Division;
  setDivision: (v: "all" | Division) => void;
  divisions: Division[];
  region: "all" | SchoolRegion;
  setRegion: (v: "all" | SchoolRegion) => void;
  academic: AcademicChoice;
  setAcademic: (v: AcademicChoice) => void;
  /** Rows the table shows with the current choices. */
  resultCount: number;
}

export function SchoolsFiltersPanel({
  division,
  setDivision,
  divisions,
  region,
  setRegion,
  academic,
  setAcademic,
  resultCount,
}: Props) {
  const [open, setOpen] = useState(false);
  const active = activeFilterLabels({ division, region, academic });
  const clear = (key: "division" | "region" | "academic") => {
    if (key === "division") setDivision("all");
    if (key === "region") setRegion("all");
    if (key === "academic") setAcademic("all");
  };
  const clearAll = () => {
    setDivision("all");
    setRegion("all");
    setAcademic("all");
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-input bg-card px-3.5 font-sans text-sm font-semibold text-ink hover:bg-subtle-hover sm:min-h-10"
      >
        <SlidersHorizontal className="h-4 w-4" aria-hidden />
        Filters
        {active.length > 0 && (
          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-pill bg-ink px-1.5 text-xs text-cream">
            {active.length}
          </span>
        )}
      </button>
      {active.map((f) => (
        <button
          key={f.key}
          type="button"
          onClick={() => clear(f.key)}
          aria-label={`Remove filter: ${f.label}`}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-pill border border-line bg-card px-3 text-sm font-semibold text-ink hover:bg-subtle-hover sm:min-h-8"
        >
          {f.label}
          <X className="h-3.5 w-3.5 text-stone" aria-hidden />
        </button>
      ))}
      {active.length > 1 && (
        <button type="button" onClick={clearAll} className="min-h-11 text-xs font-semibold text-grass sm:min-h-8">
          Clear all
        </button>
      )}

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Filters"
        widthClass="max-w-sm"
        footer={
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={clearAll}
              disabled={active.length === 0}
              className="min-h-11 text-sm font-semibold text-grass disabled:text-stone-light"
            >
              Reset filters
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-ink px-[18px] font-sans text-[15px] font-semibold text-cream"
            >
              Show {plural(resultCount, "program", "programs")}
            </button>
          </div>
        }
      >
        <div className="space-y-6">
          <OptionGroup
            legend="Division"
            value={division}
            onChange={(v) => setDivision(v as "all" | Division)}
            options={[{ value: "all", label: "All divisions" }, ...divisions.map((d) => ({ value: d, label: d }))]}
          />
          <OptionGroup
            legend="Region"
            value={region}
            onChange={(v) => setRegion(v as "all" | SchoolRegion)}
            options={[{ value: "all", label: "All regions" }, ...ALL_REGIONS.map((r) => ({ value: r, label: r }))]}
          />
          <OptionGroup
            legend="Academics"
            hint="U.S. News academic rank, as entered in our catalogue. Not part of your fit."
            value={academic}
            onChange={(v) => setAcademic(v as AcademicChoice)}
            options={ACADEMIC_CHOICES}
          />
        </div>
      </Drawer>
    </>
  );
}

function OptionGroup({
  legend,
  hint,
  value,
  onChange,
  options,
}: {
  legend: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <fieldset>
      <legend className="text-xs font-semibold uppercase tracking-wide text-stone">{legend}</legend>
      {hint && <p className="mt-1 text-xs text-stone">{hint}</p>}
      <div className="mt-2.5 flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex min-h-11 items-center rounded-pill border px-3.5 text-sm font-semibold transition-colors sm:min-h-9",
              value === o.value ? "border-ink bg-ink text-cream" : "border-line bg-card text-stone hover:text-ink"
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
