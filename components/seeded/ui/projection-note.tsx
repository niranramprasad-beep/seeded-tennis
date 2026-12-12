import type { RecruitingTimeUtr } from "@/lib/fit";
import { projectionTargetLabel } from "@/lib/fit";
import { EARLY_DECISION_NOTE } from "@/lib/config/growth";
import { DataNote, EstimateChip } from "@/components/seeded/ui/data-note";
import { formatUtrEstimate } from "@/lib/utils";
import { PROJECTION_NOTE } from "@/lib/projection-rule";

/** The line a senior sees once the target date has passed (Niran,
 * 2026-12-12). */
export const COACHES_DECIDING_NOTE = "Coaches are deciding now, so fit uses today's UTR.";

/**
 * The one sentence every screen shows beside fit labels judged on the
 * EXPECTED number rather than today's: which number, for when. Once the
 * target date (August 1 of the summer before senior year) has passed, the
 * labels are today's rating and the note says coaches are deciding now.
 * Renders nothing otherwise.
 */
export function ProjectionNote({
  utr,
  who,
  className,
  after,
  withEarlyDecisionNote = false,
}: {
  utr: RecruitingTimeUtr | null | undefined;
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
}) {
  const whose = who ? `${who}'s` : "your";
  if (utr?.targetPassed) {
    return (
      <DataNote className={className}>
        {COACHES_DECIDING_NOTE}
        {after ? ` ${after}` : null}
      </DataNote>
    );
  }
  if (!utr?.isProjected) return null;
  // Design system v2, rule 2: one calm data note — the dashed Estimate
  // chip, one sentence, and "About our data".
  return (
    <DataNote className={className}>
      {/* -my-1: the 24px pill sits in a 13px line without stretching it. */}
      <EstimateChip className="-my-1 mr-1.5" />
      Fit uses {whose} expected UTR for {projectionTargetLabel(utr.year)}, the summer before senior year:{" "}
      <span className="tabular-nums text-ink">{formatUtrEstimate(utr.value)}</span>. {PROJECTION_NOTE}
      {withEarlyDecisionNote ? ` ${EARLY_DECISION_NOTE}` : null}
      {after ? ` ${after}` : null}
    </DataNote>
  );
}

/** "You (est. summer 2030)" / "Avery (est. summer 2030)" — the label beside a
 *  projected number on a range bar, so it is never read as today's. */
export function projectedYouLabel(utr: RecruitingTimeUtr | null | undefined, who?: string | null): string {
  const name = who ?? "You";
  return utr?.isProjected ? `${name} (est. ${projectionTargetLabel(utr.year)})` : name;
}
