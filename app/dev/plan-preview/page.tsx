import { notFound } from "next/navigation";
import { getSchoolsLite } from "@/lib/db/schools";
import { PlanPreview } from "@/components/dev/plan-preview";

// ?utr=6&grad=2029&gender=male&goal=8 (goal=none for no goal) swaps the mock
// player's numbers, so the roadmap card can be looked at in each state.
// &today=2028-06-20 pins the date, &entries=2026-06-18:5.80,2026-11-17:5.95
// gives clearly-fake logged ratings, &role=parent shows a parent's view,
// &savefail=1 makes every goal save fail the way a real one does,
// &loading=1 leaves the saved goal loading for good.
export default async function DevPlanPreviewPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  const q = (await searchParams) ?? {};
  const one = (k: string) => (Array.isArray(q[k]) ? q[k]?.[0] : q[k]) as string | undefined;
  const num = (k: string) => {
    const v = Number(one(k));
    return one(k) != null && Number.isFinite(v) ? v : undefined;
  };

  const schools = await getSchoolsLite();
  const targetSchools = schools.filter((s) =>
    ["north-carolina-w", "nc-state-w", "texas-w"].includes(s.slug)
  );

  return (
    <PlanPreview
      targetSchools={targetSchools}
      utr={num("utr")}
      graduationYear={num("grad")}
      gender={one("gender") === "male" ? "male" : one("gender") === "female" ? "female" : undefined}
      goal={one("goal") === "none" ? null : num("goal")}
      today={one("today")}
      entries={one("entries")?.split(",").filter(Boolean)}
      role={one("role") === "parent" ? "parent" : undefined}
      saveFails={one("savefail") === "1"}
      goalLoading={one("loading") === "1"}
    />
  );
}
