import type { Metadata } from "next";
import { getSchoolsLite } from "@/lib/db/schools";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { ProjectionCapsProvider } from "@/lib/context/projection-caps-context";
import { projectionCaps } from "@/lib/projection-rule";
import { teamsWithRosterRange } from "@/lib/catalog/power6";

// The player's home (what /dashboard used to serve; /dashboard now
// redirects here). DashboardView owns the data; SeededDashboardLayout is
// pixel-exact to Today.dc.html.
// Behind AuthGate and disallowed in robots.txt; the meta tag is the
// belt-and-braces half, because robots.txt is a request and a meta robots
// tag is an instruction to a crawler that already has the page.
export const metadata: Metadata = {
  title: "Today — Seeded",
  robots: { index: false, follow: false },
};

export default async function TodayPage() {
  const schools = await getSchoolsLite();
  // The shared projection's caps (lib/projection-rule.ts), worked out on the
  // server exactly as the public pages do, so /today projects as they do.
  return (
    <ProjectionCapsProvider caps={projectionCaps(teamsWithRosterRange(schools))}>
      <DashboardView schools={schools} />
    </ProjectionCapsProvider>
  );
}
