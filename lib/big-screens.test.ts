import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import postcss from "postcss";
import typeGrow from "../postcss/seeded-type-grow.cjs";

// Big screens (Niran, 2026-12-13; docs/LAYOUT_RULES.md §8). Up to a 1440px
// window nothing changes. Above it the one page container steps up, type
// grows in proportion and section gaps grow gently. These tests pin the
// numbers the brief gave and the one thing that must NOT change: the home
// hero headline's own clamp and cap from PR #133.

const css = readFileSync(join("app", "globals.css"), "utf8");
const run = (input: string) => postcss([typeGrow()]).process(input, { from: undefined }).css;

/** --type-grow in px for a window `w` px wide, as globals.css writes it. */
function typeGrowAt(w: number): number {
  const m = css.match(/--type-grow:\s*clamp\(0px,\s*\(100vw - (\d+)px\) \* ([\d.]+),\s*(\d+)px\)/);
  expect(m).not.toBeNull();
  const [, from, slope, cap] = m!.map(Number);
  return Math.min(Math.max(0, (w - from) * slope), cap);
}
const factor = (decl: string) => Number(decl.match(/\* ([\d.]+)\)/)![1]);

describe("the page container on big screens", () => {
  it("is one variable: 1160px of text, then 1320, 1480 and 1680", () => {
    const tailwind = readFileSync("tailwind.config.ts", "utf8");
    expect(tailwind).toMatch(/content:\s*"calc\(var\(--content-max, 1160px\) \+ 3rem\)"/);
    expect(css).toMatch(/:root \{\s*--content-max: 1160px;/);
    const steps = [...css.matchAll(/@media \(min-width: (\d+)px\) \{\s*:root \{\s*--content-max: (\d+)px;/g)].map((m) => [Number(m[1]), Number(m[2])]);
    expect(steps).toEqual([
      [1536, 1320],
      [1920, 1480],
      [2400, 1680],
    ]);
  });

  it("spans at least 60% of a 2560px window", () => {
    expect(1680 / 2560).toBeGreaterThanOrEqual(0.6);
  });

  it("signed-in pages use up to 1480px beside the sidebar, and never more", () => {
    const frames = [...css.matchAll(/\.app-frame \{\s*--content-max: (\d+)px;/g)].map((m) => Number(m[1]));
    expect(frames).toEqual([1480, 1480]);
    const shell = readFileSync(join("components", "layout", "app-shell.tsx"), "utf8");
    expect(shell).toMatch(/"app-frame min-h-screen/);
    // The sidebar keeps its two widths.
    expect(shell).toMatch(/collapsed \? "lg:ml-\[76px\]" : "lg:ml-\[248px\]"/);
  });
});

describe("type that grows with the window", () => {
  it("adds nothing at 1440 and 3px to 17px body text at 2560", () => {
    expect(typeGrowAt(390)).toBe(0);
    expect(typeGrowAt(1440)).toBe(0);
    expect(typeGrowAt(2560)).toBeCloseTo(3, 2);
    expect(typeGrowAt(3840)).toBe(3);
    const body = run("p{font-size:17px}");
    expect(body).toBe("p{font-size:calc(17px + var(--type-grow, 0px) * 1.0000)}");
    expect(17 + typeGrowAt(2560) * factor(body)).toBeCloseTo(20, 1);
  });

  it("keeps every other size in proportion to the body", () => {
    const heading = run("h2{font-size:2.25rem;line-height:2.5rem}");
    expect(heading).toContain("font-size:calc(2.25rem + var(--type-grow, 0px) * 2.1176)");
    expect(heading).toContain("line-height:calc(2.5rem + var(--type-grow, 0px) * 2.3529)");
    // 36px headings: 36 * 20/17 = 42.35px at 2560.
    expect(36 + 3 * 2.1176).toBeCloseTo((36 * 20) / 17, 1);
  });

  it("floors small text: 13px from 1440 wide, 15px and over at 2560, untouched below 1440", () => {
    expect(run("small{font-size:0.75rem}")).toBe("small{font-size:max(var(--type-floor, 0px), calc(0.75rem + var(--type-grow, 0px) * 0.7059))}");
    expect(run("small{font-size:13px}")).not.toContain("--type-floor");
    expect(css).toMatch(/:root \{[^}]*--type-floor: 0px;/);
    expect(css).toMatch(/@media \(min-width: 1440px\) \{\s*:root \{\s*--type-floor: calc\(13px \+ var\(--type-grow\) \* 0\.7647\);/);
    expect(13 + typeGrowAt(2560) * 0.7647).toBeGreaterThanOrEqual(15);
  });

  it("leaves unitless line heights, em, percentages and anything already computed alone", () => {
    for (const same of [
      "p{line-height:1.5}",
      "p{font-size:0.85em}",
      "p{font-size:100%}",
      "p{font-size:inherit}",
      "h1{font-size:clamp(2.75rem, 2.1rem + 2.6667vw, 5.75rem)}",
      "p{font-size:var(--x)}",
      "p{letter-spacing:12px;width:17px}",
    ]) {
      expect(run(same)).toBe(same);
    }
  });

  it("runs after Tailwind, so the utilities Tailwind writes are covered", () => {
    const config = readFileSync("postcss.config.mjs", "utf8");
    expect(config.indexOf("tailwindcss")).toBeGreaterThan(-1);
    expect(config.indexOf("./postcss/seeded-type-grow.cjs")).toBeGreaterThan(config.indexOf("tailwindcss"));
  });

  it("does not touch the home hero headline: its own clamp and 92px cap (PR #133)", () => {
    expect(css).toMatch(/\.home-hero-title \{\s*font-size: clamp\(2\.75rem, 2\.1rem \+ 2\.6667vw, 5\.75rem\);/);
    // The root size is never scaled: that would move the hero's rem cap.
    expect(css).not.toMatch(/html \{[^}]*font-size:/);
  });
});

describe("section gaps on big screens", () => {
  it("grow gently and are never more than 12% of the window's height", () => {
    expect(css).toMatch(/@media \(min-width: 1441px\) \{\s*\.seeded-section-y \{\s*padding-block: min\(calc\(64px \+ var\(--type-grow\) \* 8\), 12vh\);/);
  });
});

describe("pages that read as one column keep it to 1535px, then use the container", () => {
  it.each([
    [join("app", "privacy", "page.tsx"), "max-w-[760px]"],
    [join("app", "terms", "page.tsx"), "max-w-4xl"],
    [join("app", "contact", "page.tsx"), "max-w-3xl"],
  ])("%s", (file, column) => {
    const src = readFileSync(file, "utf8");
    expect(src).toContain(column);
    expect(src).toContain("2xl:max-w-content");
  });
});

describe("the founder photo", () => {
  it("shows public/founder.jpg when the build finds it, with its alt text, and nothing drawn in its place when it does not", () => {
    const config = readFileSync("next.config.mjs", "utf8");
    expect(config).toMatch(/existsSync\(join\(.*"public", "founder\.jpg"\)\)/);
    expect(config).toMatch(/NEXT_PUBLIC_FOUNDER_PHOTO: hasFounderPhoto \? "1" : ""/);
    const home = readFileSync(join("components", "seeded", "home", "seeded-home-view.tsx"), "utf8");
    expect(home).toMatch(/HAS_FOUNDER_PHOTO && \(/);
    expect(home).toMatch(/<Image\s+src="\/founder\.jpg"\s+alt="Niran, Seeded's founder"\s+fill/);
    expect(home).toMatch(/aspect-square[^"]*rounded-card/);
    // No stock image, no eager load.
    expect(home).not.toMatch(/priority|loading="eager"|unsplash|pexels/);
    // No drawn person standing in for a missing photo (2026-12-14).
    expect(home).not.toMatch(/UserRound|border-dashed/);
  });
});

describe("Compare on a phone (Schools toolbar)", () => {
  const browser = readFileSync(join("components", "seeded", "schools", "seeded-schools-browser.tsx"), "utf8");
  const panel = readFileSync(join("components", "seeded", "schools", "schools-filters-panel.tsx"), "utf8");

  it("shares the row with the team switch and Filters from 390px, each target 44px tall", () => {
    expect(browser).toMatch(/order-first flex flex-wrap items-center gap-2 sm:gap-3/);
    expect(browser).toMatch(/<GenderToggle value=\{gender\} onChange=\{pickGender\} dense \/>/);
    expect(browser).toMatch(/"min-h-11 px-3 sm:min-h-10 sm:px-\[18px\]", !compareMode && "max-\[389px\]:hidden"/);
    expect(panel).toMatch(/inline-flex h-11 items-center gap-2 rounded-lg border border-input bg-card px-3/);
  });

  it("moves into the Filters panel under 390px, where the row has no room", () => {
    expect(panel).toMatch(/min-\[390px\]:hidden/);
    expect(panel).toMatch(/compareMode \? "Done comparing" : "Compare schools"/);
    expect(browser).toMatch(/onToggleCompare=\{toggleCompareMode\}/);
  });
});
