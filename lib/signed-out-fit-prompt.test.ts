import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Where a fit would be on /schools, a visitor with no account now gets an
// inline form, "Enter your UTR and grad year to see your fit", that fills the
// fit column on the public projection rule, plus a small "Sign in to save
// schools" link (Niran, 2026-12-06). It replaced "Sign in to see your fit."
// (2026-12-05). A school page has the same form in its fit card, prefilled
// from the visit (Niran, 2026-12-13; it asked them to sign in before).
const read = (f: string) => readFileSync(join(__dirname, "..", f), "utf8");
const browser = read("components/seeded/schools/seeded-schools-browser.tsx");
const form = read("components/seeded/schools/schools-fit-form.tsx");
const css = read("app/globals.css").replace(/\s+/g, " ");

describe("signed-out visitors on /schools see their fit from a UTR and grad year", () => {
  it("the form says what it does and offers sign-in only to save schools", () => {
    expect(form).toMatch(/Enter your UTR and grad year to see your fit/);
    expect(form).toMatch(/signInNext = "\/schools",/);
    expect(form).toMatch(/href=\{`\/login\?next=\$\{signInNext\}`\}[\s\S]{0,300}Sign in to save schools/);
    expect(browser).not.toMatch(/Sign in to see your fit\./);
  });

  it("the fit column uses the public projection rule, never a signed-in report, for a visitor", () => {
    expect(browser).toMatch(/buildDiagnosticFitReport\(/);
    expect(browser).toMatch(/const report = signedInReport \?\? publicFit\?\.report \?\? null;/);
    // Shown only to a visitor with no account.
    expect(browser).toMatch(/if \(isAuthed \|\| !publicUtrUsable \|\| publicGradYear == null\) return null;/);
  });

  it("the /schools banner, after the session check", () => {
    expect(browser).toMatch(/\) : !isAuthed \? \(\s*<SchoolsFitForm/);
  });

  it("the /schools banner, before the check: the form shows only without a saved session", () => {
    expect(browser).toMatch(/<div className="pre-session-signedout-text">\s*<SchoolsFitForm/);
    expect(css).toContain(".pre-session-signedout-text { display: contents; }");
    expect(css).toContain("html[data-session] .pre-session-signedout-text, html[data-session] .pre-session-signedout-block, html:not([data-session]) .pre-session-player-text { display: none; }");
  });

  it("an expanded /schools row points back to the form", () => {
    expect(browser).toMatch(/sessionChecked && !isAuthed \? \(\s*<p className="m-0">Enter your UTR and grad year above to see your fit\.<\/p>/);
  });

  it("a school page gives a visitor the same form, prefilled from the visit, and a sign-in link that comes back to it", () => {
    const detail = read("components/seeded/schools/seeded-school-detail.tsx");
    expect(detail).not.toMatch(/to see your fit\.|Sign in\s*<\/Link>/);
    expect(detail).toMatch(/\{!isAuthed && \(\s*<div className=\{cn\("mb-4 mt-3", !hydrated && "pre-session-signedout-block"\)\}>\s*<SchoolsFitForm/);
    expect(detail).toMatch(/signInNext=\{`\/schools\/\$\{school\.slug\}`\}/);
    // Prefilled from the visit's memory, never from the address.
    expect(detail).toMatch(/const kept = readFitInputs\(\);\s*if \(kept\?\.utr\) setPublicUtrText\(kept\.utr\);/);
    expect(detail).not.toMatch(/useSearchParams|location\.search/);
    // One report for everyone: the visitor's numbers go through useFitReport.
    expect(detail).toMatch(/const subjectUtr = isAuthed \? facts\.currentUtr : visitorFit \? publicUtr : null;/);
    expect(detail).toMatch(/useFitReport\(\{ player: subject, schools: oneSchool, historyUserId, withGoal: isAuthed \}\)/);
  });
});
