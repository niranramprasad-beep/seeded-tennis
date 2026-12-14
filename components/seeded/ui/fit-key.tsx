import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { FIT_RATING_ONLY_NOTE, fitBandMeaning, type SchoolFitBand } from "@/lib/school-fit";
import { FIT_BAND_ICON_TONE, FIT_BAND_LABEL, FIT_BAND_ORDER, FitBandIcon } from "./fit-badge";

// What a fit label means, where a person can see it (Niran, 2026-12-14):
// "Wherever a fit label shows, its meaning is visible nearby or on tap."
// Two pieces, both reading the one copy of the words (lib/school-fit.ts):
//   <FitMeaning>  one label's meaning, as a line beside that label.
//   <FitKey>      the one small rating-only line (FIT_RATING_ONLY_NOTE) and, one
//                 tap away, all four labels with their meanings. One per
//                 screen that lists labels.

/** One label's meaning, as the line under or beside that label. */
export function FitMeaning({
  band,
  who,
  className,
}: {
  band: SchoolFitBand;
  /** "Avery" on a parent's screen; omitted means "you". */
  who?: string | null;
  className?: string;
}) {
  return <p className={cn("m-0 text-[13px] leading-relaxed text-stone", className)}>{fitBandMeaning(band, who)}</p>;
}

/** The label list alone: the label, then what it means. */
export function FitMeaningList({ who, className }: { who?: string | null; className?: string }) {
  return (
    <dl className={cn("m-0 grid gap-y-1.5 text-[13px] leading-relaxed sm:grid-cols-[auto_1fr] sm:gap-x-4", className)}>
      {FIT_BAND_ORDER.map((band) => (
        <div key={band} className="contents">
          <dt className={cn("flex items-center gap-1.5 whitespace-nowrap font-semibold", FIT_BAND_ICON_TONE[band])}>
            <FitBandIcon band={band} />
            <span className="text-ink">{FIT_BAND_LABEL[band]}</span>
          </dt>
          <dd className="m-0 text-stone max-sm:mb-1 max-sm:pl-5">{fitBandMeaning(band, who)}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The fit footnote: the rating-only line, always visible, and "What the
 * labels mean", one tap away. `open` shows the list without a tap (the
 * methodology page, a school page with room for it).
 */
export function FitKey({
  who,
  className,
  open = false,
}: {
  who?: string | null;
  className?: string;
  open?: boolean;
}) {
  return (
    <div className={cn("text-[13px] leading-relaxed text-stone", className)} data-fit-key>
      <p className="m-0">{FIT_RATING_ONLY_NOTE}</p>
      <details className="group" open={open || undefined}>
        <summary
          className={cn(
            // 44px to tap on a phone; a text link's height with a pointer.
            "inline-flex min-h-11 cursor-pointer list-none items-center gap-1 font-semibold underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-7 [&::-webkit-details-marker]:hidden",
            "text-grass"
          )}
        >
          What the labels mean
          <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <FitMeaningList who={who} className="pb-1 pt-1" />
      </details>
    </div>
  );
}
