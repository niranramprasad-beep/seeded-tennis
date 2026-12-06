import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { seededButtonVariants } from "@/components/seeded/ui/button";

// One button shape and every state (Niran, 2026-12-05, Part 4): main,
// second, plain text and destructive share height, padding, radius and text
// size, and each has hover, pressed, focus, disabled and loading.
const KINDS = ["primary", "secondary", "ghost", "destructive"] as const;

describe("SeededButton kinds", () => {
  for (const variant of KINDS) {
    const cls = seededButtonVariants({ variant });
    it(`${variant}: one size, 44px tall`, () => {
      for (const c of ["min-h-11", "px-[18px]", "rounded-lg", "text-[15px]", "font-semibold"]) {
        expect(cls.split(" "), c).toContain(c);
      }
    });
    it(`${variant}: hover, pressed, focus and disabled states`, () => {
      expect(cls).toMatch(/(^| )hover:/);
      expect(cls).toMatch(/(^| )active:/);
      expect(cls).toContain("focus-visible:outline-focus");
      expect(cls).toContain("disabled:");
    });
  }

  it("uses colour tokens only (no hex, no arbitrary rgb)", () => {
    for (const variant of KINDS) {
      expect(seededButtonVariants({ variant })).not.toMatch(/#[0-9a-f]{3,6}|rgb\(/i);
    }
  });

  it("loading shows a spinner, disables the button and says it is busy", () => {
    const src = readFileSync("components/seeded/ui/button.tsx", "utf8");
    expect(src).toMatch(/disabled=\{disabled \|\| loading\}/);
    expect(src).toMatch(/aria-busy=\{loading \|\| undefined\}/);
    expect(src).toMatch(/\{loading && <Loader2/);
  });
  it("the old components/ui Button draws the same shape", () => {
    const src = readFileSync("components/ui/button.tsx", "utf8");
    expect(src).toMatch(/<SeededButton /);
    expect(src).toMatch(/seededLinkButtonClass\(/);
    expect(src).not.toMatch(/rounded-pill/);
  });
});

// 2026-12-06 audit: twenty framed buttons and links (Settings, Schools,
// onboarding, the family modals, the home fit card) still typed the
// secondary shape by hand with a hover and no pressed state. They use
// seededLinkButtonClass now; this keeps a hand-typed copy from coming back.
function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return tsxFiles(p);
    return p.endsWith(".tsx") && !p.endsWith(".test.tsx") ? [p] : [];
  });
}

describe("no hand-typed framed button", () => {
  it("a 44px (or taller) framed card button comes from seededLinkButtonClass, not retyped classes", () => {
    const offenders: string[] = [];
    for (const file of [...tsxFiles("components"), ...tsxFiles("app")]) {
      for (const literal of readFileSync(file, "utf8").match(/"[^"\n]*"/g) ?? []) {
        const c = literal.slice(1, -1).split(" ");
        const framedButton = (c.includes("min-h-11") || c.includes("h-11") || c.includes("h-12")) && c.includes("rounded-lg") && c.includes("bg-card") && /border-(input|line)/.test(literal) && /(^| )hover:/.test(literal.slice(1, -1));
        if (framedButton && !/(^|[ "])active:/.test(literal)) offenders.push(`${file}: ${literal.slice(0, 80)}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

