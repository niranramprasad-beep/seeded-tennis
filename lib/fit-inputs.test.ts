import { describe, expect, it } from "vitest";
import { arrivalFitInputs, FIT_FILTER_SLUG, parseSchoolsFitQuery, parseStoredFitInputs, SCHOOLS_CLOSEST, SCHOOLS_LINK_KEYS, schoolsFitHref } from "./fit-inputs";
import { prefillFromSearchParams } from "./onboarding/diagnostic";

// The UTR, team type and grad year a signed-out visitor types once (Niran,
// 2026-12-12): the home hero, the Schools fit form and the quiz share them.
const YEARS = [2027, 2028, 2029, 2030, 2031, 2032];
const INPUTS = { utr: "9.4", gradYear: 2028, gender: "women" as const };

describe("the Schools link names a fit group or an order, never the visitor's numbers (Niran, 2026-12-13)", () => {
  it("the hero's button: the headline's group, and nothing about the visitor", () => {
    const href = schoolsFitHref(INPUTS, "target");
    expect(href).toBe("/schools?fit=good-match");
    expect(parseSchoolsFitQuery(href.split("?")[1], YEARS)).toEqual({ utr: "", gradYear: null, gender: null, band: "target", closest: false });
  });

  it("the headline's button opens Strong fit and Good match together", () => {
    // Niran, 2026-12-12: "in range" is both groups, and one link carries it.
    expect(schoolsFitHref({ utr: "10", gradYear: 2029, gender: "men" }, "in-range")).toBe("/schools?fit=in-range");
  });

  it("'See the closest teams' opens every team, closest first", () => {
    const href = schoolsFitHref({ utr: "6.0", gradYear: 2029, gender: "men" }, SCHOOLS_CLOSEST);
    expect(href).toBe("/schools?sort=closest");
    expect(parseSchoolsFitQuery(href.split("?")[1], YEARS)).toEqual({ utr: "", gradYear: null, gender: null, band: null, closest: true });
  });

  it("no link carries a UTR, a grad year or a team type, whatever the inputs", () => {
    for (const filter of ["in-range", "likely", "target", "reach", "out-of-range", SCHOOLS_CLOSEST, null] as const) {
      for (const inputs of [INPUTS, { utr: "6.0", gradYear: 2029, gender: "men" as const }, { utr: "", gradYear: 2028, gender: "women" as const }]) {
        const href = schoolsFitHref(inputs, filter);
        expect(href).not.toMatch(/utr|gradYear|gender|\d\.\d|20\d\d|women|men/);
      }
    }
  });

  it("each fit under the scale opens its own group", () => {
    expect(FIT_FILTER_SLUG).toEqual({
      "in-range": "in-range",
      likely: "strong-fit",
      target: "good-match",
      reach: "stretch",
      "out-of-range": "long-shot",
    });
    for (const band of ["likely", "target", "reach", "out-of-range"] as const) {
      const query = schoolsFitHref({ utr: "6.0", gradYear: 2029, gender: "men" }, band).split("?")[1];
      expect(parseSchoolsFitQuery(query, YEARS)).toMatchObject({ band, closest: false });
    }
    // A bookmark from before "Safe bet" became "Strong fit" still opens its group.
    expect(parseSchoolsFitQuery("fit=safe-bet", YEARS)).toMatchObject({ band: "likely", closest: false });
    expect(parseSchoolsFitQuery("fit=toString", YEARS)).toBeNull();
  });

  it("no rating: the plain list, and no group", () => {
    expect(schoolsFitHref({ utr: "", gradYear: 2028, gender: "women" }, "target")).toBe("/schools");
    expect(schoolsFitHref({ utr: "abc", gradYear: 2028, gender: "men" }, "reach")).toBe("/schools");
    expect(schoolsFitHref({ utr: "", gradYear: null, gender: null })).toBe("/schools");
    expect(parseSchoolsFitQuery("gradYear=2028&gender=women", YEARS)).toBeNull();
  });

  it("an older link that still carries the numbers is read (and the page then cleans its address)", () => {
    expect(parseSchoolsFitQuery("utr=9.4&gradYear=2028&gender=women&fit=good-match", YEARS)).toEqual({ ...INPUTS, band: "target", closest: false });
    expect([...SCHOOLS_LINK_KEYS]).toEqual(["utr", "gradYear", "gender", "fit"]);
  });

  it("ignores the Schools page's other links, a year the form does not offer, and anything that is not a rating", () => {
    expect(parseSchoolsFitQuery("compare=stanford&gender=men", YEARS)).toBeNull();
    expect(parseSchoolsFitQuery("", YEARS)).toBeNull();
    expect(parseSchoolsFitQuery("sort=academics", YEARS)).toBeNull();
    expect(parseSchoolsFitQuery("utr=9.4&gradYear=2040&gender=x&fit=nope", YEARS)).toEqual({ utr: "9.4", gradYear: null, gender: null, band: null, closest: false });
    expect(parseSchoolsFitQuery("utr=<script>&fit=stretch", YEARS)).toEqual({ utr: "", gradYear: null, gender: null, band: "reach", closest: false });
  });

  it("the page starts from the link's numbers when it has them, else the visit's", () => {
    const linked = parseSchoolsFitQuery("fit=stretch", YEARS);
    expect(arrivalFitInputs(linked, INPUTS)).toEqual(INPUTS);
    expect(arrivalFitInputs(parseSchoolsFitQuery("utr=7.5&fit=stretch", YEARS), INPUTS)).toEqual({ ...INPUTS, utr: "7.5" });
    expect(arrivalFitInputs(null, INPUTS)).toEqual(INPUTS);
    expect(arrivalFitInputs(null, null)).toBeNull();
    // A group with nothing to judge it on: the page gets an empty rating and applies no filter.
    expect(arrivalFitInputs(linked, null)).toEqual({ utr: "", gradYear: null, gender: null });
  });
});

describe("the quiz is filled from the visit's memory, not from its address", () => {
  it("the visit's inputs make the same answers the old ?utr= link made", () => {
    const { answers, prefilled } = prefillFromSearchParams({ utr: INPUTS.utr, gradYear: String(INPUTS.gradYear), gender: INPUTS.gender }, new Date(2026, 11, 12));
    expect(answers.utrTodayText).toBe("9.4");
    expect(answers.gradYear).toBe(2028);
    expect(answers.gender).toBe("female");
    expect(prefilled).toHaveLength(3);
  });

  it("no link to the quiz carries a query, and the page reads the visit in the browser", async () => {
    const { readFileSync } = await import("node:fs");
    const code = (f: string) => readFileSync(f, "utf8").replace(/^\s*\/\/.*$/gm, "");
    expect(code("lib/fit-inputs.ts")).not.toMatch(/quizHref|\/onboarding/);
    expect(code("components/seeded/layout/nav.tsx")).not.toMatch(/quizHref|readFitInputs|onboarding\?/);
    const page = code("components/seeded/onboarding/onboarding-page-switch.tsx");
    expect(page).toMatch(/const inputs = readFitInputs\(\);/);
    expect(page).toMatch(/prefillFromSearchParams\(\{\s*utr: inputs\.utr,/);
    // An old link's query leaves the address once the page has it.
    expect(page).toMatch(/for \(const k of \["utr", "gradYear", "gender", "gpa"\]\) params\.delete\(k\);[\s\S]{0,200}replaceState/);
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
