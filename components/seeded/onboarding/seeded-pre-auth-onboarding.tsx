"use client";

import { teamRangeNote } from "@/lib/db/schools";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { Gender, SchoolLite } from "@/lib/types";
import { programGenderFor } from "@/lib/types";
import { schoolRangeBar, schoolUtrRange, teamFitNumber, utrToPct } from "@/lib/school-fit";
import { buildDiagnosticFitReport, type FitView } from "@/lib/fit";
import { PROJECTION_LABEL, PROJECTION_LABEL_CAP, type ProjectionCaps } from "@/lib/projection-rule";
import {
  fitLabelText,
  SEE_ALL_PROGRAMS,
  closestProgramAbove,
  defaultFitTab,
  emptyBandSentence,
  fitReportLead,
  nothingInRangeSentence,
  ratingBasisLabel,
  ratingWithBasis,
  type RatingBasis,
  type FitTabBand,
  lowerFirst,
  teamRangeCaption,
  recruitingUtrLine,
} from "@/lib/fit-copy";
import { FitKey, FitMeaning } from "@/components/seeded/ui/fit-key";
import { NumText } from "@/components/seeded/ui/num";
import { diagnosticValues, type DiagnosticAnswers } from "@/lib/onboarding/diagnostic";
import { DataNote } from "@/components/seeded/ui/data-note";
import { cn, formatPlayerUtr, formatUtrEstimate, plural } from "@/lib/utils";
import { RECRUITING_TIMING_NOTE } from "@/lib/config/growth";
import { FIT_BAND_LABEL, FIT_BAND_ORDER, FitBandIcon } from "@/components/seeded/ui/fit-badge";
import { RangeBar } from "@/components/seeded/ui/range-bar";
import { DiagnosticSaveForm } from "@/components/seeded/onboarding/diagnostic/diagnostic-save";
import { SignedInDiagnosticSave } from "@/components/seeded/onboarding/diagnostic/diagnostic-save-signed-in";
import { seededLinkButtonClass } from "@/components/seeded/ui/button";

// The fit report at the end of the /onboarding diagnostic (board 20, "See my
// fit report"). Pre-auth: it renders from the answers alone, no account.
//
// ONE report, from lib/fit.ts's buildDiagnosticFitReport — the same
// projection the diagnostic's "Projected UTR" card showed, so the number a
// family read one screen earlier is the number every band here is judged
// at. Headline, toggle, tab counts, every row band and the projection panel
// all read that one report, so they cannot disagree (lib/fit-single-source
// .test.ts, block a2, reads this file).

export function DiagnosticFitReport({
  schools,
  answers,
  onEdit,
  signedIn = false,
  projectionCaps,
}: {
  schools: SchoolLite[];
  /** THE public projection's caps (lib/projection-rule.ts), from the server. */
  projectionCaps: ProjectionCaps;
  answers: DiagnosticAnswers;
  onEdit: () => void;
  /** Signed in, not onboarded yet: the aside saves to their own profile
   * instead of offering a sign-up form for an account they already have. */
  signedIn?: boolean;
}) {
  const values = diagnosticValues(answers);
  const gender: Gender = programGenderFor(values.gender ?? "female");
  const parent = answers.role === "parent";
  const filtered = useMemo(() => schools.filter((s) => s.gender === gender), [schools, gender]);

  const [view, setView] = useState<FitView | null>(null);
  const built = useMemo(
    () =>
      values.gradYear != null && values.gender != null
        ? buildDiagnosticFitReport({
            todayUtr: values.utrToday,
            sixMonthsAgoUtr: values.utrSixMonthsAgo,
            yearAgoUtr: values.utrYearAgo,
            graduationYear: values.gradYear,
            gender: values.gender,
            schools: filtered,
            view: view ?? undefined,
            cap: projectionCaps[gender],
          })
        : null,
    [values.utrToday, values.utrSixMonthsAgo, values.utrYearAgo, values.gradYear, values.gender, filtered, view, projectionCaps, gender]
  );
  const report = built?.report ?? null;
  const projection = built?.projection ?? null;
  const today = values.utrToday;

  const counts = report?.counts ?? { reach: 0, target: 0, likely: 0, outOfRange: 0 };
  const total = report?.inRange ?? 0;

  // A4: open on the first non-empty band (Out of range when that is all
  // there is), not on an empty Target tab. Null until the visitor picks one.
  const [pickedTab, setTab] = useState<FitTabBand | null>(null);
  const tab: FitTabBand = pickedTab ?? defaultFitTab(counts);
  const tabRows = useMemo(
    () =>
      filtered
        .filter((s) => report?.bandBySlug.get(s.slug) === tab)
        .sort((a, b) => teamFitNumber(a).value - teamFitNumber(b).value),
    [filtered, report, tab]
  );

  const who = parent ? "your player" : "you";
  // Nothing in range (Target + Likely = 0) in the view shown: say so with
  // the catalogue count and the nearest estimated range, never "0 programs"
  // alone (A-001). Today's rating; see nothingInRangeSentence for why that
  // stays true in the projected view.
  const zeroInput = {
    programCount: filtered.length,
    programLabel: GENDER_LABEL[gender].toLowerCase(),
    utr: today,
    closest: closestProgramAbove(today, filtered),
  };
  const nothingInRange = report && total === 0 ? nothingInRangeSentence({ ...zeroInput }) : null;
  // A4: with nothing in range today or by the summer, the headline IS the
  // zero sentence (closest program + its gap, an estimate), so the zero
  // card below does not repeat it and the "0 Target and 0 Likely" lines go.
  const lead = report ? fitReportLead(report, parent ? "parent" : "player", zeroInput) : null;
  const leadIsZeroSentence = lead != null && lead === nothingInRangeSentence(zeroInput);

  // Arriving here is a new screen after a click: start at its top, and put
  // focus on its heading so a screen reader announces the result.
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="min-h-[calc(100vh-57px)] bg-cream">
      <div className="mx-auto flex max-w-content flex-wrap items-start gap-6 px-4 pb-16 pt-8 sm:px-6">
        <section className="min-w-0 flex-[999_1_640px]">
          <p className="m-0 text-sm text-stone">
            {GENDER_LABEL[gender]} · {today != null ? <>UTR <span className="tabular-nums">{formatPlayerUtr(today)}</span></> : "No UTR yet"}
            {values.gradYear != null ? ` · Class of ${values.gradYear}` : ""}
            {values.gpa != null ? ` · GPA ${answers.gpaText.trim()}` : ""}{" "}
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex min-h-11 items-center font-semibold text-grass hover:text-grass-700 sm:min-h-6"
            >
              Change answers
            </button>
          </p>
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="mt-2 font-seeded text-4xl font-bold leading-[1.1] tracking-[-0.02em] text-balance text-ink focus:outline-none"
          >
            {/* A-006: leads with today, then what the planning pace could
                make it. Both counts carry their date (lib/fit-copy.ts). */}
            {!report
              ? `Add a UTR to see ${parent ? "your player's" : "your"} fit.`
              : lead}
          </h1>
          {report && counts.target + counts.likely > 0 && (
            <p className="mt-2 text-base text-stone">
              {report.utr.isProjected && report.view === "recruiting"
                ? `${PROJECTION_LABEL_CAP}: ${counts.target} Good match and ${counts.likely} Strong fit.`
                : `Today: ${counts.target} Good match and ${counts.likely} Strong fit.`}
            </p>
          )}
          <p className="mt-2 text-base text-stone">
            Fit compares {parent ? "the" : "your"} rating with each team&rsquo;s range.
            They change when the UTR does.
          </p>

          {report?.canToggle && (
            <div
              role="group"
              aria-label="Which rating to judge fit by"
              className="mt-4 inline-flex rounded-lg border border-line bg-card p-1"
            >
              {([
                ["recruiting", "Summer before senior year"],
                ["today", "Today"],
              ] as const).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setView(v)}
                  aria-pressed={report.view === v}
                  className={cn(
                    "min-h-11 rounded-md px-4 font-sans text-[15px] font-semibold transition-colors",
                    report.view === v ? "bg-ink text-cream" : "text-ink hover:bg-subtle-hover"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <section
            aria-label="Projected rating at recruiting time"
            className="mt-5 rounded-card border border-line bg-card p-5 sm:p-6"
          >
            {!report || !projection ? (
              <>
                <p className="m-0 font-semibold text-ink">No rating yet</p>
                <p className="mt-1 text-sm text-stone">
                  Add a UTR and we&rsquo;ll show where {who} {parent ? "is" : "are"} headed by the
                  summer before senior year. We won&rsquo;t guess one.
                </p>
              </>
            ) : projection.isEstimate ? (
              <>
                {/* The player's number, said the way every page says it
                    (Niran, 2026-12-14). */}
                <p className="m-0 text-[20px] font-semibold leading-7 text-ink">
                  <NumText text={recruitingUtrLine(report.utr, today)} />
                </p>
                <p className="mt-1.5 text-sm text-stone">
                  {PROJECTION_LABEL_CAP}. {projection.note}
                </p>
                {report.todayInRange + report.recruitingInRange > 0 && (
                  <p className="mt-2.5 text-sm text-ink">
                    Programs in range:{" "}
                    <strong className="tabular-nums">{report.todayInRange}</strong> today
                    → <strong className="tabular-nums">{report.recruitingInRange}</strong>{" "}
                    {PROJECTION_LABEL}.
                  </p>
                )}
                {projection.recentChange && (
                  <p className="mt-2.5 text-sm text-stone">
                    {parent ? "Their" : "Your"} UTR is {projection.recentChange}. Context only: the
                    projection uses today&rsquo;s rating.
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="m-0 text-[20px] font-semibold leading-7 text-ink">
                  <NumText text={recruitingUtrLine(report.utr, today)} />
                </p>
                <p className="mt-1 text-sm text-stone">{projection.note}</p>
              </>
            )}
            {/* "Projected to the summer before senior year" is only true
                when a projection was made. */}
            {/* No early-decision line here: the diagnostic's result screen,
                one click before this one, already says it (C16 — once). */}
            {projection?.isEstimate && (
              <p className="mt-3 border-t border-line pt-3 text-sm text-stone">{RECRUITING_TIMING_NOTE}</p>
            )}
          </section>

          {nothingInRange && (
            <div className="mt-6 rounded-card border border-line bg-card p-5 sm:p-6">
              {!leadIsZeroSentence && <p className="m-0 font-semibold text-ink">{nothingInRange}</p>}
              <p className={cn("text-sm text-stone", !leadIsZeroSentence && "mt-1.5", leadIsZeroSentence && "m-0")}>
                That is a fact about our catalogue, not a verdict on the player.
              </p>
              <div className="mt-3.5 flex flex-wrap gap-3">
                <Link
                  href={SEE_ALL_PROGRAMS.href}
                  className={seededLinkButtonClass("secondary")}
                >
                  {SEE_ALL_PROGRAMS.label}
                </Link>
                <Link
                  href="/tournament-fit"
                  className={seededLinkButtonClass("secondary")}
                >
                  Check a tournament instead
                </Link>
              </div>
            </div>
          )}

          {report && (
            <>
              <div role="tablist" aria-label="Fit" className="mt-6 flex flex-wrap gap-2">
                {FIT_BAND_ORDER.map((band) => (
                  <button
                    key={band}
                    type="button"
                    role="tab"
                    aria-selected={tab === band}
                    onClick={() => setTab(band)}
                    className={
                      tab === band
                        ? "min-h-11 rounded-lg border border-ink bg-ink px-4 font-sans text-[15px] font-semibold text-cream"
                        : "min-h-11 rounded-lg border border-line bg-card px-4 font-sans text-[15px] font-semibold text-ink transition-colors hover:bg-subtle-hover active:bg-grass-50"
                    }
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <FitBandIcon band={band} />
                      {BAND_LABEL[band]} {band === "out-of-range" ? counts.outOfRange : counts[band]}
                    </span>
                  </button>
                ))}
              </div>

              {/* What the open tab's label means, in its own words. */}
              <FitMeaning band={tab} who={parent ? "your player" : null} className="mt-3 text-sm" />

              <div className="mt-3 overflow-hidden rounded-card border border-line bg-card">
                <div className="grid grid-cols-[2.2fr_2fr] gap-4 border-b border-line px-5 py-3 text-[13px] font-medium text-stone">
                  <span>Program</span>
                  <span>
                    {report.utr.isProjected && report.view === "recruiting"
                      ? `${parent ? "Their" : "Your"} projected UTR (estimate) vs team range`
                      : `${parent ? "Their" : "Your"} UTR vs team range`}
                  </span>
                </div>
                {tabRows.length === 0 ? (
                  <p className="px-5 py-6 text-sm text-stone">{emptyBandSentence(tab)}</p>
                ) : (
                  tabRows.map((s) => {
                    const range = schoolUtrRange(s);
                    const bar = schoolRangeBar(s);

                    const row = report.rows.find((r) => r.slug === s.slug);
                    const projectedView = report.utr.isProjected && report.view === "recruiting";
                    // The dot sits where the row's band was judged: the
                    // estimate in the summer view, today's rating today.
                    const judging = projectedView || today == null ? report.utr.value : today;
                    // Which rating the dot is, in the one vocabulary every
                    // screen uses (lib/fit-copy.ts, final-check A2).
                    const basis: RatingBasis = projectedView ? { kind: "estimate", year: report.utr.year } : { kind: "today" };
                    const whoLabel = parent ? "Player" : "You";
                    return (
                      <div
                        key={s.id}
                        className="grid grid-cols-[2.2fr_2fr] items-center gap-4 border-b border-line px-5 py-3.5 last:border-0"
                      >
                        <div>
                          <strong className="text-[15px] text-ink">{s.shortName}</strong>
                          <div className="text-[13px] text-stone">
                            {[s.division, s.conference, s.state].filter(Boolean).join(" · ")}
                          </div>
                          {row?.differs && (
                            <div className="mt-1 text-[13px] text-stone">
                              {/* An unchecked team's label keeps its est. mark here too. */}
                              Today: {fitLabelText(row.todayBand, !s.utrRange)} &rarr; Projected:{" "}
                              <strong className="font-semibold text-ink">
                                {fitLabelText(row.recruitingBand, !s.utrRange)}
                              </strong>
                            </div>
                          )}
                        </div>
                        <RangeBar
 checked={Boolean(s.utrRange)}
                          rangeKnown={bar.rangeKnown}
                          lineup={Boolean(s.utrRange?.lineup)}
                          rangeStartPct={bar.rangeStartPct}
                          rangeEndPct={bar.rangeEndPct}
                          medianPct={bar.tickPct}
                          youPct={utrToPct(judging)}
                          caption={
                            projectedView
                              ? `${ratingWithBasis(judging, basis, whoLabel)}${today != null ? ` · ${formatPlayerUtr(today)} today` : ""} · ${lowerFirst(teamRangeCaption(range, s.utrRange?.mean, s.utrRange))}`
                              : `${ratingWithBasis(judging, basis, whoLabel)} · ${lowerFirst(teamRangeCaption(range, s.utrRange?.mean, s.utrRange))}`
                          }
                          low={bar.low}
                          median={bar.middle}
                          mean={s.utrRange?.mean}
                          high={bar.high}
                          you={judging}
                          youLabel={whoLabel}
                          youBasis={ratingBasisLabel(basis)}
                          youIsEstimate={projectedView}
                          todayPct={projectedView && today != null ? utrToPct(today) : null}
                          today={projectedView ? today : null}
                        />
                      </div>
                    );
                  })
                )}
                <DataNote className="px-5 py-3">{teamRangeNote(tabRows)}</DataNote>
              </div>
              <FitKey who={parent ? "your player" : null} className="mt-3" />
            </>
          )}
        </section>

        <aside className="min-w-0 flex-[1_1_340px] rounded-card border border-line bg-card p-5 sm:p-6">
          <h2 className="m-0 text-xl text-ink">
            {signedIn ? "Save to your profile" : parent ? "Make your parent account" : "Save your report"}
          </h2>
          <p className="mb-5 mt-2 text-[15px] leading-[1.5] text-stone">
            {signedIn
              ? "Every answer goes on your profile, and your fit updates each time you log a result."
              : parent
                ? "Free. You'll get a family code to give your player."
                : "Free account. Every answer comes with you, and your fit updates each time you log a result."}
          </p>
          {signedIn ? (
            <SignedInDiagnosticSave answers={answers} />
          ) : (
            <DiagnosticSaveForm answers={answers} idPrefix="report-save" />
          )}
        </aside>
      </div>
      <p className="mx-auto max-w-content px-6 pb-4 text-xs text-stone">
        Fit uses {parent ? "the" : "your"} UTR and each program&apos;s roster range:{" "}
        {plural(filtered.length, "program", "programs")} for {GENDER_LABEL[gender]} in the catalog.
      </p>
    </div>
  );
}

// Band words come from the one fit pill (components/seeded/ui/fit-badge.tsx).
const BAND_LABEL = FIT_BAND_LABEL;
const GENDER_LABEL: Record<Gender, string> = { women: "Women's", men: "Men's" };
