import { PROJECTION_LABEL_CAP } from "@/lib/projection-rule";
import type { DiagnosticProjection } from "@/lib/fit";
import { EmptyCell } from "@/components/seeded/ui/num";
import type { DiagnosticAnswers } from "@/lib/onboarding/diagnostic";
import { MONTH_NAMES } from "@/lib/time";
import { EstimateChip } from "@/components/seeded/ui/data-note";
import { formatPlayerUtr } from "@/lib/utils";
import { isUsableUtr } from "@/lib/fit";

/** A typed rating, echoed the way every player rating prints: two decimals
 *  (Niran, 2026-11-30, D6), so "8.2" reads "8.20" here as it does on every
 *  other screen. Anything that isn't a usable UTR is echoed as typed; the
 *  field itself says what's wrong with it. */
export function typedUtr(text: string): string {
  const t = text.trim();
  if (!t) return "—";
  const v = Number(t);
  return /^\d+(?:\.\d+)?$/.test(t) && isUsableUtr(v) ? formatPlayerUtr(v) : t;
}

// Board 20's right-hand column: "Your profile so far" (fills in as they
// answer) and the dark "Projected for the summer before senior year" card
// (THE public projection, lib/projection-rule.ts).
//
// Every row and both cards render from the first paint with their final
// boxes — an unanswered row reads "—" — so filling one in never moves
// anything (rule 6, CLS < 0.05). The projection arrives finished from
// lib/fit.ts; this file only prints it.

const ENROLLMENT_LABEL = {
  fall_after_grad: "Fall after graduating",
  spring_after_grad: "Spring after graduating",
  not_sure: "Not sure yet",
} as const;

export function DiagnosticAside({
  answers,
  projection,
}: {
  answers: DiagnosticAnswers;
  projection: DiagnosticProjection | null;
}) {
  const rows: Array<[string, string, boolean?]> = [
    ["Filling in", answers.role === "parent" ? "Parent" : answers.role === "player" ? "Player" : "—"],
    ["Team", answers.gender === "female" ? "Women's" : answers.gender === "male" ? "Men's" : "—"],
    ["UTR today", answers.noUtrYet ? "None yet" : typedUtr(answers.utrTodayText), true],
    ["About 6 months ago", answers.noUtrYet ? "—" : typedUtr(answers.utrSixMonthsText), true],
    ["About a year ago", answers.noUtrYet ? "—" : typedUtr(answers.utrYearText), true],
    ["Graduates", answers.gradYear ? `Class of ${answers.gradYear}` : "—"],
    [
      "Born",
      answers.birthMonth && answers.birthYear
        ? `${MONTH_NAMES[answers.birthMonth - 1]} ${answers.birthYear}`
        : "—",
    ],
    ["Starts college", answers.enrollmentTerm ? ENROLLMENT_LABEL[answers.enrollmentTerm] : "—"],
    ["GPA", answers.gpaText.trim() || "—", true],
    // Players only — a parent is never asked (lib/onboarding/diagnostic.ts).
    ...(answers.role === "player"
      ? ([["Tournaments planned", answers.tournamentsPlannedText.trim() || "—", true]] as Array<
          [string, string, boolean?]
        >)
      : []),
  ];

  return (
    <aside aria-label="Your answers so far" className="flex min-w-0 flex-col gap-5">
      <section className="rounded-card border border-line bg-card p-5 sm:p-6">
        <h2 className="m-0 font-sans text-lg font-semibold leading-snug text-ink">Your profile so far</h2>
        <dl className="m-0 mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {rows.map(([label, value, mono]) => (
            <div key={label} className="contents">
              <dt className="text-stone">{label}</dt>
              <dd
                className={
                  mono && value !== "—" && value !== "None yet"
                    ? "m-0 truncate text-right font-mono tabular-nums text-ink"
                    : "m-0 truncate text-right text-ink"
                }
              >
                {/* An unanswered row is the quiet dash (LAYOUT_RULES §4). */}
                {value === "—" ? <EmptyCell label="Not answered yet" /> : value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section
        aria-label={PROJECTION_LABEL_CAP}
        // A hairline edge so the night card keeps its shape on a dark page.
        className="rounded-card border border-white/10 bg-[rgb(var(--c-night))] p-5 text-[rgb(var(--c-night-text))] sm:p-6"
      >
        <p className="m-0 text-[13px] font-semibold text-[rgb(var(--c-night-soft))]">
          {PROJECTION_LABEL_CAP}
        </p>
        <div className="mt-2 flex min-h-[52px] items-center gap-3">
          {/* Lime marks "you" — the only lime on the page (rule 1). */}
          <span className="font-mono text-[44px] font-semibold leading-none tabular-nums text-lime-accent">
            {projection ? projection.display : "—"}
          </span>
          {projection?.isEstimate && (
            <EstimateChip className="border-[rgb(var(--c-night-soft))] text-[rgb(var(--c-night-soft))]" />
          )}
        </div>
        <p className="m-0 mt-2 min-h-[40px] text-[13px] leading-snug text-[rgb(var(--c-night-soft))]">
          {projection
            ? projection.recentChange
              ? `${projection.note} UTR ${projection.recentChange}.`
              : projection.note
            : answers.noUtrYet
              ? "No UTR yet, so there is nothing to project."
              : "Fills in once you add a UTR and a grad year."}
        </p>
      </section>
    </aside>
  );
}
