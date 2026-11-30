import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Design polish round 1 (Figma 03 Pill): one pill for status and tags, in the
// palette's existing tints. Rule from the Figma: at most two pills per row —
// anything more becomes an icon or plain text.

// docs/LAYOUT_RULES.md §5: ONE pill size. 24px tall, 10px side padding,
// 12px semibold, never wraps. FitBadge, DataChip and EstimateChip share it.
export const PILL_BASE =
  "inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill border px-2.5 text-xs font-semibold leading-none";
/** A pill inside a table column: every pill in the column the same width,
 *  wide enough for the longest label ("Good match est." on a team whose
 *  roster isn't checked, measured 139px; Niran, 2026-11-30). */
export const PILL_COLUMN_WIDTH = "sm:w-[144px] sm:justify-center";
/** The grid column that holds PILL_COLUMN_WIDTH. */
export const PILL_COLUMN_PX = "144px";

export type PillTone = "neutral" | "green" | "clay" | "sage" | "gold";

const TONE: Record<PillTone, string> = {
  neutral: "border-line bg-card text-stone",
  green: "border-grass-100 bg-grass-50 text-grass",
  clay: "border-[rgb(var(--c-clay-tint-border))] bg-[rgb(var(--c-clay-tint-bg))] text-[rgb(var(--c-clay-tint-text))]",
  sage: "border-[rgb(var(--c-sage-tint-border))] bg-[rgb(var(--c-sage-tint-bg))] text-[rgb(var(--c-sage-tint-text))]",
  gold: "border-[rgb(var(--c-gold-tint-border))] bg-[rgb(var(--c-gold-tint-bg))] text-[rgb(var(--c-gold-tint-text))]",
};

export function Pill({
  tone = "neutral",
  icon,
  className,
  children,
}: {
  tone?: PillTone;
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        PILL_BASE,
        TONE[tone],
        className
      )}
    >
      {icon}
      {children}
    </span>
  );
}
