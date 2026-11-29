import { cn } from "@/lib/utils";
import type { Division } from "@/lib/types";

// Design polish round 1 (Figma "WD — NiranRamprasad — Seeded", 03/04b): a
// small initials tile so a school row isn't all text. Initials come from the
// school's own short name, on one tile colour for every school. Nothing here needs a
// source, so it is what a school shows when it has no logo we may use, and
// what stays if a logo does not load (school-mark.tsx).

const SKIP = new Set(["of", "the", "at", "and", "university", "college", "u"]);

export function schoolInitials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s&-]/gu, " ")
    .split(/[\s-]+/)
    .filter((w) => w && !SKIP.has(w.toLowerCase()));
  if (words.length === 0) return name.slice(0, 2).toUpperCase();
  // An all-caps short word ("UCLA", "USC", the "NC" of "NC State") keeps its
  // own letters; a following word adds its initial ("NC State" → "NCS", not
  // "NS"), capped at four characters.
  const first = words[0];
  const isAcronym = first.length >= 2 && first.length <= 4 && first === first.toUpperCase() && /\p{L}/u.test(first);
  if (isAcronym) {
    return (words.length > 1 && first.length < 4 ? first + words[1][0] : first).toUpperCase();
  }
  if (words.length === 1) return first.slice(0, 2).toUpperCase();
  return (first[0] + words[1][0]).toUpperCase();
}

export function SchoolMonogram({
  name,
  size = "sm",
  className,
}: {
  name: string;
  /** Kept for callers; every school now shares one tile colour. */
  division?: Division;
  size?: "sm" | "lg";
  className?: string;
}) {
  const initials = schoolInitials(name);
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-[10px] border font-seeded font-bold leading-none tracking-[-0.01em]",
        // Four letters ("UCLA") step down so they never crowd the tile's
        // edge (docs/LAYOUT_RULES.md §6).
        size === "lg"
          ? cn("h-12 w-12", initials.length > 3 ? "text-[13px]" : "text-base")
          : cn("h-9 w-9", initials.length > 3 ? "text-[10px]" : "text-xs"),
        // One tile colour for every school (docs/LAYOUT_RULES.md §6): the
        // division tints made a column of three colours with no key.
        "border-line bg-panel text-ink",
        className
      )}
    >
      {initials}
    </span>
  );
}
