import type { Metadata } from "next";
import { getCatalogCounts, getSchoolsLite } from "@/lib/db/schools";
import { SeededHomeView } from "@/components/seeded/home/seeded-home-view";
import { heroTeams, landingProjectionCaps } from "@/lib/landing-fit";
import { teamsWithRosterRange } from "@/lib/catalog/power6";
import { AuthedHomeRedirect } from "@/components/home/authed-home-redirect";

// A-035 (2026-11-21): the description says what the comparison is against —
// our ESTIMATED team ranges — and how many teams, counted from the catalogue
// (getCatalogCounts), never typed.
export async function generateMetadata(): Promise<Metadata> {
  const { total } = await getCatalogCounts();
  return {
    title: "Seeded — your path to college tennis, mapped",
    description: `Enter your UTR and grad year. Seeded compares your UTR with the lineup average of ${total} college teams (the average UTR of each team's six best players), says whether each is a Strong fit, Good match, Stretch or Long shot, and turns the gap into checkpoints toward the plan UTR you set, with a family view your parents can follow.`,
    alternates: { canonical: "/" },
  };
}

export default async function HomePage() {
  const schools = await getSchoolsLite();
  // The hero's projection cap per gender: the highest checked team top, a
  // whole number, worked out here so only the two numbers are sent.
  // Caps come from checked rosters only (teamsWithRosterRange): a team with
  // a lineup average and no roster has no top to read.
  const projectionCaps = landingProjectionCaps(teamsWithRosterRange(schools));

  return (
    <>
      <AuthedHomeRedirect />
      {/* The page is prerendered: its date is the build's. The hero's
          projection starts from it, so the first client render matches the
          HTML, then moves to the visitor's own date. */}
      <SeededHomeView schools={heroTeams(schools)} renderedAt={new Date().toISOString()} projectionCaps={projectionCaps} />
    </>
  );
}
