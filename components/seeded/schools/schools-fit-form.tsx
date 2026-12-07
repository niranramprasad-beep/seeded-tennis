"use client";

import Link from "next/link";
import { getCurrentSchoolYear } from "@/lib/time";

// The Schools page's fit form for a visitor who is not signed in (Niran,
// 2026-12-06). It replaced "Sign in to see your fit.": a UTR and a grad year
// fill the fit column for every row, with THE public projection rule
// (lib/projection-rule.ts, via buildDiagnosticFitReport in the browser).
// Nothing typed here is saved anywhere.

export function schoolsFitGradYears(): number[] {
  const start = getCurrentSchoolYear();
  return Array.from({ length: 6 }, (_, i) => start + i);
}

export function SchoolsFitForm({
  utrText,
  setUtrText,
  gradYear,
  setGradYear,
  invalid,
}: {
  utrText: string;
  setUtrText: (v: string) => void;
  gradYear: number | null;
  setGradYear: (v: number | null) => void;
  /** The typed UTR is not a rating (outside 1–16.5). */
  invalid: boolean;
}) {
  return (
    <div className="flex w-full flex-wrap items-end gap-x-4 gap-y-3">
      <p className="m-0 w-full text-[15px] font-semibold text-ink lg:w-auto lg:flex-1 lg:pb-[11px]">
        Enter your UTR and grad year to see your fit
      </p>
      <label className="flex flex-col gap-1 text-[13px] font-medium text-stone">
        UTR
        <input
          value={utrText}
          onChange={(e) => setUtrText(e.target.value)}
          inputMode="decimal"
          placeholder="e.g. 9.4"
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? "schools-fit-utr-hint" : undefined}
          className="h-11 w-28 rounded-lg border border-input bg-card px-3 text-base text-ink placeholder:text-stone-light"
        />
      </label>
      <label className="flex flex-col gap-1 text-[13px] font-medium text-stone">
        Grad year
        <select
          value={gradYear ?? ""}
          onChange={(e) => setGradYear(e.target.value ? Number(e.target.value) : null)}
          className="h-11 w-32 rounded-lg border border-input bg-card px-2.5 text-base text-ink"
        >
          <option value="">Choose</option>
          {schoolsFitGradYears().map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </label>
      <Link
        href="/login?next=/schools"
        className="inline-flex min-h-11 items-center text-sm font-medium text-grass underline underline-offset-4 hover:text-grass-700"
      >
        Sign in to save schools
      </Link>
      {invalid && (
        <p id="schools-fit-utr-hint" className="m-0 w-full text-[13px] text-stone">
          A UTR is a number from 1 to 16.5.
        </p>
      )}
    </div>
  );
}
