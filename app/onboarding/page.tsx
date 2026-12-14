import type { Metadata } from "next";
import { getSchoolsLite } from "@/lib/db/schools";
import { prefillFromSearchParams } from "@/lib/onboarding/diagnostic";
import { projectionCaps } from "@/lib/projection-rule";
import { OnboardingPageSwitch } from "@/components/seeded/onboarding/onboarding-page-switch";
import { teamsWithRosterRange } from "@/lib/catalog/power6";

export const metadata: Metadata = {
  title: "Your free fit report — Seeded",
  description:
    "Up to ten quick questions, about 90 seconds. See which college tennis programs are a Strong fit, Good match or Stretch for you, with no account needed.",
  alternates: { canonical: "/onboarding" },
};

// The site links here as plain /onboarding: what a visitor typed on the home
// page travels in the visit's memory and is filled in by the browser
// (OnboardingPageSwitch), so no rating is in a page view. An older link,
// /onboarding?utr=…&gradYear=…&gender=…, still fills the quiz.
// That query string is read HERE, on the server, and handed down as props —
// not with useSearchParams() in the client, which bails the whole subtree
// out of server rendering and left a crawler (and a no-JS visitor) with an
// empty <main>.
export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [schools, params] = await Promise.all([getSchoolsLite(), searchParams]);
  const { answers, prefilled } = prefillFromSearchParams(params);
  // THE public projection's cap per gender (lib/projection-rule.ts): the
  // highest whole-number team top + 1, worked out here so the browser gets
  // only the two whole numbers.
  return (
    <OnboardingPageSwitch
      schools={schools}
      initialAnswers={answers}
      prefilled={prefilled}
      projectionCaps={projectionCaps(teamsWithRosterRange(schools))}
    />
  );
}
