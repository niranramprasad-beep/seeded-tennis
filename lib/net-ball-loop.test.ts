import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// The landing page's one ball (components/seeded/home/net-ball.tsx, motion in
// app/globals.css). Niran, 2026-12-06: the hero's ball is removed; the ball on
// the net divider stays, with a loop and reduced-motion behaviour. (The loop
// itself was fixed 2026-12-05: "the ball bouncing animation stops".)
const css = readFileSync("app/globals.css", "utf8");
const home = readFileSync("components/seeded/home/seeded-home-view.tsx", "utf8");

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

describe("the net ball", () => {
  it("is the page's only ball animation: the hero has none", () => {
    expect(home).not.toMatch(/HeroBall|hero-ball/);
    expect(home).toMatch(/<NetBall /);
    expect(css).not.toMatch(/seeded-ball-enter|seeded-ball-shadow/);
  });

  it("bounces for ever once it has arced over the net", () => {
    expect(css).toMatch(/\.seeded-ball-idle \{ animation: seeded-ball-idle [\d.]+s infinite;/);
    expect(css).toMatch(/\.seeded-net-ball \{\s*animation: seeded-net-arc/);
  });

  it("has no jump at the loop point: 0% and 100% are one frame", () => {
    expect(block("seeded-ball-idle")).toMatch(/\n\s*0%, 100% \{/);
  });

  it("animates transform and opacity only", () => {
    for (const name of ["seeded-ball-idle", "seeded-net-arc"]) {
      const props = [...block(name).matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
      expect(props.filter((p) => !["transform", "opacity", "animation-timing-function"].includes(p)), name).toEqual([]);
    }
  });

  it("is off under reduced motion (the ball rests on the net)", () => {
    for (const rule of [".seeded-ball-idle { animation:", ".seeded-net-ball {"]) {
      const at = css.indexOf(rule);
      const media = css.lastIndexOf("@media (prefers-reduced-motion: no-preference)", at);
      expect(media, rule).toBeGreaterThan(-1);
      expect(css.slice(media, at), rule).not.toMatch(/\n\}/);
    }
  });
});
