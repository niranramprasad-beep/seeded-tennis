// Niran's decisions on the 2026-11-29 overnight sweep (2026-11-30): D3, D8,
// D9 and D10. Source guards, so the wording and the disabled state don't
// drift back.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PARENT_FIT_BASIS_LINE } from "@/lib/parent-fit-basis";

const read = (f: string) => readFileSync(f, "utf8");
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("D3: a parent's fit screens say what the labels are judged on", () => {
  it("is Niran's line, verbatim", () => {
    expect(PARENT_FIT_BASIS_LINE).toBe("Based on current pace, not the player's own plan.");
  });

  it.each([
    "components/seeded/schools/seeded-schools-browser.tsx",
    "components/seeded/schools/seeded-school-detail.tsx",
    "components/seeded/family/dashboard/dashboard-body.tsx",
  ])("%s shows it", (f) => {
    expect(read(f)).toMatch(/\{PARENT_FIT_BASIS_LINE\}/);
  });

  it("the school page shows it to a parent only, beside a real label", () => {
    expect(read("components/seeded/schools/seeded-school-detail.tsx")).toMatch(
      /\{isParent && explanation\.band !== "unverified" && \(\s*<p[^>]*>\{PARENT_FIT_BASIS_LINE\}<\/p>/
    );
  });
});

describe("D8: the coach-contacts line is true where it shows", () => {
  it("no screen says Seeded doesn't store coach contacts", () => {
    const offenders = ["app", "components"]
      .flatMap((d) => sourceFiles(d))
      .filter((f) => /doesn(?:'|&apos;|’)t store coach contacts/i.test(read(f)));
    expect(offenders).toEqual([]);
  });

  it("Outreach uses the Outreach wording, which points to the school page", () => {
    expect(read("components/seeded/outreach/seeded-outreach-layout.tsx")).toMatch(
      /<StaffDirectoryHint school=\{selectedSchool\} context="outreach" \/>/
    );
    const hint = read("components/seeded/ui/staff-directory-hint.tsx");
    expect(hint).toMatch(/href=\{`\/schools\/\$\{school\.slug\}`\}/);
    expect(hint).toMatch(/We don't list this program's coaching staff yet/);
  });

  it("the school page shows the hint only when it has no staff to list", () => {
    expect(read("components/seeded/schools/seeded-school-detail.tsx")).toMatch(
      /roster && roster\.staff\.length > 0 \? \(\s*<SchoolStaffList[^)]*\) : \(\s*<StaffDirectoryHint school=\{school\}/
    );
  });
});

describe("D9: Share waits for a verdict, like Add to my events", () => {
  it("is disabled without a result", () => {
    expect(read("components/seeded/tournament-fit/seeded-tournament-fit-view.tsx")).toMatch(
      /onClick=\{handleShare\} disabled=\{!result\}/
    );
  });
});

describe("D10: a signed-out visitor is asked to sign in, not told they logged nothing", () => {
  it("the school page's fit card", () => {
    const src = read("components/seeded/schools/seeded-school-detail.tsx");
    expect(src).toMatch(/!isAuthed && explanation\.band === "unverified" \? \(/);
    expect(src).toMatch(/Sign in\s*<\/Link>\{" "\}\s*to see your fit\./);
  });
});
