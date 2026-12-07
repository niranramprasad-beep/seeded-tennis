import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { onboardingQueryFor } from "./home-calculator";
import { prefillFromSearchParams } from "./onboarding/diagnostic";

const VALUES = { utr: "9.4", gradYear: "2028", gender: "women", gpa: "3.7" };
const src = () => readFileSync(join("components", "seeded", "home", "seeded-home-view.tsx"), "utf8");

describe("the homepage fit card carries its inputs into the quiz (Niran, 2026-12-06)", () => {
  it("the desktop card sends all four, and the quiz fills them in", () => {
    const q = onboardingQueryFor(VALUES, ["utr", "gradYear", "gender", "gpa"]);
    expect(q).toBe("utr=9.4&gradYear=2028&gender=women&gpa=3.7");
    const { answers } = prefillFromSearchParams(Object.fromEntries(new URLSearchParams(q)), new Date(2026, 11, 6));
    expect(answers.utrTodayText).toBe("9.4");
    expect(answers.gradYear).toBe(2028);
    expect(answers.gender).toBe("female");
    expect(answers.gpaText).toBe("3.7");
  });

  it("a field the card does not show never travels (the phone card has no GPA)", () => {
    const q = new URLSearchParams(onboardingQueryFor(VALUES, ["utr", "gradYear", "gender"]));
    expect(q.has("gpa")).toBe(false);
    expect(q.get("utr")).toBe("9.4");
  });

  it("an emptied field is left out, so the quiz asks it", () => {
    expect(onboardingQueryFor({ ...VALUES, utr: "  " }, ["utr"])).toBe("");
  });

  it("the card builds its link through onboardingQueryFor, with the fields each card shows", () => {
    const s = src();
    expect(s).toContain("onboardingQueryFor(");
    expect(s).toMatch(/mobile \? \["utr", "gradYear", "gender"\] : \["utr", "gradYear", "gender", "gpa"\]/);
    expect(s).not.toMatch(/new URLSearchParams\(\{\s*utr/);
  });

  it("no 'Example' tag or 'Example output' line on the card", () => {
    const s = src();
    expect(s).not.toMatch(/Example output|Example values|<EstimateChip/);
  });
});
