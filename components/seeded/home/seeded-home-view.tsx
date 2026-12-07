"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { onboardingQueryFor } from "@/lib/home-calculator";
import { CalendarDays, Check, ChevronDown, Clock, Mail, Route, School, TrendingUp, Trophy, UserRound } from "lucide-react";
import { FREE_TIER_TARGET_SCHOOL_LIMIT, type Gender, type SchoolLite } from "@/lib/types";
import { getCurrentSchoolYear } from "@/lib/time";
import { isUsableUtr } from "@/lib/fit";
import type { BandCounts } from "@/lib/fit";
import { UTR_RANGE_NOTE, schoolsListTeamLine } from "@/lib/fit-copy";
import {
  LANDING_PROJECTION_NOTE,
  type LandingGender,
  landingContextLine,
  landingFit,
  type LandingFitResult,
} from "@/lib/landing-fit";
import { FIT_BAND_LABEL, FIT_BAND_ORDER, FIT_BAND_RULE, FIT_BAND_TONE, FitBadge, FitBandIcon } from "@/components/seeded/ui/fit-badge";
import { NumText } from "@/components/seeded/ui/num";
import { cn } from "@/lib/utils";
import { Pill } from "@/components/seeded/ui/pill";
import { Reveal } from "@/components/shared/reveal";
import { seededCardHeading, seededSectionHeading } from "@/components/seeded/ui/heading";
import { CourtBackdrop, CourtDivider, TennisBall } from "@/components/seeded/court";
import { NetBall } from "./net-ball";
import { SeededMark } from "@/components/seeded/icons";
import { seededLinkButtonClass } from "@/components/seeded/ui/button";

/** The landing projection's cap per gender: whole numbers, worked out on
 * the server (landingProjectionCaps in app/page.tsx). */
export type LandingCaps = Record<LandingGender, number | null>;

// Pixel-exact to Main.dc.html (desktop) / MobileHome.dc.html (<lg). No
// JS viewport detection exists anywhere in this codebase — every other
// responsive split here is pure CSS breakpoints within one tree (as the
// Seeded nav does), so the mobile/desktop hero split below
// follows that same convention rather than introducing a new pattern.
// Nothing on this page animates in: Reveal is a plain <div> since
// PR-POLISH (2026-11-20), so every section is legible at first paint.

export function SeededHomeView({
  schools,
  renderedAt,
  projectionCaps,
}: {
  schools: SchoolLite[];
  renderedAt: string;
  projectionCaps: LandingCaps;
}) {
  return (
    // Body text 17px on the landing page (Niran, 2026-12-06): every
    // paragraph without its own size inherits it.
    <div className="text-[17px] text-ink">
      <Hero schools={schools} renderedAt={renderedAt} projectionCaps={projectionCaps} />
      <TrustStrip />
      <WhatItDoes />
      <ProductShot />
      <ParentsSection />
      <MethodAndFounder />
      <Faq />
      <FinalCta />
    </div>
  );
}

/* --------------------------------------------------------------- HERO */

// Design polish round 2 (Figma 06): the hero sits on a hard court — fixed
// court green (--c-court, the same in light and dark) with Codex's to-scale
// court lines and white copy. Niran, 2026-12-06: the lines live ONLY in this
// hero, at low contrast, and are masked out behind the copy and the fit card
// (COURT_MASK); the fragments further down the page and the hero's bouncing
// ball are gone. One main action: the filled button; "Check a tournament" is
// a plain link under it.
const COURT_PRIMARY_CTA =
  "inline-flex min-h-[52px] items-center justify-center rounded-lg bg-[rgb(var(--c-court-text))] px-6 font-sans text-base font-semibold text-[rgb(var(--c-court))] transition-[background-color,transform] duration-150 hover:bg-[rgb(var(--c-court-text)/0.9)] active:translate-y-px active:bg-[rgb(var(--c-court-text)/0.8)] motion-reduce:active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--c-court-text))] focus-visible:ring-offset-2 focus-visible:ring-offset-[rgb(var(--c-court))]";
/** The court lines' colour: white at 14% on court green (28% until
 *  2026-12-06, when they competed with the copy). */
const COURT_LINES = "text-[rgb(var(--c-court-text)/0.14)]";
/** A soft patch of plain court green behind text or a card, so the court
 *  lines fade out before they reach it. Sits between the lines (-z-10) and
 *  the content. */
const COURT_MASK = "pointer-events-none absolute -z-[5] rounded-[40px] bg-[rgb(var(--c-court))] blur-2xl";

function Hero({ schools, renderedAt, projectionCaps }: { schools: SchoolLite[]; renderedAt: string; projectionCaps: LandingCaps }) {
  return (
    <section className="relative isolate overflow-hidden bg-[rgb(var(--c-court))] text-[rgb(var(--c-court-text))]">
      {/* Desktop: the court fills the hero. On phones a full-bleed court is
          cropped to its centre and the centre/service lines ran through the
          headline (Herdy, 22 Nov), so there the court sits only behind the
          calculator card — see the mobile branch below. */}
      <CourtBackdrop className={cn("pointer-events-none absolute inset-0 -z-10 hidden h-full w-full lg:block", COURT_LINES)} />
    <div className="mx-auto max-w-content px-6 pb-10 pt-10 md:pb-14 lg:flex lg:flex-wrap lg:items-center lg:gap-12 lg:pb-16 lg:pt-18">
      {/* Desktop: two-column, left copy / right live calculator. The left
          column is on screen at every width because it holds the page's ONE
          <h1> (34px on phones, 56px from lg): the phone and desktop heroes
          each used to carry their own, so the page had two (BUG-012).
          Below lg only the heading shows here; the phone's subhead and card
          follow in the block below. */}
      <div className="relative min-w-0 lg:flex-[1.05_1_480px]">
        <span aria-hidden className={cn(COURT_MASK, "-inset-6")} />
        <HeroCopy teamCount={schools.length} />
      </div>
      <div className="relative hidden min-w-0 flex-[0.95_1_440px] lg:block">
        <span aria-hidden className={cn(COURT_MASK, "-inset-8")} />
        <FitCalculatorCard schools={schools} renderedAt={renderedAt} projectionCaps={projectionCaps} />
      </div>

      {/* Mobile: compact hero + calculator card, matching MobileHome.dc.html.
          Its heading is the shared one above; mt-4 is the 16px the two used
          to have between them (gap-4). */}
      <div className="mt-4 flex flex-col gap-4 lg:hidden">
        {/* A-035: says what the comparison is against — our estimated
            range — and how many teams, counted from the catalogue. */}
        <p className="text-[17px] leading-[1.5] text-[rgb(var(--c-court-text)/0.9)]">
          <HeroLine teamCount={schools.length} />
        </p>
        {/* The card sits ON the court: the lines start just above it and
            spill out around its edges, so the copy above stays on plain
            court green. */}
        <div className="relative mt-2">
          <CourtBackdrop
            className={cn(
              "pointer-events-none absolute -inset-x-6 -bottom-4 -top-10 -z-10 h-[calc(100%+3.5rem)] w-[calc(100%+3rem)]",
              COURT_LINES
            )}
          />
          <span aria-hidden className={cn(COURT_MASK, "-inset-4")} />
          <FitCalculatorCard schools={schools} renderedAt={renderedAt} projectionCaps={projectionCaps} mobile />
        </div>
        <p className="mt-2 flex items-center justify-center gap-2 text-center text-[13px] text-[rgb(var(--c-court-text)/0.9)]">
          <TennisBall size={16} className="h-4 w-4 shrink-0" />
          Free · no card · Takes about 90 seconds.
        </p>
      </div>
    </div>
    </section>
  );
}

/** The hero's one paragraph (Niran, 2026-12-06). The count is the
 *  catalogue's own length, never a typed number (A-035). */
function HeroLine({ teamCount }: { teamCount: number }) {
  return (
    <>
      See how your UTR compares with the team average at {teamCount} college teams. Every team gets a plain label:
      Safe bet, Good match, Stretch or Long shot.
    </>
  );
}

function HeroCopy({ teamCount }: { teamCount: number }) {
  return (
    <div>
      <h1 className="font-seeded text-[34px] font-bold leading-[1.08] tracking-[-0.025em] text-[rgb(var(--c-court-text))] lg:text-[56px] lg:leading-[1.05] lg:tracking-[-0.03em]">
        Know which teams you can make, and what to do this month.
      </h1>
      {/* P0-7: "compares you to real rosters" — the comparison is against
          team UTR estimates, not real rosters. Say "real programs": the
          schools are real, the roster numbers aren't sourced yet. */}
      {/* A-035 (2026-11-21): "compares you to real programs" did not say the
          comparison is against our ESTIMATED team ranges. The count is the
          catalogue's own length, never a typed number. */}
      {/* Shortened to the mobile line (COPY_CUTS, Figma 06). The roster
          qualifier from the spreadsheet sync (2026-11-22) and the
          catalogue-derived count stay (A-035). */}
      <p className="mt-5 hidden max-w-[520px] text-lg leading-[1.55] text-[rgb(var(--c-court-text)/0.9)] lg:block">
        <HeroLine teamCount={teamCount} />
      </p>
      <div className="mt-7 hidden flex-col items-start gap-3 lg:flex">
        <Link href="/onboarding" className={COURT_PRIMARY_CTA}>
          Get my free fit report
        </Link>
        <p className="m-0 text-sm text-[rgb(var(--c-court-text)/0.9)]">Free · no card · Takes about 90 seconds.</p>
        <Link
          href="/tournament-fit"
          className="inline-flex min-h-11 items-center text-[15px] font-semibold text-[rgb(var(--c-court-text))] underline decoration-[rgb(var(--c-court-text)/0.5)] underline-offset-4 hover:decoration-[rgb(var(--c-court-text))]"
        >
          Or check a tournament
        </Link>
      </div>
    </div>
  );
}

const GENDER_OPTIONS: { value: Gender; label: string }[] = [
  { value: "women", label: "Women's" },
  { value: "men", label: "Men's" },
];

function gradYearOptions(): number[] {
  const start = getCurrentSchoolYear();
  return Array.from({ length: 6 }, (_, i) => start + i);
}

// The live preview — genuinely computes Reach/Target/Likely from the real
// catalog via lib/school-fit.ts as the visitor types. GPA is collected (and
// passed along to /onboarding) but doesn't change the counts: the school
// data model has no academic-range field yet, so pretending GPA moved the
// numbers would be exactly the kind of fabricated precision the redesign
// is explicitly removing elsewhere. Flagged in the phase report, not hidden.
function FitCalculatorCard({
  schools,
  renderedAt,
  projectionCaps,
  mobile = false,
}: {
  schools: SchoolLite[];
  renderedAt: string;
  projectionCaps: LandingCaps;
  mobile?: boolean;
}) {
  const [utr, setUtr] = useState("9.4");
  const [gradYear, setGradYear] = useState(() => gradYearOptions()[1] ?? getCurrentSchoolYear());
  const [gender, setGender] = useState<Gender>("women");
  const [gpa, setGpa] = useState("3.7");
  // Niran, 2026-12-06: the card is a live tool, not an example. "Get my full
  // fit report" carries every input the card SHOWS into the quiz, which
  // fills those answers in (the visitor can go Back and change them). The
  // phone card has no GPA field, so it sends no GPA (lib/home-calculator.ts).

  // The projection counts from today. The first render uses the page's own
  // render date so it matches the prerendered HTML (no hydration mismatch),
  // then the visitor's date takes over.
  const [today, setToday] = useState(() => new Date(renderedAt));
  useEffect(() => setToday(new Date()), []);

  const utrNum = parseFloat(utr) || 0;
  const filtered = useMemo(
    () => schools.filter((s) => s.gender === gender),
    [schools, gender]
  );
  // The one fit rule (lib/landing-fit.ts) on THE public projection
  // (lib/projection-rule.ts, Niran, 2026-12-06): a yearly gain that shrinks
  // as the rating rises, to the summer before senior year, capped at the
  // highest whole-number team top for the gender + 1. Same
  // thresholds, same team numbers, same "est." marks; only the rating
  // differs. A 6.0 in the class of 2029 used to see only "None of our
  // programs are in range" — nothing about where they could be by college.
  const result = useMemo(
    () =>
      landingFit({
        // Only a rating Postgres would accept (1–16.5): "25" is not a UTR,
        // and the card says so instead of counting it.
        currentUtr: isUsableUtr(utrNum) ? utrNum : null,
        graduationYear: gradYear,
        gender: gender === "women" ? "female" : "male",
        schools: filtered,
        programLabel: gender === "women" ? "women's" : "men's",
        today,
        cap: projectionCaps[gender],
      }),
    [utrNum, gradYear, gender, filtered, today, projectionCaps]
  );
  const prompt = result ? null : utrNum > 0 ? UTR_RANGE_NOTE : "Add a UTR to see your counts.";

  const query = onboardingQueryFor(
    { utr, gradYear: String(gradYear), gender, gpa },
    mobile ? ["utr", "gradYear", "gender"] : ["utr", "gradYear", "gender", "gpa"]
  );
  const reportHref = query ? `/onboarding?${query}` : "/onboarding";

  if (mobile) {
    return (
      <div className="flex flex-col gap-3 rounded-card border border-line bg-card p-4 text-ink shadow-card-lg">
        <div className="grid grid-cols-2 gap-2.5">
          <MiniField label="UTR">
            <input
              value={utr}
              onChange={(e) => {
                setUtr(e.target.value);
              }}
              className="h-12 rounded-lg border border-input bg-card px-3 text-base tabular-nums text-ink"
              inputMode="decimal"
            />
          </MiniField>
          <MiniField label="Grad year">
            <select
              value={gradYear}
              onChange={(e) => {
                setGradYear(Number(e.target.value));
              }}
              className="h-12 rounded-lg border border-input bg-card px-3 text-base text-ink"
            >
              {gradYearOptions().map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </MiniField>
        </div>
        <MiniField label="Team">
          <select
            value={gender}
            onChange={(e) => {
              setGender(e.target.value as Gender);
            }}
            className="h-12 rounded-lg border border-input bg-card px-3 text-base text-ink"
          >
            {GENDER_OPTIONS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
        </MiniField>
        <LandingResults result={result} prompt={prompt} />
        <Link
          href={reportHref}
          className="flex min-h-[52px] items-center justify-center rounded-lg bg-grass font-sans text-base font-semibold text-on-primary transition-colors hover:bg-grass-600 active:bg-grass-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Get my full fit report
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-none rounded-card border border-line bg-card p-5 sm:p-6 text-ink shadow-card-lg">
      <strong className="block text-[15px]">Your fit</strong>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <MiniField label="Current UTR">
          <input
            value={utr}
            onChange={(e) => {
              setUtr(e.target.value);
            }}
            className="h-11 rounded-md border border-input bg-card px-3 text-base tabular-nums text-ink"
            inputMode="decimal"
          />
        </MiniField>
        <MiniField label="Grad year">
          <select
            value={gradYear}
            onChange={(e) => {
              setGradYear(Number(e.target.value));
            }}
            className="h-11 rounded-md border border-input bg-card px-2.5 text-base text-ink"
          >
            {gradYearOptions().map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </MiniField>
        <MiniField label="Team">
          <select
            value={gender}
            onChange={(e) => {
              setGender(e.target.value as Gender);
            }}
            className="h-11 rounded-md border border-input bg-card px-2.5 text-base text-ink"
          >
            {GENDER_OPTIONS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
        </MiniField>
        <MiniField label="Unweighted GPA">
          <input
            value={gpa}
            onChange={(e) => {
              setGpa(e.target.value);
            }}
            className="h-11 rounded-md border border-input bg-card px-3 text-base tabular-nums text-ink"
            inputMode="decimal"
          />
        </MiniField>
      </div>
      <div className="mt-5">
        <LandingResults result={result} prompt={prompt} />
      </div>
      {/* Secondary on purpose (design system v2 rule 1): beside it, the hero
          copy's "Get my free fit report" is the screen's one filled button.
          It names no count: the fit report it opens judges the summer before
          senior year with the same rule (lib/projection-rule.ts). */}
      <Link href={reportHref} className={seededLinkButtonClass("secondary", "mt-4 flex w-full")}>
        Get my full fit report
      </Link>
    </div>
  );
}

function MiniField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-[13px] font-medium text-stone">
      {label}
      {children}
    </label>
  );
}

// Label, tint and icon from the one fit pill (components/seeded/ui/fit-badge.tsx),
// in the one order (FIT_BAND_ORDER: Safe bet first).
const COUNT_KEY = { likely: "likely", target: "target", reach: "reach", "out-of-range": "outOfRange" } as const;

function CountTiles({ counts }: { counts: BandCounts }) {
  return (
    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
      {FIT_BAND_ORDER.map((band) => (
        <div key={band} className={cn("rounded-lg border px-2.5 py-2", FIT_BAND_TONE[band])} title={FIT_BAND_RULE[band]}>
          <div className="font-mono text-lg font-semibold leading-tight tabular-nums">{counts[COUNT_KEY[band]]}</div>
          <div className="flex items-center gap-1 whitespace-nowrap text-[13px] text-stone">
            <FitBandIcon band={band} className="h-3 w-3" />
            {FIT_BAND_LABEL[band]}
          </div>
        </div>
      ))}
    </div>
  );
}

// The card's answer: where the visitor could stand by the summer before senior year
// college, judged on the projected rating only, with one line of context
// (today → projected) and the nearest teams on both sides of it. Never
// empty: with nothing in range it lists the closest teams by gap and says
// what the list covers.
function LandingResults({ result, prompt }: { result: LandingFitResult | null; prompt: string | null }) {
  if (!result) return <p className="m-0 text-sm text-stone">{prompt}</p>;
  const { currentUtr, projection, counts, inRange, list, coverageNote } = result;
  return (
    <div className="flex flex-col">
      <p className="m-0 text-[13px] font-semibold text-ink">
        <NumText text={landingContextLine(currentUtr, projection)} />
      </p>
      <CountTiles counts={counts} />
      <p className="mb-0 mt-3 text-[13px] font-semibold uppercase tracking-[0.06em] text-stone">
        {inRange > 0 ? "Nearest in range" : "Closest teams by gap"}
      </p>
      <ul className="m-0 mt-1 list-none divide-y divide-line p-0">
        {list.map((row) => (
          <li key={row.school.slug} className="flex min-h-10 items-center gap-3 py-1.5">
            <span className="min-w-0 flex-1 truncate text-sm text-ink" title={`${row.school.name} · ${schoolsListTeamLine(row.school)}`}>
              {row.school.shortName}
            </span>
            {/* Beside the name from 640 up; a phone row has room for the
                name and the pill only (one line per row, LAYOUT_RULES §4). */}
            <NumText text={schoolsListTeamLine(row.school)} className="hidden shrink-0 text-[13px] text-stone sm:inline" />
            <FitBadge band={row.band} estimated={!row.school.utrRange} className="shrink-0 text-[13px]" />
          </li>
        ))}
      </ul>
      {coverageNote && <p className="mb-0 mt-2 text-[13px] leading-[1.5] text-stone">{coverageNote}</p>}
      <p className="mb-0 mt-2 text-[13px] leading-[1.5] text-stone">
        {LANDING_PROJECTION_NOTE}{" "}
        <Link href="/methodology#public-projection" className="font-medium text-grass underline underline-offset-4 hover:text-grass-700">
          How we calculate fit
        </Link>
      </p>
    </div>
  );
}

/* --------------------------------------------------------- TRUST STRIP */

function TrustStrip() {
  return (
    <section className="border-y border-line bg-card">
      {/* 15px, not 14. This is the first honesty claim a visitor reads and
          it was the faintest text on the page. The colour is UNCHANGED
          (still text-stone) — an earlier version of this comment claimed
          text-ink-2 and was simply wrong about its own diff. Measured:
          6.24:1 light, 7.14:1 dark, both past AA. */}
      <div className="mx-auto grid max-w-content grid-cols-1 gap-3 px-6 py-5 text-[15px] leading-[1.5] text-stone sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))_auto] lg:items-baseline lg:gap-8">
        {/* P0-7: was "Real rosters. Every team rating shows its source and
            date." There is no source or date field; the team ranges are
            unverified estimates and now say so wherever they render.
            2026-11-26: "Every team rating is an estimate." was untrue once
            63 teams' ranges came from a checked roster (bug hunt BUG-003);
            this is the site's own rule, in the words the hero's meta
            description, /how-it-works and the calculator note already use, so
            they cannot disagree. lib/honest-zero-state.test.ts pins it. */}
        <span className="flex items-start gap-2">
          <Check className="mt-[3px] h-4 w-4 shrink-0 text-grass" strokeWidth={2.5} aria-hidden />
          <strong className="text-pretty text-ink">A hand-checked roster where we have one, our estimate elsewhere.</strong>
        </span>
        <span className="flex items-start gap-2">
          <Check className="mt-[3px] h-4 w-4 shrink-0 text-grass" strokeWidth={2.5} aria-hidden />
          <strong className="text-ink">A plain fit, not a promise &mdash; never a percent chance.</strong>
        </span>
        <span className="flex items-start gap-2">
          <Check className="mt-[3px] h-4 w-4 shrink-0 text-grass" strokeWidth={2.5} aria-hidden />
          <strong className="text-ink">Built by a junior player</strong>
        </span>
        <Link href="/methodology" className="inline-flex min-h-11 items-center text-grass hover:text-grass-700 sm:min-h-6">
          How we calculate fit
        </Link>
      </div>
    </section>
  );
}

/* ------------------------------------------------------- WHAT IT DOES */

const CAPABILITY_CARDS = [
  {
    title: "Plan",
    body: "Your UTR now vs what target teams need by the summer before senior year.",
    // An example, and said so. This named a real program ("Emory range
    // 9.1–10.6") with a range no source backs — roster UTRs are unsourced
    // estimates (UTR_RANGE_SOURCE_LABEL) — as a fact (2026-11-20).
    caption: "Example · you 9.4 · target team 9.1–10.6",
  },
  {
    title: "Compete smarter",
    body: "Check a tournament before you pay: draw, cost per match, travel.",
  },
  {
    title: "Reach out on time",
    body: "A coach pipeline, with follow-ups flagged on Today.",
  },
] as const;

// Design polish round 1 (Figma 04a): each card gets a tinted icon tile and a
// light tint background — palette tints only, no new colours.
const CARD_TINT = [
  { icon: Route, card: "border-grass-100 bg-grass-50", tile: "border-grass-100 bg-card text-grass" },
  {
    icon: Trophy,
    card: "border-[rgb(var(--c-sage-tint-border))] bg-[rgb(var(--c-sage-tint-bg))]",
    tile: "border-[rgb(var(--c-sage-tint-border))] bg-card text-[rgb(var(--c-sage-tint-text))]",
  },
  {
    icon: Mail,
    card: "border-[rgb(var(--c-gold-tint-border))] bg-[rgb(var(--c-gold-tint-bg))]",
    tile: "border-[rgb(var(--c-gold-tint-border))] bg-card text-[rgb(var(--c-gold-tint-text))]",
  },
] as const;

function WhatItDoes() {
  return (
    <section>
    <div className="seeded-section-y mx-auto max-w-content px-6">
      <h2 className={cn(seededSectionHeading, "seeded-section-head max-w-[760px] text-balance")}>
        One plan for the three things that decide recruiting.
      </h2>
      <figure>
        <figcaption className="mb-3 text-xs text-stone">Example</figcaption>
        <div className="seeded-card-row grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
        {CAPABILITY_CARDS.map((c, i) => (
          // Two columns between sm and lg left the third card alone at half
          // width; it spans the row there instead, so the grid closes square.
          <Reveal key={c.title} index={i} step={0.06} className={cn(i === CAPABILITY_CARDS.length - 1 && "sm:col-span-2 lg:col-span-1")}>
            <div
              className={cn(
                "h-full rounded-card border p-6",
                CARD_TINT[i].card
              )}
            >
              {(() => {
                const Icon = CARD_TINT[i].icon;
                return (
                  <span className={cn("mb-4 flex h-11 w-11 items-center justify-center rounded-[10px] border", CARD_TINT[i].tile)}>
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                );
              })()}
              <h3 className="m-0 text-lg font-semibold text-ink">{c.title}</h3>
              <p className="mt-2 leading-[1.55] text-stone">{c.body}</p>
              {c.title === "Plan" && (
                <>
                  <div className="relative mt-5 h-2 rounded-pill bg-line">
                    <div className="absolute inset-y-0 rounded-pill bg-grass-300" style={{ left: "28%", right: "22%" }} />
                    <div className="absolute -top-1 h-4 w-4 rounded-full border-2 border-on-lime bg-lime-accent" style={{ left: "44%" }} />
                  </div>
                  <p className="mt-2.5 text-[13px] tabular-nums text-stone">{c.caption}</p>
                </>
              )}
              {c.title === "Compete smarter" && (
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <Pill tone="green">Good fit · L3 Richmond</Pill>
                  <Pill tone="clay">Skip · L5 Bethesda</Pill>
                </div>
              )}
              {c.title === "Reach out on time" && (
                <div className="mt-5 flex flex-wrap items-center gap-1.5 text-[13px]">
                  <Pill tone="neutral">Emailed 8</Pill>
                  <Pill tone="neutral">Replied 3</Pill>
                  <Pill tone="gold">2 follow-ups due</Pill>
                </div>
              )}
            </div>
          </Reveal>
        ))}
        </div>
      </figure>
    </div>
    </section>
  );
}

/* ------------------------------------------------------------ PRODUCT SHOT */

// Niran, 2026-12-06: the preview looks like the real app — a simple browser
// frame, the app's own sidebar (mark, the five nav items with their icons,
// the active one marked as the sidebar marks it), a bold page heading and
// the app's real button styles. Court lines no longer run behind it.
const PRODUCT_SHOT_NAV = [
  { label: "Today", icon: Clock, active: true },
  { label: "Plan", icon: TrendingUp },
  { label: "Schools", icon: School },
  { label: "Outreach", icon: Mail },
  { label: "Events", icon: CalendarDays },
] as const;

function ProductShot() {
  return (
    <section className="bg-grass-50">
    <div className="seeded-section-y mx-auto max-w-content px-6">
      <Reveal>
        {/* The shot draws Today's buttons ("Open draft", "Follow up"), which
            look clickable. They used to do nothing; the whole frame is now
            one link to where a visitor gets their own Today — the free fit
            report — named for that, not for the example's text. */}
        <Link
          href="/onboarding"
          aria-label="Example of the Today screen. Get your own free fit report"
          className="block overflow-hidden rounded-xl border border-line bg-card shadow-card-lg transition-colors hover:border-grass/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
        >
          {/* A simple browser frame: three dots and the address. */}
          <div className="flex items-center gap-3 border-b border-line bg-panel px-4 py-2.5">
            <span className="flex shrink-0 gap-1.5" aria-hidden>
              <span className="h-2.5 w-2.5 rounded-full bg-line" />
              <span className="h-2.5 w-2.5 rounded-full bg-line" />
              <span className="h-2.5 w-2.5 rounded-full bg-line" />
            </span>
            <span className="min-w-0 flex-1 truncate rounded-md border border-line bg-card px-3 py-1 text-[13px] text-stone sm:max-w-[360px]">
              seededtennis.com/today
            </span>
          </div>
          <div className="flex">
            {/* The app's sidebar, from md up (a phone gets a bottom bar). */}
            <div className="hidden w-[208px] shrink-0 flex-col gap-1 border-r border-line bg-card p-3 md:flex">
              <span className="mb-2 flex items-center gap-2 px-3 py-2 text-[17px] font-bold text-ink">
                <SeededMark size={22} />
                Seeded
              </span>
              {PRODUCT_SHOT_NAV.map((item) => {
                const Icon = item.icon;
                const active = "active" in item && item.active;
                return (
                  <span
                    key={item.label}
                    className={cn(
                      "relative flex min-h-10 items-center gap-2.5 rounded-lg px-3 text-[15px]",
                      active
                        ? "bg-grass-50 font-semibold text-grass before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-full before:bg-grass"
                        : "text-ink"
                    )}
                  >
                    <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
                    {item.label}
                  </span>
                );
              })}
            </div>
            <div className="min-w-0 flex-1 bg-cream p-5 sm:p-7">
              {/* Mirrors what /today renders: its heading and the three real
                  action kinds in lib/today-actions.ts (email, follow-up,
                  check-in), worded as the code words them: the email line is
                  what buildTodayActions prints for Emory women's at 9.90
                  (lib/today-actions.test.ts pins it). It used to show
                  "Skip the L5 on Nov 22 — 2 better events within 3 hours",
                  an action /today has never produced, under a caption
                  calling this "the real Today screen". */}
              <h3 className="m-0 text-[26px] font-bold leading-tight tracking-[-0.02em] text-ink">Good evening, Maya.</h3>
              <p className="mb-5 mt-1 text-[15px] text-stone">3 things move your recruiting this week.</p>
              <div className="flex flex-col gap-2.5">
                <ProductShotAction
                  title="Email the Emory coach"
                  body="Your UTR today (9.90) is 0.40 below the estimated team average of 10.3."
                  time="10 min"
                  cta="Open draft"
                  primary
                />
                <ProductShotAction
                  title="Follow up with Middlebury"
                  body="Sent 14 days ago, no reply yet."
                  time="5 min"
                  cta="Follow up"
                />
                <ProductShotAction
                  title="Check in on Wake Forest"
                  body="You set a reminder to follow up with Wake Forest."
                  time="5 min"
                  cta="Open"
                />
              </div>
            </div>
          </div>
        </Link>
        <p className="mt-3 text-center text-[13px] text-stone">What Today shows, for an example player.</p>
      </Reveal>
    </div>
    </section>
  );
}

function ProductShotAction({
  title,
  body,
  time,
  cta,
  primary = false,
}: {
  title: string;
  body: string;
  time: string;
  cta: string;
  primary?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-card border border-line bg-card px-4 py-3.5 shadow-card">
      <div className="min-w-[200px] flex-1">
        <strong className="text-[15px] text-ink">{title}</strong>
        <div className="text-sm tabular-nums text-stone">{body}</div>
      </div>
      <span className="text-[13px] text-stone">{time}</span>
      {/* The app's own button styles, drawn (not focusable): the frame
          around them is the one link. */}
      <span className={seededLinkButtonClass(primary ? "primary" : "secondary", "pointer-events-none")}>{cta}</span>
    </div>
  );
}

/* ----------------------------------------------------------- PARENTS */

// Made-up figures for the parents card; its header pill says so.
const EXAMPLE_MONTH_UTR = { from: "9.52", to: "9.64" } as const;

function ParentsSection() {
  return (
    // Deliberately always-dark panel, independent of site-wide light/dark
    // mode — bg-[rgb(var(--c-night))] is a
    // fixed value (matching light mode's own --c-ink) rather than bg-ink,
    // which would otherwise flip bright once the site is in dark mode and
    // break every hardcoded light-on-dark color below it.
    <section className="bg-[rgb(var(--c-night))] text-[rgb(var(--c-night-text))]">
      {/* The net between the day sections and the "night court" (Figma 06).
          A ball arcs over it once as it scrolls in — CSS scroll-driven, off
          under reduced motion and where unsupported (it then just rests). */}
      <div className="relative h-12 overflow-x-clip" aria-hidden="true">
        <CourtDivider variant="net" className="absolute inset-0 h-12 w-full text-[rgb(var(--c-night-text)/0.2)]" />
        <NetBall className="absolute right-[18%] top-1 block" />
      </div>
      <div className="seeded-section-y mx-auto flex max-w-content flex-wrap items-center gap-12 px-6">
        <Reveal className="min-w-0 flex-[1_1_420px]">
          <p className="m-0 text-[13px] font-semibold uppercase tracking-[0.08em] text-lime-accent">
            For parents
          </p>
          <h2 className={cn(seededSectionHeading, "mt-3 text-balance text-[rgb(var(--c-night-text))]")}>
            See if the plan is working, without nagging.
          </h2>
          {/* P0-7: this promised "A Sunday email with...". Seeded sends no
              email at all — the only mail that leaves the system is Supabase
              Auth's own confirmation/reset. The report itself is real and
              lives at /family/weekly-reports; you open it, we don't send it.
              The weekly parent email is POST-V1. */}
          <p className="mt-4 text-[17px] leading-[1.55] text-[rgb(var(--c-night-soft))]">
            A weekly report you can open any time: UTR movement, coach replies,
            upcoming events and what the season has cost so far.
          </p>
          {/* Rule 1: lime is never a button fill. An outline button in the
              panel's own text colour: the border is the panel's text colour
              on the panel, so its contrast is the text's (fixed, both modes). */}
          <Link
            href="/sample-report"
            className="mt-6 inline-flex min-h-11 items-center justify-center rounded-lg border border-[rgb(var(--c-night-text))] px-[18px] text-[15px] font-semibold text-[rgb(var(--c-night-text))] transition-[background-color,transform] duration-150 hover:bg-[rgb(var(--c-night-text)/0.08)] active:translate-y-px active:bg-[rgb(var(--c-night-text)/0.16)] motion-reduce:active:translate-y-0"
          >
            See a sample parent report
          </Link>
        </Reveal>
        <Reveal index={1} step={0.1} className="min-w-0 flex-[1_1_420px] rounded-xl border border-[rgb(var(--c-night-line))] bg-[rgb(var(--c-night-card))] p-6">
          {/* P0-7: these numbers are illustrative, not a real player's. The
              Today mock elsewhere on this page already says "Example player";
              this card didn't, so it read as a real week. */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[15px] text-[rgb(var(--c-night-muted))]">November</div>
            <span className="rounded-pill border border-[rgb(var(--c-night-line))] px-2 py-0.5 text-[13px] font-semibold text-[rgb(var(--c-night-muted))]">
              Example
            </span>
          </div>
          {/* Three large readable numbers (Niran, 2026-12-06), each with one
              plain line under it. The UTR line says where it moved from, not
              a percent: "+1.3% (+0.12) UTR this week" read as a formula. */}
          <div className="mt-4 grid grid-cols-3 gap-4">
            {[
              { value: EXAMPLE_MONTH_UTR.to, label: `UTR ${EXAMPLE_MONTH_UTR.from} → ${EXAMPLE_MONTH_UTR.to} this month` },
              { value: "2", label: "coach replies" },
              { value: "$1,840", label: "season spend" },
            ].map((stat) => (
              <div key={stat.label} className="min-w-0">
                <div className="font-mono text-[28px] font-semibold leading-none tabular-nums text-[rgb(var(--c-night-text))] sm:text-[36px]">
                  {stat.value}
                </div>
                <div className="mt-2 text-[14px] leading-snug tabular-nums text-[rgb(var(--c-night-muted))] sm:text-[15px]">
                  {stat.label}
                </div>
              </div>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* --------------------------------------------------- METHOD + FOUNDER */

function MethodAndFounder() {
  // Design system v2 rule 5: the two cards share a height. The dead space an
  // earlier stretch left under the shorter card is gone because each card is
  // a flex column and its last line (the link / the sign-off) sits at the
  // bottom with mt-auto.
  return (
    <section id="how-fit-works" className="seeded-section-y seeded-card-row mx-auto max-w-content grid-cols-1 px-6 lg:grid-cols-2">
      <Reveal className="flex h-full flex-col rounded-xl border border-line bg-card p-7">
        <h2 className={cn(seededCardHeading, "m-0")}>How fit works</h2>
        <ol className="seeded-scoreboard-list mt-5 space-y-3 leading-[1.6] text-stone">
          {/* Was: "from public profiles", "count seniors who graduate
              before you arrive", "we add academics and your preferences",
              "a confidence level". None of the four is what the code does
              — see the note at the top of seeded-methodology-view.tsx. */}
          <li>
            Each team has an average UTR: from a hand check of its official roster against players&apos; UTR
            profiles where we&apos;ve done one (shown with the date), otherwise our estimate, labelled as one.
          </li>
          <li>
            We compare you with that average &mdash; at your rating projected for the
            summer before senior year, labelled as an estimate. Top D1 programs often decide
            earlier.
          </li>
          <li>Academics, division and region are filters you choose; they don&apos;t change your fit.</li>
          <li>Each program is a Safe bet, Good match, Stretch or Long shot. We never show a percent chance.</li>
        </ol>
        <Link href="/methodology" className="mt-auto inline-flex min-h-11 items-center pt-4 font-semibold text-grass hover:text-grass-700 sm:min-h-6">
          Read the full methodology
        </Link>
      </Reveal>
      <Reveal index={1} step={0.08} className="flex h-full flex-col rounded-xl border border-line bg-card p-7">
        <h2 className={cn(seededCardHeading, "m-0 flex items-center gap-3")}>
          <TennisBall size={32} className="h-8 w-8 shrink-0" />
          Who built this
        </h2>
        {/* The photo slot (Niran, 2026-12-06): a neutral placeholder until a
            real photo of Niran is added — never a stock image. It grows to
            fill the card, so this card and "How fit works" share a height
            with no empty band. To add the photo, replace the placeholder
            with an <img> carrying the same alt text. */}
        <figure className="m-0 mt-5 flex min-h-[180px] flex-1 flex-col">
          <div
            role="img"
            aria-label="Niran, Seeded's founder"
            className="flex flex-1 items-center justify-center rounded-card border border-dashed border-line bg-panel text-stone-light"
          >
            <UserRound className="h-12 w-12" strokeWidth={1.25} aria-hidden />
          </div>
          <figcaption className="mt-2 text-[13px] text-stone">Founder photo</figcaption>
        </figure>
        <p className="mt-4 leading-[1.6] text-stone">
          I&apos;m a junior tennis player going through recruiting right now.
          I built Seeded because my family was tracking schools, tournaments
          and coach emails in five different places.
        </p>
        <p className="mt-3 font-semibold text-ink">
          Niran — Seeded&apos;s founder
        </p>
        {/* P0-7: was "and we fix it within 48 hours" — a one-person project
            with no on-call rotation and no ticketing. Don't promise a
            turnaround we have no way to hold ourselves to.
            The link is underlined, not just green: axe flagged
            `link-in-text-block` here (serious) because colour was the only
            thing distinguishing it from the sentence around it. */}
        <p className="mt-3 text-sm text-stone">
          Found a wrong number?{" "}
          <Link
            href="/contact"
            className="font-medium text-grass underline underline-offset-4 hover:text-grass-700"
          >
            Report it
          </Link>{" "}
          and I&apos;ll look into it.
        </p>
      </Reveal>
    </section>
  );
}

/* ----------------------------------------------------------------- FAQ */

// Three of these four used to have no answer at all — `{ q: "..." }` with
// no `a`, which as a native <details> meant a disclosure that opened onto
// nothing.
//
// TWO OF THE THREE ANSWERS WRITTEN HERE WERE FALSE, and an independent
// verifier caught both. Recorded rather than quietly corrected, because the
// way they went wrong is the way copy always goes wrong on this project:
//
//  1. "Official team rosters and public UTR profiles, WITH THE DATE WE
//     CHECKED." There is no source field and no date field on `School`
//     (lib/types.ts) — `UTR_RANGE_SOURCE_LABEL` is the literal string
//     "Unverified estimate", every school page says so on screen, and
//     /methodology — the page this very answer links to — says "there is no
//     published source or check date behind any of them". Worse, it was a
//     REWORD AROUND A LIVE GUARD: copy-honesty.test.ts bans
//     /shows its source and date/, and "with the date we checked" makes the
//     same claim in words the regex misses. CLAUDE.md forbids exactly that.
//
//  2. "...enforced in the database, not just on the signup form." True on
//     STAGING. Production is still on 23 migrations with no
//     `consent_status` column at all, and `main` auto-deploys — so merging
//     that sentence would have published a child-safety claim with nothing
//     behind it, and left it false for as long as the code was ahead of the
//     migrations.
//
// Both now say only what is true of the code as it stands, independent of
// rollout order. When the consent migrations land on production, strengthen
// the second answer deliberately — in the commit that makes it true.
const FAQ_ITEMS: { q: string; a: string; href?: string; hrefLabel?: string }[] = [
  {
    q: "How is this different from UTR's college tools?",
    a: "UTR shows where your rating sits. Seeded uses that to plan your season, judge tournaments and run coach outreach, and gives parents a shared view.",
  },
  {
    q: "Where does the roster data come from?",
    a: "Team ranges are hand-entered, unverified estimates with no published source or check date. We store no rosters or individual player ratings.",
    href: "/methodology",
    hrefLabel: "How we calculate fit",
  },
  {
    q: "My child is 14. Who owns the account?",
    a: "They can hold their own account. For younger players a parent sets it up: onboarding asks for a birth year, and an under-13 account needs an adult in the family to approve it before it can be used.",
    href: "/privacy",
    hrefLabel: "What we store, and for how long",
  },
  {
    q: "What does the free plan include?",
    a: `Browsing the whole school catalogue, team UTR estimates and academic rankings, full school detail pages, the tournament fit checker, and up to ${FREE_TIER_TARGET_SCHOOL_LIMIT} saved target schools.`,
    href: "/pricing",
    hrefLabel: "Compare the plans",
  },
];

// Was a stack of native <details>/<summary>. Two problems with that here:
// the disclosure triangle is the browser's own marker and ignores the
// design system entirely, and the section sat at max-w-[880px] while every
// other section on the page is max-w-content, so it read as a different
// page that had been pasted in.
//
// This is a real accordion: each header is a <button> (so Enter, Space and
// focus come from the platform, not from a keydown handler), carries
// aria-expanded and aria-controls, and the panel it names is the thing that
// shows and hides. Several can be open at once — these are independent
// questions, not a single-choice list.
function Faq() {
  const [open, setOpen] = useState<string[]>([]);
  const toggle = (q: string) =>
    setOpen((prev) => (prev.includes(q) ? prev.filter((x) => x !== q) : [...prev, q]));

  return (
    <section className="seeded-section-y mx-auto max-w-content px-6">
      {/* mt-0, not m-0: m-0 also zeroed .seeded-section-head's 40px bottom
          margin, so the first question sat flush under the heading. */}
      <h2 className={cn(seededSectionHeading, "seeded-section-head mt-0")}>
        Questions parents ask
      </h2>
      <div className="border-t border-line">
        {FAQ_ITEMS.map((item) => {
          const isOpen = open.includes(item.q);
          const panelId = `faq-panel-${item.q.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`;
          return (
            <div key={item.q} className="border-b border-line">
              <h3 className="m-0">
                <button
                  type="button"
                  onClick={() => toggle(item.q)}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  className="flex min-h-11 w-full items-center justify-between gap-4 py-[18px] text-left text-[17px] font-semibold text-ink transition-colors hover:text-grass focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    aria-hidden
                    className={cn(
                      "h-5 w-5 shrink-0 text-stone transition-transform duration-200 motion-reduce:transition-none",
                      isOpen && "rotate-180"
                    )}
                  />
                </button>
              </h3>
              {isOpen && (
                <div id={panelId} className="max-w-[820px] pb-[18px]">
                  <p className="m-0 leading-[1.6] text-stone">{item.a}</p>
                  {item.href && (
                    <Link
                      href={item.href}
                      className="mt-2 inline-block font-semibold text-grass underline underline-offset-4 hover:text-grass-700"
                    >
                      {item.hrefLabel}
                    </Link>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ FINAL CTA */

function FinalCta() {
  // Design system v2 rule 1: one green button, and lime is never a fill.
  // This band used to be a fixed-dark panel with a lime button, sitting
  // directly under another fixed-dark panel with another lime button — two
  // accents fighting the page's green CTAs. Court green on that dark band
  // measured ~2.7:1 in light mode (under the 3:1 a control boundary needs),
  // so the band is now an ordinary surface and the button the ordinary
  // primary: the same pairing, and the same contrast, as every other green
  // button on the site, in both modes.
  return (
    // Design polish round 2 (Figma 06): the page closes on the same fixed
    // court as the hero. White on --c-court is 6.4:1 in both modes; the
    // button is the court's white-with-green pair, not a green-on-green one.
    <section className="bg-[rgb(var(--c-court))] text-[rgb(var(--c-court-text))]">
      <div className="seeded-section-y mx-auto flex max-w-content flex-col items-center gap-6 px-6 text-center">
        <h2 className={cn(seededSectionHeading, "m-0 max-w-[700px] text-balance text-[rgb(var(--c-court-text))]")}>
          Find out where you fit before your next tournament.
        </h2>
        <Link href="/onboarding" className={COURT_PRIMARY_CTA}>
          Get my free fit report
        </Link>
      </div>
    </section>
  );
}

