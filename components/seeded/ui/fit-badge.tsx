import { Check, HelpCircle, Lock, Minus, Target, TrendingUp, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { GOOD_MATCH_GAP_UTR, SCHOOL_FIT_BAND_LABEL, STRETCH_GAP_UTR, type SchoolFitBand } from "@/lib/school-fit";
import { PILL_BASE } from "./pill";
import { FIT_ESTIMATE_SENTENCE } from "@/lib/fit-copy";

// THE fit pill. Every Safe bet / Good match / Stretch / Long shot on the site
// (internally likely / target / reach / out-of-range)
// — and the two non-band states, "No UTR yet" and "Locked" — is drawn here,
// or reads its label, colour and icon from here (the schools filter chips,
// the onboarding report tabs, the landing calculator's count tiles).
// lib/fit-pill-single-source.test.ts fails the build if another file grows
// its own band→label or band→colour table, or writes a band label as a pill.
//
// The words follow the rule the code applies (lib/school-fit.ts
// classifySchoolFit), not the other way round. One comparison: the rating
// fit is judged on against the team average shown on the school's row — a
// hand-checked roster's exact average, or our estimate for every other team
// (Niran, 2026-11-30). At or above it = Safe bet; up to GOOD_MATCH_GAP_UTR
// (0.5) below = Good match; more than that and up to STRETCH_GAP_UTR (1.5)
// below = Stretch; more = Long shot. The same rule for every team and for
// every rating — the Plan UTR, the estimate, today's. FIT_TEAM_AVERAGE_RULE
// says where the team average comes from. A label is never a percent.

export type FitBand = "reach" | "target" | "likely" | "out-of-range" | "unverified";
/** What a pill can show: a band, or "locked" — the player HAS a rating the
 *  family's plan hides (final-check B8: "No UTR yet" said it was missing). */
export type FitPillState = FitBand | "locked";

/** The one order the four fit labels are listed in, best first: Safe bet,
 *  Good match, Stretch, Long shot (Niran, 2026-11-30, D7). Filter pills, tabs
 *  and count tiles all read it, so none runs Stretch first. */
export const FIT_BAND_ORDER = ["likely", "target", "reach", "out-of-range"] as const;

export const FIT_BAND_LABEL: Record<FitPillState, string> = {
  ...SCHOOL_FIT_BAND_LABEL,
  // The band explainSchoolFit returns when there is no UTR to compare —
  // said as what it is (design system v2 rule 3/4), not "Unverified".
  unverified: "No UTR yet",
  locked: "Locked — Family plan",
};

/** Each label as a counted noun, one and many: "1 Good match", "26 Good
 *  matches" (the homepage card's counts sentence). */
export const FIT_BAND_LABEL_COUNTED: Record<SchoolFitBand, { one: string; many: string }> = {
  likely: { one: SCHOOL_FIT_BAND_LABEL.likely, many: "Safe bets" },
  target: { one: SCHOOL_FIT_BAND_LABEL.target, many: "Good matches" },
  reach: { one: SCHOOL_FIT_BAND_LABEL.reach, many: "Stretches" },
  "out-of-range": { one: SCHOOL_FIT_BAND_LABEL["out-of-range"], many: "Long shots" },
};

/** THE rule behind each label, in one sentence, worded to classifySchoolFit:
 *  the same rule for every rating fit is judged on, so the only word that
 *  changes is the rating's name. Nothing projected enters it. */
function fitBandRules(rating: string): Record<SchoolFitBand, string> {
  const good = GOOD_MATCH_GAP_UTR.toFixed(1);
  const stretch = STRETCH_GAP_UTR.toFixed(1);
  return {
    likely: `${rating} is at or above the team average.`,
    target: `${rating} is below the team average by ${good} or less.`,
    reach: `${rating} is below the team average by more than ${good}, up to ${stretch}.`,
    "out-of-range": `${rating} is more than ${stretch} below the team average.`,
  };
}

/** The rule behind each state, in one sentence: the pill's tooltip and the
 *  methodology legend both read it. */
export const FIT_BAND_RULE: Record<FitPillState, string> = {
  ...fitBandRules("Your rating"),
  unverified: "No rating logged yet, so there is nothing to compare with the team average.",
  locked: "The player has a rating; this plan hides it. The Family plan shows how they fit.",
};

/** The same rule, naming the rating when fit was judged on the player's Plan
 *  UTR (the pill's `plan` tooltip). */
export const FIT_BAND_RULE_PLAN: Record<SchoolFitBand, string> = fitBandRules("Your plan UTR");

/** Said on every label for a team whose roster has not been checked: its
 *  team average is our estimate (Niran, 2026-11-29). One sentence,
 *  shared with the expanded row (lib/fit-copy.ts). */
const FIT_ESTIMATE_NOTE = FIT_ESTIMATE_SENTENCE;

/** The pill's words for an estimated team: "Good match est." */
export const FIT_ESTIMATE_SUFFIX = "est.";

/** The pill's tooltip: the rule (the plan's when fit was judged on the plan),
 *  plus the estimate note for an unchecked team. */
export function fitBadgeTitle(band: FitPillState, opts: { plan?: boolean; estimated?: boolean } = {}): string {
  const isBand = band !== "unverified" && band !== "locked";
  const rule = opts.plan && isBand ? FIT_BAND_RULE_PLAN[band] : FIT_BAND_RULE[band];
  return opts.estimated && isBand ? `${rule} ${FIT_ESTIMATE_NOTE}` : rule;
}

/** What "the team average" is (methodology section 2). Two sources: a
 *  hand-checked official roster's exact average, and our estimate for every
 *  other team. Changed in the same commit as FIT_BAND_RULE. */
export const FIT_TEAM_AVERAGE_RULE =
  "The team average is the number on the school's row. Where a team's official roster has been hand-checked against each player's UTR profile (the school says “Roster checked” and the date), it is the exact average of the reliable singles ratings, “Team avg”. Every other team's is our estimate from section 1, “Team est.”: entered by hand, with no published source or check date, and its label says “est.”.";

// Pixel-exact to DesignSystem.dc.html's ".chip" base + fit-band colors.
export const FIT_BAND_TONE: Record<FitPillState, string> = {
  reach: "bg-[rgb(var(--c-clay-tint-bg))] text-[rgb(var(--c-clay-tint-text))] border-[rgb(var(--c-clay-tint-border))]",
  target: "bg-grass-50 text-grass border-grass-100",
  likely: "bg-[rgb(var(--c-sage-tint-bg))] text-[rgb(var(--c-sage-tint-text))] border-[rgb(var(--c-sage-tint-border))]",
  "out-of-range": "bg-card text-stone border-line",
  unverified: "bg-card text-stone border-line border-dashed",
  locked: "bg-card text-stone border-line border-dashed",
};

/** The pill's text colour alone, for a fit icon beside plain text (the
 *  homepage counts sentence): the same colour as the band's pill. */
export const FIT_BAND_ICON_TONE: Record<SchoolFitBand, string> = {
  reach: "text-[rgb(var(--c-clay-tint-text))]",
  target: "text-grass",
  likely: "text-[rgb(var(--c-sage-tint-text))]",
  "out-of-range": "text-stone",
};

// Design polish round 1 (Figma 04b Fit band badges v2): an icon per band so
// it reads at a glance. Reach was an up-right arrow, the near-universal
// "opens a link" icon on a pill that is not a link (2026-11-22 clickable
// audit) — it is a rising line now. Locked is a padlock, not a question
// mark: nothing is unknown, it is hidden.
export const FIT_BAND_ICON: Record<FitPillState, LucideIcon> = {
  likely: Check,
  target: Target,
  reach: TrendingUp,
  "out-of-range": Minus,
  unverified: HelpCircle,
  locked: Lock,
};

export function FitBandIcon({ band, className }: { band: FitPillState; className?: string }) {
  const Icon = FIT_BAND_ICON[band];
  return <Icon className={cn("h-3.5 w-3.5 shrink-0", className)} strokeWidth={2.25} aria-hidden />;
}

export function FitBadge({
  band,
  className,
  plan = false,
  estimated = false,
}: {
  band: FitPillState;
  className?: string;
  /** Fit was judged on the player's Plan UTR: the tooltip says the plan rule. */
  plan?: boolean;
  /** The team's roster is not checked (no `utrRange`): the label is based on
   *  our estimate of its average, and says so (Niran, 2026-11-29). */
  estimated?: boolean;
}) {
  const isBand = band !== "unverified" && band !== "locked";
  const showEstimate = estimated && isBand;
  return (
    <span
      title={fitBadgeTitle(band, { plan, estimated })}
      className={cn(
        PILL_BASE,
        FIT_BAND_TONE[band],
        className
      )}
    >
      <FitBandIcon band={band} />
      {FIT_BAND_LABEL[band]}
      {showEstimate && (
        <>
          <span aria-hidden className="font-normal opacity-80">{FIT_ESTIMATE_SUFFIX}</span>
          <span className="sr-only">, based on an estimate</span>
        </>
      )}
    </span>
  );
}
