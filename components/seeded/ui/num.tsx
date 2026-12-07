import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// docs/LAYOUT_RULES.md §3: a data number inside a sentence, a label or a
// table row is set in the body face with tabular figures, so columns line
// up without a second typeface mid-line (Niran, 2026-12-06; it was JetBrains
// Mono until then). Mono is kept only for large standalone stats, which set
// it themselves. <Num> sets one value; <NumText> sets a phrase ("5 leaving",
// "Team avg 13.20", "Top 25") with its digit runs tabular. Neither changes
// the text: the string is printed exactly as given (UTR formatting stays in
// lib/, never here).

export const NUM_CLASS = "tabular-nums";

export function Num({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn(NUM_CLASS, className)}>{children}</span>;
}

// A run that starts with a digit, a sign or a currency mark and keeps the
// characters a number is written with ("13.20", "$2,460", "+0.5", "82%",
// "12.xx"). Words stay in the body face.
// It ends on a digit, "x" or "%", so a sentence's comma or full stop stays
// in the body face ("by summer 2030, estimate").
const NUMBER_RUN = /([+\-−$]?\d(?:[\d.,:%x]*[\dx%])?)/;

export function NumText({ text, className }: { text: string; className?: string }) {
  const parts = text.split(NUMBER_RUN);
  return (
    <span className={className}>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className={NUM_CLASS}>
            {part}
          </span>
        ) : (
          part
        )
      )}
    </span>
  );
}

/** §4: the one empty-cell mark. A quiet dash a screen reader hears as
 *  "Not tracked". */
export function EmptyCell({ className, label = "Not tracked" }: { className?: string; label?: string }) {
  return (
    <span className={cn("text-sm text-stone-light", className)}>
      <span aria-hidden>—</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}
