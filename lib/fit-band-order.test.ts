// Niran, 2026-11-30: the fit labels are listed in one order everywhere —
// Strong fit, Good match, Stretch, Long shot (D7) — and the Schools table's
// team-UTR header carries no estimate chip, since every estimated row says
// "est." itself (D4).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FIT_BAND_LABEL, FIT_BAND_ORDER } from "@/components/seeded/ui/fit-badge";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("fit label order (D7)", () => {
  it("is Strong fit, Good match, Stretch, Long shot", () => {
    expect(FIT_BAND_ORDER.map((b) => FIT_BAND_LABEL[b])).toEqual(["Strong fit", "Good match", "Stretch", "Long shot"]);
  });

  it("no screen lists the labels Stretch first", () => {
    const offenders = ["app", "components", "lib"]
      .flatMap((d) => sourceFiles(d))
      .filter((f) => /\[\s*"reach",\s*"target",\s*"likely"/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});

describe("Schools table header (D4)", () => {
  it("has no 'Estimate unless roster checked' chip", () => {
    const src = readFileSync("components/seeded/schools/seeded-schools-browser.tsx", "utf8");
    expect(src).not.toMatch(/Estimate unless roster checked/);
    expect(src).not.toMatch(/<EstimateChip/);
  });
});
