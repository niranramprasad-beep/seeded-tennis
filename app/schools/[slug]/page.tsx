import type { Metadata } from "next";
import { formatTeamAverage, formatTeamUtr } from "@/lib/utils";
import { notFound, permanentRedirect } from "next/navigation";
import { movedSchoolSlug, schoolPageSlugs } from "@/lib/school-slugs";
import {
  combinedScore,
  getSchool,
  getSchools,
  utrSourceShortLabel,
} from "@/lib/db/schools";
import { SeededSchoolDetail } from "@/components/seeded/schools/seeded-school-detail";
import { ProjectionCapsProvider } from "@/lib/context/projection-caps-context";
import { projectionCaps } from "@/lib/projection-rule";
import { loadProgramRosterPage } from "@/lib/db/roster";
import { schoolPageDescription, schoolPageTitle } from "@/lib/seo/school-meta";
import { LINEUP_AVERAGE_LABEL, teamsWithRosterRange } from "@/lib/catalog/power6";
import { alternativeCandidates } from "@/lib/school-fit";

// Every school page shared the site-wide default title and had no
// canonical, so 37 programs competed as one page in search. Named from the
// school's own real fields — nothing invented. UTR numbers stay out of the
// description deliberately: they are unsourced estimates (P0-3), and a
// search snippet is the last place to present one as fact.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const school = await getSchool(slug);
  if (!school) {
    // Redirected here as well as in the page: metadata resolves before the
    // page streams, so a moved slug answers with a real 308.
    const moved = movedSchoolSlug(slug, await getSchools());
    if (moved) permanentRedirect(`/schools/${moved}`);
    return { title: "School not found — Seeded" };
  }
  const programType = school.gender === "women" ? "Women's" : "Men's";
  return {
    // Search results cut a title at about 60 characters and a description at
    // about 155: lib/seo/school-meta.ts drops the brand, then the closing
    // sentence's second half, from the ones that would be cut (BUG-011).
    title: schoolPageTitle(school.name, programType),
    description: schoolPageDescription({
      name: school.name,
      programType,
      place: [school.division, school.conference, school.city, school.state].filter(Boolean) as string[],
    }),
    alternates: { canonical: `/schools/${school.slug}` },
  };
}

// Every real school is prerendered by generateStaticParams below, so any
// other slug is not a school. Without this, /schools/<anything> streamed a
// 200 (loading.tsx commits the status before notFound() runs) with a "School
// not found" page — a soft 404 a crawler can index. Now a real 404.
export const dynamicParams = false;

// See app/schools/page.tsx: a re-imported range reaches an EXISTING school
// page within the hour. A program new to the catalog gets its page only on
// the next deploy (dynamicParams = false) — HANDOFF §J Step 28.
export const revalidate = 3600;

export async function generateStaticParams() {
  return schoolPageSlugs(await getSchools()).map((slug) => ({ slug }));
}

// Next 15: `params` is a Promise. Dynamic APIs (params, searchParams,
// cookies, headers) became async so a page can start streaming before the
// router has finished resolving them. Awaited once here rather than threaded
// through — nothing below needs it lazily.
export default async function SchoolDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [school, allSchools] = await Promise.all([
    getSchool(slug),
    getSchools(),
  ]);
  if (!school) {
    // A program listed under an older catalogue slug answers at its own
    // slug too, moved there for good: /schools/university-of-illinois-men
    // (live for a day before #98) → /schools/illinois-m (Niran, 2026-12-05).
    const moved = movedSchoolSlug(slug, allSchools);
    if (moved) permanentRedirect(`/schools/${moved}`);
    notFound();
  }
  // The roster by name and the staff (054), when this school is an imported
  // program. Empty otherwise; never throws.
  const roster = await loadProgramRosterPage(school.utrRange?.numberOnly ? undefined : school.programSlug);

  const inState = school.state === "MD";
  const programType = school.gender === "women" ? "Women's" : "Men's";

  // Real ranking: school's own combinedScore (US News + avg roster UTR,
  // both real fields) against its real same-gender, same-division peers.
  // Not fabricated — same formula the "Seeded score" stat tile uses.
  const peers = allSchools
    .filter((s) => s.gender === school.gender && s.division === school.division)
    // A school with no US News rank has no combined score; it sorts last.
    .sort((a, b) => (combinedScore(b) ?? -1) - (combinedScore(a) ?? -1));
  const nationalRank = peers.findIndex((s) => s.slug === school.slug) + 1;

  // No "Conference rank" tile: that field was an invented number and was
  // removed from the catalog (P0-3). The two UTR tiles say where their
  // numbers come from on the tile itself: a checked roster and its date, or
  // "unverified estimate".
  const score = combinedScore(school);
  const stats = [
    // A checked team's exact average (a mean, no one player's rating, 056)
    // prints in full; the floor stays a whole number (Niran, 2026-11-29).
    // Without a mean (a range from before 056) the median tile stands in.
    school.utrRange?.mean != null
      ? {
          label: school.utrRange.lineup ? `${LINEUP_AVERAGE_LABEL} (${utrSourceShortLabel(school)})` : `Team average UTR (${utrSourceShortLabel(school)})`,
          value: formatTeamAverage(school.utrRange.mean),
        }
      : {
          label: school.utrRange ? `Team middle UTR (${utrSourceShortLabel(school)})` : `Team average UTR (${utrSourceShortLabel(school)})`,
          value: formatTeamUtr(school.utrRange ? school.utrRange.middle : school.avgRosterUTR),
        },
    {
      label: school.utrRange ? `Team floor UTR (${utrSourceShortLabel(school)})` : `Team floor UTR (${utrSourceShortLabel(school)})`,
      value: formatTeamUtr(school.minCompetitiveUTR),
    },
    { label: "US News", value: school.usNewsRanking === null ? "Not tracked" : `#${school.usNewsRanking}` },
    { label: "Seeded score", value: score === null ? "Not tracked" : String(score) },
  ];

  // The shared projection's caps, from the server (lib/projection-rule.ts),
  // so this page's label matches the /schools row.
  return (
    <ProjectionCapsProvider caps={projectionCaps(teamsWithRosterRange(allSchools))}>
    <SeededSchoolDetail
      school={school}
      nationalRank={nationalRank}
      stats={stats}
      programType={programType}
      inState={inState}
      alternativeTeams={alternativeCandidates(school, allSchools)}
      roster={roster}
    />
    </ProjectionCapsProvider>
  );
}
