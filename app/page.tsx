import type { Metadata } from "next";
import { getCatalogCounts, getSchoolsLite } from "@/lib/db/schools";
import { SeededHomeView } from "@/components/seeded/home/seeded-home-view";
import { AuthedHomeRedirect } from "@/components/home/authed-home-redirect";

// A-035 (2026-11-21): the description says what the comparison is against —
// our ESTIMATED team ranges — and how many teams, counted from the catalogue
// (getCatalogCounts), never typed.
export async function generateMetadata(): Promise<Metadata> {
  const { total } = await getCatalogCounts();
  return {
    title: "Seeded — your path to college tennis, mapped",
    description: `Enter your UTR and grad year. Seeded compares your UTR with the team average for ${total} college teams (a hand-checked roster's where we have one, our estimate elsewhere), says whether each is a Safe bet, Good match, Stretch or Long shot, and turns the gap into checkpoints toward the plan UTR you set, with a family view your parents can follow.`,
    alternates: { canonical: "/" },
  };
}

export default async function HomePage() {
  const schools = await getSchoolsLite();

  return (
    <>
      <AuthedHomeRedirect />
      <SeededHomeView schools={schools} />
    </>
  );
}
