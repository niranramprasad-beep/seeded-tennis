import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { onboardingQueryFor } from "./home-calculator";
import { quizHref } from "./fit-inputs";
import { prefillFromSearchParams } from "./onboarding/diagnostic";

const VALUES = { utr: "9.4", gradYear: "2028", gender: "women", gpa: "3.7" };
const src = () => readFileSync(join("components", "seeded", "home", "seeded-home-view.tsx"), "utf8");

describe("the homepage carries its inputs into the quiz (Niran, 2026-12-06)", () => {
  it("the query carries every field it is given, and the quiz fills them in", () => {
    const q = onboardingQueryFor(VALUES, ["utr", "gradYear", "gender", "gpa"]);
    expect(q).toBe("utr=9.4&gradYear=2028&gender=women&gpa=3.7");
    const { answers } = prefillFromSearchParams(Object.fromEntries(new URLSearchParams(q)), new Date(2026, 11, 6));
    expect(answers.utrTodayText).toBe("9.4");
    expect(answers.gradYear).toBe(2028);
    expect(answers.gender).toBe("female");
    expect(answers.gpaText).toBe("3.7");
  });

  it("a field the page does not ask never travels (no GPA since 2026-12-12)", () => {
    const q = new URLSearchParams(onboardingQueryFor(VALUES, ["utr", "gradYear", "gender"]));
    expect(q.has("gpa")).toBe(false);
    expect(q.get("utr")).toBe("9.4");
  });

  it("an emptied field is left out, so the quiz asks it", () => {
    expect(onboardingQueryFor({ ...VALUES, utr: "  " }, ["utr"])).toBe("");
  });

  it("the quiz link is built through onboardingQueryFor, with the three things the hero asks and no GPA", () => {
    // Niran, 2026-12-12: the hero's headline is the calculator. The way from
    // it to the quiz is the header's "Fit report" (the hero's own "Or get my
    // full fit report" left the same day), through quizHref
    // (lib/fit-inputs.ts): the same query as before.
    expect(quizHref({ utr: "9.4", gradYear: 2028, gender: "women" })).toBe("/onboarding?utr=9.4&gradYear=2028&gender=women");
    expect(quizHref({ utr: "", gradYear: 2028, gender: null })).toBe("/onboarding?gradYear=2028");
    expect(quizHref(null)).toBe("/onboarding");
    const inputs = readFileSync(join("lib", "fit-inputs.ts"), "utf8");
    expect(inputs).toMatch(/onboardingQueryFor\(\s*\{ utr: inputs\.utr, gradYear: [^}]+, gender: inputs\.gender \?\? "" \},\s*\["utr", "gradYear", "gender"\]\s*\)/);
    const hero = readFileSync(join("components", "seeded", "home", "fit-hero.tsx"), "utf8");
    expect(hero).not.toMatch(/quizHref|\/onboarding/);
    expect(readFileSync(join("components", "seeded", "layout", "nav.tsx"), "utf8")).toMatch(/setQuizLink\(quizHref\(readFitInputs\(\)\)\)/);
    // GPA does not change fit, so nothing on the home page asks for it.
    for (const s of [src(), hero]) {
      expect(s).not.toMatch(/Unweighted GPA|setGpa|"gpa"/);
      expect(s).not.toMatch(/new URLSearchParams\(\{\s*utr/);
    }
  });

  it("no 'Example' tag or 'Example output' line at the top of the page", () => {
    const s = src() + readFileSync(join("components", "seeded", "home", "fit-hero.tsx"), "utf8");
    expect(s).not.toMatch(/Example output|Example values|<EstimateChip/);
  });
});
