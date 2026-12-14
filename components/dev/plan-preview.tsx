"use client";

import type { Player, SchoolLite } from "@/lib/types";
import { SeededRoadmapLayout } from "@/components/seeded/roadmap/seeded-roadmap-layout";

// Internal tool only — pixel-checks /plan's real profile stats/trajectory
// chart/checklist rendering without signing in through real auth (local dev
// shares production's Supabase project). Not a route meant to ship; see
// app/dev/plan-preview/page.tsx (404s in prod).
const MOCK_PLAYER: Player = {
  name: "Maya Chen",
  currentUTR: 9.42,
  graduationYear: 2028,
  commitmentDate: "2027-09-01",
  gender: "female",
  country: "United States",
  role: "player",
  targetSchoolSlugs: [],
  weaknesses: [],
  tournamentsPlanned: null,
  tournamentsPlannedSeason: null,
  onboarded: true,
  birthMonth: null,
  enrollmentTerm: null,
  utrProfileLink: "app.utrsports.net/profiles/MC2024",
};

export function PlanPreview({
  targetSchools,
  utr,
  graduationYear,
  gender,
  goal,
}: {
  targetSchools: SchoolLite[];
  utr?: number;
  graduationYear?: number;
  gender?: Player["gender"];
  /** null = no goal saved; undefined = the mock's 9.9. */
  goal?: number | null;
}) {
  const player: Player = {
    ...MOCK_PLAYER,
    currentUTR: utr ?? MOCK_PLAYER.currentUTR,
    graduationYear: graduationYear ?? MOCK_PLAYER.graduationYear,
    gender: gender ?? MOCK_PLAYER.gender,
  };
  return (
    <SeededRoadmapLayout
      player={{ ...player, targetSchoolSlugs: targetSchools.map((s) => s.slug) }}
      targetSchools={targetSchools}
      pickerSchools={targetSchools}
      planGoal={{
        goal: goal === null ? null : { value: goal ?? 9.9, estimate: null },
        loaded: true,
        estimate: null,
        setGoal: async () => {},
      }}
    />
  );
}
