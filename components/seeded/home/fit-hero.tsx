"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { AlertCircle, ChevronDown } from "lucide-react";
import type { Gender } from "@/lib/types";
import { FIT_RATING_ONLY_NOTE, type SchoolFitBand } from "@/lib/school-fit";
import {
  DIVISION_ONE_MOSTLY,
  divisionMix,
  HERO_EMPTY_LINE,
  HERO_SCALE_ORDER,
  heroAnswer,
  heroBandLinkLabel,
  heroBasisLine,
  heroButtonLabel,
  heroClampLine,
  heroCountsSentence,
  heroDivisionLine,
  heroMarkerLabel,
  heroMarkerSentence,
  heroScale,
  heroSentence,
  heroSentenceText,
  type HeroAnswer,
  type HeroScale,
  type LandingGender,
  type HeroTeam,
} from "@/lib/landing-fit";
import { fitGradYears, type FitFilter, type FitInputs, readFitInputs, SCHOOLS_CLOSEST, schoolsFitHref, writeFitInputs } from "@/lib/fit-inputs";
import { FIT_BAND_LABEL, FIT_BAND_SOLID } from "@/components/seeded/ui/fit-badge";
import { FitMeaning } from "@/components/seeded/ui/fit-key";
import { seededCardHeading } from "@/components/seeded/ui/heading";
import { Num, NumText } from "@/components/seeded/ui/num";
import { cn } from "@/lib/utils";
import { YOU_MARKER } from "@/components/seeded/ui/you-marker";
import { focusHeroUtr, HERO_UTR_ID } from "./focus-utr";

/** The landing projection's cap per gender: whole numbers, worked out on
 * the server (landingProjectionCaps in app/page.tsx). */
export type LandingCaps = Record<LandingGender, number | null>;

// The top of the home page (Niran, 2026-12-12): a hero whose headline IS the
// calculator ("A [9.4] UTR is in range at 99 college teams.", in range being
// Strong fits and Good matches together) and, right under it, the same answer
// drawn to scale on a line of team averages. One set of inputs drives both;
// every number comes from lib/landing-fit.ts (the one fit rule on THE public
// projection, lib/projection-rule.ts).
//
// Kept calm on purpose (Niran's second brief, 2026-12-12): a headline that
// stops growing at 96px, two small selectors, one button, one muted line;
// the scale is one bar, one marker and one row of four counts.
//
// The first paint is complete on the server: 9.4, women's teams and the
// default class, judged on the page's own render date. What a visitor types
// is remembered for the visit (lib/fit-inputs.ts) and read back by the
// Schools page, a school page and the quiz. It is never in a link's address
// (Niran, 2026-12-13), so it never reaches a page-view log or analytics.

/** White on the hero's dark green, at full and reduced strength. */
const ON_COURT = "text-[rgb(var(--c-court-text))]";
const ON_COURT_MUTED = "text-[rgb(var(--c-court-text)/0.78)]";
const COURT_FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[rgb(var(--c-court-text))]";

/** How long the bar, the marker and the labels take to move. Reduced motion
 *  turns every transition off (app/globals.css). */
const MOVE = "duration-150 ease-out";

/** Typing has paused for this long before a screen reader hears the new
 *  sentence. */
const ANNOUNCE_AFTER_MS = 800;

export function HomeFitTop({
  schools,
  renderedAt,
  projectionCaps,
}: {
  schools: HeroTeam[];
  renderedAt: string;
  projectionCaps: LandingCaps;
}) {
  const years = useMemo(() => fitGradYears(new Date(renderedAt)), [renderedAt]);
  const [utrText, setUtrText] = useState("9.4");
  const [gender, setGender] = useState<Gender>("women");
  const [gradYear, setGradYear] = useState(() => years[1] ?? years[0]);
  // No error styling until the visitor has left the field.
  const [left, setLeft] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // The projection counts from today. The first render uses the page's own
  // render date so it matches the prerendered HTML, then the visitor's date
  // takes over, with anything they typed earlier in this visit.
  const [today, setToday] = useState(() => new Date(renderedAt));
  useEffect(() => {
    setToday(new Date());
    const kept = readFitInputs();
    if (kept?.utr) setUtrText(kept.utr);
    if (kept?.gradYear != null && years.includes(kept.gradYear)) setGradYear(kept.gradYear);
    if (kept?.gender) setGender(kept.gender);
    // The header's "Check my fit" from another page lands here.
    if (window.location.hash === `#${HERO_UTR_ID}`) focusHeroUtr();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only: restore this visit's inputs once
  }, []);

  const teams = useMemo(() => schools.filter((s) => s.gender === gender), [schools, gender]);
  const { parsed, answer } = useMemo(
    () => heroAnswer({ utrText, graduationYear: gradYear, gender, schools: teams, today, cap: projectionCaps[gender] }),
    [utrText, gradYear, gender, teams, today, projectionCaps]
  );
  const scale = useMemo(() => heroScale(teams, answer), [teams, answer]);
  // "Division 1" is said only while most of this team type's list is.
  const mostlyDivisionOne = divisionMix(teams).d1Share > DIVISION_ONE_MOSTLY;
  const sentence = heroSentence(answer, utrText, mostlyDivisionOne);
  const sentenceText = heroSentenceText(sentence, utrText);

  // What travels: the rating as fit reads it, never a half-typed one.
  const inputs: FitInputs = { utr: answer?.utrText ?? "", gradYear, gender };
  const remember = (next: Partial<FitInputs>) => writeFitInputs({ ...inputs, ...next });

  // Announced politely, once typing pauses. Nothing is announced on load.
  const said = answer ? [sentenceText, answer.clamped ? heroClampLine(answer.currentUtr) : ""].filter(Boolean).join(" ") : HERO_EMPTY_LINE;
  const [announced, setAnnounced] = useState("");
  const firstSaid = useRef(true);
  useEffect(() => {
    if (firstSaid.current) {
      firstSaid.current = false;
      return;
    }
    const timer = window.setTimeout(() => setAnnounced(said), ANNOUNCE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [said]);

  const invalid = left && parsed.state !== "ok";
  // The button opens the headline's group: Strong fit and Good match
  // together. With only Long shots it opens every team, closest first. The
  // rating is not in the link: it travels in this visit's memory, written
  // again on the way out so the defaults nobody typed arrive too.
  const listHref = schoolsFitHref(inputs, answer?.group === "out-of-range" ? SCHOOLS_CLOSEST : (answer?.group as FitFilter | null | undefined));
  const bandHref = (band: SchoolFitBand) => schoolsFitHref(inputs, band);
  const carry = () => remember({});

  // "UTR" stays on the input's line; the rest of the sentence wraps freely.
  const afterUtr = sentence.middle.replace(/^UTR\s*/, "");
  // Digits are one "ch" each (tabular); a point is narrower.
  const points = (utrText.match(/[.,]/g) ?? []).length;
  const inputWidth = `calc(${Math.max(utrText.length - points, utrText.length === 0 ? 2 : 1)}ch + ${(points * 0.26 + 0.2).toFixed(2)}em)`;

  return (
    <>
      <section className={cn("bg-[rgb(var(--c-court-deep))]", ON_COURT)}>
        <div className="mx-auto max-w-content px-6 pb-9 pt-6 md:pt-7">
          <div className="flex items-center gap-2">
            <HeroSelect
              id="hero-team"
              label="Team type"
              value={gender}
              onChange={(v) => {
                const next = v === "men" ? "men" : "women";
                setGender(next);
                remember({ gender: next });
              }}
            >
              <option value="women">Women&apos;s teams</option>
              <option value="men">Men&apos;s teams</option>
            </HeroSelect>
            <HeroSelect
              id="hero-class"
              label="Graduation year"
              value={String(gradYear)}
              onChange={(v) => {
                setGradYear(Number(v));
                remember({ gradYear: Number(v) });
              }}
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  Class of {y}
                </option>
              ))}
            </HeroSelect>
          </div>

          {/* Two lines are held for the sentence from a tablet up, three on a
              wide phone and four on a narrow one (line height 1.05), so a
              shorter answer does not pull the page up. */}
          <h1 className={cn("home-hero-title m-0 mt-5 min-h-[4.2em] font-seeded font-bold sm:min-h-[3.15em] md:min-h-[2.1em]", ON_COURT)}>
            <span className="whitespace-nowrap">
              {sentence.article}{" "}
              <input
                ref={inputRef}
                id={HERO_UTR_ID}
                value={utrText}
                onChange={(e) => {
                  setUtrText(e.target.value);
                  setLeft(false);
                  const typed = heroAnswer({ utrText: e.target.value, graduationYear: gradYear, gender, schools: teams, today, cap: projectionCaps[gender] });
                  remember({ utr: typed.answer?.utrText ?? "" });
                }}
                onBlur={() => {
                  setLeft(true);
                  // An out-of-range number becomes the one the answer uses.
                  if (parsed.state === "ok" && parsed.clamped) setUtrText(parsed.text);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                aria-label="Your UTR"
                aria-invalid={invalid || undefined}
                aria-describedby="hero-fit-lines"
                inputMode="decimal"
                enterKeyHint="done"
                autoComplete="off"
                maxLength={5}
                style={{ width: inputWidth }}
                className={cn(
                  "box-content inline-block h-[0.9em] min-w-0 rounded-t-[0.07em] border-0 border-b-[0.06em] border-solid border-lime-accent bg-[rgb(var(--c-court-text)/0.09)] px-[0.07em] py-0 text-center align-baseline font-[inherit] leading-none tracking-[inherit] text-lime-accent caret-[rgb(var(--c-court-text))] transition-colors selection:bg-[rgb(var(--c-court-text)/0.3)] selection:text-[rgb(var(--c-court-text))] hover:bg-[rgb(var(--c-court-text)/0.14)] focus:bg-[rgb(var(--c-court-text)/0.18)] focus-visible:outline focus-visible:outline-[length:max(2px,0.025em)] focus-visible:outline-offset-[0.035em] focus-visible:outline-[rgb(var(--c-court-text))]",
                  invalid && "border-dashed border-[rgb(var(--c-court-text))]"
                )}
              />{" "}
              UTR
            </span>{" "}
            {afterUtr}
            {sentence.count && (
              <>
                {" "}
                <span className="tabular-nums text-lime-accent">{sentence.count}</span> {sentence.tail}
              </>
            )}
          </h1>
          <p className="sr-only" aria-live="polite" aria-atomic="true">
            {announced}
          </p>

          {/* The button and ONE muted line. The scale under the hero carries
              the four counts. */}
          <div className="mt-6 flex flex-col gap-x-6 gap-y-4 md:flex-row md:items-center">
            <Link
              href={listHref}
              onClick={carry}
              className={cn(
                "inline-flex min-h-[52px] shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-[rgb(var(--c-court-text))] px-6 font-sans text-base font-semibold text-[rgb(var(--c-court-deep))] transition-[background-color,transform] duration-150 hover:bg-[rgb(var(--c-court-text)/0.9)] active:translate-y-px active:bg-[rgb(var(--c-court-text)/0.8)] motion-reduce:active:translate-y-0",
                COURT_FOCUS
              )}
            >
              <NumText text={heroButtonLabel(answer, teams.length)} />
            </Link>
            <div id="hero-fit-lines" className={cn("flex min-h-[66px] min-w-0 flex-col text-[15px] leading-[1.45] md:min-h-[44px] md:justify-center lg:min-h-0", ON_COURT_MUTED)}>
              {answer ? (
                <>
                  {/* Only when the typed number was outside 1.0 to 16.5. */}
                  {answer.clamped && (
                    <p className={cn("m-0", ON_COURT)}>
                      <NumText text={heroClampLine(answer.currentUtr)} />
                    </p>
                  )}
                  <p className="m-0">
                    <NumText text={heroBasisLine(answer)} />{" "}
                    <HowWeCalculate />
                  </p>
                </>
              ) : (
                <p className={cn("m-0 flex items-center gap-2", invalid && cn("font-semibold", ON_COURT))}>
                  {invalid && <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />}
                  <span>
                    <NumText text={HERO_EMPTY_LINE} /> <HowWeCalculate />
                  </span>
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      <ScaleSection scale={scale} answer={answer} bandHref={bandHref} onLeave={carry} divisionLine={heroDivisionLine(teams)} />
    </>
  );
}

function HowWeCalculate() {
  return (
    <Link
      href="/methodology#public-projection"
      className={cn(
        "whitespace-nowrap font-medium underline decoration-[rgb(var(--c-court-text)/0.5)] underline-offset-4 hover:decoration-[rgb(var(--c-court-text))]",
        ON_COURT,
        COURT_FOCUS
      )}
    >
      How we calculate fit
    </Link>
  );
}

/** A quiet outlined pill holding a native select. */
function HeroSelect({
  id,
  label,
  value,
  onChange,
  children,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <span className="relative inline-flex">
      <select
        id={id}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          // 44px to touch on a phone, 36px with a pointer.
          "h-11 cursor-pointer appearance-none rounded-pill border border-[rgb(var(--c-court-text)/0.4)] bg-transparent pl-3 pr-8 font-sans text-sm font-medium transition-colors hover:border-[rgb(var(--c-court-text)/0.8)] hover:bg-[rgb(var(--c-court-text)/0.08)] sm:h-9 [&>option]:bg-card [&>option]:text-ink",
          ON_COURT,
          COURT_FOCUS
        )}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2" aria-hidden />
    </span>
  );
}

/* -------------------------------------------------------------- SCALE */

/** The marker's label is held this far inside each end of the line, so it
 *  is never cut off (half its own width). */
const MARKER_HALF_PX = 40;
const pct = (fraction: number) => `${(fraction * 100).toFixed(3)}%`;

function ScaleSection({
  scale,
  answer,
  bandHref,
  onLeave,
  divisionLine,
}: {
  scale: HeroScale | null;
  answer: HeroAnswer | null;
  bandHref: (band: SchoolFitBand) => string;
  /** Called as a link to the Schools list is followed. */
  onLeave: () => void;
  /** The one caption, or null when it would not be true. */
  divisionLine: string | null;
}) {
  const bands = HERO_SCALE_ORDER.map(
    (band) => scale?.bands.find((b) => b.band === band) ?? { band, start: 0, width: 0, count: 0 }
  );
  const marker = scale?.marker ?? null;
  const off = scale?.markerOff ?? null;

  return (
    <section aria-labelledby="fit-scale-heading" className="bg-cream">
      <div className="mx-auto max-w-content px-6 pb-10 pt-7">
        <h2 id="fit-scale-heading" className={cn(seededCardHeading, "m-0")}>
          See where your UTR gets you.
        </h2>
        {/* The same information as one sentence, for a screen reader. */}
        <p className="sr-only">
          {answer
            ? `${heroCountsSentence(answer)} ${heroMarkerSentence(answer)}, ${off === "below" ? "below" : off === "above" ? "above" : "on"} a line of lineup average UTR from ${scale?.min} to ${scale?.max}.`
            : "Type your UTR above to see how many teams are a Strong fit, a Good match, a Stretch and a Long shot."}
        </p>

        {/* The marker's label sits above the bar and the tick numbers below
            it, so the two can never meet. */}
        <div className="relative mt-3 h-7" aria-hidden>
          <span
            className={cn(
              "absolute bottom-1.5 inline-flex items-center whitespace-nowrap text-[13px] font-semibold leading-none text-ink transition-[left,opacity]",
              // Off the line the label sits at that end and says which side.
              off === "below" ? "translate-x-0" : off === "above" ? "-translate-x-full" : "-translate-x-1/2",
              MOVE,
              marker === null && "opacity-0"
            )}
            style={{
              left: off === "below" ? "0%" : off === "above" ? "100%" : `clamp(${MARKER_HALF_PX}px, ${pct(marker ?? 0.5)}, calc(100% - ${MARKER_HALF_PX}px))`,
            }}
          >
            <NumText text={answer ? heroMarkerLabel(answer, off) : "You"} />
          </span>
        </div>

        {/* The bar: a number line of team average UTR, split by the fit rule
            into four solid colours. */}
        <div className="relative h-7">
          <div className="absolute inset-0 flex items-center justify-center rounded-pill bg-line px-3 text-[13px] text-stone" aria-hidden>
            {!answer && "Type your UTR above to fill this in."}
          </div>
          <div className="absolute inset-0 overflow-hidden rounded-pill">
            {bands.map((b) => {
              const open = b.width > 0 && b.count > 0;
              // A pointer's shortcut to the same list as the count under
              // the bar, which is the link a keyboard and a screen reader use.
              return (
                <Link
                  key={b.band}
                  href={bandHref(b.band)}
                  aria-hidden
                  tabIndex={-1}
                  onClick={open ? onLeave : (e) => e.preventDefault()}
                  title={`${FIT_BAND_LABEL[b.band]} ${b.count}`}
                  className={cn(
                    "absolute inset-y-0 border-r-2 border-cream transition-[left,width,filter] last:border-r-0",
                    MOVE,
                    FIT_BAND_SOLID[b.band],
                    b.width <= 0 && "invisible",
                    open ? "hover:brightness-90" : "pointer-events-none"
                  )}
                  style={{ left: pct(b.start), width: pct(b.width) }}
                />
              );
            })}
          </div>
          {/* You: one dark line through the bar at the rating fit is judged
              on, held at the nearest end when the rating is off the line. */}
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute -bottom-1 -top-1.5 z-20 w-[3px] -translate-x-1/2 rounded-full bg-ink transition-[left,opacity]",
              MOVE,
              marker === null && "opacity-0"
            )}
            style={{ left: pct(marker ?? 0.5) }}
          />
          {/* …with the ball on it: the same "you" as every other scale on
              the site (YOU_MARKER). */}
          <span
            aria-hidden
            className={cn("pointer-events-none absolute top-1/2 z-20 transition-[left,opacity]", YOU_MARKER, MOVE, marker === null && "opacity-0")}
            style={{ left: pct(marker ?? 0.5) }}
          />
        </div>

        {/* Whole UTR values only, small and muted. */}
        <div className="relative mt-1.5 h-5" aria-hidden>
          {scale?.ticks.map((t, i) => {
            const at = i / (scale.ticks.length - 1);
            const end = i === 0 ? "start" : i === scale.ticks.length - 1 ? "end" : "mid";
            return (
              <span
                key={t}
                className={cn(
                  "absolute top-0 text-[13px] leading-none tabular-nums text-stone",
                  end === "end" ? "-translate-x-full" : end === "mid" && "-translate-x-1/2",
                  // A long line on a phone: a number at every other tick.
                  scale.ticks.length > 11 && i % 2 === 1 && "max-sm:hidden"
                )}
                style={{ left: pct(at) }}
              >
                {t}
              </span>
            );
          })}
        </div>

        {/* One row of four, in the bar's order; two by two on a phone. */}
        <ul className="m-0 mt-4 grid list-none grid-cols-2 gap-x-6 gap-y-3 p-0 sm:grid-cols-4">
          {bands.map((b) => (
            <li key={b.band} className="min-w-0">
              <BandCount band={b.band} count={answer ? b.count : null} href={answer && b.count > 0 ? bandHref(b.band) : null} onLeave={onLeave} />
              {/* What the label means, under its name (Niran, 2026-12-14). */}
              <FitMeaning band={b.band} className="pl-5 text-pretty" />
            </li>
          ))}
        </ul>

        {/* A label compares two ratings and nothing else. */}
        <p className="m-0 mt-4 text-[13px] leading-snug text-stone">{FIT_RATING_ONLY_NOTE}</p>

        {divisionLine && <p className="m-0 mt-1 text-[13px] leading-snug text-stone">{divisionLine}</p>}
      </div>
    </section>
  );
}

/** "■ Strong fit 73": the fit's colour, its name and its count, and the way
 *  into the Schools list filtered to it. A fit with no team is not a link. */
function BandCount({
  band,
  count,
  href,
  onLeave,
}: {
  band: SchoolFitBand;
  /** Null while there is no rating to count with. */
  count: number | null;
  href: string | null;
  onLeave: () => void;
}) {
  const body = (
    <>
      <span aria-hidden className={cn("h-3 w-3 shrink-0 rounded", FIT_BAND_SOLID[band])} />
      <span className="whitespace-nowrap">{FIT_BAND_LABEL[band]}</span>
      {count !== null && <Num className="font-semibold">{count}</Num>}
    </>
  );
  const shape = "inline-flex min-h-11 items-center gap-2 text-[15px] leading-none sm:min-h-8";
  if (!href) return <span className={cn(shape, "text-stone")}>{body}</span>;
  return (
    <Link
      href={href}
      onClick={onLeave}
      aria-label={heroBandLinkLabel(count ?? 0, band)}
      className={cn(
        shape,
        "rounded-md font-medium text-ink underline decoration-transparent underline-offset-4 transition-colors hover:decoration-current focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      )}
    >
      {body}
    </Link>
  );
}
