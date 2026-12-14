"use client";

import { useMemo, useState, type PointerEvent } from "react";
import { useMeasuredWidth } from "@/components/seeded/ui/use-measured-width";
import { monthTicks, monthYearLabel, utrTicks } from "@/components/seeded/ui/chart-axis";
import {
  calendarDaysBetween,
  formatCheckpointDate,
  formatTypicalUtr,
  goalPathUtrAt,
  paceUtrAt,
  planChartSummary,
  planPathValuesAt,
  typicalUtrAt,
  LOGGED_TREND_EMPTY_NOTE,
  MOMENTUM_LINE_NAMES,
  TYPICAL_PACE_NOTE,
  type LoggedPoint,
  type PlanCheckpoint,
  type PlanPathInput,
} from "@/lib/plan-momentum";
import { formatPlayerUtr } from "@/lib/utils";

const PAD_L = 8;
const PAD_R = 44;
const PAD_TOP = 40;
const PAD_BOTTOM = 32;
const INSET = 18;
const FONT = "var(--font-inter)";
const TEXT = 13;
/** A pointer this close to a checkpoint (px) snaps to it. */
const SNAP_PX = 14;
const DAY_MS = 86_400_000;

const INK = "rgb(var(--c-ink))";
const STONE = "rgb(var(--c-stone))";
const LINE = "rgb(var(--c-line))";
const CARD = "rgb(var(--c-card))";
const GREEN = "rgb(var(--c-primary))";
const LIME = "rgb(var(--c-lime))";

/**
 * /plan's chart (Niran, 2026-12-14), drawn by hand as SVG: the player's real
 * logged ratings, the goal path from today to the goal (thick green, soft
 * fill), their own pace carried forward (thin dashed) and the projection
 * rule's line (dotted grey). A dot at each checkpoint, a marker for today and
 * for the goal. Moving a pointer across it (or tapping) shows the three
 * numbers at that date and snaps to a checkpoint when close.
 *
 * Every number comes from lib/plan-momentum.ts. With fewer than two logged
 * ratings only today's point is drawn, with a note: nothing is invented.
 */
export function MomentumChart({
  input,
  logged,
  checkpoints,
  selected = null,
  onSelect,
  className,
}: {
  input: PlanPathInput;
  logged: LoggedPoint[];
  /** Empty once the goal date has passed: only the logged ratings and today
   * are drawn. */
  checkpoints: PlanCheckpoint[];
  /** The selected stop on the track under the chart: 0 is today, 1 the first
   * checkpoint. Null: none. */
  selected?: number | null;
  onSelect?: (stop: number | null) => void;
  className?: string;
}) {
  const { ref, width } = useMeasuredWidth<HTMLDivElement>(640);
  const [hover, setHover] = useState<Date | null>(null);

  const W = Math.max(280, width);
  const H = W < 560 ? 280 : 360;
  const baseline = H - PAD_BOTTOM;

  const today = input.today;
  const hasFuture = checkpoints.length > 0;
  const goalUtr = checkpoints.length > 0 ? checkpoints[checkpoints.length - 1].goalPathUtr : null;
  const drawGoal = goalUtr != null && goalUtr > input.currentUtr;

  const model = useMemo(() => {
    const todayT = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const endT = hasFuture ? input.goalDate.getTime() : todayT;
    const startT = logged.length > 0 ? Math.min(logged[0].date.getTime(), todayT) : todayT;

    // The projection rule's line, sampled each month so its slowing shows.
    const typical: { t: number; v: number }[] = [];
    if (hasFuture) {
      for (let d = new Date(todayT); d.getTime() < endT; d = new Date(d.getFullYear(), d.getMonth() + 1, d.getDate())) {
        typical.push({ t: d.getTime(), v: typicalUtrAt(input, d).exact });
      }
      typical.push({ t: endT, v: typicalUtrAt(input, input.goalDate).exact });
    }
    const paceEnd = hasFuture ? paceUtrAt(input, input.goalDate) : null;
    const base = [input.currentUtr, ...logged.map((p) => p.utr), ...typical.map((p) => p.v), ...(drawGoal ? [goalUtr as number] : [])];
    const baseMax = Math.max(...base);
    // A very fast pace would flatten everything else: it is drawn until it
    // leaves the top of the chart instead of stretching the scale.
    const values = paceEnd != null && paceEnd <= baseMax + 1.5 ? [...base, paceEnd] : base;
    // Half a point of room under the lowest value: today's chip sits there.
    const utrMin = Math.floor((Math.min(...values) - 0.5) * 2) / 2;
    const utrMax = Math.ceil((Math.max(...values) + 0.25) * 2) / 2;
    return { todayT, endT, startT, typical, paceEnd, utrMin, utrMax };
  }, [today, hasFuture, input, logged, drawGoal, goalUtr]);

  const { todayT, endT, startT, typical, paceEnd, utrMin, utrMax } = model;
  const plotL = PAD_L + INSET;
  const plotR = W - PAD_R - INSET;
  const x = (t: number) => (endT === startT ? (plotL + plotR) / 2 : plotL + ((t - startT) / (endT - startT)) * (plotR - plotL));
  const y = (utr: number) => baseline - ((utr - utrMin) / (utrMax - utrMin)) * (baseline - PAD_TOP);

  const todayX = x(todayT);
  const todayY = y(input.currentUtr);
  const goalX = x(endT);
  const goalY = drawGoal ? y(goalUtr as number) : null;

  const loggedPoints = logged.map((p) => ({ cx: x(p.date.getTime()), cy: y(p.utr) }));
  // The logged line ends at today's rating: a real number, the one on the
  // profile.
  const loggedLine = [...loggedPoints.map((p) => `${p.cx},${p.cy}`), `${todayX},${todayY}`].join(" ");
  const typicalLine = typical.map((p) => `${x(p.t)},${y(p.v)}`).join(" ");
  const checkpointDots = checkpoints.map((c) => ({
    c,
    cx: x(c.date.getTime()),
    cy: y(drawGoal ? (c.goalPathUtr as number) : typicalUtrAt(input, c.date).exact),
  }));

  // What the pointer points at; without one, the stop selected on the track.
  // The line and dot mark either; the card of numbers is the pointer's only
  // (the track's own bar says the selected stop's numbers).
  const stopDate = selected == null ? null : selected === 0 ? new Date(todayT) : (checkpoints[selected - 1]?.date ?? null);
  const active = hover ?? stopDate;
  const activeValues = active && hasFuture ? planPathValuesAt(input, active) : null;
  const activeX = active ? x(active.getTime()) : null;
  const showCard = hover != null;

  const point = (e: PointerEvent<SVGRectElement>) => {
    if (!hasFuture) return;
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    const near = checkpointDots.reduce<{ i: number; d: number } | null>((best, p, i) => {
      const d = Math.abs(p.cx - px);
      return d <= SNAP_PX && (!best || d < best.d) ? { i, d } : best;
    }, null);
    if (near) {
      setHover(checkpoints[near.i].date);
      onSelect?.(near.i + 1);
      return;
    }
    const clamped = Math.min(goalX, Math.max(todayX, px));
    const t = todayT + ((clamped - todayX) / Math.max(1, goalX - todayX)) * (endT - todayT);
    const day = new Date(todayT + Math.round((t - todayT) / DAY_MS) * DAY_MS);
    setHover(new Date(day.getFullYear(), day.getMonth(), day.getDate()));
    if (Math.abs(px - todayX) <= SNAP_PX) onSelect?.(0);
  };

  const cardW = W < 560 ? 176 : 208;
  const cardLeft = activeX == null ? 0 : activeX + 12 + cardW > W ? Math.max(0, activeX - 12 - cardW) : activeX + 12;
  const todayLabel = `Today ${formatPlayerUtr(input.currentUtr)}`;
  const goalLabel = drawGoal ? `Goal ${formatPlayerUtr(goalUtr as number)}` : null;
  const summary = planChartSummary({ input, checkpoints, logged });

  return (
    <div className={className}>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] text-stone" aria-label="What each line is">
        {logged.length > 0 && <LegendItem name={MOMENTUM_LINE_NAMES.logged} stroke={INK} width={2} />}
        {drawGoal && <LegendItem name={MOMENTUM_LINE_NAMES.goal} stroke={GREEN} width={4} />}
        {paceEnd != null && <LegendItem name={MOMENTUM_LINE_NAMES.pace} stroke={INK} width={1.75} dash="6 5" />}
        {hasFuture && <LegendItem name={MOMENTUM_LINE_NAMES.typical} stroke={STONE} width={2.5} dash="0.5 6" />}
      </ul>

      <div ref={ref} className="relative mt-3 w-full">
        <svg role="img" aria-label={summary} viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full select-none">
          <defs>
            <linearGradient id="plan-goal-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={GREEN} stopOpacity="0.2" />
              <stop offset="100%" stopColor={GREEN} stopOpacity="0.02" />
            </linearGradient>
            <clipPath id="plan-plot-clip">
              <rect x={PAD_L} y={PAD_TOP - 14} width={W - PAD_L - PAD_R} height={baseline - PAD_TOP + 14} />
            </clipPath>
          </defs>

          {utrTicks(utrMin, utrMax).map((v) => (
            <g key={v}>
              <line x1={PAD_L} y1={y(v)} x2={W - PAD_R} y2={y(v)} stroke={LINE} strokeWidth="1" />
              <text
                x={W - PAD_R + 8}
                y={y(v) + 4.5}
                fontSize={TEXT}
                fontFamily={FONT}
                fill={STONE}
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {Number.isInteger(v) ? v : v.toFixed(1)}
              </text>
            </g>
          ))}

          {endT > startT &&
            monthTicks(startT, endT, plotR - plotL, W < 560 ? 64 : 104).map((d) => {
              const tx = x(d.getTime());
              // Clear of both ends, where the chips and the last label sit.
              if (tx < PAD_L + 24 || tx > W - PAD_R - 20) return null;
              return (
                <text key={d.getTime()} x={tx} y={H - 9} textAnchor="middle" fontSize={TEXT} fontFamily={FONT} fill={STONE}>
                  {monthYearLabel(d)}
                </text>
              );
            })}

          <g clipPath="url(#plan-plot-clip)">
            {drawGoal && goalY != null && (
              <>
                <polygon points={`${todayX},${todayY} ${goalX},${goalY} ${goalX},${baseline} ${todayX},${baseline}`} fill="url(#plan-goal-fill)" />
                <line x1={todayX} y1={todayY} x2={goalX} y2={goalY} stroke={GREEN} strokeWidth="4" strokeLinecap="round" />
              </>
            )}
            {typicalLine && (
              <polyline points={typicalLine} fill="none" stroke={STONE} strokeWidth="2.5" strokeDasharray="0.5 6" strokeLinecap="round" />
            )}
            {paceEnd != null && (
              <line x1={todayX} y1={todayY} x2={goalX} y2={y(paceEnd)} stroke={INK} strokeWidth="1.75" strokeDasharray="6 5" strokeLinecap="round" />
            )}
            {loggedPoints.length > 0 && (
              <polyline points={loggedLine} fill="none" stroke={INK} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            )}
            {loggedPoints.map((p, i) => (
              <circle key={i} cx={p.cx} cy={p.cy} r="3" fill={CARD} stroke={INK} strokeWidth="1.75" />
            ))}
            {checkpointDots.map((p, i) =>
              p.c.isGoal && drawGoal ? null : (
                <circle key={i} cx={p.cx} cy={p.cy} r="3.5" fill={CARD} stroke={drawGoal ? GREEN : STONE} strokeWidth="2" />
              )
            )}
          </g>

          {activeX != null && activeValues && (
            <g aria-hidden>
              <line x1={activeX} y1={PAD_TOP - 14} x2={activeX} y2={baseline} stroke={INK} strokeOpacity="0.45" strokeWidth="1" />
              {activeValues.goalPathUtr != null && drawGoal ? (
                <circle cx={activeX} cy={y(activeValues.goalPathUtr)} r="5" fill={GREEN} stroke={CARD} strokeWidth="2" />
              ) : (
                <circle cx={activeX} cy={y(typicalUtrAt(input, activeValues.date).exact)} r="5" fill={STONE} stroke={CARD} strokeWidth="2" />
              )}
            </g>
          )}

          {drawGoal && goalY != null && <circle cx={goalX} cy={goalY} r="7" fill={GREEN} stroke={CARD} strokeWidth="2.5" />}
          <circle cx={todayX} cy={todayY} r="6" fill={LIME} stroke={INK} strokeWidth="2" />

          {hasFuture && (
            <rect
              x={0}
              y={0}
              width={W}
              height={H}
              fill="transparent"
              style={{ touchAction: "pan-y" }}
              onPointerMove={point}
              onPointerDown={point}
              onPointerLeave={(e) => {
                // A finger lifting keeps the card up; a mouse leaving clears it.
                if (e.pointerType === "mouse") setHover(null);
              }}
            />
          )}
        </svg>

        {/* The two chips sit over the drawing as text, so they stay sharp. */}
        <span
          className="pointer-events-none absolute whitespace-nowrap rounded-md bg-ink px-2 py-0.5 text-[13px] font-semibold tabular-nums text-card"
          style={chipPosition(todayX, todayY, W, todayX > W / 2 ? "left" : "right", goalY != null && goalY < todayY ? "below" : "above")}
        >
          {todayLabel}
        </span>
        {goalLabel && goalY != null && (
          <span
            className="pointer-events-none absolute whitespace-nowrap rounded-md bg-grass px-2 py-0.5 text-[13px] font-semibold tabular-nums text-on-primary"
            style={chipPosition(goalX, goalY, W, "left", "above")}
          >
            {goalLabel}
          </span>
        )}

        {showCard && activeX != null && activeValues && (
          <div
            role="status"
            className="pointer-events-none absolute z-10 rounded-lg border border-line bg-card p-3 text-[13px] shadow-raise"
            style={{ left: cardLeft, top: PAD_TOP - 8, width: cardW }}
          >
            <p className="font-semibold text-ink">
              {activeValues.checkpoint ? activeValues.checkpoint.name : calendarDaysBetween(today, activeValues.date) === 0 ? "Today" : formatCheckpointDate(activeValues.date)}
            </p>
            {(activeValues.checkpoint || calendarDaysBetween(today, activeValues.date) === 0) && (
              <p className="text-stone tabular-nums">{formatCheckpointDate(activeValues.date)}</p>
            )}
            <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
              {drawGoal && (
                <>
                  <dt className="text-stone">{MOMENTUM_LINE_NAMES.goal}</dt>
                  <dd className="text-right font-semibold tabular-nums text-grass">
                    {formatPlayerUtr(goalPathUtrAt(input, activeValues.date) ?? input.currentUtr)}
                  </dd>
                </>
              )}
              <dt className="text-stone">{MOMENTUM_LINE_NAMES.pace}</dt>
              <dd className="text-right font-semibold tabular-nums text-ink">
                {activeValues.paceUtr != null ? formatPlayerUtr(activeValues.paceUtr) : "Not tracked"}
              </dd>
              <dt className="text-stone">{MOMENTUM_LINE_NAMES.typical}</dt>
              <dd className="text-right font-semibold tabular-nums text-ink">{formatTypicalUtr(activeValues.typicalUtr, input.currentUtr)}</dd>
            </dl>
          </div>
        )}
      </div>

      {logged.length === 0 && <p className="mt-2 text-[13px] text-stone">{LOGGED_TREND_EMPTY_NOTE}</p>}
      {hasFuture && <p className="mt-2 text-[13px] text-stone">{TYPICAL_PACE_NOTE}</p>}
    </div>
  );
}

/** Where a chip sits beside its marker, kept inside the chart. */
function chipPosition(cx: number, cy: number, W: number, side: "left" | "right", place: "above" | "below") {
  const top = place === "above" ? Math.max(0, cy - 36) : cy + 14;
  return side === "left" ? { right: Math.max(0, W - cx - 10), top } : { left: Math.max(0, cx - 10), top };
}

function LegendItem({ name, stroke, width, dash }: { name: string; stroke: string; width: number; dash?: string }) {
  return (
    <li className="flex items-center gap-2">
      <svg width="24" height="8" viewBox="0 0 24 8" aria-hidden className="shrink-0">
        <line x1="2" y1="4" x2="22" y2="4" stroke={stroke} strokeWidth={width} strokeDasharray={dash} strokeLinecap="round" />
      </svg>
      {name}
    </li>
  );
}
