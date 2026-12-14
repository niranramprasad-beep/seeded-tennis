"use client";

import { useState } from "react";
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
  today,
  entries,
  role,
  saveFails,
  goalLoading,
}: {
  targetSchools: SchoolLite[];
  utr?: number;
  graduationYear?: number;
  gender?: Player["gender"];
  /** null = no goal saved; undefined = the mock's 9.9. */
  goal?: number | null;
  /** "2028-06-20": the day to treat as today. */
  today?: string;
  /** Clearly-fake logged ratings, "2026-06-18:5.80" each. */
  entries?: string[];
  role?: Player["role"];
  /** Every save fails as the real one does: the new goal shows at once
   * (optimistic), then is taken back and the save rejects. */
  saveFails?: boolean;
  /** The saved goal never finishes loading: what the page shows meanwhile. */
  goalLoading?: boolean;
}) {
  const player: Player = {
    ...MOCK_PLAYER,
    currentUTR: utr ?? MOCK_PLAYER.currentUTR,
    graduationYear: graduationYear ?? MOCK_PLAYER.graduationYear,
    gender: gender ?? MOCK_PLAYER.gender,
    role: role ?? MOCK_PLAYER.role,
  };
  const now = today && /^\d{4}-\d{2}-\d{2}$/.test(today) ? new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, Number(today.slice(8, 10)), 12) : undefined;
  const previewEntries = (entries ?? [])
    .map((e, i) => ({ id: `preview-${i}`, recordedAt: e.split(":")[0], utr: Number(e.split(":")[1]), note: "" }))
    .filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.recordedAt) && Number.isFinite(e.utr));
  // The preview keeps a "saved" goal in memory so Change goal, Raise goal and
  // Save goal can be clicked through. Nothing is stored anywhere.
  const [savedGoal, setSavedGoal] = useState<number | null>(goal === null ? null : (goal ?? 9.9));
  return (
    <SeededRoadmapLayout
      player={{ ...player, targetSchoolSlugs: targetSchools.map((s) => s.slug) }}
      targetSchools={targetSchools}
      pickerSchools={targetSchools}
      planGoal={{
        goal: savedGoal === null ? null : { value: savedGoal, estimate: null },
        loaded: !goalLoading,
        estimate: null,
        setGoal: async (value) => {
          const before = savedGoal;
          setSavedGoal(value);
          if (!saveFails) return;
          await new Promise((resolve) => setTimeout(resolve, 400));
          setSavedGoal(before);
          throw new Error("plan preview: the save failed, as asked");
        },
      }}
      now={now}
      previewEntries={previewEntries}
    />
  );
}
