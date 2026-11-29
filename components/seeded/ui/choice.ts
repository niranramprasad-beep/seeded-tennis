// docs/LAYOUT_RULES.md §5b: ONE look for a choose-one control (mockup 03's
// filter chips): a pill, ink-filled when chosen, outlined when not, one
// height. A two-way switch (Men's / Women's, Yearly / Monthly) is the track
// toggle instead (components/shared/gender-toggle.tsx).
export const CHOICE_BASE =
  "inline-flex min-h-11 items-center justify-center rounded-pill border px-4 font-sans text-[15px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-10";
export const CHOICE_ON = "border-ink bg-ink text-cream";
export const CHOICE_OFF = "border-input bg-card text-ink hover:bg-subtle-hover";
