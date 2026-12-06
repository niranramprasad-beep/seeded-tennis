import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef } from "react";
import type { ButtonHTMLAttributes } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

// Pixel-exact to DesignSystem.dc.html's ".btn" + variant classes: inline-flex,
// gap 8px, min-height 44px, padding 0 18px, radius 8px, 15px/600 Inter.
export const seededButtonVariants = cva(
  // The border colour lives in each variant, never in this base: cva does
  // not merge classes, so a base "border-transparent" beat the secondary
  // variant's "border-input" wherever the class was used without cn(), and
  // those secondary buttons drew no border ("Compare" on the school page).
  // The focus outline lives in the base too (QA final 2026-12-03, 1T01): it
  // was only added by SeededButton and seededLinkButtonClass, so a <Link>
  // styled with seededButtonVariants() directly ("Email us" on /contact and
  // four more) had focus-visible:outline-none and no ring at all.
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-[18px] font-sans text-[15px] font-semibold transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:pointer-events-none disabled:border-transparent disabled:bg-line disabled:text-stone-light",
  {
    variants: {
      variant: {
        primary: "border-transparent bg-grass text-on-primary hover:bg-grass-600",
        secondary:
          "border-input bg-card text-ink hover:bg-subtle-hover",
        ghost: "border-transparent text-grass hover:bg-grass-50",
      },
    },
    defaultVariants: { variant: "primary" },
  }
);

export interface SeededButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof seededButtonVariants> {
  loading?: boolean;
}

// Focus ring per design system v2 rule 8: 2px, offset 2 — court green on
// light, lime on dark (the --c-focus token) — done as a focus-visible outline (not a Tailwind ring
// utility) so it never clips inside a scroll container.
const SEEDED_BUTTON_FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

/** A <Link> that looks like a SeededButton. Use it instead of wrapping a
 * <button> in an <a>: that nesting is invalid HTML and gives one action two
 * tab stops (QA sweep M9). */
export function seededLinkButtonClass(variant: "primary" | "secondary" | "ghost" = "primary", className?: string) {
  return cn(seededButtonVariants({ variant }), SEEDED_BUTTON_FOCUS, className);
}

export const SeededButton = forwardRef<HTMLButtonElement, SeededButtonProps>(
  ({ className, variant, loading, disabled, children, ...props }, ref) => (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        seededButtonVariants({ variant }),
        SEEDED_BUTTON_FOCUS,
        className
      )}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />}
      {children}
    </button>
  )
);
SeededButton.displayName = "SeededButton";
