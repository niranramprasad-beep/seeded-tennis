// The roster page sections (migration 054, Niran's decision 2026-11-22):
// the official roster by name and the coaching staff, from the owner's sheet.
// Every number and every address shows where it came from and when.
// No hooks: renders inside the client school page and on the server alike.

import { ROSTER_COMING_SOON } from "@/lib/catalog/power6";
import { ExternalLink, Mail } from "lucide-react";
import { formatIsoDate } from "@/lib/catalog/programs";
import type { ProgramRosterPage, RosterPlayer, StaffMember } from "@/lib/db/roster";
import { cn, plural } from "@/lib/utils";
import { seededCardPad, seededPanelHeading } from "@/components/seeded/ui/heading";
import { EmptyCell, NumText } from "@/components/seeded/ui/num";

function newestDate(dates: string[]): string | null {
  return dates.length ? [...dates].sort().at(-1)! : null;
}

// A college player's rating shows as its whole-number band only — "12.xx",
// never the exact number (Niran, 2026-11-27). The band arrives already cut
// on the server (lib/db/roster.ts toRosterPlayer), so the exact rating is
// not in the page source either. The icon button beside it opens the
// player's own UTR profile in a new tab. No rating → the cell is empty: a
// "Not tracked" placeholder is no longer printed per row.
function UtrCell({ p }: { p: RosterPlayer }) {
  if (p.utrWhole === null || !p.utrProfileUrl) return <EmptyCell />;
  return (
    <span className="inline-flex items-center gap-1.5">
      {/* A fixed slot for the number, so every row's profile icon sits at
          the same x; "not reliable" follows the icon (docs/LAYOUT_RULES.md). */}
      <span
        className={cn("w-[3.25rem] tabular-nums", p.utrReliable ? "text-ink" : "text-stone")}
        title={p.utrReliable ? "Reliable singles UTR, shown as its whole number" : "A rating UTR marks as not yet reliable, shown as its whole number"}
      >
        {p.utrWhole}.xx
      </span>
      <a
        href={p.utrProfileUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open ${p.name}'s UTR profile (opens in a new tab)`}
        title="Open UTR profile"
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-stone hover:bg-subtle-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus sm:h-7 sm:w-7"
      >
        <ExternalLink className="h-3.5 w-3.5" aria-hidden />
      </a>
      {p.utrReliable ? null : <span className="text-xs text-stone">not reliable</span>}
    </span>
  );
}

/** Where the roster would be, for a team that has a lineup average and no
 *  checked roster yet (lib/catalog/power6.ts). Says only what is true: the
 *  number is there, the roster is not. */
export function RosterComingSoon() {
  return (
    <section aria-labelledby="roster-heading" className={cn("mt-5 rounded-card border border-line bg-card", seededCardPad)}>
      <h2 id="roster-heading" className={seededPanelHeading}>
        Roster
      </h2>
      <p className="mt-2 text-sm text-stone">
        {ROSTER_COMING_SOON}. This team&apos;s lineup average comes from its UTR team page; its official roster has not
        been checked yet.
      </p>
    </section>
  );
}

export function SchoolRosterCard({
  page,
  rosterUrl,
  seasonLabel = "2026-27",
}: {
  page: ProgramRosterPage;
  rosterUrl?: string | null;
  seasonLabel?: string;
}) {
  if (page.players.length === 0) return null;
  const read = newestDate(page.players.map((p) => p.readDate));
  const reliable = page.players.filter((p) => p.utrReliable).length;
  return (
    <section aria-labelledby="roster-heading" className={cn("mt-5 rounded-card border border-line bg-card", seededCardPad)}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="roster-heading" className={seededPanelHeading}>
          <NumText text={`Roster · ${seasonLabel}`} />
        </h2>
        <p className="text-sm text-stone">
          <NumText text={`${plural(page.players.length, "player", "players")} · ${reliable} with a reliable UTR`} />
        </p>
      </div>

      <div className="mt-4 hidden grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-3 border-b border-line pb-2 text-xs font-semibold uppercase tracking-[0.06em] text-stone sm:grid">
        <span>Player</span>
        <span>Class</span>
        <span>Singles UTR</span>
      </div>
      <ul>
        {page.players.map((p) => (
          <li
            key={p.name}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 border-b border-line py-2.5 text-sm last:border-b-0 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]"
          >
            <span className="min-w-0 truncate font-medium text-ink">{p.name}</span>
            {/* An untracked class is left out, not printed as "Not tracked". */}
            <span className="text-right text-stone sm:order-none sm:text-left">
              {p.classLabel}
              {p.gradYear ? (
                <>
                  {p.classLabel ? " · " : ""}
                  <span className="tabular-nums">{p.gradYear}</span>
                </>
              ) : null}
            </span>
            <span className="col-span-2 sm:order-none sm:col-span-1">
              <UtrCell p={p} />
            </span>
          </li>
        ))}
      </ul>

      <p className="mt-3 text-[13px] text-stone">
        From the program&apos;s official {seasonLabel} roster
        {rosterUrl ? (
          <>
            {" ("}
            <a href={rosterUrl} target="_blank" rel="noopener noreferrer" className="underline">
              roster page
            </a>
            {")"}
          </>
        ) : null}
        , each rating read from the player&apos;s UTR profile
        {read ? ` on ${formatIsoDate(read)}` : ""} and shown as its whole number (12.xx). The icon opens a player&apos;s
        profile. Ratings UTR marks as not yet reliable are shown but don&apos;t count toward the team range. Rosters
        change; this is a snapshot.
      </p>
    </section>
  );
}

export function SchoolStaffList({ staff }: { staff: StaffMember[] }) {
  if (staff.length === 0) return null;
  const sources = [...new Map(staff.map((s) => [s.sourceUrl, s.readDate])).entries()];
  return (
    <div className="mt-3 text-sm">
      {/* Name, title and address in three columns on desktop, like the
          roster under it; stacked on phones. */}
      <ul>
        {staff.map((s) => (
          <li
            key={s.name}
            className="grid gap-x-3 gap-y-0.5 border-b border-line py-2.5 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1.2fr)] sm:items-center"
          >
            <span className={cn("min-w-0 text-ink", s.isHead ? "font-semibold" : "font-medium")}>{s.name}</span>
            {s.title ? <span className="min-w-0 text-stone">{s.title}</span> : <EmptyCell />}
            {s.email ? (
              <a href={`mailto:${s.email}`} className="inline-flex min-w-0 items-center gap-1.5 text-grass underline-offset-2 hover:underline">
                <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="truncate">{s.email}</span>
              </a>
            ) : (
              <EmptyCell label="No published address" />
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[13px] text-stone">
        As listed on the school&apos;s official{" "}
        {sources.map(([url, date], i) => (
          <span key={url}>
            {i > 0 ? " and " : null}
            <a href={url} target="_blank" rel="noopener noreferrer" className="underline">
              staff page
            </a>{" "}
            ({formatIsoDate(date)})
          </span>
        ))}
        . Only addresses the school publishes are shown.
      </p>
    </div>
  );
}
