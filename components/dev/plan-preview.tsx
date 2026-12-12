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

export function PlanPreview({ targetSchools }: { targetSchools: SchoolLite[] }) {
  return (
    <SeededRoadmapLayout
      player={{ ...MOCK_PLAYER, targetSchoolSlugs: targetSchools.map((s) => s.slug) }}
      targetSchools={targetSchools}
      pickerSchools={targetSchools}
      planGoal={{
        goal: { value: 9.9, estimate: null },
        loaded: true,
        estimate: null,
        setGoal: async () => {},
      }}
    />
  );
}
