// Every signed-in page that projects a rating hands the SERVER's caps
// (lib/projection-rule.ts projectionCaps, worked out from the catalog on the
// server, exactly as the public pages do) to lib/context/projection-caps-
// context.tsx. Without the provider the app would project with no cap and
// could show a different number from the public site for the same player
// (Niran, 2026-12-12). A source guard: it fails when a new component starts
// projecting and no page is known to wrap it.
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

// The pages that wrap a projecting view, and the views each one renders.
const PAGES: Record<string, string[]> = {
  "app/today/page.tsx": ["components/seeded/dashboard/seeded-dashboard-layout.tsx"],
  "app/plan/page.tsx": [
    "components/roadmap/roadmap-view.tsx",
    "components/seeded/roadmap/seeded-roadmap-layout.tsx",
  ],
  "app/schools/page.tsx": ["components/seeded/schools/seeded-schools-browser.tsx"],
  "app/schools/[slug]/page.tsx": ["components/seeded/schools/seeded-school-detail.tsx"],
  "app/family/page.tsx": ["components/seeded/family/seeded-family-overview.tsx"],
};

describe("signed-in pages pass the server's projection caps", () => {
  it.each(Object.keys(PAGES))("%s wraps its view in ProjectionCapsProvider with projectionCaps()", (page) => {
    const src = read(page);
    // The caps read only teams with a real roster top (a team with a lineup
    // average and no roster has none): lib/catalog/power6.ts, 2026-12-14.
    expect(src).toMatch(/<ProjectionCapsProvider caps=\{(projectionCaps\(teamsWithRosterRange\(\w+\)\)|caps)\}>/);
    expect(src).toMatch(/projectionCaps\(/);
  });

  it("every component that projects is on a page above", () => {
    const covered = new Set(Object.values(PAGES).flat());
    const projecting = sourceFiles("components").filter((f) =>
      /\buse(FitReport|ProjectionCap|PlanGoal)\(/.test(read(f))
    );
    // Dev harnesses (/dev, not served in production) may run uncapped.
    const uncovered = projecting.filter((f) => !covered.has(f) && !f.startsWith("components/dev/"));
    expect(uncovered).toEqual([]);
  });

  it("the hook reads the provider, never a cap of its own", () => {
    const hook = read("lib/hooks/use-fit-report.ts");
    expect(hook).toMatch(/useProjectionCap\(/);
    expect(hook).not.toMatch(/projectionCaps\(/);
  });
});
