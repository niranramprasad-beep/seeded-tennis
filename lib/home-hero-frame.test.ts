import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// The homepage's green hero fills the window from the first paint, for every
// visitor (Niran, 2026-12-05: "the hero stops at ~1920px"). A browser holding
// a saved session used to get the app's frame on / before the session check:
// <main> moved 248px right of a blank band and the header was hidden, so at
// 2168px the hero was 1910px wide. components/layout/app-shell.tsx now keeps
// / on the public frame (appFrameBeforeSession); every other public route
// keeps the app frame, which stops the sidebar's 248px slide on /schools.
const shell = readFileSync(join(__dirname, "..", "components/layout/app-shell.tsx"), "utf8")
  .replace(/^[ \t]*\/\/.*$/gm, "")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\s+/g, " ");

describe("the homepage never takes the app frame before the session check", () => {
  it("appFrameBeforeSession is false for / only", () => {
    expect(shell).toMatch(/function appFrameBeforeSession\(pathname: string\): boolean \{ return pathname !== "\/"; \}/);
  });

  it("the sidebar margin (pre-session-main) needs appFrameBeforeSession", () => {
    expect(shell).toMatch(
      /\(!hydrated && rendersPublicNavBeforeSession\(pathname\) && appFrameBeforeSession\(pathname\)\) \|\| preSessionAppRoute\) && "pre-session-main"/
    );
  });

  it("/ renders the plain public nav, not the one the saved-session CSS hides", () => {
    expect(shell).toMatch(/appFrameBeforeSession\(pathname\) \? \( <> <div className="pre-session-public-nav"><SeededNav \/><\/div>/);
    expect(shell).toMatch(/\) : <SeededNav \/>/);
  });

  it("the hero section has no width cap of its own", () => {
    // Since 2026-12-12 the hero is components/seeded/home/fit-hero.tsx, on
    // the darkest green; the shared container sits inside the section.
    const home = readFileSync(join(__dirname, "..", "components/seeded/home/fit-hero.tsx"), "utf8");
    const hero = home.slice(home.indexOf("export function HomeFitTop("));
    const section = hero.match(/<section className=\{cn\(("[^"]*")[^)]*\)\}>/)?.[1] ?? "";
    expect(section).toContain("bg-[rgb(var(--c-court-deep))]");
    expect(section).not.toMatch(/max-w-|mx-auto/);
    expect(hero).toMatch(/<div className="mx-auto max-w-content px-6 /);
  });
});
