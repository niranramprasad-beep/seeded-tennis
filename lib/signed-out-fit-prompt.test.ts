import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Where a fit would be, a visitor with no account reads "Sign in to see your
// fit." (Niran, 2026-11-30 for a school page; 2026-12-05 for /schools too).
// "Enter your UTR" asked them for a rating there is nowhere to keep yet.
const read = (f: string) => readFileSync(join(__dirname, "..", f), "utf8");
const browser = read("components/seeded/schools/seeded-schools-browser.tsx");
const css = read("app/globals.css").replace(/\s+/g, " ");

describe("signed-out visitors are asked to sign in where fit would be", () => {
  it("the /schools banner, after the session check", () => {
    expect(browser).toMatch(/!isAuthed\s*\?\s*"Sign in to see your fit\."/);
    expect(browser).toMatch(/\{!isAuthed \? "Sign in" : player\.role === "parent"/);
  });

  it("the /schools banner, before the check: its own sentence and button, shown only without a saved session", () => {
    expect(browser).toMatch(/<span className="pre-session-signedout-text"><strong className="font-semibold">Sign in to see your fit\.<\/strong><\/span>/);
    expect(browser).toMatch(/<span className="pre-session-signedout-text"><Link\s+href="\/login\?next=\/schools"/);
    expect(css).toContain(".pre-session-signedout-text { display: contents; }");
    expect(css).toContain("html[data-session] .pre-session-signedout-text, html:not([data-session]) .pre-session-player-text { display: none; }");
  });

  it("an expanded /schools row", () => {
    expect(browser).toMatch(/sessionChecked && !isAuthed \? \(\s*<p className="m-0">\s*<Link href="\/login\?next=\/schools"/);
  });

  it("a school page (unchanged since 2026-11-30)", () => {
    expect(read("components/seeded/schools/seeded-school-detail.tsx")).toMatch(/!isAuthed && explanation\.band === "unverified"/);
  });
});
