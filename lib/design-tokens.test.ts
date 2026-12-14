import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// docs/LAYOUT_RULES.md §10 (2026-12-14): the system written down in one
// place, and the pages made to follow it. This file fails the build when a
// page drifts: a third shadow, a corner off the scale, a third timing,
// motion nobody asked for, a second way to draw "you".

const read = (p: string) => readFileSync(p, "utf8");
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sourceFiles(p);
    return /\.(tsx|ts|css)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [p] : [];
  });
}
const FILES = ["app", "components"].flatMap(sourceFiles);
const offenders = (pattern: RegExp) =>
  FILES.flatMap((f) => (read(f).match(new RegExp(pattern.source, "g")) ?? []).map((m) => `${f}: ${m}`));

describe("two shadow levels", () => {
  it("the Tailwind config defines exactly `rest` and `raise`", () => {
    const config = read("tailwind.config.ts");
    const block = config.slice(config.indexOf("boxShadow: {"), config.indexOf("}", config.indexOf("boxShadow: {")));
    expect(block.match(/^\s+"?[\w-]+"?:/gm)?.map((k) => k.replace(/[\s":]/g, ""))).toEqual(["rest", "raise"]);
  });

  it("no page uses any other shadow", () => {
    // `shadow-[inset…]` (a table header's rule) is a line, not a lift.
    expect(offenders(/\bshadow-(?!rest\b|raise\b|none\b|\[inset)[a-z0-9[][\w-]*/)).toEqual([]);
  });
});

describe("one radius scale: 4, 6, 8, 14 and the pill", () => {
  it("no corner is off the scale", () => {
    // rounded (4) · rounded-md (6) · rounded-lg (8) · rounded-card (14) ·
    // rounded-pill / rounded-full. The hero's typed number keeps its own
    // em-sized corner (PR #133, not to change).
    expect(offenders(/\brounded(?:-[trbl]{1,2})?-(?:sm|xl|2xl|3xl|\[\d+px\])(?![\w-])/)).toEqual([]);
  });

  it("the card radius is 14px", () => {
    expect(read("tailwind.config.ts")).toMatch(/card: "14px"/);
  });
});

describe("two timings", () => {
  it("small motion is 150ms and page motion 300ms; nothing else", () => {
    expect(offenders(/\bduration-(?!0\b|150\b|300\b)[\w[\].]+/)).toEqual([]);
    const config = read("tailwind.config.ts");
    expect(config).toMatch(/DEFAULT: "150ms"/);
    expect(config).toMatch(/300: "300ms"/);
  });
});

describe("motion answers something the person did", () => {
  it("there is no scroll progress bar", () => {
    expect(FILES.filter((f) => /ScrollProgress|scroll-progress/.test(read(f)))).toEqual([]);
  });

  it("sections do not fade in as they scroll into view", () => {
    const css = read("app/globals.css");
    expect(css).not.toMatch(/\.seeded-reveal\s*\{/);
    expect(css).not.toMatch(/@keyframes seeded-reveal-up/);
    expect(read("components/shared/reveal.tsx")).not.toMatch(/seeded-reveal/);
  });

  it("the config carries no entrance animation", () => {
    expect(read("tailwind.config.ts")).not.toMatch(/fade-up|draw-in/);
  });
});

describe("the fit scale: one \"you\" on every bar", () => {
  it("the ball is defined once", () => {
    expect(read("components/seeded/ui/you-marker.ts")).toMatch(
      /export const YOU_MARKER =\s*"h-\[18px\] w-\[18px\] -translate-x-1\/2 -translate-y-1\/2 rounded-full border-2 border-on-lime bg-lime-accent";/
    );
  });

  it("the home scale, the range bar and the home example all draw it", () => {
    for (const f of ["components/seeded/home/fit-hero.tsx", "components/seeded/ui/range-bar.tsx", "components/seeded/home/seeded-home-view.tsx"]) {
      expect(read(f), f).toMatch(/YOU_MARKER/);
    }
  });

  it("no screen draws its own lime dot", () => {
    const own = FILES.filter((f) => !f.endsWith("you-marker.ts") && !f.includes("/dev/") && /border-on-lime bg-lime-accent/.test(read(f)));
    expect(own).toEqual([]);
  });

  it("the home scale and the row bars share the pill-ended track", () => {
    expect(read("components/seeded/home/fit-hero.tsx")).toMatch(/absolute inset-0 overflow-hidden rounded-pill/);
    expect(read("components/seeded/ui/range-bar.tsx")).toMatch(/h-2\.5 rounded-pill bg-line/);
  });
});

describe("fewer boxes", () => {
  it("the parents page lists its four points on one surface", () => {
    const page = read("app/parents/page.tsx");
    expect(page).not.toMatch(/h-11 w-11 items-center justify-center rounded-lg bg-grass-50/);
    expect(page).toMatch(/border-t border-line/);
  });

  it("nothing drawn stands in for a missing photo", () => {
    expect(read("components/seeded/home/seeded-home-view.tsx")).not.toMatch(/UserRound/);
  });
});
