import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// Scrolling rules (Niran, 2026-12-05, Part 5).
const css = readFileSync("app/globals.css", "utf8");
const layout = readFileSync("app/layout.tsx", "utf8");

describe("scrolling", () => {
  it("a new page starts at the top at once: Next.js turns smooth scrolling off for route changes", () => {
    expect(css).toMatch(/html \{\n\s*scroll-behavior: smooth;/);
    expect(layout).toMatch(/data-scroll-behavior="smooth"/);
  });

});
