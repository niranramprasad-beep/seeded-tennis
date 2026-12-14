import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { HomeFitTop } from "@/components/seeded/home/fit-hero";
import { codeOnly, readableSource } from "./testing/source-text";
import type { SchoolLite } from "./types";

// Niran, 2026-12-12: the top of the home page is a hero whose headline is the
// calculator ("A [9.4] UTR is in range at 99 college teams.") and a scale
// section right under it. It replaced the white "Check your fit" card. The
// same day's second brief made it calmer: a headline that stops growing, one
// muted line under it, and a scale that is one bar and one row of counts.
// The sentence rules are tested in lib/landing-fit.test.ts; these pin what
// is on the page, and what left it so it does not grow back.
const HERO = "components/seeded/home/fit-hero.tsx";
const HOME = "components/seeded/home/seeded-home-view.tsx";
const NAV = "components/seeded/layout/nav.tsx";
const hero = codeOnly(HERO);
const home = codeOnly(HOME);
const css = readFileSync("app/globals.css", "utf8");

const team = (slug: string, avg: number, gender: "men" | "women" = "women", division: "D1" | "D2" | "D3" = "D1"): SchoolLite => ({
  id: slug,
  slug,
  name: slug,
  shortName: slug,
  city: "",
  state: "CA",
  conference: "",
  division,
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
const plain = (markup: string) => markup.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
const text = plain(html);

describe("the hero's headline is the calculator", () => {
  it("is server-rendered complete, with the default answer: 9.4, women's teams", () => {
    expect(html).toMatch(/<input[^>]*id="your-utr"[^>]*value="9\.4"/);
    expect(html).toMatch(/<option value="women" selected="">Women&#x27;s teams<\/option>/);
    expect(html).toMatch(/<option value="2028" selected="">Class of 2028<\/option>/);
    // 8.0 is a Strong fit, 10.0 and 10.1 Good matches: three teams in range.
    expect(text).toContain("UTR is in range at 3 college teams.");
    expect(text).toContain("See the 3 teams");
    // plain() swaps each tag for a space, so the mono number after "(" has
    // one before it here; on screen it reads "(9.40 today)".
    expect(text).toContain("Recruiting UTR 9.7 ( 9.40 today). Projected for the summer before senior year. An estimate, not a promise. How we calculate fit");
  });

  it("is calm: no hint, no second line of counts, no second link", () => {
    expect(text).not.toMatch(/Change the number|The answer changes with it/);
    expect(text).not.toMatch(/\bPlus \d|out of \d+ (women's|men's) teams/i);
    expect(text).not.toMatch(/Or get my full fit report|Based on a projected/);
    expect(hero).not.toMatch(/heroOthersLine|quizHref|FIT_BAND_LABEL_COUNTED/);
    // One paragraph under the headline, plus the out-of-range note when it applies.
    const lines = hero.slice(hero.indexOf('id="hero-fit-lines"'), hero.indexOf("</section>"));
    expect(lines.match(/<p /g)).toHaveLength(3);
    expect(lines).toMatch(/\{answer\.clamped && \(/);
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

  it("is one size curve that stops growing: 44px on a phone, 72px at 1440, never more than 96px", () => {
    const rule = css.slice(css.indexOf(".home-hero-title {"), css.indexOf("}", css.indexOf(".home-hero-title {")));
    expect(rule).toMatch(/font-size: clamp\(2\.75rem, 2\.1rem \+ 2\.6667vw, 5\.75rem\);/);
    expect(rule).toMatch(/text-wrap: balance;/);
    const px = (vw: number) => Math.min(5.75 * 16, Math.max(2.75 * 16, 2.1 * 16 + (2.6667 * vw) / 100));
    expect(Math.round(px(390))).toBe(44);
    expect(Math.round(px(1440))).toBe(72);
    // The ceiling is 92: at 93 and up the longest sentence needs a third line.
    for (const wide of [2200, 2560, 3840, 5120]) {
      expect(px(wide)).toBe(92);
      expect(px(wide)).toBeLessThanOrEqual(96);
    }
    // Two lines are held from a tablet up, three on a wide phone and four
    // on a narrow one (line height 1.05), so the page never jumps.
    expect(hero).toMatch(/<h1 className=\{cn\("home-hero-title [^"]*min-h-\[4\.2em\][^"]*sm:min-h-\[3\.15em\] md:min-h-\[2\.1em\]/);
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

describe("the hero's buttons open the right list, and the inputs travel in the visit's memory", () => {
  it("the white button opens Schools on Strong fit and Good match together; the quiz is the header's link", () => {
    expect(hero).toMatch(/const listHref = schoolsFitHref\(inputs, answer\?\.group === "out-of-range" \? SCHOOLS_CLOSEST : \(answer\?\.group as FitFilter \| null \| undefined\)\)/);
    expect(html).toContain('href="/schools?fit=in-range"');
    // No link on the page carries the visitor's numbers (Niran, 2026-12-13).
    expect(html).not.toMatch(/href="[^"]*(utr=|gradYear=|gender=)/);
    expect(html).not.toContain("/onboarding");
    expect(codeOnly(NAV)).not.toMatch(/quizHref|readFitInputs/);
    // They are written to the visit's memory on the way out instead.
    expect(hero).toMatch(/const carry = \(\) => remember\(\{\}\);/);
    expect(hero).toMatch(/href=\{listHref\}\s*onClick=\{carry\}/);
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
    // Read once and kept, so a second pass of the mount effects cannot let
    // last visit's stored filter win over the link.
    expect(schools).toMatch(/if \(arrivedWith\.current === undefined\) arrivedWith\.current = parseSchoolsFitQuery\(window\.location\.search, years\);\s*const linked = arrivedWith\.current;\s*const kept = arrivalFitInputs\(linked, readFitInputs\(\)\);/);
    expect(schools).toMatch(/setChip\(linked\.band \?\? "all"\);/);
    // "See the closest teams": every team, the smallest gap first.
    // Closest first, inside a group or across every team (2026-12-14).
    expect(schools).toMatch(/setSort\("gap"\);/);
    // "in-range" shows both groups, and both of their chips read as on.
    expect(schools).toMatch(/const IN_RANGE_BANDS: readonly FitBand\[\] = \["likely", "target"\];/);
    expect(schools).toMatch(/!chipHolds\(chip, bandFor\(s\)\)\) return false;/);
    expect(schools).toMatch(/active=\{chipHolds\(chip, band\)\}/);
    expect(schools).toMatch(/if \(isAuthed\) return;[\s\S]{0,200}writeFitInputs\(\{/);
  });
});

describe("the scale section: one bar, one marker, one row of counts", () => {
  const scale = hero.slice(hero.indexOf("function ScaleSection("));

  it("has its heading at a card-title size, the marker and a number at each whole UTR", () => {
    expect(text).toContain("See where your UTR gets you.");
    expect(scale).toMatch(/<h2 id="fit-scale-heading" className=\{cn\(seededCardHeading, "m-0"\)\}>/);
    expect(text).toContain("You 9.7");
    expect(text).not.toMatch(/You: |projected,|Team average UTR\. Estimates/);
    // Teams run 8.0 to 11.0: a line from 8 to 11, whole numbers only.
    const ticks = [...html.matchAll(/tabular-nums text-stone[^"]*"[^>]*>([^<]+)<\/span>/g)].map((m) => m[1]);
    expect(ticks).toEqual(["8", "9", "10", "11"]);
  });

  it("the bar is about 28px of four solid fit colours, with no icon and no white band", () => {
    expect(scale).toMatch(/<div className="relative h-7">/);
    expect(scale).toMatch(/FIT_BAND_SOLID\[b\.band\]/);
    expect(scale).not.toMatch(/FitBandIcon|FIT_BAND_TONE|bg-card/);
    const pill = codeOnly("components/seeded/ui/fit-badge.tsx");
    const solid = pill.slice(pill.indexOf("export const FIT_BAND_SOLID"), pill.indexOf("};", pill.indexOf("export const FIT_BAND_SOLID")));
    const fills = [...solid.matchAll(/: "(bg-[^"]+)"/g)].map((m) => m[1]);
    expect(fills).toHaveLength(4);
    expect(new Set(fills).size).toBe(4);
    expect(fills.join(" ")).not.toMatch(/bg-(card|cream|white)\b/);
    expect(css.match(/--c-sage-solid: \d+ \d+ \d+;/g)).toHaveLength(2);
  });

  it("the marker's label is above the bar and the tick numbers below it, so they cannot meet", () => {
    const label = scale.indexOf("heroMarkerLabel(answer, off)");
    const bar = scale.indexOf('<div className="relative h-7">');
    const ticks = scale.indexOf("scale?.ticks.map");
    expect(label).toBeGreaterThan(0);
    expect(label).toBeLessThan(bar);
    expect(bar).toBeLessThan(ticks);
    // No leader line and no label under one band.
    expect(hero).not.toMatch(/scaleLabelLayout|SCALE_LAYOUT_PX|leader|dropped/);
    expect(codeOnly("lib/landing-fit.ts")).not.toMatch(/scaleLabelLayout|SCALE_LAYOUT_PX/);
  });

  it("under the bar: one row of four in fit order, each a real link to Schools filtered to that fit", () => {
    expect(scale).toMatch(/<ul className="[^"]*grid[^"]*grid-cols-2[^"]*sm:grid-cols-4"/);
    const items = [...html.matchAll(/<li class="min-w-0">([\s\S]*?)<\/li>/g)].map((m) => plain(m[1]).trim());
    // Each label carries what it means, under its name (Niran, 2026-12-14).
    expect(items).toEqual([
      "Strong fit 1 You'd likely play in the starting six.",
      "Good match 2 You'd compete for the last lineup spots.",
      "Stretch 1 You'd need a jump in level, or a team with roster room.",
      "Long shot 0 Not realistic on your current path.",
    ]);
    const link = (label: string, slug: string) =>
      new RegExp(`<a aria-label="${label}, open the list"[^>]*href="/schools\\?fit=${slug}"`);
    expect(html).toMatch(link("1 Strong fit team", "strong-fit"));
    expect(html).toMatch(link("2 Good match teams", "good-match"));
    expect(html).toMatch(link("1 Stretch team", "stretch"));
    // A fit with no team is named with its zero, and is not a way in.
    expect(html).not.toMatch(/fit=long-shot"[^>]*aria-label|aria-label="0 Long shot/);
    // The bands themselves are a pointer's shortcut only.
    expect(scale).toMatch(/href=\{bandHref\(b\.band\)\}\s*aria-hidden\s*tabIndex=\{-1\}/);
  });

  it("says the same thing in one sentence for a screen reader", () => {
    expect(text).toContain("Of 4 women's teams: 1 Strong fit, 2 Good match, 1 Stretch and 0 Long shot. You are projected at 9.7, on a line of lineup average UTR from 8 to 11.");
  });

  it("the Division 1 line shows only while most of the chosen teams are Division 1", () => {
    const LINE = "Most of the teams we track are Division 1.";
    // Every women's team above is Division 1.
    expect(text).toContain(LINE);
    const mixed = renderToStaticMarkup(
      createElement(HomeFitTop, {
        // Women's: 3 of 5 are Division 1 (60%, not more). The men's list is all Division 1 and must not count.
        schools: [
          team("a", 8.0),
          team("b", 10.0),
          team("c", 10.1),
          team("d", 11.0, "women", "D2"),
          team("e", 9.0, "women", "D3"),
          team("m", 12, "men"),
          team("n", 12, "men"),
        ],
        renderedAt: "2026-12-12T12:00:00Z",
        projectionCaps: { men: 14, women: 13 },
      })
    );
    expect(plain(mixed)).not.toContain("Division 1");
    expect(hero).toMatch(/divisionLine=\{heroDivisionLine\(teams\)\}/);
    expect(readableSource(HERO)).not.toContain("Division 1");
  });

  it("moves in the one small-motion timing, 150ms (docs/LAYOUT_RULES.md §10)", () => {
    expect(hero).toMatch(/const MOVE = "duration-150 ease-out";/);
  });
});
