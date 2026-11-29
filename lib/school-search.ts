// The Schools list's search box says "School, city or conference", so it
// matches all three (and the state code). Before 2026-11-29 it matched the
// school's name alone: "ACC" and "Durham" found nothing.

import type { School } from "@/lib/types";

type Searchable = Pick<School, "name" | "shortName" | "city" | "state" | "conference">;

/** Case-insensitive; every word typed must appear somewhere in the school's
 *  name, short name, city, state or conference. An empty query matches all. */
export function schoolMatchesQuery(school: Searchable, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const hay = [school.name, school.shortName, school.city, school.state, school.conference]
    .filter((v): v is string => Boolean(v))
    .join(" \n ")
    .toLowerCase();
  return words.every((w) => hay.includes(w));
}
