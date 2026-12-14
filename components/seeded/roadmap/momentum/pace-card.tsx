"use client";

import { useEffect, useRef, useState } from "react";
import { Num, NumText } from "@/components/seeded/ui/num";
import { SeededButton } from "@/components/seeded/ui/button";
import { cn } from "@/lib/utils";
import { PACE_CARD_TITLE, type PaceBar, type PlanPace } from "@/lib/plan-momentum";

// One colour per bar, the same as that line on the chart above.
const BAR_FILL: Record<PaceBar["key"], string> = {
  you: "bg-ink",
  goal: "bg-grass",
  typical: "bg-stone",
};

/** A tap on the confirm button this soon after it appeared is the tail of
 * the tap that opened it, not a second decision. */
const CONFIRM_GUARD_MS = 400;

/**
 * /plan's pace card (Niran, 2026-12-14): one plain sentence, three rates on
 * one scale (You, Goal needs, Typical), and where the player's pace and the
 * typical pace land on the goal date.
 *
 * When the pace lands above the goal the card offers to raise it. The button
 * opens ONE confirm step; the goal is saved only on that second tap, through
 * the page's one save path (`onRaise` is `planGoal.setGoal`). A parent reads
 * the same words and gets no button (`canEditGoal`).
 *
 * Every word and number is handed in from planPace (lib/plan-momentum.ts).
 */
export function PaceCard({
  pace,
  canEditGoal,
  onRaise,
  className,
}: {
  pace: PlanPace;
  /** False for a parent: they cannot change the goal. */
  canEditGoal: boolean;
  /** Saves the new Plan UTR. */
  onRaise: (value: number) => Promise<void>;
  className?: string;
}) {
  const offer = canEditGoal ? pace.raise : null;
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // A different offer (a new rating, a new goal) starts over: a confirm step
  // left open must never save a number the player did not see.
  const offerTo = offer?.to ?? null;
  useEffect(() => {
    setConfirming(false);
    setError("");
  }, [offerTo]);

  // When the confirm step opened. A double tap or a held Enter on the first
  // button must not also press the second: the save needs its own tap.
  const openedAt = useRef(0);
  const openConfirm = () => {
    openedAt.current = Date.now();
    setConfirming(true);
  };

  const raise = async () => {
    if (!offer || saving) return;
    if (Date.now() - openedAt.current < CONFIRM_GUARD_MS) return;
    setSaving(true);
    setError("");
    try {
      await onRaise(offer.to);
      setConfirming(false);
    } catch {
      setError("That didn't save. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="plan-pace-heading" className={cn("rounded-card border border-line bg-card p-5 sm:p-6", className)}>
      <h2 id="plan-pace-heading" className="text-lg font-semibold text-ink">
        {PACE_CARD_TITLE}
      </h2>
      <p className="mt-1 text-[15px] text-ink" data-pace-verdict={pace.verdict}>
        <NumText text={pace.sentence} />
      </p>

      {pace.behindNote && (
        <p className="mt-3 rounded-lg border border-[rgb(var(--c-gold-tint-border))] bg-[rgb(var(--c-gold-tint-bg))] px-3 py-2 text-[15px] text-[rgb(var(--c-gold-tint-text))]">
          <NumText text={pace.behindNote} />
        </p>
      )}

      {offer && !confirming && (
        <SeededButton type="button" variant="secondary" className="mt-4" onClick={openConfirm}>
          <NumText text={offer.label} />
        </SeededButton>
      )}
      {offer && confirming && (
        <div role="group" aria-labelledby="plan-raise-question" className="mt-4 rounded-lg bg-grass-50 p-4">
          <p id="plan-raise-question" className="text-[15px] font-semibold text-ink">
            <NumText text={offer.confirm} />
          </p>
          <p className="mt-1 text-[13px] text-stone">{offer.confirmNote}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <SeededButton type="button" autoFocus loading={saving} onClick={() => void raise()}>
              <NumText text={offer.label} />
            </SeededButton>
            <SeededButton type="button" variant="secondary" disabled={saving} onClick={() => setConfirming(false)}>
              <NumText text={offer.keepLabel} />
            </SeededButton>
          </div>
          {error && (
            <p role="alert" className="mt-2 text-[13px] text-error">
              {error}
            </p>
          )}
        </div>
      )}
      {/* About raising the goal: a parent cannot, so they are not told how. */}
      {canEditGoal && pace.raiseNote && (
        <p className="mt-3 text-[13px] text-stone">
          <NumText text={pace.raiseNote} />
        </p>
      )}

      <dl className="mt-5 space-y-3">
        {pace.bars.map((bar) => (
          <div key={bar.key} className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-1.5">
            <dt className="text-[13px] text-stone">{bar.label}</dt>
            <dd className="text-right text-[15px] font-semibold text-ink">
              <Num>{bar.value}</Num>
            </dd>
            <dd aria-hidden className="col-span-2 h-2.5 overflow-hidden rounded-full bg-line">
              <span className={cn("block h-full rounded-full", BAR_FILL[bar.key])} style={{ width: `${Math.round(bar.fraction * 1000) / 10}%` }} />
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-[13px] text-stone">{pace.barsNote}</p>

      <dl className="mt-5 grid grid-cols-2 gap-x-6 border-t border-line pt-4">
        {pace.landings.map((n) => (
          <div key={n.label}>
            <dt className="text-[13px] text-stone">{n.label}</dt>
            <dd className="mt-0.5 text-2xl font-semibold leading-8 text-ink">
              <Num>{n.value}</Num>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[13px] text-stone">
        <NumText text={pace.landingsNote} />
      </p>
    </section>
  );
}
