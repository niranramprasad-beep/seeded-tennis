"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy } from "lucide-react";
import type { School } from "@/lib/types";
import { staffDirectorySearchQuery } from "@/lib/db/schools";
import { cn } from "@/lib/utils";

// Where to find a coach's real address, without Seeded pretending to know it.
//
// This used to be a link to https://www.google.com/search?q=… — honest
// about being a search, but it sent a family (often a minor) to a search
// engine from a product page, and the launch brief bans google.com/search
// links outright. It hands over the exact phrase to search for, with a copy
// button, and links nowhere off the site.
//
// What it says is true where it shows (Niran, 2026-11-30, D8). It used to
// tell every reader Seeded kept no coach contacts at all, but since the
// 2026-11-29 import school pages list the published coaching staff for the
// programs the sheet covers. On a school page it shows only when that
// program has no staff listed; on Outreach it says Seeded leaves the To line
// to the player and points to the school page.
export function StaffDirectoryHint({
  school,
  context = "school-page",
  className,
}: {
  school: Pick<School, "name" | "gender" | "slug">;
  /** "school-page": shown in place of a staff list this program doesn't
   *  have. "outreach": beside the draft, for any program. */
  context?: "school-page" | "outreach";
  className?: string;
}) {
  const query = staffDirectorySearchQuery(school);
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard?.writeText(query);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className={cn("text-sm text-stone", className)}>
      <p className="text-[15px]">
        {context === "outreach" ? (
          <>
            Seeded doesn&apos;t fill in the To line. The program&apos;s{" "}
            <Link href={`/schools/${school.slug}`} className="font-semibold text-grass hover:text-grass-700">
              school page
            </Link>{" "}
            lists its published coaching staff where we have it, or search the web for:
          </>
        ) : (
          "We don't list this program's coaching staff yet. To find them, search the web for:"
        )}
      </p>
      <div className="mt-1.5 flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate rounded-md border border-line bg-cream/60 px-2.5 py-1.5 font-mono text-[13px] text-ink">
          {query}
        </span>
        <button
          type="button"
          onClick={copy}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-input bg-card px-3 text-sm font-semibold text-ink transition-colors hover:bg-subtle-hover sm:min-h-9"
          aria-label={copied ? "Search phrase copied" : "Copy search phrase"}
        >
          {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}
