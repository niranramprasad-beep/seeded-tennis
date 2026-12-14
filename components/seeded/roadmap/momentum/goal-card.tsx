"use client";

import { useRef, useState } from "react";
import { GOAL_CARD_TITLE, stepGoal, type GoalRange } from "@/lib/plan-momentum";
import { cn, formatPlayerUtr } from "@/lib/utils";
import { Num, NumText } from "@/components/seeded/ui/num";
import { SeededButton } from "@/components/seeded/ui/button";

/**
 * /plan's goal card (Niran, 2026-12-14): "Try a different goal". The slider
 * and the minus and plus buttons PREVIEW a goal: the chart, the track and the
 * pace card redraw from it, and nothing is saved. "Save goal" is the only
 * thing here that stores a goal, through the page's one save path; "Reset"
 * goes back to the saved one.
 *
 * It works nothing out: the range, the three small numbers and the line
 * about teams all arrive as props (lib/plan-momentum.ts).
 *
 * A parent reads the goal and its numbers and gets no control.
 */
export function GoalCard({
  savedGoal,
  shownGoal,
  previewing,
  range,
  numbers,
  teamsLine,
  when,
  canEditGoal,
  onPreview,
  onSave,
  className,
}: {
  /** The goal that is saved. Null: none. */
  savedGoal: number | null;
  /** The goal on show: the previewed one, or the saved one. */
  shownGoal: number | null;
  /** True while a goal that is not the saved one is on show. */
  previewing: boolean;
  /** What the slider can reach. Null: no goal above today's rating exists. */
  range: GoalRange | null;
  numbers: { label: string; value: string }[];
  /** "If you reach 9.0: 65 more teams in range." for the SAVED goal, or the
   * note that the count updates on save. Null: nothing to say. */
  teamsLine: string | null;
  /** "by Aug 1, 2028". */
  when: string;
  canEditGoal: boolean;
  /** Preview a goal; null goes back to the saved one. Saves nothing. */
  onPreview: (value: number | null) => void;
  /** Save the goal on show. The page's one save path. */
  onSave: (value: number) => Promise<void>;
  className?: string;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // Save goal and Reset leave the page once pressed; keyboard focus goes to
  // the slider instead of nowhere.
  const sliderRef = useRef<HTMLInputElement>(null);
  const editable = canEditGoal && range != null;
  // Where the slider's thumb sits: the goal on show, held inside the range
  // (a goal already reached sits below it), or the bottom with no goal.
  const sliderValue = range ? Math.min(range.max, Math.max(range.min, shownGoal ?? range.min)) : 0;

  // The two ends of the slider, as goals the player can pick.
  const sliderFrom = range?.min ?? 0;
  const sliderTo = range?.max ?? 0;

  const save = async () => {
    if (!previewing || shownGoal == null || saving) return;
    setSaving(true);
    setError("");
    try {
      await onSave(shownGoal);
      onPreview(null);
      sliderRef.current?.focus();
    } catch {
      setError("Could not save your goal. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const step = (direction: -1 | 1) => {
    if (!range) return;
    onPreview(stepGoal(shownGoal ?? (direction === 1 ? range.min - range.step : range.min), direction, range));
  };

  return (
    <section aria-labelledby="plan-goal-heading" className={cn("rounded-card border border-line bg-card p-5 sm:p-6", className)}>
      <h2 id="plan-goal-heading" className="text-lg font-semibold text-ink">
        {canEditGoal ? GOAL_CARD_TITLE : "The goal"}
      </h2>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div>
          <p className="text-[13px] text-stone">{previewing ? "Trying" : shownGoal == null ? "Goal" : "Saved goal"}</p>
          <p className="text-[32px] font-bold leading-tight text-ink" aria-live="polite" data-goal-shown>
            {shownGoal == null ? <span className="text-xl font-semibold">No goal set</span> : <Num>{formatPlayerUtr(shownGoal)}</Num>}
          </p>
          <p className="text-[13px] text-stone">
            <NumText text={when} />
          </p>
        </div>
        {editable && (
          <div className="flex shrink-0 items-center gap-2">
            <StepButton label="Lower the goal by 0.05" onClick={() => step(-1)} disabled={saving || shownGoal == null || shownGoal <= range.min}>
              −
            </StepButton>
            <StepButton label="Raise the goal by 0.05" onClick={() => step(1)} disabled={saving || (shownGoal != null && shownGoal >= range.max)}>
              +
            </StepButton>
          </div>
        )}
      </div>

      {editable && (
        <>
          {/* The row is 44px tall for a thumb on a phone. It moves the
              preview only; Save goal stores it. */}
          <input
            ref={sliderRef}
            type="range"
            min={range.min}
            max={range.max}
            step={range.step}
            value={sliderValue}
            onChange={(e) => onPreview(Math.round(parseFloat(e.target.value) * 100) / 100)}
            disabled={saving}
            aria-label={`Try a goal ${when}`}
            aria-valuetext={shownGoal == null ? "No goal set" : formatPlayerUtr(shownGoal)}
            aria-describedby="plan-goal-help"
            className="mt-3 h-11 w-full cursor-pointer accent-grass focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:h-8"
          />
          <div className="flex justify-between text-[13px] text-stone">
            <Num>{formatPlayerUtr(sliderFrom)}</Num>
            <Num>{formatPlayerUtr(sliderTo)}</Num>
          </div>
        </>
      )}

      <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-5 gap-y-3 border-t border-line pt-4 sm:grid-cols-3">
        {numbers.map((n) => (
          <div key={n.label} className="min-w-0">
            <dt className="text-[13px] text-stone">{n.label}</dt>
            <dd className="mt-0.5 text-[15px] font-semibold text-ink">
              <NumText text={n.value} />
            </dd>
          </div>
        ))}
      </dl>

      {teamsLine && (
        <p className={cn("mt-3 text-sm", previewing ? "text-stone" : "font-medium text-ink")} data-goal-teams>
          <NumText text={teamsLine} />
        </p>
      )}

      {editable && (
        <>
          <p id="plan-goal-help" className="mt-3 text-[13px] text-stone">
            {previewing ? "Not saved yet. The chart, the checkpoints and the pace card show this goal." : "Move the slider to see a different goal. Nothing is saved until you press Save goal."}
          </p>
          {previewing && shownGoal != null && (
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <SeededButton type="button" loading={saving} onClick={() => void save()}>
                Save goal
              </SeededButton>
              <button
                type="button"
                onClick={() => {
                  setError("");
                  onPreview(null);
                  sliderRef.current?.focus();
                }}
                disabled={saving}
                className="rounded text-sm font-semibold text-grass underline underline-offset-2 hover:text-grass-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-50"
              >
                Reset
              </button>
            </div>
          )}
          {error && (
            <p role="alert" className="mt-2 text-[13px] text-error">
              {error}
            </p>
          )}
        </>
      )}
    </section>
  );
}

function StepButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled: boolean;
  children: React.ReactNode;
}) {
  return (
    <SeededButton type="button" variant="secondary" aria-label={label} onClick={onClick} disabled={disabled} className="h-11 w-11 px-0 text-xl">
      {children}
    </SeededButton>
  );
}
