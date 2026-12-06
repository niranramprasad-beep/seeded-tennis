import * as React from "react";
import { SeededButton, seededLinkButtonClass } from "@/components/seeded/ui/button";

// The older button API, kept for its nine callers (error pages, the
// dashboard's log form, the cost calculator, the auth gate, admin). It used
// to draw a pill-shaped button of its own (14px text, 24px padding), so the
// same action looked different on different screens. Since 2026-12-05 it is
// SeededButton underneath: one height, padding, radius and text size, and
// the same hover, pressed, focus, disabled and loading states.

type LegacyVariant = "primary" | "outline" | "ghost" | "destructive";

const KIND: Record<LegacyVariant, "primary" | "secondary" | "ghost" | "destructive"> = {
  primary: "primary",
  outline: "secondary",
  ghost: "ghost",
  destructive: "destructive",
};

/** Classes for a <Link> that looks like a Button. `size` is accepted for
 *  older callers; every button is one size now. */
export function buttonVariants({ variant = "primary" }: { variant?: LegacyVariant; size?: "md" } = {}) {
  return seededLinkButtonClass(KIND[variant]);
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: LegacyVariant;
  size?: "md";
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "primary", size: _size, ...props }, ref) => (
    <SeededButton ref={ref} variant={KIND[variant]} {...props} />
  )
);
Button.displayName = "Button";
