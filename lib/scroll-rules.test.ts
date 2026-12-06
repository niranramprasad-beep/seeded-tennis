import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// Scrolling rules (Niran, 2026-12-05, Part 5).
const css = readFileSync("app/globals.css", "utf8");
const layout = readFileSync("app/layout.tsx", "utf8");
const sidebar = readFileSync("components/seeded/layout/sidebar.tsx", "utf8");

describe("scrolling", () => {
  it("a new page starts at the top at once: Next.js turns smooth scrolling off for route changes", () => {
    expect(css).toMatch(/html \{\n\s*scroll-behavior: smooth;/);
    expect(layout).toMatch(/data-scroll-behavior="smooth"/);
  });

  it("anchors land below the signed-in phone top bar", () => {
    // The bar is h-14 (3.5rem), sticky, hidden from lg up.
    expect(sidebar).toMatch(/<header className="sticky top-0 z-40 flex h-14 [^"]*lg:hidden/);
    expect(css).toMatch(/@media \(max-width: 1023\.98px\) \{\n\s*html\[data-session\] \{\n\s*scroll-padding-top: 3\.5rem;/);
  });
});
