"use client";

import type { ExpectedCheckpoint } from "@/lib/fit";
import { roadChartTitle, roadGoalLabel } from "@/lib/road-chart";
import { formatDate } from "@/lib/time";
import { useMeasuredWidth } from "@/components/seeded/ui/use-measured-width";
import { approxTextWidth, monthYearLabel, utrTicks } from "@/components/seeded/ui/chart-axis";

const H = 200;
const PAD_L = 34;
const PAD_R = 18;
// Today's dot starts this far inside the plot, clear of the y-axis numbers.
const INSET_L = 16;
const PAD_TOP = 28;
const BASELINE = H - 28;
const AXIS_FONT_SIZE = 12;
const FONT = "var(--font-inter)";
const NUMBER_FONT = "var(--font-mono-active)";

/**
 * /plan's one chart (Niran, 2026-12-13): the expected path from today to the
 * summer before senior year, a dot at each checkpoint, and — when a goal is
 * saved — a dashed line across at the goal. One line, no second line, no
 * shading, no quarterly milestones. Every point is a checkpoint from
 * lib/fit expectedPath, so the chart and the tiles under it cannot disagree.
 * The path is dotted, as on /today (lib/chart-legend.ts): it is an estimate.
 *
 * Nothing for a senior past the target date (one checkpoint: no road).
 */
export function RoadChart({
  checkpoints,
  goal,
  className,
}: {
  checkpoints: ExpectedCheckpoint[];
  goal: number | null;
  className?: string;
}) {
  const { ref, width } = useMeasuredWidth<HTMLDivElement>(320);
  const title = roadChartTitle({ checkpoints, goal });
  if (!title) return null;
  const goalLabel = roadGoalLabel(goal);
  const goalValue = goalLabel ? (goal as number) : null;

  const first = checkpoints[0];
  const last = checkpoints[checkpoints.length - 1];
  const values = [...checkpoints.map((c) => c.value), ...(goalValue != null ? [goalValue] : [])];
  const utrMin = Math.floor((Math.min(...values) - 0.3) * 2) / 2;
  const utrMax = Math.ceil((Math.max(...values) + 0.3) * 2) / 2;
  const dateMin = first.date.getTime();
  const dateMax = Math.max(last.date.getTime(), dateMin + 1);

  const W = Math.max(240, width);
  const plotW = W - PAD_L - PAD_R - INSET_L;
  const x = (t: number) => PAD_L + INSET_L + ((t - dateMin) / (dateMax - dateMin)) * plotW;
  const y = (utr: number) => BASELINE - ((utr - utrMin) / (utrMax - utrMin)) * (BASELINE - PAD_TOP);

  const points = checkpoints.map((c) => ({ c, cx: x(c.date.getTime()), cy: y(c.value) }));
  const line = points.map((p) => `${p.cx},${p.cy}`).join(" ");

  // Labels (the value over each dot, the date under it): today and the last
  // checkpoint always; one in between only where it has room on both sides.
  const MIN_GAP = 46;
  const labelled = new Set<number>([0, points.length - 1]);
  let prev = points[0].cx;
  for (let i = 1; i < points.length - 1; i++) {
    if (points[i].cx - prev >= MIN_GAP && points[points.length - 1].cx - points[i].cx >= MIN_GAP) {
      labelled.add(i);
      prev = points[i].cx;
    }
  }
  const clampX = (cx: number, text: string, size: number) => {
    const half = approxTextWidth(text, size) / 2;
    return Math.min(Math.max(cx, PAD_L + half), W - 2 - half);
  };

  const goalY = goalValue != null ? y(goalValue) : null;
  // The goal label sits at the left, where the path is lowest, above the
  // line (below it when the line is at the top of the chart).
  const goalLabelY = goalY == null ? 0 : goalY - 7 >= 12 ? goalY - 7 : goalY + 15;

  return (
    <section aria-labelledby="road-chart-heading" className={className}>
      <h3 id="road-chart-heading" className="text-[15px] font-semibold text-ink">
        {title}
      </h3>
      <div ref={ref} className="mt-2 w-full">
        <svg
          role="img"
          aria-label={`Expected path from ${first.display} today to ${last.display} by ${formatDate(last.date)}.${
            goalLabel ? ` ${goalLabel}.` : ""
          } The same numbers are listed under the chart.`}
          viewBox={`0 0 ${W} ${H}`}
          width={W}
          height={H}
          className="block max-w-full"
        >
          {utrTicks(utrMin, utrMax).map((v) => (
            <g key={v}>
              <line x1={PAD_L} y1={y(v)} x2={W - PAD_R} y2={y(v)} stroke="rgb(var(--c-line))" strokeWidth="1" />
              <text x={PAD_L - 6} y={y(v) + 4} textAnchor="end" fontSize={AXIS_FONT_SIZE} fontFamily={NUMBER_FONT} fill="rgb(var(--c-stone))">
                {Number.isInteger(v) ? v : v.toFixed(1)}
              </text>
            </g>
          ))}

          {goalY != null && goalLabel && (
            <g>
              <line x1={PAD_L} y1={goalY} x2={W - PAD_R} y2={goalY} stroke="rgb(var(--c-ink))" strokeWidth="1.5" strokeDasharray="6 5" />
              <text
                x={PAD_L + 6}
                y={goalLabelY}
                fontSize="12"
                fontWeight="600"
                fontFamily={FONT}
                fill="rgb(var(--c-ink))"
                stroke="rgb(var(--c-card))"
                strokeWidth="4"
                paintOrder="stroke"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {goalLabel}
              </text>
            </g>
          )}

          <polyline points={line} fill="none" stroke="rgb(var(--c-primary))" strokeWidth="2.5" strokeDasharray="0.5 6" strokeLinecap="round" />

          {points.map((p, i) => {
            const dateText = p.c.isToday ? "Today" : monthYearLabel(p.c.date);
            return (
              <g key={i}>
                {labelled.has(i) && (
                  <>
                    <text
                      x={clampX(p.cx, p.c.display, 13)}
                      y={Math.max(13, p.cy - 11)}
                      textAnchor="middle"
                      fontSize="13"
                      fontWeight="600"
                      fontFamily={NUMBER_FONT}
                      fill={p.c.isFinal ? "rgb(var(--c-primary))" : "rgb(var(--c-ink))"}
                      stroke="rgb(var(--c-card))"
                      strokeWidth="4"
                      paintOrder="stroke"
                    >
                      {p.c.display}
                    </text>
                    <text x={clampX(p.cx, dateText, AXIS_FONT_SIZE)} y={H - 8} textAnchor="middle" fontSize={AXIS_FONT_SIZE} fontFamily={FONT} fill="rgb(var(--c-stone))">
                      {dateText}
                    </text>
                  </>
                )}
                {p.c.isToday ? (
                  <circle cx={p.cx} cy={p.cy} r="6" fill="rgb(var(--c-lime))" stroke="rgb(var(--c-ink))" strokeWidth="2" />
                ) : p.c.isFinal ? (
                  <circle cx={p.cx} cy={p.cy} r="5" fill="rgb(var(--c-primary))" stroke="rgb(var(--c-card))" strokeWidth="1.5" />
                ) : (
                  <circle cx={p.cx} cy={p.cy} r="4" fill="rgb(var(--c-card))" stroke="rgb(var(--c-primary))" strokeWidth="2" />
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
