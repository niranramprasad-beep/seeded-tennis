import type { RecruitingTimeUtr } from "@/lib/fit";
import { projectionTargetLabel } from "@/lib/fit";
import { EARLY_DECISION_NOTE } from "@/lib/config/growth";
import { DataNote } from "@/components/seeded/ui/data-note";
import { FitKey } from "@/components/seeded/ui/fit-key";
import { NumText } from "@/components/seeded/ui/num";
import { recruitingUtrLine } from "@/lib/fit-copy";
import { PROJECTION_NOTE } from "@/lib/projection-rule";

/** The line a senior sees once the target date has passed (Niran,
 * 2026-12-12). */
export const COACHES_DECIDING_NOTE = "Coaches are deciding now, so fit uses today's UTR.";

/**
 * THE note under fit labels, on every screen that shows them (Niran,
 * 2026-12-14). Three things, always in this order:
 *   1. the player's number, said one way everywhere: "Recruiting UTR 10.9
 *      (10.00 today)", and where it comes from (a projection to the summer
 *      before senior year; once that summer has begun, today's rating);
 *   2. the rating-only line (FIT_RATING_ONLY_NOTE);
 *   3. "What the labels mean", one tap away (FitKey).
 * Renders nothing without a rating: no rating, no labels.
 */
export function ProjectionNote({
  utr,
  today,
  who,
  className,
  after,
  withEarlyDecisionNote = false,
  withKey = true,
}: {
  utr: RecruitingTimeUtr | null | undefined;
  /** Today's real rating (the "(10.00 today)" part), or null when the
   *  screen does not have it. */
  today?: number | null;
  /** "Avery" on a parent's screen; omitted means "your". */
  who?: string | null;
  className?: string;
  /** A second short sentence about the same card's data, so the card still
   *  carries ONE note (rule 2) — e.g. the team-range caveat under a table. */
  after?: string;
  /**
   * Adds "Top D1 programs often decide earlier, during junior year." ONE
   * screen passes this: the /schools list (C16, 2026-11-18).
   */
  withEarlyDecisionNote?: boolean;
  /** Off where the screen already shows the label meanings itself. */
  withKey?: boolean;
}) {
  if (!utr) return null;
  const whose = who ? `${who}'s` : "Your";
  const line = recruitingUtrLine(utr, today);
  const source = utr.targetPassed
    ? COACHES_DECIDING_NOTE
    : utr.isProjected
      ? `${whose} projected UTR for ${projectionTargetLabel(utr.year)}, the summer before senior year. ${PROJECTION_NOTE}`
      : `${whose} UTR today: nothing is projected.`;
  return (
    <div className={className}>
      <DataNote>
        <strong className="font-semibold text-ink">
          <NumText text={line} />
        </strong>
        . {source}
        {withEarlyDecisionNote && utr.isProjected && !utr.targetPassed ? ` ${EARLY_DECISION_NOTE}` : null}
        {after ? ` ${after}` : null}
      </DataNote>
      {withKey && <FitKey who={who} className="mt-1 pl-[22px]" />}
    </div>
  );
}

/** "You (est. summer 2030)" / "Avery (est. summer 2030)" — the label beside a
 *  projected number on a range bar, so it is never read as today's. */
export function projectedYouLabel(utr: RecruitingTimeUtr | null | undefined, who?: string | null): string {
  const name = who ?? "You";
  return utr?.isProjected ? `${name} (est. ${projectionTargetLabel(utr.year)})` : name;
}
