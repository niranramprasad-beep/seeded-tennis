"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, ArrowRight, ChevronDown } from "lucide-react";
import type { Gender, SchoolLite } from "@/lib/types";
import type { SchoolFitBand } from "@/lib/school-fit";
import {
  HERO_EMPTY_LINE,
  HERO_SCALE_ORDER,
  heroAnswer,
  heroBandLinkLabel,
  heroBasisLine,
  heroButtonLabel,
  heroClampLine,
  heroCountsSentence,
  heroMarkerLabel,
  heroOthersLine,
  heroScale,
  heroSentence,
  heroSentenceText,
  type HeroAnswer,
  type HeroScale,
  type LandingGender,
  scaleLabelLayout,
  SCALE_LAYOUT_PX,
} from "@/lib/landing-fit";
import { fitGradYears, type FitInputs, quizHref, readFitInputs, schoolsFitHref, writeFitInputs } from "@/lib/fit-inputs";
import { FIT_BAND_LABEL, FIT_BAND_LABEL_COUNTED, FIT_BAND_TONE, FitBandIcon } from "@/components/seeded/ui/fit-badge";
import { seededSectionHeading } from "@/components/seeded/ui/heading";
import { NumText } from "@/components/seeded/ui/num";
import { cn, pluralNoun } from "@/lib/utils";
import { focusHeroUtr, HERO_UTR_ID } from "./focus-utr";

/** The landing projection's cap per gender: whole numbers, worked out on
 * the server (landingProjectionCaps in app/page.tsx). */
export type LandingCaps = Record<LandingGender, number | null>;

// The top of the home page (Niran, 2026-12-12): a hero whose headline IS the
// calculator ("A [9.4] UTR is a Good match at 26 college teams.") and, right
// under it, the same answer drawn to scale on a line of team averages. One
// set of inputs drives both; every number comes from lib/landing-fit.ts (the
// one fit rule on THE public projection, lib/projection-rule.ts).
//
// The first paint is complete on the server: 9.4, women's teams and the
// default class, judged on the page's own render date. What a visitor types
// is remembered for the visit (lib/fit-inputs.ts) and travels to the Schools
// page and the quiz in their links.

/** White on the hero's dark green, at full and reduced strength. */
const ON_COURT = "text-[rgb(var(--c-court-text))]";
const ON_COURT_MUTED = "text-[rgb(var(--c-court-text)/0.78)]";
const COURT_FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[rgb(var(--c-court-text))]";

/** How long the bar, the marker and the labels take to move. Reduced motion
 *  turns every transition off (app/globals.css). */
const MOVE = "duration-200 ease-out";

/** Typing has paused for this long before a screen reader hears the new
 *  sentence. */
const ANNOUNCE_AFTER_MS = 800;

export function HomeFitTop({
  schools,
  renderedAt,
  projectionCaps,
}: {
  schools: SchoolLite[];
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
  const sentence = heroSentence(answer, utrText);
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
  const listHref = schoolsFitHref(inputs, answer?.band);
  const bandHref = (band: SchoolFitBand) => schoolsFitHref(inputs, band);

  // "UTR" stays on the input's line; the rest of the sentence wraps freely.
  const afterUtr = sentence.middle.replace(/^UTR\s*/, "");
  // Digits are one "ch" each (tabular); a point is narrower.
  const points = (utrText.match(/[.,]/g) ?? []).length;
  const inputWidth = `calc(${Math.max(utrText.length - points, utrText.length === 0 ? 2 : 1)}ch + ${(points * 0.26 + 0.2).toFixed(2)}em)`;

  return (
    <>
      <section className={cn("bg-[rgb(var(--c-court-deep))]", ON_COURT)}>
        <div className="mx-auto max-w-content px-6 pb-8 pt-7">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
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
            <p className={cn("m-0 text-[15px] leading-snug", ON_COURT_MUTED)}>Change the number. The answer changes with it.</p>
          </div>

          {/* Three lines are held for the sentence (four on a phone), so a
              shorter answer does not pull the page up under the visitor. */}
          <h1 className={cn("home-hero-title m-0 mt-5 min-h-[4em] font-seeded font-bold md:min-h-[3em] lg:mt-4", ON_COURT)}>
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

          <div className="mt-6 flex flex-col gap-x-6 gap-y-4 md:flex-row md:items-center lg:mt-5">
            <Link
              href={listHref}
              className={cn(
                "inline-flex min-h-[52px] shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-[rgb(var(--c-court-text))] px-6 font-sans text-base font-semibold text-[rgb(var(--c-court-deep))] transition-[background-color,transform] duration-150 hover:bg-[rgb(var(--c-court-text)/0.9)] active:translate-y-px active:bg-[rgb(var(--c-court-text)/0.8)] motion-reduce:active:translate-y-0",
                COURT_FOCUS
              )}
            >
              <NumText text={heroButtonLabel(answer, teams.length)} />
            </Link>
            <div id="hero-fit-lines" className={cn("flex min-h-[109px] min-w-0 flex-col text-[15px] leading-[1.45] md:min-h-[66px] md:justify-center lg:min-h-[44px]", ON_COURT_MUTED)}>
              {answer ? (
                <>
                  {answer.clamped && (
                    <p className={cn("m-0", ON_COURT)}>
                      <NumText text={heroClampLine(answer.currentUtr)} />
                    </p>
                  )}
                  <p className="m-0">
                    <NumText text={heroOthersLine(answer, FIT_BAND_LABEL_COUNTED)} />
                  </p>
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
          <p className="m-0 mt-4 md:mt-3">
            <Link
              href={quizHref(inputs)}
              className={cn(
                "inline-flex min-h-11 items-center text-[15px] font-medium underline decoration-[rgb(var(--c-court-text)/0.5)] underline-offset-4 hover:decoration-[rgb(var(--c-court-text))] md:min-h-6",
                ON_COURT,
                COURT_FOCUS
              )}
            >
              Or get my full fit report
            </Link>
          </p>
        </div>
      </section>

      <ScaleSection scale={scale} answer={answer} bandHref={bandHref} />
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
          "h-11 cursor-pointer appearance-none rounded-pill border border-[rgb(var(--c-court-text)/0.45)] bg-transparent pl-3.5 pr-9 font-sans text-[15px] font-medium transition-colors hover:border-[rgb(var(--c-court-text)/0.8)] hover:bg-[rgb(var(--c-court-text)/0.08)] [&>option]:bg-card [&>option]:text-ink",
          ON_COURT,
          COURT_FOCUS
        )}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2" aria-hidden />
    </span>
  );
}

/* -------------------------------------------------------------- SCALE */

/** The marker's label is held this far inside each end of the line, so it
 *  is never cut off (half its own width). */
const MARKER_HALF_PX = 84;
const pct = (fraction: number) => `${(fraction * 100).toFixed(3)}%`;

function ScaleSection({
  scale,
  answer,
  bandHref,
}: {
  scale: HeroScale | null;
  answer: HeroAnswer | null;
  bandHref: (band: SchoolFitBand) => string;
}) {
  const bands = HERO_SCALE_ORDER.map(
    (band) => scale?.bands.find((b) => b.band === band) ?? { band, start: 0, width: 0, count: 0 }
  );
  const slots = scaleLabelLayout(bands);
  const marker = scale?.marker ?? null;
  const off = scale?.markerOff ?? null;

  return (
    <section aria-labelledby="fit-scale-heading" className="bg-cream">
      <div className="mx-auto max-w-content px-6 pb-11 pt-8 md:pb-16 lg:pt-7">
        <h2 id="fit-scale-heading" className={cn(seededSectionHeading, "m-0")}>
          See where your UTR gets you.
        </h2>
        {/* The same information as one sentence, for a screen reader. */}
        <p className="sr-only">
          {answer
            ? `${heroCountsSentence(answer)} ${heroMarkerLabel(answer)}, ${off === "below" ? "below" : off === "above" ? "above" : "on"} a line of team average UTR from ${scale?.min} to ${scale?.max}.`
            : "Type your UTR above to see how many teams are a Safe bet, a Good match, a Stretch and a Long shot."}
        </p>

        {/* The marker's label, above the bar. */}
        <div className="relative mt-4 h-9 lg:mt-3" aria-hidden>
          <span
            className={cn(
              "absolute bottom-2 inline-flex h-7 -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-md bg-ink px-2.5 text-[13px] font-semibold text-cream transition-[left,opacity]",
              MOVE,
              marker === null && "opacity-0"
            )}
            style={{ left: `clamp(${MARKER_HALF_PX}px, ${pct(marker ?? 0.5)}, calc(100% - ${MARKER_HALF_PX}px))` }}
          >
            {/* Off the line: an arrow says which way, in place of the dot. */}
            {off === "below" ? <ArrowLeft className="h-3.5 w-3.5" /> : off === null && <span className="h-2 w-2 rounded-full bg-lime-accent" />}
            <NumText text={answer ? heroMarkerLabel(answer) : "You"} />
            {off === "above" && <ArrowRight className="h-3.5 w-3.5" />}
          </span>
        </div>

        {/* The bar: a number line of team average UTR, split by the fit rule. */}
        <div className="relative h-12">
          <div className="absolute inset-0 flex items-center justify-center rounded-lg border border-line bg-card px-3 text-[15px] text-stone" aria-hidden>
            {!answer && "Type your UTR above to fill this in."}
          </div>
          {bands.map((b, i) => {
            const open = b.width > 0 && b.count > 0;
            return (
              <Link
                key={b.band}
                href={bandHref(b.band)}
                aria-label={heroBandLinkLabel(b.count, b.band)}
                aria-hidden={!open || undefined}
                tabIndex={open ? undefined : -1}
                onClick={open ? undefined : (e) => e.preventDefault()}
                title={`${b.count} ${FIT_BAND_LABEL[b.band]}`}
                className={cn(
                  "group absolute inset-y-0 flex items-center justify-center overflow-hidden border transition-[left,width,filter,box-shadow] hover:z-10 hover:brightness-95 focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  MOVE,
                  FIT_BAND_TONE[b.band],
                  i === 0 && "rounded-l-lg",
                  i === bands.length - 1 && "rounded-r-lg",
                  b.width <= 0 && "invisible",
                  open ? "hover:shadow-[inset_0_-3px_0_currentColor]" : "pointer-events-none"
                )}
                style={{ left: pct(b.start), width: pct(b.width) }}
              >
                <FitBandIcon band={b.band} className="h-4 w-4" />
              </Link>
            );
          })}
          {/* You: a dark line through the bar at the projected rating. */}
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute -bottom-1.5 -top-2 z-20 w-[3px] -translate-x-1/2 rounded-full bg-ink transition-[left,opacity]",
              MOVE,
              (marker === null || off !== null) && "opacity-0"
            )}
            style={{ left: pct(marker ?? 0.5) }}
          />
        </div>

        {/* A tick and a number at each whole UTR. */}
        <div className="relative h-8" aria-hidden>
          {scale?.ticks.map((t, i) => {
            const at = i / (scale.ticks.length - 1);
            const end = i === 0 ? "start" : i === scale.ticks.length - 1 ? "end" : "mid";
            return (
              <span
                key={t}
                className={cn(
                  "absolute top-0 flex flex-col text-[13px] leading-none tabular-nums text-stone",
                  end === "start" ? "items-start" : end === "end" ? "-translate-x-full items-end" : "-translate-x-1/2 items-center",
                  // A long line on a phone: a number at every other tick.
                  scale.ticks.length > 11 && i % 2 === 1 && "max-sm:[&>span:last-child]:hidden"
                )}
                style={{ left: pct(at) }}
              >
                <span className="h-1.5 w-px bg-stone-light" />
                <span className="mt-1.5">{t}</span>
              </span>
            );
          })}
        </div>

        {/* Desktop: the count under each band; a narrow band's on a leader. */}
        <div className="relative mt-1 hidden h-[132px] lg:block" aria-hidden>
          {bands.map((b, i) => {
            const slot = slots[i];
            const open = b.count > 0;
            const x = slot?.x ?? b.start;
            const anchor = slot?.anchor ?? b.start;
            const dropped = slot?.row === 1;
            return (
              <div key={b.band} className={cn("transition-opacity", MOVE, !slot && "invisible opacity-0")}>
                {/* The leader: down from the band, across, down to the label. */}
                <span aria-hidden className={cn("absolute top-0 w-px bg-stone-light transition-[left,height,opacity]", MOVE, !dropped && "opacity-0")} style={{ left: pct(anchor), height: 66 }} />
                <span
                  aria-hidden
                  className={cn("absolute h-px bg-stone-light transition-[left,width,opacity]", MOVE, !dropped && "opacity-0")}
                  style={{ top: 66, left: pct(Math.min(anchor, x)), width: pct(Math.abs(x - anchor)) }}
                />
                <span aria-hidden className={cn("absolute w-px bg-stone-light transition-[left,opacity]", MOVE, !dropped && "opacity-0")} style={{ top: 66, left: pct(x), height: 8 }} />
                <BandCount
                  band={b.band}
                  count={b.count}
                  href={open ? bandHref(b.band) : null}
                  className={cn("absolute -translate-x-1/2 items-center text-center transition-[left,top]", MOVE)}
                  style={{ left: pct(x), top: dropped ? 76 : 6, width: SCALE_LAYOUT_PX.label }}
                />
              </div>
            );
          })}
        </div>

        {/* Phones and tablets: the four counts as a grid, with their colours. */}
        <ul className="m-0 mt-3 grid list-none grid-cols-2 gap-x-4 gap-y-4 p-0 sm:grid-cols-4 lg:hidden" aria-hidden>
          {bands.map((b) => (
            <li key={b.band} className="min-w-0">
              <BandCount band={b.band} count={answer ? b.count : null} href={answer && b.count > 0 ? bandHref(b.band) : null} className="items-start" />
            </li>
          ))}
        </ul>

        <p className="m-0 mt-4 text-[13px] leading-snug text-stone lg:mt-1 lg:text-right">
          Team average UTR. Estimates are included and marked on the Schools page.
        </p>
      </div>
    </section>
  );
}

/** "73 teams" large over its fit name, with the fit's own colour tile. A
 *  second way into the same list as the band above it, so it is skipped by
 *  the keyboard and a screen reader (the band is the link they use). */
function BandCount({
  band,
  count,
  href,
  className,
  style,
}: {
  band: SchoolFitBand;
  /** Null while there is no rating to count with. */
  count: number | null;
  href: string | null;
  className?: string;
  style?: CSSProperties;
}) {
  const body = (
    <>
      <span className="flex items-baseline gap-1.5 whitespace-nowrap">
        <span className="font-mono text-[26px] font-semibold leading-none tabular-nums text-ink">{count ?? "–"}</span>
        <span className="text-[15px] leading-none text-stone">{pluralNoun(count ?? 0, "team", "teams")}</span>
      </span>
      <span className="mt-2 flex items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold leading-none text-ink">
        <span className={cn("flex h-[18px] w-[18px] items-center justify-center rounded border", FIT_BAND_TONE[band])}>
          <FitBandIcon band={band} className="h-3 w-3" />
        </span>
        {FIT_BAND_LABEL[band]}
      </span>
    </>
  );
  const shape = cn("flex flex-col rounded-md", className);
  if (!href) {
    return (
      <span className={shape} style={style}>
        {body}
      </span>
    );
  }
  return (
    <Link href={href} tabIndex={-1} aria-hidden className={cn(shape, "transition-colors hover:[&_.font-mono]:text-grass")} style={style}>
      {body}
    </Link>
  );
}
