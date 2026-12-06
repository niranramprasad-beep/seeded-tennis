"use client";

import { NumText } from "@/components/seeded/ui/num";
import { PILL_COLUMN_WIDTH } from "@/components/seeded/ui/pill";
import Link from "next/link";
import { teamGapPhrase, type ClosestSchoolResult } from "@/lib/school-fit";
import { FitBadge } from "@/components/seeded/ui/fit-badge";
import { StarButton } from "@/components/seeded/ui/star-button";
import { closestSchoolsMeasuredFrom, type JudgingRating } from "@/lib/fit-copy";

interface ClosestSchoolsCardProps {
  results: ClosestSchoolResult[];
  isStarred: (slug: string) => boolean;
  onToggleStar: (slug: string, label: string) => void;
  /** The rating every gap below is measured from — the fit report's
   *  (lib/fit.ts closestSchoolsFromReport) — and which one it is. The card
   *  said "your current UTR" over gaps measured from the summer estimate
   *  (final-check A2). */
  judging: JudgingRating | null;
}

// Point 4 of the redesign spec: the real catalog schools (not just the
// player's current targets) with the smallest gap between the rating fit is
// judged on and the team average on the school's row — lib/fit.ts's
// closestSchoolsFromReport, the same gap every fit label on this page is
// decided by (lib/school-fit.ts fitGap). Each row reuses the same
// star-to-target mechanism as the target list below, so a player can add
// one straight from here.
export function ClosestSchoolsCard({ results, isStarred, onToggleStar, judging }: ClosestSchoolsCardProps) {
  const measuredFrom = closestSchoolsMeasuredFrom(judging);
  if (results.length === 0 || !judging || !measuredFrom) return null;

  return (
    <div className="mt-5 rounded-card border border-line bg-card p-5 sm:p-6">
      <h2 className="text-lg font-semibold text-ink">Closest schools to you</h2>
      <p className="mt-1 text-[15px] text-stone">
        The schools in our catalog whose team average (a checked roster&apos;s, or our estimate)
        is nearest {measuredFrom} —
        whether or not they&apos;re on your target list yet.
      </p>
      <ul className="mt-3.5 flex flex-col gap-2.5 text-sm">
        {results.map(({ school, band }) => (
          // Wraps on a phone: at 320 the gap text and badge squeezed the
          // school's name to 14px ("M…") (C29).
          <li key={school.id} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 border-b border-line pb-2.5 last:border-b-0 last:pb-0">
            <div className="flex min-w-0 flex-1 basis-36 items-center gap-1">
              <StarButton
                starred={isStarred(school.slug)}
                onToggle={() => onToggleStar(school.slug, school.shortName)}
                label={school.shortName}
                className="sm:h-7 sm:w-7"
              />
              <Link href={`/schools/${school.slug}`} className="flex min-h-11 min-w-11 items-center truncate text-ink hover:text-grass sm:block sm:min-h-6 sm:min-w-0 sm:leading-6">
                {school.shortName}
              </Link>
            </div>
            {/* Shrinks and wraps its sentence: the gap sentence ("0.20 below
                the estimated team average of 10.5") is wider than a 390 phone
                beside a pill, and shrink-0 pushed the whole Plan page
                sideways (2026-12-06). */}
            <div className="flex min-w-0 max-w-full items-center gap-2">
              <span className="min-w-0 text-[13px] text-stone">
                <NumText text={teamGapPhrase(judging.utr, school)} />
              </span>
              <FitBadge band={band} plan={judging.basis.kind === "plan"} estimated={!school.utrRange} className={PILL_COLUMN_WIDTH} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
