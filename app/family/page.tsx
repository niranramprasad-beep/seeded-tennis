import type { Metadata } from "next";
import { getSchoolsLite } from "@/lib/db/schools";
import { ParentDashboardView } from "@/components/parents/parent-dashboard-view";
import { ProjectionCapsProvider } from "@/lib/context/projection-caps-context";
import { projectionCaps } from "@/lib/projection-rule";
import { teamsWithRosterRange } from "@/lib/catalog/power6";

// Behind AuthGate and disallowed in robots.txt; the meta tag is the
// belt-and-braces half, because robots.txt is a request and a meta robots
// tag is an instruction to a crawler that already has the page.
export const metadata: Metadata = {
  title: "Your family — Seeded",
  robots: { index: false, follow: false },
};

export default async function FamilyPage() {
  const schools = await getSchoolsLite();
  // The shared projection's caps, from the server (lib/projection-rule.ts),
  // so a parent sees the numbers their player sees.
  return (
    <ProjectionCapsProvider caps={projectionCaps(teamsWithRosterRange(schools))}>
      <ParentDashboardView schools={schools} />
    </ProjectionCapsProvider>
  );
}
