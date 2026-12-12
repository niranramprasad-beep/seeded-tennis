import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SeededHomeView } from "@/components/seeded/home/seeded-home-view";
import { codeOnly } from "./testing/source-text";
import type { SchoolLite } from "./types";

// Bug hunt 2026-11-26, BUG-012: the home page had two <h1>, a phone hero and
// a desktop hero, both always in the HTML with CSS hiding one. One page, one
// <h1> (the accessibility baseline), and it has to be the one a visitor sees
// at every width — so it may not sit inside either hidden half.

const school = (slug: string): SchoolLite => ({
  id: slug,
  slug,
  name: slug,
  shortName: slug,
  city: "",
  state: "CA",
  conference: "",
  division: "D1",
  gender: "women",
  primaryColor: "",
  secondaryColor: "",
  textColor: "",
  avgRosterUTR: 10,
  minCompetitiveUTR: 9,
  usNewsRanking: 1,
});

const html = renderToStaticMarkup(createElement(SeededHomeView, { schools: [school("a"), school("b")], renderedAt: "2026-12-05T12:00:00Z", projectionCaps: { men: 14, women: 13 } }));

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);

/** The class tokens of every element enclosing the character at `index`. */
function ancestorClasses(source: string, index: number): string[][] {
  const stack: { tag: string; classes: string[] }[] = [];
  for (const m of source.slice(0, index).matchAll(/<(\/?)([a-zA-Z][\w:-]*)([^>]*?)(\/?)>/g)) {
    const [, closing, tag, attrs, selfClosing] = m;
    if (closing) {
      const at = stack.map((s) => s.tag).lastIndexOf(tag.toLowerCase());
      if (at >= 0) stack.length = at;
    } else if (!selfClosing && !VOID.has(tag.toLowerCase())) {
      stack.push({ tag: tag.toLowerCase(), classes: (/\bclass="([^"]*)"/.exec(attrs)?.[1] ?? "").split(/\s+/).filter(Boolean) });
    }
  }
  return stack.map((s) => s.classes);
}

describe("the home page has exactly one <h1>", () => {
  it("in the rendered page", () => {
    expect(html.match(/<h1\b/g) ?? []).toHaveLength(1);
  });

  it("in the source: the hero's, and none in the rest of the home view", () => {
    // Since 2026-12-12 the hero (and its <h1>) is fit-hero.tsx.
    expect(codeOnly("components/seeded/home/fit-hero.tsx").match(/<h1\b/g) ?? []).toHaveLength(1);
    expect(codeOnly("components/seeded/home/seeded-home-view.tsx").match(/<h1\b/g) ?? []).toHaveLength(0);
  });

  it("which is the calculator's sentence, with the UTR as a labelled input inside it", () => {
    // Niran, 2026-12-12: "A [9.4] UTR is a Good match at N college teams."
    // Two women's teams at 10.0; a 9.4 projects to 9.7, 0.3 below.
    const h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? "";
    expect(h1).toMatch(/<input[^>]*aria-label="Your UTR"[^>]*value="9\.4"/);
    expect(h1.replace(/<[^>]+>/g, "").replace(/\s+/g, " ")).toBe("A UTR is a Good match at 2 college teams.");
  });

  it("and is not inside a half of the page that is hidden at some width", () => {
    const at = html.indexOf("<h1");
    expect(at).toBeGreaterThan(0);
    const hiding = ancestorClasses(html, at)
      .flat()
      .filter((c) => c === "hidden" || c === "lg:hidden" || c === "invisible" || c === "sr-only");
    expect(hiding).toEqual([]);
  });

  it("there is one hero, not a phone one and a desktop one", () => {
    expect(html.match(/id="your-utr"/g) ?? []).toHaveLength(1);
    expect(html.match(/See where your UTR gets you\./g) ?? []).toHaveLength(1);
  });
});
