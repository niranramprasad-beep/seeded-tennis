"use client";

import { useEffect, useRef } from "react";
import { Num } from "@/components/seeded/ui/num";
import { cn } from "@/lib/utils";
import type { PlanStop } from "@/lib/plan-momentum";

/**
 * The track under /plan's chart (Niran, 2026-12-14): one stop for today and
 * one for each checkpoint, then a tinted bar for the stop that is selected.
 * Pointing at a stop, tabbing to it or tapping it selects it; the chart marks
 * the same point, and pointing at a checkpoint on the chart selects its stop
 * here. On a phone the track scrolls sideways.
 *
 * Every word and number comes from planStops (lib/plan-momentum.ts).
 */
export function MilestoneTrack({
  stops,
  caption,
  selected,
  onSelect,
  className,
}: {
  stops: PlanStop[];
  /** What the numbers on the stops are. */
  caption: string;
  /** The selected stop's index: 0 is today. */
  selected: number;
  onSelect: (index: number) => void;
  className?: string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  // A stop selected from the chart may be off the side of a phone: bring it
  // into view sideways. The page itself never scrolls for this.
  useEffect(() => {
    const box = scroller.current;
    const el = buttons.current[selected];
    if (!box || !el) return;
    const left = el.offsetLeft;
    const right = left + el.offsetWidth;
    if (left < box.scrollLeft) box.scrollLeft = Math.max(0, left - 8);
    else if (right > box.scrollLeft + box.clientWidth) box.scrollLeft = right - box.clientWidth + 8;
  }, [selected]);

  const stop = stops[selected] ?? stops[0];
  if (!stop) return null;
  const last = stops.length - 1;

  return (
    <div className={className}>
      <p id="plan-track-caption" className="text-[13px] text-stone">
        {caption}
      </p>
      <div ref={scroller} className="relative -mx-1 mt-1 overflow-x-auto px-1 pb-2 pt-1">
        <ol role="group" aria-labelledby="plan-track-caption" className="flex min-w-max sm:min-w-0">
          {stops.map((s) => {
            const on = s.index === selected;
            const passed = s.index <= selected;
            const isToday = s.index === 0;
            return (
              <li key={s.index} className="min-w-[112px] flex-1">
                <button
                  ref={(el) => {
                    buttons.current[s.index] = el;
                  }}
                  type="button"
                  aria-pressed={on}
                  aria-label={s.label}
                  aria-controls="plan-stop-detail"
                  onClick={() => onSelect(s.index)}
                  onMouseEnter={() => onSelect(s.index)}
                  onFocus={() => onSelect(s.index)}
                  className={cn(
                    "flex h-full w-full flex-col items-stretch rounded-lg pb-2 pt-2 text-left transition-colors duration-150",
                    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus",
                    on ? "bg-grass-50" : "hover:bg-subtle-hover"
                  )}
                >
                  {/* The rail: a short piece into the dot, a long piece out of
                      it. Green from today up to the selected stop. */}
                  <span aria-hidden className="relative block h-4">
                    {!isToday && (
                      <span className={cn("absolute left-0 top-1/2 h-0.5 w-3 -translate-y-1/2", passed ? "bg-grass" : "bg-line")} />
                    )}
                    {s.index !== last && (
                      <span
                        className={cn("absolute left-3 right-0 top-1/2 h-0.5 -translate-y-1/2", s.index < selected ? "bg-grass" : "bg-line")}
                      />
                    )}
                    <span
                      className={cn(
                        "absolute left-3 top-1/2 h-3 w-3 -translate-y-1/2 rounded-full border-2",
                        isToday ? "border-ink bg-lime-accent" : passed ? "border-grass bg-grass" : "border-stone-light bg-card"
                      )}
                    />
                  </span>
                  <span className="mt-2 block px-3">
                    <span className="block whitespace-nowrap text-[13px] font-semibold text-ink">{s.name}</span>
                    <Num className="mt-0.5 block text-lg font-semibold leading-6 text-ink">{s.utr}</Num>
                    <span className="mt-0.5 block min-h-[20px] whitespace-nowrap text-[13px] text-stone">
                      {s.step && <Num>{s.step}</Num>}
                      {s.tag && (
                        <span className={cn("font-semibold", isToday ? "text-ink" : "text-grass", s.step && "ml-2")}>{s.tag}</span>
                      )}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <div id="plan-stop-detail" role="status" className="mt-1 rounded-lg bg-grass-50 p-4">
        <p className="text-[15px] font-semibold text-ink">{stop.detail.title}</p>
        <p className="mt-0.5 text-[15px] text-ink">{stop.detail.line}</p>
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
          {stop.detail.numbers.map((n) => (
            <div key={n.label}>
              <dt className="text-[13px] text-stone">{n.label}</dt>
              <dd className="mt-0.5 text-lg font-semibold leading-6 text-ink">
                <Num>{n.value}</Num>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
