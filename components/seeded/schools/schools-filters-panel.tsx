"use client";

import { useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import type { Division } from "@/lib/types";
import { ALL_REGIONS, type SchoolRegion } from "@/lib/school-regions";
import { ACADEMIC_TIER_LABEL, type AcademicTier } from "@/lib/school-academics";
import { Drawer } from "@/components/ui/drawer";
import { SeededButton } from "@/components/seeded/ui/button";
import { CHOICE_BASE, CHOICE_OFF, CHOICE_ON } from "@/components/seeded/ui/choice";
import { NumText } from "@/components/seeded/ui/num";
import { cn, plural, pluralNoun } from "@/lib/utils";

// The Schools list's Filters panel (Niran, 2026-11-29). It replaced the row
// of three dropdowns (division, region, academics): one "Filters" button
// opens a side panel with each choice as a row of buttons, and every active
// filter shows as a removable pill beside the button so nothing is hidden
// silently. The choices themselves persist through the browser's existing
// localStorage write (seeded.schools.filters), so a player's filters are
// still there next visit.
//
// Second pass (2026-11-29), onto docs/LAYOUT_RULES.md: the options are the
// one choose-one pill (§5b, CHOICE_*), spacing sits on the scale, notes are
// the 13px note step, and the panel's one action is the primary button like
// every other drawer. A region or ranking filter leaves out programs with
// no location or no rank on record: the panel says how many, so nothing is
// hidden silently (mockup 03's rule). On phones the removable pills give
// way to the count on the button; the panel holds the choices.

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

/** "70 programs have no rank on record, so a ranking filter leaves them out."
 *  Null when every program has the value: no note, nothing left out. */
export function leftOutNote(count: number, missing: "rank" | "location"): string | null {
  if (count <= 0) return null;
  const which = missing === "rank" ? "a ranking filter" : "a region filter";
  return `${plural(count, "program has", "programs have")} no ${missing} on record, so ${which} leaves ${pluralNoun(count, "it", "them")} out.`;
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
  /** Programs on this team side with no U.S. News rank / no state on record:
   *  a ranking or region filter cannot place them, so it leaves them out. */
  unrankedCount: number;
  noLocationCount: number;
  /** Compare mode, for the narrowest phones (under 390px), where the
   *  toolbar row has no room for a Compare button beside this one: the
   *  panel carries it instead (Niran, 2026-12-13). */
  compareMode?: boolean;
  onToggleCompare?: () => void;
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
  unrankedCount,
  noLocationCount,
  compareMode = false,
  onToggleCompare,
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
      {/* Same height and frame as the Sort select beside it. */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={active.length > 0 ? `Filters, ${active.length} on` : undefined}
        className="inline-flex h-11 items-center gap-2 rounded-lg border border-input bg-card px-3 font-sans text-[15px] font-semibold text-ink transition-colors hover:bg-subtle-hover active:bg-grass-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:h-10 sm:px-4"
      >
        {/* The icon waits for 420px: on a phone the row also holds the
            team switch and Compare, and the word is the label. */}
        <SlidersHorizontal className="hidden h-4 w-4 min-[420px]:block" aria-hidden />
        Filters
        {active.length > 0 && (
          <span aria-hidden className="inline-flex h-5 min-w-5 items-center justify-center rounded-pill bg-ink px-1 text-xs tabular-nums text-cream">
            {active.length}
          </span>
        )}
      </button>
      {/* One removable pill per active choice, sized like the fit chips on
          this toolbar. Phones show the count on the button instead: three
          44px pills pushed the table a screen down. */}
      {active.map((f) => (
        <button
          key={f.key}
          type="button"
          onClick={() => clear(f.key)}
          aria-label={`Remove filter: ${f.label}`}
          className="hidden items-center gap-1.5 whitespace-nowrap rounded-pill border border-line bg-card px-3 py-1.5 text-sm font-semibold text-ink transition-colors hover:bg-subtle-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:inline-flex"
        >
          <NumText text={f.label} />
          <X className="h-3.5 w-3.5 text-stone" aria-hidden />
        </button>
      ))}
      {active.length > 1 && (
        <button
          type="button"
          onClick={clearAll}
          className="hidden text-sm font-semibold text-grass underline-offset-4 hover:underline sm:inline"
        >
          Clear all
        </button>
      )}

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Filters"
        widthClass="max-w-sm"
        footer={
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={clearAll}
              disabled={active.length === 0}
              className="min-h-11 text-[15px] font-semibold text-grass underline-offset-4 hover:underline disabled:text-stone-light disabled:no-underline"
            >
              Reset filters
            </button>
            <SeededButton type="button" onClick={() => setOpen(false)}>
              <NumText text={`Show ${plural(resultCount, "program", "programs")}`} />
            </SeededButton>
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
            note={leftOutNote(noLocationCount, "location")}
            value={region}
            onChange={(v) => setRegion(v as "all" | SchoolRegion)}
            options={[{ value: "all", label: "All regions" }, ...ALL_REGIONS.map((r) => ({ value: r, label: r }))]}
          />
          <OptionGroup
            legend="Academics"
            hint="U.S. News academic rank, as entered in our catalogue. Not part of your fit."
            note={leftOutNote(unrankedCount, "rank")}
            value={academic}
            onChange={(v) => setAcademic(v as AcademicChoice)}
            options={ACADEMIC_CHOICES}
          />
          {onToggleCompare && (
            <div className="border-t border-line pt-5 min-[390px]:hidden">
              <SeededButton
                type="button"
                variant="secondary"
                aria-pressed={compareMode}
                className="w-full"
                onClick={() => {
                  onToggleCompare();
                  setOpen(false);
                }}
              >
                {compareMode ? "Done comparing" : "Compare schools"}
              </SeededButton>
            </div>
          )}
        </div>
      </Drawer>
    </>
  );
}

function OptionGroup({
  legend,
  hint,
  note,
  value,
  onChange,
  options,
}: {
  legend: string;
  /** What the choice is, under the legend. */
  hint?: string;
  /** What choosing one leaves out, under the options. */
  note?: string | null;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <fieldset>
      {/* Label step (12, uppercase, stone), like the table's column heads. */}
      <legend className="text-xs font-semibold uppercase tracking-wide text-stone">{legend}</legend>
      {hint && <p className="mt-1 text-[13px] leading-snug text-stone">{hint}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(CHOICE_BASE, value === o.value ? CHOICE_ON : CHOICE_OFF)}
          >
            <NumText text={o.label} />
          </button>
        ))}
      </div>
      {note && (
        <p className="mt-3 text-[13px] leading-snug text-stone">
          <NumText text={note} />
        </p>
      )}
    </fieldset>
  );
}
