import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// The landing hero's ball (components/seeded/home/hero-ball.tsx, motion in
// app/globals.css). Niran, 2026-12-05: "the ball bouncing animation stops".
// The loop was one small hop in the last 28% of every 4 s, so after the
// entrance the ball read as stopped. These pin the fix.
const css = readFileSync("app/globals.css", "utf8");

function block(name: string): string {
  const start = css.indexOf(`@keyframes ${name} {`);
  expect(start, `@keyframes ${name}`).toBeGreaterThan(-1);
  let depth = 0;
  for (let i = css.indexOf("{", start); i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(start, i + 1);
  }
  throw new Error(`unterminated @keyframes ${name}`);
}

describe("hero ball loop", () => {
  it("bounces for ever, starting as the entrance lands", () => {
    expect(css).toMatch(/\.seeded-ball-idle \{ animation: seeded-ball-idle [\d.]+s 1\.6s infinite;/);
    expect(css).toMatch(/\.seeded-ball-shadow \{ animation: seeded-ball-shadow [\d.]+s 1\.6s infinite;/);
    expect(css).toMatch(/\.seeded-ball-enter \{ animation: seeded-ball-enter 1\.6s both; \}/);
  });

  it("has no jump at the loop point: 0% and 100% are one frame", () => {
    for (const name of ["seeded-ball-idle", "seeded-ball-shadow"]) {
      expect(block(name), name).toMatch(/\n\s*0%, 100% \{/);
    }
  });

  it("moves for most of the cycle, not one hop at the end", () => {
    // The peak sits mid-cycle, so the ball is in the air all the way round.
    expect(block("seeded-ball-idle")).toMatch(/\n\s*50% \{ transform: translateY\(-\d+px\)/);
  });

  it("animates transform and opacity only", () => {
    for (const name of ["seeded-ball-enter", "seeded-ball-idle", "seeded-ball-shadow"]) {
      const props = [...block(name).matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
      expect(props.filter((p) => !["transform", "opacity", "animation-timing-function"].includes(p)), name).toEqual([]);
    }
  });

  it("is off under reduced motion (the ball rests where it lands)", () => {
    const rules = css.indexOf(".seeded-ball-idle { animation:");
    const media = css.lastIndexOf("@media (prefers-reduced-motion: no-preference)", rules);
    expect(media).toBeGreaterThan(-1);
    expect(css.slice(media, rules)).not.toMatch(/\n\}/);
  });
});
