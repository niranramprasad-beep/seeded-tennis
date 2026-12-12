import { describe, expect, it } from "vitest";
import { FIT_FILTER_SLUG, parseSchoolsFitQuery, parseStoredFitInputs, quizHref, schoolsFitHref } from "./fit-inputs";
import { prefillFromSearchParams } from "./onboarding/diagnostic";

// The UTR, team type and grad year a signed-out visitor types once (Niran,
// 2026-12-12): the home hero, the Schools fit form and the quiz share them.
const YEARS = [2027, 2028, 2029, 2030, 2031, 2032];
const INPUTS = { utr: "9.4", gradYear: 2028, gender: "women" as const };

describe("the Schools link carries the inputs and the fit group", () => {
  it("the hero's button: fit filled in, filtered to the headline's group", () => {
    const href = schoolsFitHref(INPUTS, "target");
    expect(href).toBe("/schools?utr=9.4&gradYear=2028&gender=women&fit=good-match");
    expect(parseSchoolsFitQuery(href.split("?")[1], YEARS)).toEqual({ ...INPUTS, band: "target" });
  });

  it("the headline's button opens Safe bet and Good match together", () => {
    // Niran, 2026-12-12: "in range" is both groups, and one link carries it.
    const href = schoolsFitHref({ utr: "10", gradYear: 2029, gender: "men" }, "in-range");
    expect(href).toBe("/schools?utr=10&gradYear=2029&gender=men&fit=in-range");
    expect(parseSchoolsFitQuery(href.split("?")[1], YEARS)).toEqual({ utr: "10", gradYear: 2029, gender: "men", band: "in-range" });
  });

  it("each fit under the scale opens its own group", () => {
    expect(FIT_FILTER_SLUG).toEqual({
      "in-range": "in-range",
      likely: "safe-bet",
      target: "good-match",
      reach: "stretch",
      "out-of-range": "long-shot",
    });
    for (const band of ["likely", "target", "reach", "out-of-range"] as const) {
      const query = schoolsFitHref({ utr: "6.0", gradYear: 2029, gender: "men" }, band).split("?")[1];
      expect(parseSchoolsFitQuery(query, YEARS)).toEqual({ utr: "6.0", gradYear: 2029, gender: "men", band });
    }
  });

  it("no rating: the team type alone, and no group", () => {
    expect(schoolsFitHref({ utr: "", gradYear: 2028, gender: "women" }, "target")).toBe("/schools?gradYear=2028&gender=women");
    expect(parseSchoolsFitQuery("gradYear=2028&gender=women", YEARS)).toBeNull();
    expect(schoolsFitHref({ utr: "", gradYear: null, gender: null })).toBe("/schools");
  });

  it("ignores the Schools page's other links, a year the form does not offer, and anything that is not a rating", () => {
    expect(parseSchoolsFitQuery("compare=stanford&gender=men", YEARS)).toBeNull();
    expect(parseSchoolsFitQuery("", YEARS)).toBeNull();
    expect(parseSchoolsFitQuery("utr=9.4&gradYear=2040&gender=x&fit=nope", YEARS)).toEqual({ utr: "9.4", gradYear: null, gender: null, band: null });
    expect(parseSchoolsFitQuery("utr=<script>&fit=stretch", YEARS)).toEqual({ utr: "", gradYear: null, gender: null, band: null });
    expect(schoolsFitHref({ utr: "abc", gradYear: 2028, gender: "men" }, "reach")).toBe("/schools?gradYear=2028&gender=men");
  });
});

describe("the quiz link carries them too", () => {
  it("builds the query the quiz already fills its answers from", () => {
    const href = quizHref(INPUTS);
    expect(href).toBe("/onboarding?utr=9.4&gradYear=2028&gender=women");
    const { answers } = prefillFromSearchParams(Object.fromEntries(new URLSearchParams(href.split("?")[1])), new Date(2026, 11, 12));
    expect(answers.utrTodayText).toBe("9.4");
    expect(answers.gradYear).toBe(2028);
    expect(answers.gender).toBe("female");
  });

  it("nothing kept: the plain quiz", () => {
    expect(quizHref(null)).toBe("/onboarding");
    expect(quizHref({ utr: "", gradYear: null, gender: null })).toBe("/onboarding");
    expect(quizHref({ utr: "", gradYear: null, gender: "men" })).toBe("/onboarding?gender=men");
  });
});

describe("what the visit remembers is checked when it is read back", () => {
  it("reads what was written", () => {
    expect(parseStoredFitInputs(JSON.stringify(INPUTS))).toEqual(INPUTS);
    expect(parseStoredFitInputs(JSON.stringify({ utr: "", gradYear: 2030, gender: null }))).toEqual({ utr: "", gradYear: 2030, gender: null });
  });

  it("drops anything that is not a rating, a year or a team type", () => {
    expect(parseStoredFitInputs(null)).toBeNull();
    expect(parseStoredFitInputs("not json")).toBeNull();
    expect(parseStoredFitInputs("null")).toBeNull();
    expect(parseStoredFitInputs(JSON.stringify({ utr: "nine", gradYear: "soon", gender: "x" }))).toBeNull();
    expect(parseStoredFitInputs(JSON.stringify({ utr: "9.4", gradYear: 1, gender: "x" }))).toEqual({ utr: "9.4", gradYear: null, gender: null });
  });
});

describe("storage", () => {
  it("is sessionStorage only: this visit, never an account or a cookie", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("lib/fit-inputs.ts", "utf8").replace(/^\s*\/\/.*$/gm, "");
    expect(src).toMatch(/window\.sessionStorage/);
    expect(src).not.toMatch(/localStorage|document\.cookie|supabase|fetch\(/);
  });
});
