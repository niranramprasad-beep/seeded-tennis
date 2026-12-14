// The three things a signed-out visitor types to see their fit: a UTR, a
// team type and a grad year (Niran, 2026-12-12). The home page hero, the
// Schools page's fit form and the quiz all read them from here, so nobody
// types them twice in one visit.
//
// They are kept in sessionStorage: this tab, this visit, this browser. They
// are never sent anywhere and never saved to an account.

import type { Gender } from "@/lib/types";
import type { SchoolFitBand } from "@/lib/school-fit";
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

/** What the Schools list can be filtered to from a link: one fit, or
 *  "in-range", Strong fit and Good match together (the home headline's group). */
export type FitFilter = SchoolFitBand | "in-range";

/** A fit filter as the Schools link spells it. */
export const FIT_FILTER_SLUG: Record<FitFilter, string> = {
  "in-range": "in-range",
  likely: "strong-fit",
  target: "good-match",
  reach: "stretch",
  "out-of-range": "long-shot",
};

/** Spellings an older link may still carry (a bookmark from before the
 *  2026-12-14 rename of "Safe bet" to "Strong fit"). Read, never written. */
export const FIT_FILTER_OLD_SLUG: Readonly<Record<string, FitFilter>> = { "safe-bet": "likely" };

/** The link that opens the Schools list in its "closest first" order,
 *  with no fit filter on: the home page's "See the closest teams". */
export const SCHOOLS_CLOSEST = "closest";

/**
 * The Schools page filtered to one fit group, or in its closest-first
 * order: /schools?fit=in-range, /schools?sort=closest.
 *
 * The visitor's UTR, team type and grad year are NOT in the address
 * (Niran, 2026-12-13): they travel in this visit's memory (writeFitInputs,
 * read back by the Schools page), so they never reach a page-view log, an
 * analytics tool or a Referer header. A group or an order means nothing
 * without a rating, so with none the link is the plain list.
 */
export function schoolsFitHref(inputs: FitInputs, filter?: FitFilter | typeof SCHOOLS_CLOSEST | null): string {
  if (!filter || !cleanUtr(inputs.utr)) return "/schools";
  return filter === SCHOOLS_CLOSEST ? `/schools?sort=${SCHOOLS_CLOSEST}` : `/schools?fit=${FIT_FILTER_SLUG[filter]}`;
}

export interface SchoolsFitQuery extends FitInputs {
  /** The group to filter the list to. */
  band: FitFilter | null;
  /** Closest teams first, with no fit filter. */
  closest: boolean;
}

/**
 * Reads a Schools link: schoolsFitHref's, or an older one that still
 * carries ?utr=…&gradYear=…&gender=… (bookmarks; the page takes the values
 * and cleans its address). Null unless it carries a UTR, a fit group or the
 * closest-first order: the Schools page has other links of its own
 * (?compare=…). A grad year the form does not offer is dropped. Whether a
 * group applies is the page's call, once it knows the rating (the link's
 * or this visit's).
 */
export function parseSchoolsFitQuery(search: string, gradYears: readonly number[]): SchoolsFitQuery | null {
  const params = new URLSearchParams(search);
  const utr = cleanUtr(params.get("utr"));
  const slug = params.get("fit");
  const band =
    (Object.keys(FIT_FILTER_SLUG) as FitFilter[]).find((b) => FIT_FILTER_SLUG[b] === slug) ??
    (slug != null && Object.hasOwn(FIT_FILTER_OLD_SLUG, slug) ? FIT_FILTER_OLD_SLUG[slug] : null);
  const closest = params.get("sort") === SCHOOLS_CLOSEST;
  if (!utr && !band && !closest) return null;
  const year = cleanYear(params.get("gradYear"));
  return {
    utr,
    gradYear: year !== null && gradYears.includes(year) ? year : null,
    gender: cleanGender(params.get("gender")),
    band,
    closest,
  };
}

/** The address keys a Schools link may carry, removed once it is read. */
export const SCHOOLS_LINK_KEYS = ["utr", "gradYear", "gender", "fit"] as const;

/**
 * What the Schools page starts from: the link's values where it has them
 * (an old link), else what this visit typed. Null when there is neither.
 */
export function arrivalFitInputs(linked: SchoolsFitQuery | null, kept: FitInputs | null): FitInputs | null {
  if (!linked && !kept) return null;
  return {
    utr: linked?.utr || kept?.utr || "",
    gradYear: linked?.gradYear ?? kept?.gradYear ?? null,
    gender: linked?.gender ?? kept?.gender ?? null,
  };
}
