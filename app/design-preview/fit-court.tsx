import type { CSSProperties } from "react";
import { FIT_BAND_SOLID } from "@/components/seeded/ui/fit-badge";
import { HERO_SCALE_ORDER, type HeroScale } from "@/lib/landing-fit";
import { SCHOOL_FIT_BAND_LABEL, SCHOOL_FIT_BAND_MEANING, type SchoolFitBand } from "@/lib/school-fit";
import { cn } from "@/lib/utils";
import styles from "./preview.module.css";

// The fit scale of the "Baseline" direction, drawn the way a court is: four
// coloured zones bounded by white lines, a heavier baseline under them with a
// mark at every whole UTR, and the player as the lime centre mark. One
// component for both screens, so the hero and the school page cannot draw
// two different scales. It only draws: every position and count is worked
// out by lib/landing-fit.ts heroScale() and passed in.

const pct = (fraction: number) => `${(fraction * 100).toFixed(3)}%`;

/** A second mark on the line: one team's own number. */
export interface CourtTeamMark {
  /** Where the team's number sits, as a fraction of the line (0 to 1). */
  at: number;
  /** "Arizona State 13.24": the team's short name and its number as printed. */
  label: string;
}

/** One entry under the line, in the line's own left-to-right order. */
export interface CourtKeyEntry {
  band: SchoolFitBand;
  /** The large figure over the label (the hero's count). Left out on the
   *  school screen, which counts nothing. */
  figure?: string;
  /** True for the label the player has at the team on screen. */
  you?: boolean;
  /** What the label means, under its name. Left out where the screen has
   *  already said it for the one label that applies. */
  meaning?: boolean;
}

export function FitCourt({
  scale,
  youLabel,
  summary,
  axisLabel,
  team,
  entries,
}: {
  scale: HeroScale;
  /** "You 7.9", from heroMarkerLabel. */
  youLabel: string;
  /** Everything the drawing says, as one sentence for a screen reader. */
  summary: string;
  /** What the line measures, printed once under the numbers. */
  axisLabel: string;
  team?: CourtTeamMark | null;
  entries: CourtKeyEntry[];
}) {
  const bands = HERO_SCALE_ORDER.map((band) => scale.bands.find((b) => b.band === band)).filter(
    (b): b is NonNullable<typeof b> => b != null && b.width > 0
  );
  const marker = scale.marker;
  const off = scale.markerOff;
  const lastTick = scale.ticks.length - 1;

  return (
    <div className={styles.court}>
      <p className="sr-only">{summary}</p>

      <div className={cn(styles.plot, team && styles.plotWithTeam)} aria-hidden>
        {team && (
          <div className={styles.teamPin} style={{ left: pct(team.at) }}>
            <span className={cn(styles.teamLabel, team.at > 0.5 ? styles.teamLabelLeft : styles.teamLabelRight)}>{team.label}</span>
          </div>
        )}

        {marker !== null && (
          <>
            <span
              className={cn(styles.youFlag, off === "below" && styles.youFlagStart, off === "above" && styles.youFlagEnd)}
              style={
                {
                  left: off === "below" ? "0%" : off === "above" ? "100%" : `clamp(var(--you-half), ${pct(marker)}, calc(100% - var(--you-half)))`,
                } as CSSProperties
              }
            >
              {youLabel}
            </span>
            <span className={styles.youPin} style={{ left: pct(marker) }} />
          </>
        )}

        <div className={styles.bar}>
          {bands.map((b, i) => (
            <span
              key={b.band}
              className={cn(styles.zone, i < bands.length - 1 && styles.zoneDivided, FIT_BAND_SOLID[b.band])}
              style={{ left: pct(b.start), width: pct(b.width) }}
            />
          ))}
        </div>
        <div className={styles.baseline} />

        <div className={styles.ticks}>
          {scale.ticks.map((t, i) => (
            <span key={t} className={styles.tick} style={{ left: pct(lastTick === 0 ? 0 : i / lastTick) }}>
              <span className={styles.tickMark} />
              <span className={styles.tickNumber}>{t}</span>
            </span>
          ))}
        </div>
      </div>

      <p className={styles.axisLabel}>{axisLabel}</p>

      <ul className={styles.key}>
        {entries.map((e) => (
          <li key={e.band} className={styles.keyEntry}>
            {e.figure != null && <span className={styles.keyFigure}>{e.figure}</span>}
            <span className={styles.keyName}>
              <span aria-hidden className={cn(styles.swatch, FIT_BAND_SOLID[e.band])} />
              {SCHOOL_FIT_BAND_LABEL[e.band]}
              {e.you && <span className={styles.youChip}>You</span>}
            </span>
            {e.meaning && <span className={styles.keyMeaning}>{SCHOOL_FIT_BAND_MEANING[e.band]}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
