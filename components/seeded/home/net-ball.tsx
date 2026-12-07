"use client";

import { useEffect, useRef } from "react";
import { TennisBall } from "@/components/seeded/court";

// The landing page's one ball, on the net between the day sections and the
// parents' "night court" (Niran, 2026-12-06: the hero's second ball is gone).
// Decorative: aria-hidden. The outer span arcs over the net once as it
// scrolls in (`.seeded-net-ball`, a scroll-driven animation); the inner span
// then bounces in place for ever (`.seeded-ball-idle`). All motion is CSS in
// app/globals.css and is off under reduced motion, where the ball simply
// rests on the net. The only script pauses the loop while the ball is
// off-screen, so nothing animates out of sight.
export function NetBall({ className }: { className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) el.removeAttribute("data-paused");
      else el.setAttribute("data-paused", "");
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <span ref={ref} aria-hidden="true" className={className}>
      <span className="seeded-net-ball block">
        <span className="seeded-ball-idle block h-7 w-7">
          <TennisBall size={28} className="h-7 w-7" />
        </span>
      </span>
    </span>
  );
}
