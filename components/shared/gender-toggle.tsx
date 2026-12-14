"use client";

import { motion } from "framer-motion";
import type { Gender } from "@/lib/types";
import { cn } from "@/lib/utils";

const OPTIONS: { value: Gender; label: string }[] = [
  { value: "men", label: "Men's" },
  { value: "women", label: "Women's" },
];

export function GenderToggle({
  value,
  onChange,
  layoutId = "gender-toggle",
  className,
  labelledBy,
  dense = false,
}: {
  value: Gender;
  onChange: (g: Gender) => void;
  layoutId?: string;
  className?: string;
  /** The id of the visible label naming the switch, when it has one. */
  labelledBy?: string;
  /** Tighter sides on phones, for a toolbar row that holds two more buttons
   *  (the Schools toolbar at 390px). Each half is still 44px tall and over
   *  44px wide. */
  dense?: boolean;
}) {
  return (
    <div
      role="group"
      aria-labelledby={labelledBy}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-pill border-[0.5px] border-line bg-grass-50/70 p-1",
        className
      )}
    >
      {OPTIONS.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={cn(
              // 44px on phones; 40 overall on desktop, the toolbar height.
              "relative flex min-h-11 items-center justify-center rounded-pill text-sm font-medium transition-colors sm:min-h-8",
              dense ? "px-2 sm:px-4" : "px-4",
              active ? "text-grass-900" : "text-stone hover:text-ink"
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-pill bg-card shadow-soft"
                transition={{ type: "spring", stiffness: 380, damping: 30 }}
              />
            )}
            <span className="relative z-10">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
