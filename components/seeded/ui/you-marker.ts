// "You" on every fit scale: the ball. One lime dot with a dark ring, the
// same size wherever a bar or a number line shows where the player sits —
// the home page's scale, a Schools row, a school page's range bar, the
// example on the home page. The two charts draw the same ball in SVG
// (r 6, lime fill, ink stroke 2: momentum-chart.tsx, utr-vs-plan-chart.tsx).
// Lime marks "you" and nothing else (docs/LAYOUT_RULES.md §7, §10).
//
// Position it with `absolute top-1/2` and a `left` percentage: the classes
// centre it on that point.
export const YOU_MARKER =
  "h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-on-lime bg-lime-accent";
