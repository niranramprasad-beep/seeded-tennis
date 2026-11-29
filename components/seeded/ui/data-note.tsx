import Link from "next/link";
import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { PILL_BASE } from "./pill";

/**
 * Design system v2, rule 2: ONE calm data note per card, at most — an info
 * icon, one short sentence, and an "About our data" link to /methodology.
 *
 * This replaces the chip stacks ("Unverified", "Needs data", "General",
 * "Not tracked", "Unverified estimate") and the caveat paragraphs that piled
 * up on school pages and the fit report. A card that needs to say more about
 * its data is saying it in the wrong place: /methodology is where the long
 * version lives.
 */
export function DataNote({
  children,
  className,
  showLink = true,
}: {
  /** One short sentence. */
  children: ReactNode;
  className?: string;
  /** Off only where /methodology is already the next thing on the page. */
  showLink?: boolean;
}) {
  return (
    // docs/LAYOUT_RULES.md §2: every note is the 13px note step.
    <p className={cn("flex items-start gap-2 text-[13px] leading-relaxed text-stone", className)}>
      <Info className="mt-[3px] h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>
        {children}
        {showLink && (
          <>
            {" "}
            <Link
              href="/methodology"
              // Inline, so the line it ends sits on the same baseline as the
              // lines above it; an invisible layer gives phones a 44px tap.
              className="relative font-semibold text-grass underline underline-offset-2 after:absolute after:-inset-x-1 after:-inset-y-3 after:content-[''] sm:after:hidden"
            >
              About our data
            </Link>
          </>
        )}
      </span>
    </p>
  );
}

/**
 * Rule 3 + "Estimates": anything projected wears a dashed "Estimate" chip.
 * Solid means logged by the player; dashed means Seeded worked it out.
 */
export function EstimateChip({ className, label = "Estimate" }: { className?: string; label?: string }) {
  return (
    <span
      className={cn(
        PILL_BASE,
        "border-dashed border-stone text-stone",
        className
      )}
    >
      {label}
    </span>
  );
}
