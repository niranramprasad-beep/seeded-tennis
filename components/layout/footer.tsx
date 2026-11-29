"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SUPPORT_EMAIL } from "@/lib/config/contact";
import { cn } from "@/lib/utils";
import { SeededMark } from "@/components/seeded/icons";

/**
 * Design system v2's ONE slim footer (docs/DESIGN_MOCKUP_SPEC_V2.md, shared
 * parts): Seeded · How we calculate fit · Privacy · Terms · support@. It is
 * rendered once, by AppShell, on every route — pages never render their own.
 *
 * Before this there were three footers: a four-column one on six marketing
 * pages, a minimal one on the homepage only, and nothing at all on
 * /methodology, /privacy, /terms, /contact, the auth pages and the app.
 */
// Pages whose content column is the 1200px marketing one (the public nav's
// width). Every other page a signed-in user sees inside the sidebar shell
// uses `max-w-content container-px`, and the footer follows that column.
const MARKETING_COLUMN_ROUTES = ["/", "/parents", "/how-it-works", "/methodology", "/onboarding", "/sample-report"];

export function Footer({ inApp = false }: { inApp?: boolean } = {}) {
  const pathname = usePathname() ?? "/";
  // PR-POLISH (2026-11-20): inside the app the footer used the marketing
  // column (1200px, 24px padding) while every app page uses max-w-content +
  // container-px, so at 1440 the footer text started ~17px left of the
  // content and its rule ran the full width of the window. It now sits in
  // the same column as the page above it, rule included.
  const appColumn = inApp && !MARKETING_COLUMN_ROUTES.includes(pathname);
  const linkClass =
    "inline-flex min-h-11 items-center text-stone underline-offset-2 transition-colors hover:text-ink hover:underline sm:min-h-6";
  return (
    <footer className={appColumn ? "mx-auto max-w-content container-px" : "border-t border-line"}>
      <div
        className={cn(
          // Phones wrap the links into rows instead of a 300px stack of one
          // link per line (docs/LAYOUT_RULES.md); each keeps its 44px tap.
          "flex flex-row flex-wrap items-center gap-x-5 gap-y-0 py-6 text-sm sm:gap-x-6",
          appColumn ? "border-t border-line" : "mx-auto max-w-[1200px] px-6"
        )}
      >
        <Link href="/" className="inline-flex min-h-11 w-full items-center gap-2 font-seeded font-semibold text-ink sm:mr-auto sm:min-h-6 sm:w-auto">
          <SeededMark size={18} className="shrink-0" />
          Seeded
        </Link>
        <Link href="/methodology" className={linkClass}>
          How we calculate fit
        </Link>
        <Link href="/privacy" className={linkClass}>
          Privacy
        </Link>
        <Link href="/terms" className={linkClass}>
          Terms
        </Link>
        <a href={`mailto:${SUPPORT_EMAIL}`} className={cn(linkClass, "break-all")}>
          {SUPPORT_EMAIL}
        </a>
        {/* 23 Nov consult: a copyright line with the year. A page built in
            one year and opened in the next would otherwise warn about the
            year on hydration. */}
        <p className="m-0 inline-flex min-h-11 items-center text-stone sm:min-h-6" suppressHydrationWarning>
          © {new Date().getFullYear()} Seeded
        </p>
      </div>
    </footer>
  );
}
