"use client";

import { useEffect, useRef, useState } from "react";
import { Pencil } from "lucide-react";
import { planGoalInputError } from "@/lib/fit";
import { SeededButton } from "@/components/seeded/ui/button";
import { cn, formatPlayerUtr, formatTargetUtr, formatUtrEstimate } from "@/lib/utils";

/**
 * "Set your plan UTR" (2026-11-27). It replaced the unlabeled "What if my
 * UTR is ___ by June {year}?" slider on /schools and the goal editor on
 * /plan: ONE stored number (lib/hooks/use-plan-utr.ts), the player's own
 * goal. Since 2026-12-12 it judges no main label (that is the Recruiting UTR,
 * THE public rule); /plan's pace check compares it with the expected number
 * and Schools shows its label on a second line where it differs. Saving it
 * here updates all of them (one SWR key, optimistic).
 *
 * Nothing is saved until the player presses Save: the slider, the box, "Use
 * my estimate" and "Clear" only change the draft, so dragging never rewrites
 * the stored value. The editor is closed until "Change plan UTR" / "Set your
 * plan UTR" opens it (Niran, 2026-11-30).
 * There is no default plan: the Recruiting UTR is OFFERED ("Use my Recruiting UTR"),
 * never applied on its own (PR D, D1).
 */
export function PlanUtrControl({
  planUtr,
  loaded,
  currentUtr,
  estimate,
  seniorSummerYear,
  minUtr = 1,
  maxUtr = 16.5,
  onSave,
  id = "plan-utr",
  className,
  defaultOpen = false,
  onEditorClose,
}: {
  /** The saved Plan UTR, null when none is set, undefined while loading. */
  planUtr: number | null | undefined;
  loaded: boolean;
  /** Today's real rating, or null. A plan must be above it (planGoalInputError). */
  currentUtr: number | null;
  /** The Recruiting UTR for the summer before senior year (THE public rule),
   * offered as a plan. Null without one. */
  estimate: number | null;
  /** The calendar year of the summer before senior year. */
  seniorSummerYear: number;
  minUtr?: number;
  maxUtr?: number;
  onSave: (value: number | null) => Promise<void>;
  id?: string;
  className?: string;
  /** Start with the editor open (/plan's "Change goal" opens it in a
   * dialog). Nothing is saved until Save, as everywhere else. */
  defaultOpen?: boolean;
  /** Called when the editor closes, after Save or Cancel. */
  onEditorClose?: () => void;
}) {
  const saved = planUtr ?? null;
  // A deliberate setting (Niran, 2026-11-30): the card shows the saved plan
  // and one button; the editor opens on that button, and NOTHING changes —
  // not the stored plan, not a label anywhere — until Save. Cancel closes it
  // and keeps the old plan. "Use my estimate" and "Clear" only change the
  // draft.
  const [open, setOpen] = useState(defaultOpen);
  const wasOpen = useRef(defaultOpen);
  useEffect(() => {
    if (wasOpen.current && !open) onEditorClose?.();
    wasOpen.current = open;
  }, [open, onEditorClose]);
  // The player's edit, or null while they have not touched it. Until then
  // the box shows the saved value, DERIVED — it arrives after the first
  // render (SWR) and can change on another screen, and a copy seeded on
  // mount would keep the stale one (the what-if panel's P1-FIT-2 lesson).
  const [edited, setEdited] = useState<string | null>(null);
  // "Clear" in the editor: the draft is "no plan" until Save stores that.
  const [cleared, setCleared] = useState(false);
  const draft = cleared ? "" : (edited ?? (saved != null ? formatPlayerUtr(saved) : ""));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  const when = `by August ${seniorSummerYear}`;
  const draftNum = Number(draft);
  const sliderValue = Number.isFinite(draftNum) && draft !== "" ? Math.min(maxUtr, Math.max(minUtr, draftNum)) : (currentUtr ?? minUtr);
  const unchanged = cleared
    ? saved == null
    : saved != null && draft !== "" && Math.round(draftNum * 100) === Math.round(saved * 100);

  const reset = () => {
    setEdited(null);
    setCleared(false);
    setError("");
  };

  const save = async (value: number | null) => {
    setSaving(true);
    setError("");
    setJustSaved(false);
    try {
      await onSave(value);
      reset();
      setOpen(false);
      setJustSaved(true);
    } catch {
      setError("That didn't save. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const submit = () => {
    if (cleared) {
      void save(null);
      return;
    }
    const problem = planGoalInputError(draftNum, currentUtr);
    if (draft === "" || problem) {
      setError(problem ?? "Enter a UTR between 1.00 and 16.50.");
      return;
    }
    void save(Math.round(draftNum * 100) / 100);
  };

  const edit = (value: string) => {
    setEdited(value);
    setCleared(false);
    setError("");
    setJustSaved(false);
  };

  const openEditor = () => {
    reset();
    setJustSaved(false);
    setOpen(true);
  };

  const cancel = () => {
    reset();
    setOpen(false);
  };

  // A plan needs a real rating to plan from (activePlanUtr ignores one
  // without), and nothing to plan for once the summer before senior year
  // has begun — fit then uses today's rating (verifier HIGH 1 and 3).
  const datePassed = new Date() >= new Date(seniorSummerYear, 7, 1);
  if (currentUtr == null || datePassed) {
    return (
      <div className={cn("rounded-card border border-line bg-card p-[18px]", !loaded && "invisible", className)}>
        <p className="text-[15px] font-semibold text-ink">Set your plan UTR</p>
        <p className="mt-1 text-sm text-stone">
          {datePassed
            ? "The summer before senior year has passed, so coaches are deciding now on your UTR today. There's no goal date left to aim for."
            : "Log your UTR first. Your plan UTR is the rating you're aiming for from there."}
        </p>
        {/* A plan saved earlier stays clearable, though it is no longer in use. */}
        {saved != null ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-stone">
            <span>
              Saved: <span className="font-mono tabular-nums text-ink">{formatPlayerUtr(saved)}</span> (not in use)
            </span>
            <SeededButton variant="secondary" onClick={() => void save(null)} disabled={saving}>
              Clear
            </SeededButton>
          </div>
        ) : null}
      </div>
    );
  }
  // A saved plan today's rating has reached is spent.
  const reached = saved != null && Math.round(saved * 100) <= Math.round(currentUtr * 100);

  const canOfferEstimate =
    estimate != null && (saved == null || Math.round(estimate * 100) !== Math.round(saved * 100)) && planGoalInputError(estimate, currentUtr) == null;

  const help = (
    <p id={`${id}-help`} className="mt-1 text-sm text-stone">
      The UTR you&apos;re aiming for {when}, the summer before senior year. Fit labels use your Recruiting UTR;
      where your goal would give a different label, Schools shows it on a second line.
    </p>
  );

  // The resting card: the saved plan as the main thing, one button.
  if (!open) {
    return (
      <div className={cn("rounded-card border border-line bg-card p-[18px]", !loaded && "invisible", className)}>
        {/* With a plan saved, the plan is the card and "Change plan UTR" is
            a small framed button in its top-right corner (Niran,
            2026-11-30). With none, the one primary button sits below. */}
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 text-[15px] font-semibold text-ink" aria-live="polite">
            {saved != null ? (
              <>
                <span className="whitespace-nowrap">
                  Plan UTR <span className="font-mono tabular-nums">{formatPlayerUtr(saved)}</span>
                </span>{" "}
                <span className={cn("font-normal text-stone", !reached && "whitespace-nowrap")}>
                  {reached ? "· reached. Set a higher one." : `· ${when}`}
                </span>
              </>
            ) : (
              "No plan UTR set"
            )}
          </p>
          {saved != null ? (
            <SeededButton
              variant="secondary"
              onClick={openEditor}
              aria-label="Change plan UTR"
              className="-mt-1 shrink-0 gap-1.5 px-3 text-sm sm:min-h-9"
            >
              {/* "Change" on a phone so the plan keeps its line. */}
              <Pencil className="h-3.5 w-3.5" aria-hidden />
              <span className="sm:hidden">Change</span>
              <span className="hidden sm:inline">{"Change plan UTR"}</span>
            </SeededButton>
          ) : null}
        </div>
        {help}
        {saved == null ? (
          <div className="mt-3">
            <SeededButton onClick={openEditor}>{"Set your plan UTR"}</SeededButton>
          </div>
        ) : null}
        {justSaved ? (
          <p role="status" className="mt-2 text-sm text-stone">
            Saved.
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className={cn("rounded-card border border-line bg-card p-[18px]", !loaded && "invisible", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label htmlFor={`${id}-input`} className="text-[15px] font-semibold text-ink">
          {saved != null ? "Change plan UTR" : "Set your plan UTR"}
        </label>
        <span className="text-[13px] text-stone" aria-live="polite">
          {saved != null ? (
            <>
              Saved: <span className="font-mono tabular-nums text-ink">{formatPlayerUtr(saved)}</span> {when}
            </>
          ) : (
            "No plan UTR set"
          )}
        </span>
      </div>
      {help}

      {/* One track: the native slider's own, tinted with accent-color. 44px
          tall for a thumb on a phone (board 23 rule 8). It moves the draft
          only; Save stores it. */}
      <input
        type="range"
        min={minUtr}
        max={maxUtr}
        step={0.05}
        value={sliderValue}
        onChange={(e) => edit(formatPlayerUtr(parseFloat(e.target.value)))}
        aria-label={`Plan UTR ${when}`}
        aria-describedby={`${id}-help`}
        className="mt-3 h-11 w-full cursor-pointer accent-grass sm:h-8"
      />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          id={`${id}-input`}
          type="number"
          inputMode="decimal"
          min={minUtr}
          max={maxUtr}
          step={0.01}
          value={draft}
          placeholder={cleared ? "No plan" : currentUtr != null ? formatPlayerUtr(currentUtr) : "e.g. 10.50"}
          onChange={(e) => edit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") submit();
            if (e.key === "Escape") cancel();
          }}
          aria-describedby={`${id}-help`}
          className="h-11 w-[104px] rounded-md border border-input bg-card px-2 font-mono text-base text-ink focus:outline-none focus:ring-2 focus:ring-focus sm:h-9 sm:text-sm"
        />
        {canOfferEstimate && (
          <SeededButton variant="secondary" onClick={() => edit(formatPlayerUtr(estimate as number))} disabled={saving}>
            {/* One flex child: the button's 8px gap put spaces inside the
                brackets, "( 8.20 )" (Niran, 2026-11-29). */}
            <span>
              Use my Recruiting UTR (<span className="font-mono tabular-nums">{formatUtrEstimate(estimate as number)}</span>)
            </span>
          </SeededButton>
        )}
        {saved != null && (
          <SeededButton
            variant="secondary"
            onClick={() => {
              setCleared(true);
              setEdited(null);
              setError("");
            }}
            disabled={saving || cleared}
          >
            Clear
          </SeededButton>
        )}
      </div>
      {cleared ? (
        <p className="mt-2 text-sm text-stone">Save to remove your plan UTR.</p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <SeededButton onClick={submit} disabled={saving || unchanged}>
          {saving ? "Saving…" : "Save"}
        </SeededButton>
        <SeededButton variant="secondary" onClick={cancel} disabled={saving}>
          Cancel
        </SeededButton>
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
