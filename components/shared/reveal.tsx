import type { HTMLAttributes } from "react";

interface RevealProps extends HTMLAttributes<HTMLDivElement> {
  /** Kept so existing call sites compile; no longer drives any animation. */
  index?: number;
  step?: number;
}

// Used to be a framer-motion fade-and-rise (`initial={{ opacity: 0 }}` +
// `whileInView`). The server HTML therefore painted every wrapped section at
// opacity 0, and on a slow phone the page sat greyed-out or blank until the
// JS bundle hydrated and the observer fired — measured on / and /pricing at
// 375px with 4x CPU and Slow-4G (2026-11-20, PR-POLISH). Content now paints
// at full opacity on first paint; this is a plain <div> so nothing waits on
// JavaScript to become readable. Click-triggered motion (dialogs, drawers,
// menus) is unaffected — it lives in those components.
//
// 14 Dec 2026: the CSS fade-up that came back on 22 Nov is gone too
// (docs/LAYOUT_RULES.md §10: nothing moves unless the person did something).
// This is a plain <div>; the name stays so call sites need no change.
export function Reveal({ children, index: _index, step: _step, ...props }: RevealProps) {
  return <div {...props}>{children}</div>;
}
