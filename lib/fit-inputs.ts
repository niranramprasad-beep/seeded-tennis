// The three things a signed-out visitor types to see their fit: a UTR, a
// team type and a grad year (Niran, 2026-12-12). The home page hero, the
// Schools page's fit form and the quiz all read them from here, so nobody
// types them twice in one visit.
//
// They are kept in sessionStorage: this tab, this visit, this browser. They
// are never sent anywhere and never saved to an account.

import type { Gender } from "@/lib/types";
import type { SchoolFitBand } from "@/lib/school-fit";
import { onboardingQueryFor } from "@/lib/home-calculator";
import { getCurrentSchoolYear } from "@/lib/time";

/** The grad years the hero and the Schools fit form offer: this year's
 *  seniors and the five classes after them. */
export function fitGradYears(now: Date = new Date()): number[] {
  const start = getCurrentSchoolYear(now);
  return Array.from({ length: 6 }, (_, i) => start + i);
}

export interface FitInputs {
  /** The rating as typed ("9.4"). Empty when none was given. */
  utr: string;
  gradYear: number | null;
  gender: Gender | null;
}

const FIT_INPUTS_KEY = "seeded.fitInputs";
/** Fired on `window` after a write, so an open page (the header's "Fit
 *  report" link) follows without a reload. */
export const FIT_INPUTS_EVENT = "seeded:fit-inputs";

const UTR_TEXT = /^\d{1,2}(?:\.\d{1,2})?$/;

function cleanUtr(value: unknown): string {
  return typeof value === "string" && UTR_TEXT.test(value.trim()) ? value.trim() : "";
}
function cleanYear(value: unknown): number | null {
  const n = typeof value === "string" && value.trim() ? Number(value) : value;
  return typeof n === "number" && Number.isInteger(n) && n >= 2000 && n <= 2100 ? n : null;
}
function cleanGender(value: unknown): Gender | null {
  return value === "men" || value === "women" ? value : null;
}

/** What was stored, checked field by field. Null when nothing usable is
 *  there (or the text is not what this file wrote). */
export function parseStoredFitInputs(raw: string | null | undefined): FitInputs | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown> | null;
    if (!v || typeof v !== "object") return null;
    const inputs: FitInputs = { utr: cleanUtr(v.utr), gradYear: cleanYear(v.gradYear), gender: cleanGender(v.gender) };
    return inputs.utr || inputs.gradYear !== null || inputs.gender ? inputs : null;
  } catch {
    return null;
  }
}

export function readFitInputs(): FitInputs | null {
  try {
    return parseStoredFitInputs(window.sessionStorage.getItem(FIT_INPUTS_KEY));
  } catch {
    return null;
  }
}

export function writeFitInputs(inputs: FitInputs): void {
  try {
    const clean: FitInputs = { utr: cleanUtr(inputs.utr), gradYear: cleanYear(inputs.gradYear), gender: cleanGender(inputs.gender) };
    window.sessionStorage.setItem(FIT_INPUTS_KEY, JSON.stringify(clean));
    window.dispatchEvent(new Event(FIT_INPUTS_EVENT));
  } catch {
    // Private mode or storage off: the visit simply does not remember.
  }
}

/** The quiz's link with the inputs carried over: the query the quiz already
 *  fills its answers from (lib/onboarding/diagnostic.ts). */
export function quizHref(inputs: FitInputs | null): string {
  if (!inputs) return "/onboarding";
  const query = onboardingQueryFor(
    { utr: inputs.utr, gradYear: inputs.gradYear === null ? "" : String(inputs.gradYear), gender: inputs.gender ?? "" },
    ["utr", "gradYear", "gender"]
  );
  return query ? `/onboarding?${query}` : "/onboarding";
}

/** What the Schools list can be filtered to from a link: one fit, or
 *  "in-range", Safe bet and Good match together (the home headline's group). */
export type FitFilter = SchoolFitBand | "in-range";

/** A fit filter as the Schools link spells it. */
export const FIT_FILTER_SLUG: Record<FitFilter, string> = {
  "in-range": "in-range",
  likely: "safe-bet",
  target: "good-match",
  reach: "stretch",
  "out-of-range": "long-shot",
};

/**
 * The Schools page with fit already filled in from these inputs, and the
 * list filtered to one group when `filter` is given:
 * /schools?utr=9.4&gradYear=2028&gender=women&fit=in-range
 */
export function schoolsFitHref(inputs: FitInputs, filter?: FitFilter | null): string {
  const params = new URLSearchParams();
  const utr = cleanUtr(inputs.utr);
  if (utr) params.set("utr", utr);
  if (inputs.gradYear !== null) params.set("gradYear", String(inputs.gradYear));
  if (inputs.gender) params.set("gender", inputs.gender);
  if (filter && utr) params.set("fit", FIT_FILTER_SLUG[filter]);
  const query = params.toString();
  return query ? `/schools?${query}` : "/schools";
}

export interface SchoolsFitQuery extends FitInputs {
  /** The group to filter the list to. */
  band: FitFilter | null;
}

/**
 * Reads a link built by schoolsFitHref. Null unless it carries a UTR or a
 * fit group: the Schools page has other links of its own (?compare=…).
 * A grad year the form does not offer is dropped.
 */
export function parseSchoolsFitQuery(search: string, gradYears: readonly number[]): SchoolsFitQuery | null {
  const params = new URLSearchParams(search);
  const utr = cleanUtr(params.get("utr"));
  const slug = params.get("fit");
  const band = (Object.keys(FIT_FILTER_SLUG) as FitFilter[]).find((b) => FIT_FILTER_SLUG[b] === slug) ?? null;
  if (!utr && !band) return null;
  const year = cleanYear(params.get("gradYear"));
  return {
    utr,
    gradYear: year !== null && gradYears.includes(year) ? year : null,
    gender: cleanGender(params.get("gender")),
    // A group means nothing without a rating to judge it on.
    band: utr ? band : null,
  };
}
