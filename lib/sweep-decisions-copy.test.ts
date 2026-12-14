// Niran's decisions on the 2026-11-29 overnight sweep (2026-11-30): D3, D8,
// D9 and D10. Source guards, so the wording and the disabled state don't
// drift back.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(f, "utf8");
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

// D3's parent line ("Based on current pace, not the player's own plan.")
// was removed on 2026-12-12: a parent's labels and the player's are now the
// same, both judged on the player's expected UTR (lib/projection-rule.ts).
describe("D3 retired: a parent sees the player's labels", () => {
  it.each([
    "components/seeded/schools/seeded-schools-browser.tsx",
    "components/seeded/schools/seeded-school-detail.tsx",
    "components/seeded/family/dashboard/dashboard-body.tsx",
  ])("%s no longer says the parent's labels differ", (f) => {
    expect(read(f)).not.toMatch(/PARENT_FIT_BASIS_LINE|not the player's own plan/);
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

describe("D10: a signed-out visitor is never told they logged nothing", () => {
  it("the school page's fit card: the UTR form, and no 'add your UTR' sentence (Niran, 2026-12-13; it asked them to sign in before)", () => {
    const src = read("components/seeded/schools/seeded-school-detail.tsx");
    expect(src).toMatch(/\{!isAuthed && \(\s*<div className=\{cn\("mb-4 mt-3", !hydrated && "pre-session-signedout-block"\)\}>\s*<SchoolsFitForm/);
    // The no-rating sentence is for an account with no rating, not a visitor.
    expect(src).toMatch(/\{\(isAuthed \|\| explanation\.band !== "unverified"\) && \(/);
  });
});
