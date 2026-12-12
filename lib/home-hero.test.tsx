import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { HomeFitTop } from "@/components/seeded/home/fit-hero";
import { codeOnly, readableSource } from "./testing/source-text";
import type { SchoolLite } from "./types";

// Niran, 2026-12-12: the top of the home page is a hero whose headline is the
// calculator ("A [9.4] UTR is a Good match at 26 college teams.") and a scale
// section right under it. It replaced the white "Check your fit" card. The
// sentence rules are tested in lib/landing-fit.test.ts; these pin what is on
// the page, and what left it so it does not grow back.
const HERO = "components/seeded/home/fit-hero.tsx";
const HOME = "components/seeded/home/seeded-home-view.tsx";
const NAV = "components/seeded/layout/nav.tsx";
const hero = codeOnly(HERO);
const home = codeOnly(HOME);
const css = readFileSync("app/globals.css", "utf8");

const team = (slug: string, avg: number, gender: "men" | "women" = "women"): SchoolLite => ({
  id: slug,
  slug,
  name: slug,
  shortName: slug,
  city: "",
  state: "CA",
  conference: "",
  division: "D1",
  gender,
  primaryColor: "",
  secondaryColor: "",
  textColor: "",
  avgRosterUTR: avg,
  minCompetitiveUTR: avg - 1,
  usNewsRanking: 1,
});

// Rendered on the server exactly as the page prerenders it: 9.4, women's
// teams, the default class. Projected 9.7 by the cap-free rule's own maths.
const html = renderToStaticMarkup(
  createElement(HomeFitTop, {
    schools: [team("a", 8.0), team("b", 10.0), team("c", 10.1), team("d", 11.0), team("m", 12, "men")],
    renderedAt: "2026-12-12T12:00:00Z",
    projectionCaps: { men: 14, women: 13 },
  })
);
const text = html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

describe("the hero's headline is the calculator", () => {
  it("is server-rendered complete, with the default answer: 9.4, women's teams", () => {
    expect(html).toMatch(/<input[^>]*id="your-utr"[^>]*value="9\.4"/);
    expect(html).toMatch(/<option value="women" selected="">Women&#x27;s teams<\/option>/);
    expect(html).toMatch(/<option value="2028" selected="">Class of 2028<\/option>/);
    expect(text).toContain("UTR is a Good match at 2 college teams.");
    expect(text).toContain("See the 2 teams");
    expect(text).toContain("Plus 1 Safe bet and 1 Stretch, out of 4 women's teams.");
    expect(text).toContain("Based on a projected 9.7 by the summer before senior year. An estimate, not a promise. How we calculate fit");
    expect(text).toContain("Change the number. The answer changes with it.");
  });

  it("the number is a real input: labelled for a screen reader, a decimal keypad, never split from 'A' and 'UTR'", () => {
    const input = hero.slice(hero.indexOf("<input"), hero.indexOf("/>", hero.indexOf("<input")));
    expect(input).toMatch(/id=\{HERO_UTR_ID\}/);
    expect(input).toMatch(/aria-label="Your UTR"/);
    expect(input).toMatch(/inputMode="decimal"/);
    expect(input).toMatch(/focus-visible:outline\b/);
    // Ball yellow text on a thick ball-yellow underline.
    expect(input).toMatch(/border-b-\[0\.06em\][^"]*border-lime-accent/);
    expect(input).toMatch(/text-lime-accent/);
    expect(html).toMatch(/<span class="whitespace-nowrap">A <input[^>]*\/> UTR<\/span>/);
  });

  it("no error styling until the field is left, and the new sentence is announced politely after a pause", () => {
    expect(hero).toMatch(/const invalid = left && parsed\.state !== "ok"/);
    expect(hero).toMatch(/onBlur=\{\(\) => \{\s*setLeft\(true\)/);
    expect(hero).toMatch(/aria-live="polite" aria-atomic="true"/);
    expect(hero).toMatch(/window\.setTimeout\(\(\) => setAnnounced\(said\), ANNOUNCE_AFTER_MS\)/);
  });

  it("every word and number comes from lib/landing-fit.ts: no fit maths and no typed count in the component", () => {
    expect(hero).toMatch(/heroAnswer\(\{ utrText, graduationYear: gradYear, gender, schools: teams, today, cap: projectionCaps\[gender\] \}\)/);
    expect(hero).not.toMatch(/buildFitReport|classifySchoolFit|projectUtr|teamFitNumber|GOOD_MATCH_GAP_UTR|STRETCH_GAP_UTR/);
    expect(readableSource(HERO)).not.toMatch(/\d+ (college|women's|men's) teams/);
    expect(codeOnly("lib/landing-fit.ts")).toMatch(/return projectUtr\(input\);/);
  });

  it("is one size curve: 48px on a phone, about 124px at 1440, 150px on a big screen, line height 1", () => {
    const rule = css.slice(css.indexOf(".home-hero-title"), css.indexOf("}", css.indexOf(".home-hero-title")));
    expect(rule).toMatch(/font-size: clamp\(3rem, 1\.2356rem \+ 7\.238vw, 9\.375rem\);/);
    expect(rule).toMatch(/line-height: 1;/);
    const px = (vw: number) => Math.min(150, Math.max(48, 1.2356 * 16 + (7.238 * vw) / 100));
    expect(px(390)).toBe(48);
    expect(Math.round(px(1440))).toBe(124);
    expect(px(1920)).toBe(150);
    expect(px(2560)).toBe(150);
  });

  it("sits on the darkest brand green, a token used by this hero only", () => {
    expect(css).toMatch(/--c-court-deep: 18 67 47;/);
    expect(hero).toMatch(/<section className=\{cn\("bg-\[rgb\(var\(--c-court-deep\)\)\]"/);
    expect(hero).not.toMatch(/#[0-9a-fA-F]{6}\b/);
    for (const f of [HOME, NAV, "components/seeded/schools/seeded-schools-browser.tsx", "tailwind.config.ts"]) {
      expect(readFileSync(f, "utf8")).not.toContain("--c-court-deep");
    }
  });

  it("has no text under 13px", () => {
    const sizes = [...hero.matchAll(/text-\[(\d+)px\]/g)].map((m) => Number(m[1]));
    expect(sizes.length).toBeGreaterThan(0);
    expect(sizes.filter((n) => n < 13)).toEqual([]);
    expect(hero).not.toMatch(/\btext-(xs|\[1[0-2]px\])\b/);
  });
});

describe("what left the hero stays out", () => {
  it("no white fit card, GPA field, school list, 'Get my free fit report' or 'Or check a tournament' at the top", () => {
    expect(home).not.toMatch(/FitCalculatorCard|MiniField|CountsSentence|LandingResults|HeroLine|HeroCopy|GenderToggle/);
    expect(home).not.toMatch(/Check your fit|Or check a tournament/);
    expect(hero).not.toMatch(/GPA|gpa|FitBadge|Get my free fit report|tournament/i);
    // The one "Get my free fit report" left is the band at the foot of the page.
    expect(home.match(/Get my free fit report/g)).toHaveLength(1);
    expect(home.indexOf("Get my free fit report")).toBeGreaterThan(home.indexOf("function FinalCta("));
  });

  it("no court lines behind the headline: it wraps differently at every width and value", () => {
    expect(hero).not.toMatch(/CourtBackdrop|COURT_LINES|COURT_MASK|<svg\b/);
    expect(home).not.toMatch(/COURT_LINES|COURT_MASK/);
  });

  it("the home view renders the new top first, then the rest of the page", () => {
    expect(home).toMatch(/<HomeFitTop schools=\{schools\} renderedAt=\{renderedAt\} projectionCaps=\{projectionCaps\} \/>\s*<TrustStrip \/>/);
  });
});

describe("the hero's buttons carry the inputs", () => {
  it("the white button opens Schools on the headline's group; the plain link opens the quiz", () => {
    expect(hero).toMatch(/const listHref = schoolsFitHref\(inputs, answer\?\.band\)/);
    expect(hero).toMatch(/href=\{quizHref\(inputs\)\}/);
    expect(hero).toMatch(/>\s*Or get my full fit report\s*</);
    expect(html).toContain('href="/schools?utr=9.4&amp;gradYear=2028&amp;gender=women&amp;fit=good-match"');
    expect(html).toContain('href="/onboarding?utr=9.4&amp;gradYear=2028&amp;gender=women"');
    // What travels is the rating fit read, never a half-typed or out-of-range one.
    expect(hero).toMatch(/const inputs: FitInputs = \{ utr: answer\?\.utrText \?\? "", gradYear, gender \}/);
  });

  it("the header has one filled 'Check my fit' on the home page, which scrolls up and focuses the UTR", () => {
    const nav = codeOnly(NAV);
    expect(nav).toMatch(/const CHECK_FIT_ROUTES = \["\/"\];/);
    expect(nav).toMatch(/seededLinkButtonClass\("primary", "whitespace-nowrap"\)/);
    expect(nav.match(/seededLinkButtonClass\("primary"/g)).toHaveLength(1);
    expect(nav).toMatch(/focusHeroUtr\(\)/);
    expect(nav).toMatch(/Check my fit/);
    // "Check a tournament" lives in the header, not the hero.
    expect(nav).toMatch(/Tournament checker/);
    const focus = codeOnly("components/seeded/home/focus-utr.ts");
    expect(focus).toMatch(/HERO_UTR_ID = "your-utr"/);
    expect(focus).toMatch(/prefers-reduced-motion: reduce/);
  });

  it("the Schools page reads the link, then this visit's inputs, and filters to the group", () => {
    const schools = codeOnly("components/seeded/schools/seeded-schools-browser.tsx");
    expect(schools).toMatch(/const linked = parseSchoolsFitQuery\(window\.location\.search, years\);\s*const kept = linked \?\? readFitInputs\(\);/);
    expect(schools).toMatch(/setChip\(linked\.band\);/);
    expect(schools).toMatch(/if \(isAuthed\) return;[\s\S]{0,200}writeFitInputs\(\{/);
  });
});

describe("the scale section", () => {
  it("has its heading, the marker, a tick per whole UTR and the caption", () => {
    expect(text).toContain("See where your UTR gets you.");
    expect(text).toContain("You: 9.7 projected");
    expect(text).toContain("Team average UTR. Estimates are included and marked on the Schools page.");
    // Teams run 8.0 to 11.0: a line from 8 to 11.
    for (const tick of [8, 9, 10, 11]) expect(html).toMatch(new RegExp(`<span class="mt-1\\.5">${tick}</span>`));
  });

  it("each band is a real link to Schools filtered to that fit, named for a screen reader", () => {
    expect(hero).toMatch(/href=\{bandHref\(b\.band\)\}\s*aria-label=\{heroBandLinkLabel\(b\.count, b\.band\)\}/);
    const band = (label: string, slug: string) =>
      new RegExp(`<a aria-label="${label}, open the list"[^>]*href="/schools\\?utr=9\\.4&amp;gradYear=2028&amp;gender=women&amp;fit=${slug}"`);
    expect(html).toMatch(band("1 Safe bet team", "safe-bet"));
    expect(html).toMatch(band("2 Good match teams", "good-match"));
    expect(html).toMatch(band("1 Stretch team", "stretch"));
    // A band with no teams is drawn but is not a way in.
    expect(html).toMatch(/<a aria-label="0 Long shot teams, open the list" aria-hidden="true" tabindex="-1"/);
  });

  it("says the same thing in one sentence for a screen reader", () => {
    expect(text).toContain("Of 4 women's teams: 1 Safe bet, 2 Good match, 1 Stretch and 0 Long shot. You: 9.7 projected, on a line of team average UTR from 8 to 11.");
  });

  it("uses the fit colours and icons every fit pill uses, and moves in 200ms", () => {
    expect(hero).toMatch(/FIT_BAND_TONE\[b\.band\]/);
    expect(hero).toMatch(/<FitBandIcon band=\{b\.band\}/);
    expect(hero).toMatch(/const MOVE = "duration-200 ease-out";/);
    // Phones: the four counts as a 2 by 2 grid with colour squares.
    expect(hero).toMatch(/grid-cols-2 [^"]*sm:grid-cols-4 lg:hidden/);
  });
});
