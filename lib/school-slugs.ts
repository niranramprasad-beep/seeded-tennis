import type { School } from "@/lib/types";

// The slugs /schools/[slug] answers. A program the catalogue lists under an
// older (legacy) slug keeps that slug as its page, and its own program slug
// (programs.slug) answers too, as a permanent redirect to it. Men's Illinois
// is listed as `illinois-m`; `/schools/university-of-illinois-men` was its
// page for a day before #98 and 404ed after (Niran, 2026-12-05: "fix it or
// redirect").

type Slugged = Pick<School, "slug" | "programSlug">;

/** Every slug to prerender: each school's page slug, then each program
 *  slug that differs from it and is no other school's page. */
export function schoolPageSlugs(schools: readonly Slugged[]): string[] {
  const pages = new Set(schools.map((s) => s.slug));
  const out = [...pages];
  for (const s of schools) {
    if (s.programSlug && !pages.has(s.programSlug) && !out.includes(s.programSlug)) out.push(s.programSlug);
  }
  return out;
}

/** The page slug a moved program slug now lives at, or null. */
export function movedSchoolSlug(slug: string, schools: readonly Slugged[]): string | null {
  if (schools.some((s) => s.slug === slug)) return null;
  return schools.find((s) => s.programSlug === slug && s.slug !== slug)?.slug ?? null;
}
