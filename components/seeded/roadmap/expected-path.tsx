import type { ExpectedCheckpoint } from "@/lib/fit";
import type { PaceCheck } from "@/lib/pace-check";
import { formatDate, localDateKey } from "@/lib/time";
import { cn } from "@/lib/utils";

/**
 * The roadmap's one status (lib/pace-check.ts): the status in words, then
 * one sentence. Exactly one of On pace / Close / Needs a faster pace / the
 * expected number with a prompt to set a goal / Coaches are
 * deciding now. The words come from paceCheck; nothing is decided here.
 */
export function RoadmapStatus({ check, className }: { check: PaceCheck; className?: string }) {
  const good = check.status === "on-pace";
  return (
    <div
      role="status"
      // Only good news gets a frame. Every other status is the card's own
      // first lines: a white box inside the white roadmap card said nothing
      // (docs/LAYOUT_RULES.md §10, fewer boxes; 2026-12-14).
      className={cn(good && "rounded-card border border-grass bg-grass-50 p-[18px]", className)}
    >
      <p className="text-lg font-semibold text-ink">{check.title}</p>
      <p className="mt-1 text-sm text-stone">{check.detail}</p>
    </div>
  );
}

/** The heading over the checkpoints, verbatim (Niran, 2026-12-12). */
export const EXPECTED_PATH_LABEL = "Expected path. An estimate, not a promise.";

/**
 * The expected path's checkpoints (lib/fit expectedPath): today, then each
 * August 1 to the summer before senior year, each the public rule's own
 * number to one decimal (today's exactly as logged). The last is the number
 * fit is judged on.
 */
export function ExpectedPathCheckpoints({ checkpoints, className }: { checkpoints: ExpectedCheckpoint[]; className?: string }) {
  // Only today (a senior past the target date, or no rating): the status
  // above already says the number, so there is no path to draw.
  if (checkpoints.length < 2) return null;
  return (
    <section aria-labelledby="expected-path-heading" className={className}>
      <h3 id="expected-path-heading" className="text-[13px] text-stone">
        {EXPECTED_PATH_LABEL}
      </h3>
      <ol className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(112px,1fr))] gap-2.5" aria-label="UTR checkpoints, today to your Recruiting UTR">
        {checkpoints.map((c) => (
          <li
            key={localDateKey(c.date)}
            className={cn(
              "flex flex-col gap-0.5 rounded-lg border px-3 py-2.5",
              c.isFinal ? "border-grass bg-grass-50" : "border-line bg-card"
            )}
          >
            <span className="text-xs text-stone">{c.isToday ? "Today" : formatDate(c.date)}</span>
            <span className="font-mono text-[20px] font-semibold leading-7 tabular-nums text-ink">{c.display}</span>
            {c.isFinal && !c.isToday && <span className="text-xs text-stone">Recruiting UTR · summer before senior year</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}
