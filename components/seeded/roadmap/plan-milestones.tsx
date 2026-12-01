import { Flag } from "lucide-react";
import type { PlanCheckpoint } from "@/lib/fit";
import { PILL_BASE } from "@/components/seeded/ui/pill";
import { cn, formatPlayerUtr } from "@/lib/utils";

/**
 * The milestone track on /plan (Niran, 2026-11-30): the quarterly
 * checkpoints from `planCheckpoints` — the same straight line the chart
 * draws, nothing new decided here — shown as a climb. Each milestone is a
 * node on one rail and a step whose height is how far up the climb from
 * today's rating to the plan it sits, so the row reads as a staircase to
 * the plan. The first is marked "Next", the last "Plan" with a flag. Every
 * number is the player's own (today's rating, their plan and the line
 * between), printed exactly; no team number appears here.
 */
export function PlanMilestones({ checkpoints, currentUtr }: { checkpoints: PlanCheckpoint[]; currentUtr: number }) {
  if (checkpoints.length === 0) return null;
  const plan = checkpoints[checkpoints.length - 1].utr;
  const climb = Math.max(0.01, plan - currentUtr);
  const toGo = Math.round((plan - currentUtr) * 100) / 100;

  return (
    <section aria-labelledby="plan-milestones-heading" className="mt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 id="plan-milestones-heading" className="text-[15px] font-semibold text-ink">
          Milestones to <span className="font-mono tabular-nums">{formatPlayerUtr(plan)}</span>
        </h3>
        <p className="text-[13px] text-stone">
          <span className="font-mono tabular-nums">{checkpoints.length}</span> milestones ·{" "}
          <span className="font-mono tabular-nums">+{formatPlayerUtr(toGo)}</span> from today&apos;s{" "}
          <span className="font-mono tabular-nums">{formatPlayerUtr(currentUtr)}</span>
        </p>
      </div>

      <div className="mt-4 overflow-x-auto pb-2">
        <ol className="relative flex w-full min-w-max items-end gap-3" aria-label="UTR milestones to your plan">
          {/* The rail every node sits on. */}
          <span aria-hidden className="pointer-events-none absolute left-4 right-4 top-[7px] h-0.5 rounded-full bg-line" />
          {checkpoints.map((c, i) => {
            const prev = i === 0 ? currentUtr : checkpoints[i - 1].utr;
            const step = Math.round((c.utr - prev) * 100) / 100;
            const frac = Math.min(1, Math.max(0, (c.utr - currentUtr) / climb));
            const next = i === 0 && !c.isPlan;
            return (
              <li key={c.date.getTime()} className="relative flex min-w-[112px] flex-1 flex-col items-stretch">
                {/* The node on the rail: a ring for the next one, filled for
                    the plan, a small dot otherwise. */}
                <span
                  aria-hidden
                  className={cn(
                    "relative z-[1] mx-auto block rounded-full",
                    c.isPlan
                      ? "h-4 w-4 bg-grass ring-4 ring-grass-50"
                      : next
                        ? "h-4 w-4 border-[3px] border-grass bg-card"
                        : "mt-1 h-2 w-2 bg-stone-light"
                  )}
                />
                <div
                  className={cn(
                    "mt-3 flex flex-col overflow-hidden rounded-lg border",
                    c.isPlan ? "border-grass bg-grass-50" : next ? "border-grass bg-card" : "border-line bg-card"
                  )}
                >
                  <div className="flex flex-col gap-1 px-3 pt-2.5">
                    <div className="flex h-6 items-center">
                      {c.isPlan ? (
                        <span className={cn(PILL_BASE, "border-grass bg-grass text-on-primary")}>
                          <Flag className="h-3.5 w-3.5" aria-hidden />
                          Plan
                        </span>
                      ) : next ? (
                        <span className={cn(PILL_BASE, "border-grass bg-card text-grass")}>Next</span>
                      ) : (
                        <span className="text-xs text-stone">By {c.label}</span>
                      )}
                    </div>
                    {(c.isPlan || next) && <span className="text-xs text-stone">By {c.label}</span>}
                    <span
                      className={cn(
                        "font-mono font-semibold tabular-nums text-ink",
                        c.isPlan || next ? "text-[22px] leading-7" : "text-[17px] leading-6"
                      )}
                    >
                      {formatPlayerUtr(c.utr)}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-stone">
                      {step > 0 ? `+${formatPlayerUtr(step)}` : "±0.00"}
                    </span>
                  </div>
                  {/* The step: its height is how far up the climb this
                      milestone sits, so the row rises to the plan. */}
                  <div className="mt-2 flex h-12 items-end px-3 pb-3" aria-hidden>
                    <span
                      className={cn("block w-full rounded-sm", c.isPlan ? "bg-grass" : next ? "bg-grass/70" : "bg-grass/30")}
                      style={{ height: `${Math.round(6 + frac * 30)}px` }}
                    />
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
