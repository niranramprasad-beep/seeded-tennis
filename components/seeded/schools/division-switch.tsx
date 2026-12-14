"use client";

import type { Division } from "@/lib/types";
import { cn } from "@/lib/utils";

/** What the switch shows for "every division". */
export const ALL_DIVISIONS_LABEL = "All";

/**
 * The Schools list's division filter (2026-12-14): All · D1 · D2 · D3, one
 * tap, always on screen. It was a group inside the Filters panel while the
 * catalog was 94% Division 1; with about 1,350 teams across three divisions
 * it is the first thing a family narrows by. Same frame as the team switch
 * beside it (components/shared/gender-toggle.tsx); 44px targets on phones.
 */
export function DivisionSwitch({
  value,
  onChange,
  divisions,
  className,
}: {
  value: "all" | Division;
  onChange: (v: "all" | Division) => void;
  divisions: readonly Division[];
  className?: string;
}) {
  // One division in the list: nothing to choose between.
  if (divisions.length < 2) return null;
  const options: { value: "all" | Division; label: string }[] = [
    { value: "all", label: ALL_DIVISIONS_LABEL },
    ...divisions.map((d) => ({ value: d, label: d })),
  ];
  return (
    <div
      role="group"
      aria-label="Division"
      className={cn("inline-flex items-center gap-0.5 rounded-pill border-[0.5px] border-line bg-grass-50/70 p-1", className)}
    >
      {options.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            aria-label={o.value === "all" ? "All divisions" : `Division ${o.value.slice(1)}`}
            onClick={() => onChange(o.value)}
            className={cn(
              "flex min-h-11 min-w-11 items-center justify-center rounded-pill px-3 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-8 sm:min-w-0 sm:px-3.5",
              active ? "bg-card text-grass-900 shadow-rest" : "text-stone hover:text-ink"
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
