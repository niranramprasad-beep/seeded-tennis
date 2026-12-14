"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SeededButton, seededLinkButtonClass } from "@/components/seeded/ui/button";
import Link from "next/link";
import useSWR from "swr";
import { ChevronDown, Search } from "lucide-react";
import type { Division, Gender, School } from "@/lib/types";
import { usePlayer } from "@/lib/context/player-context";
import {
  explainSchoolFit,
  schoolRangeBar,
  schoolUtrRange,
  summerBeforeSeniorYear,
  utrToPct,
  type SchoolFitBand,
} from "@/lib/school-fit";
import { teamRangeNote } from "@/lib/db/schools";
import { DivisionSwitch } from "@/components/seeded/schools/division-switch";
import { LINEUP_AVERAGE_HINT, LINEUP_AVERAGE_LABEL } from "@/lib/catalog/power6";
import { formatIsoDate, leavingLabel, leavingTitle } from "@/lib/catalog/programs";
import { regionForState, ALL_REGIONS, type SchoolRegion } from "@/lib/school-regions";
import { ACADEMIC_RANK_SOURCE_LABEL, schoolsListAcademicsCell } from "@/lib/school-academics";
import { sortSchoolsForSeeded, SEEDED_SORT_LABEL, type SeededSchoolSort } from "@/lib/school-sort";
import { isEditableTarget } from "@/lib/keyboard-shortcuts";
import { usePlanGoal } from "@/lib/hooks/use-plan-goal";
import { useFitReport } from "@/lib/hooks/use-fit-report";
import { useBelowRosterLine } from "@/lib/hooks/use-below-roster";
import { ProjectionNote } from "@/components/seeded/ui/projection-note";
import { FitMeaning } from "@/components/seeded/ui/fit-key";
import {
  missingPlayerUtrPhrase,
  pickFamilyPlayer,
  resolveFamilyPlayerFacts,
  rosterStatsLocked,
} from "@/lib/family-view";
import { loadFamilyPlanStatus, type FamilyPlanStatus } from "@/lib/db/family-plan";
import { loadFamilyMembers, type FamilyMember } from "@/lib/db/family";
import { useStarSchools, STAR_TOAST_DURATION_MS } from "@/lib/hooks/use-star-schools";
import { GenderToggle } from "@/components/shared/gender-toggle";
import { SchoolsFiltersPanel, maxRankForAcademic, type AcademicChoice } from "@/components/seeded/schools/schools-filters-panel";
import { FIT_BAND_LABEL, FIT_BAND_ORDER, FIT_BAND_TONE, FitBandIcon, FitBadge, type FitBand } from "@/components/seeded/ui/fit-badge";
import type { DataChipStatus } from "@/components/seeded/ui/data-chip";
import { DataNote } from "@/components/seeded/ui/data-note";
import { SchoolsFitForm, schoolsFitGradYears } from "@/components/seeded/schools/schools-fit-form";
import { arrivalFitInputs, parseSchoolsFitQuery, readFitInputs, SCHOOLS_CLOSEST, SCHOOLS_LINK_KEYS, writeFitInputs, type FitInputs, type SchoolsFitQuery } from "@/lib/fit-inputs";
import { PROJECTION_LABEL, type ProjectionCaps } from "@/lib/projection-rule";
import { buildDiagnosticFitReport, goalLabelLine, isUsableUtr } from "@/lib/fit";
import { PILL_COLUMN_PX, PILL_COLUMN_WIDTH, Pill } from "@/components/seeded/ui/pill";
import { EmptyCell, Num, NUM_CLASS, NumText } from "@/components/seeded/ui/num";
import { RangeBar } from "@/components/seeded/ui/range-bar";
import { StarButton } from "@/components/seeded/ui/star-button";
import { Toast } from "@/components/seeded/ui/toast";
import { PlanUtrControl } from "@/components/seeded/ui/plan-utr-control";
import { Drawer } from "@/components/ui/drawer";
import { cn, formatTeamAverage, formatTeamEstimate, formatTeamUtr, formatUtrEstimate, hasRealUtr, plural } from "@/lib/utils";
import { fitComparisonSentence, judgingRatingFor, ratingBasisLabel, schoolsListTeamLine, todayRatingFor, whyBandGapLines } from "@/lib/fit-copy";
import { readSchoolsShape, rememberSchoolsShape, schoolsShapeFor } from "@/lib/layout-hints";

// "in-range" is Strong fit and Good match together: the group the home page's
// headline counts and its button opens (Niran, 2026-12-12). Both chips read
// as on; choosing either one narrows to it.
type ChipFilter = "all" | "in-range" | FitBand | "saved";
const IN_RANGE_BANDS: readonly FitBand[] = ["likely", "target"];
const chipHolds = (chip: ChipFilter, band: FitBand | null) =>
  band !== null && (chip === band || (chip === "in-range" && IN_RANGE_BANDS.includes(band)));

// The Data column's chip. The Openings column reads School.leaving (the
// checked roster's class counts) directly; both leave a row with nothing
// to show blank, and each column hides when no visible row has a value.
interface ColumnChip {
  status: DataChipStatus;
  label: string;
}
// A signed-in, onboarded player logs a rating in Today's UTR drawer;
// /onboarding would only send them on to /settings/profile (D2), which has
// no rating field. Everyone else still starts at the diagnostic.
const TODAY_UTR_HREF = "/today?utr=1";

/** Rows drawn at a time. The list holds about 650 teams per team type since
 *  the lineup averages joined (2026-12-14); drawing them all was 22,000
 *  elements and 2.4 MB of page. The rest arrive as the reader nears the end
 *  of the list, or on "Show more teams". Search, filters, the counts and the
 *  sort still work on the whole list. */
export const SCHOOLS_ROWS_PER_PAGE = 60;

const NOT_TRACKED: ColumnChip = { status: "missing", label: "Not tracked" };
// The Data column: a school whose range comes from a hand-checked official
// roster says so, with the date. Never "Verified" (DATA_QUALITY.md: the
// number + its source and date, not a stamp).
function dataVerificationChip(s: School): ColumnChip {
  return s.utrRange
    ? // "Checked Nov 2": the column is sized for "Not tracked"; the full
      // date and source are on the school page.
      // A lineup average was READ from the team's UTR page on that date; only
      // a roster is "checked".
      { status: "updated", label: `${s.utrRange.lineup ? "Read" : "Checked"} ${formatIsoDate(s.utrRange.sourceDate).split(",")[0]}` }
    : NOT_TRACKED;
}

/** "Tuscaloosa, AL", "AL", or null. */
/** "Durham, NC", the state alone, or null — an untracked location is left
 *  out, not printed as "Not tracked" (Niran, 2026-11-27). */
function placeLine(s: Pick<School, "city" | "state">): string | null {
  if (s.city && s.state) return `${s.city}, ${s.state}`;
  return s.state ?? null;
}

// The parent block's height while there is nothing to put in it yet, in
// measured steps (persona f: 174px at 320, 134 at 375, 94 from 640 to 1024,
// 74 at 1440). Between those widths it is close, not exact. The no-rating
// sentence ("X's rating shows with the Family plan, so programs below
// don't show a fit.") is longer, so a parent whose last /schools had no
// fit gets its own steps (persona pb1: 194 at 320, 174 at 375, 74 at 1440).
const PARENT_BLOCK_FIT_H = "min-h-[174px] min-[360px]:min-h-[134px] sm:min-h-[94px] xl:min-h-[74px]";
const PARENT_BLOCK_NOFIT_H =
  "min-h-[194px] min-[350px]:min-h-[174px] min-[440px]:min-h-[134px] min-[580px]:min-h-[114px] md:min-h-[94px] min-[1320px]:min-h-[74px]";

// localStorage persistence for this page's filters — same read-on-mount /
// write-on-change pattern as design-context.tsx and gender-context.tsx.
// Gender itself already persists globally via gender-context.tsx, so it's
// deliberately not duplicated here.
const SCHOOLS_FILTERS_STORAGE_KEY = "seeded.schools.filters";
const CHIP_VALUES: ChipFilter[] = ["all", "in-range", ...FIT_BAND_ORDER, "saved"];
interface StoredSchoolsFilters {
  division?: string;
  maxRank?: number;
  query?: string;
  region?: string;
  chip?: string;
  /** Pre-2026-11-28 field. Ignored: it was saved on every visit, so it holds
   *  the old "default" (US News order) for nearly everyone, not a choice. */
  sort?: string;
  sortOrder?: string;
}

interface Props {
  gender: Gender;
  setGender: (g: Gender) => void;
  /** Whether the visitor picked the side themselves (gender-context). */
  genderIsExplicit: boolean;
  query: string;
  setQuery: (v: string) => void;
  division: "all" | Division;
  setDivision: (v: "all" | Division) => void;
  maxRank: number;
  setMaxRank: (v: number) => void;
  ranked: School[];
  divisions: Division[];
  reset: () => void;
  /** Full, unfiltered catalog (both genders) — used only as the real
   * candidate pool for "Why this band"'s alternative-school suggestion
   * (lib/school-fit.ts's explainSchoolFit), so a narrowed `ranked` list
   * (division/search/rank filters applied) never limits which real schools
   * can be suggested as realistic alternatives. */
  allSchools: School[];
  /** The public projection's caps (lib/projection-rule.ts), from the server. */
  projectionCaps: ProjectionCaps;
}

// Pixel-exact to Schools.dc.html. Owns no base filter/sort state (that's
// the parent SchoolsBrowser's) — only what sits on top of it: region, the
// fit-band chip row, the what-if slider/sort (lib/school-sort.ts — sort
// modes that need the real fit-band math), compare selection, star-to-
// target, and the `/`/`j`/`k`/`s` keyboard shortcuts.
export function SeededSchoolsBrowser({
  gender,
  setGender,
  genderIsExplicit,
  query,
  setQuery,
  division,
  setDivision,
  maxRank,
  setMaxRank,
  ranked,
  divisions,
  reset,
  allSchools,
  projectionCaps,
}: Props) {
  const { player, hydrated: sessionChecked, isAuthed } = usePlayer();
  const [region, setRegion] = useState<"all" | SchoolRegion>("all");
  const [chip, setChip] = useState<ChipFilter>("all");
  // Closest first by default (2026-12-14): the teams nearest the player's
  // level, on either side. It was "Fit (best first)" (Niran, 2026-11-28),
  // which with 200 Division 1 teams opened on strong teams the player
  // cleared; with 1,350 teams in three divisions it opened on the weakest
  // teams in the country for every decent junior. That sort is still one
  // tap away and still means what it meant, and a visitor's saved choice
  // (stored.sortOrder) still wins. Without a fit, safeSort below falls back
  // to "default".
  const [sort, setSort] = useState<SeededSchoolSort>("gap");
  const [compareSlugs, setCompareSlugs] = useState<string[]>([]);
  // The compare checkboxes show only in Compare mode (Niran, 2026-12-06):
  // a column of empty boxes on every row read as a form to fill in.
  const [compareMode, setCompareMode] = useState(false);
  // The signed-out fit form (components/seeded/schools/schools-fit-form.tsx).
  const [publicUtrText, setPublicUtrText] = useState("");
  const [publicGradYear, setPublicGradYear] = useState<number | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);
  // How many rows are drawn (SCHOOLS_ROWS_PER_PAGE at a time; see below).
  const [shownCount, setShownCount] = useState(SCHOOLS_ROWS_PER_PAGE);
  const [highlightedIndex, setHighlightedIndex] = useState<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const { isStarred, toggleStar, toast, dismissToast, canStar, addManyToTargets } = useStarSchools();

  // "Set your plan UTR" (2026-11-27) replaced the "what if my UTR is ___
  // by June {year}?" slider. Since 2026-12-12 the main label is judged on
  // the Recruiting UTR (lib/projection-rule.ts) and the plan is the player's
  // own goal: where it gives a different label, the expanded row says so on
  // a second, smaller line (goalLabelLine). useFitReport reads it itself.
  // usePlanGoal: the saved plan, and the Recruiting UTR the control offers.
  const planGoal = usePlanGoal(player);
  const effectiveUtr = player.currentUTR;

  // A signed-out visitor, or anyone who has never logged a rating, carries
  // the `currentUTR <= 0` sentinel. `hasRealUtr` is the ONLY thing that may
  // decide whether anything derived from it is shown — see the placeholder
  // section of CLAUDE.md. Before this guard the page computed every band
  // against 0, so a first-time visitor was told "Reach 37 · Target 0 ·
  // Likely 0" and every row read "You 0.0", which is both a fabricated
  // number and a wrong answer: 0 is below every team floor, so the
  // classifier honestly reports "reach" for the entire catalogue.
  //
  // With no rating we show the catalogue and no fit at all. Not a zero, not
  // an empty band, not a greyed-out guess — no fit.
  const hasUtr = hasRealUtr(effectiveUtr);

  // The rating, or null. Declared before anything that could want a
  // number, because it is the only number any of them may have.
  //
  // A verifier defeated the previous arrangement in one line: `bandFor`
  // took the raw `effectiveUtr` behind a `hasUtr ?`, so swapping that for
  // `hasUtr ? effectiveUtr : player.currentUTR` — a plausible "don't leave
  // the rows blank" fallback — put "Reach" back on all 37 rows with the
  // whole suite green. Every assertion still passed: one classify call, a
  // `hasUtr ?` in the window before it, a `| null` return type that never
  // returned null.
  //
  // The fix is to take the number away. `classifySchoolFit` is now reached
  // only through `youUtr`, which is `number | null`, so the un-gated
  // fallback does not typecheck — `player.currentUTR` is a `number` and
  // cannot be assigned to it without re-introducing a null check. The
  // compiler enforces it; the test only stops someone removing the seam.
  const youUtr: number | null = hasUtr ? effectiveUtr : null;

  // The rating the BANDS are judged against, and the rating to plot. For a
  // player that is their own (or their what-if choice); for a parent it is
  // their child's, because the parent has none and the page is about the
  // child. Null when there is no usable rating at all — then the page
  // shows the catalogue and no fit, as before.
  //
  // `hasFit` replaces `hasUtr` as the gate for the chips, the sort and the
  // prompt: a parent HAS a fit to show while having no rating of their
  // own, and gating on the viewer's rating gave them bands with no marker
  // and an "Enter your UTR" prompt addressed to the wrong person.

  // THE ONLY PLACE THIS FILE IS ALLOWED TO CLASSIFY A SCHOOL.
  //
  // The gate used to be repeated at each of three call sites, and an
  // independent verifier found the third one ungated after the other two
  // were fixed — the Compare drawer rendered "Reach" for a visitor with no
  // rating, 110 lines below the guard that was supposed to have removed
  // every band on the page. Repeating a condition is how you eventually
  // forget it.
  //
  // So there is one call site, it returns `null` without a rating, and
  // `FitBadge` cannot render a null band. A fourth caller added later gets
  // the gate for free. lib/schools-neutral-without-utr.test.ts fails the
  // build if `classifySchoolFit` is ever called anywhere else in this file.
  // The report is the authority now; this file no longer classifies at
  // all. `overrideUtr` carries the what-if slider's explicit choice, which
  // is already a future rating and must not be projected a second time
  // (see buildFitReport). With the slider untouched it equals the player's
  // own rating, so the bands here are the same ones /today and the fit
  // report show.
  // A PARENT's own nav links here ("Schools" in PARENT_NAV_LINKS), and a
  // parent has no UTR of their own — so this page banded 37 programs
  // against nothing and showed "Not tracked" all the way down, while the
  // Overview tab beside it said "Bailey's recruiting". The one page a
  // parent would open to understand their child's options told them
  // nothing about their child. Found by walking persona (f).
  //
  // Same resolver the family overview uses, so the two screens cannot
  // disagree about who the player is or what their rating is.
  const { data: familyMembersData } = useSWR<FamilyMember[]>(
    player.role === "parent" ? "family-members" : null,
    () => loadFamilyMembers()
  );
  const familyMembers = useMemo(() => familyMembersData ?? [], [familyMembersData]);
  const playerFacts = useMemo(
    () => resolveFamilyPlayerFacts(pickFamilyPlayer(familyMembers), player),
    [familyMembers, player]
  );
  const viewingAsParent = player.role === "parent" && playerFacts.hasLinkedPlayer;
  // 044: a free family's roster returns the player's rating, class year,
  // targets and gender as NULL. Knowing the plan is what lets the line
  // below say "shows with the Family plan" instead of "hasn't logged one".
  const { data: familyPlan } = useSWR<FamilyPlanStatus>(
    player.role === "parent" ? "family-plan-status" : null,
    () => loadFamilyPlanStatus()
  );
  const statsLocked = rosterStatsLocked(familyPlan);

  // A parent browsing their child's fit must be looking at their child's
  // side of the catalogue. GenderProvider seeds from the SIGNED-IN user's
  // profile, which for a parent is the parent — so after the parent-view
  // fix this page said "Sorted by fit for Bailey · 37 men's programs" and
  // banded her 9.40 against men's rosters. Only overrides a side the
  // visitor has not picked themselves.
  useEffect(() => {
    if (!viewingAsParent || genderIsExplicit) return;
    const want: Gender | null =
      playerFacts.gender === "female" ? "women" : playerFacts.gender === "male" ? "men" : null;
    if (want && want !== gender) setGender(want);
  }, [viewingAsParent, genderIsExplicit, playerFacts.gender, gender, setGender]);
  const subjectName = viewingAsParent
    ? pickFamilyPlayer(familyMembers)?.name?.split(" ")[0] ?? "your player"
    : null;

  const playerUserId = viewingAsParent
    ? (pickFamilyPlayer(familyMembers)?.id ?? null)
    : null;

  const signedInReport = useFitReport({
    player: viewingAsParent
      ? {
          currentUTR: playerFacts.currentUtr ?? 0,
          graduationYear: playerFacts.graduationYear ?? player.graduationYear,
          gender: playerFacts.gender ?? player.gender,
        }
      : player,
    schools: ranked,
    // A parent's view is judged on the CHILD's numbers and carries no goal
    // (the player's settings are theirs alone, RLS).
    historyUserId: playerUserId,
  });

  // A visitor who is not signed in gets a fit from the form above the
  // table, judged on THE public projection (lib/projection-rule.ts) with the
  // server's caps: the same number the home page card and the free fit
  // report show for the same answers. Never saved.
  const publicUtr = parseFloat(publicUtrText.trim());
  const publicUtrUsable = isUsableUtr(publicUtr);
  const publicFit = useMemo(() => {
    if (isAuthed || !publicUtrUsable || publicGradYear == null) return null;
    return buildDiagnosticFitReport({
      todayUtr: publicUtr,
      graduationYear: publicGradYear,
      gender: gender === "women" ? "female" : "male",
      schools: ranked,
      cap: projectionCaps[gender],
      now: new Date(),
    });
  }, [isAuthed, publicUtrUsable, publicUtr, publicGradYear, gender, ranked, projectionCaps]);
  const publicMode = publicFit != null;
  const report = signedInReport ?? publicFit?.report ?? null;

  const judgingUtr: number | null = report?.utr.value ?? null;
  // Which rating `judgingUtr` is — printed beside every number that came
  // from it (final-check A2) — from the ONE pure helper every fit screen
  // uses (lib/fit-copy.ts judgingRatingFor; verifier M1). The report says
  // itself whether it was judged on the Recruiting UTR or today's.
  const judging = judgingRatingFor({ report });
  const judgingWho = viewingAsParent ? (subjectName ?? "Player") : "You";
  // TODAY's real rating — the only number "today" may ever describe (the
  // old what-if summary printed a what-if value as "You're 8.99 today" for
  // a 8.20 player, final-check A1).
  const todayUtr: number | null = todayRatingFor(effectiveUtr);
  const hasFit = report != null;
  // The TODAY rating the expanded row explains: the viewer's own, or the
  // child's for a parent (who has none). A parent's expanded row used to say
  // "Add your UTR to compare" beside a label judged on their child's rating.
  const rowTodayUtr: number | null = publicMode
    ? publicUtr
    : viewingAsParent
      ? todayRatingFor(playerFacts.currentUtr)
      : todayUtr;

  const bandFor = useCallback(
    (s: School): SchoolFitBand | null => report?.bandBySlug.get(s.slug) ?? null,
    [report]
  );

  // The full catalog (explainSchoolFit only needs it for its
  // alternative-school suggestion). The tier itself is the report's, passed
  // per row, so the expanded row never disagrees with the chip above it.
  const explanationGradYear =
    publicMode && publicGradYear != null
      ? publicGradYear
      : viewingAsParent
        ? (playerFacts.graduationYear ?? player.graduationYear)
        : player.graduationYear;
  const explanationInput = useMemo(
    () => ({
      graduationYear: explanationGradYear,
      catalog: allSchools,
      subjectName,
    }),
    [explanationGradYear, allSchools, subjectName]
  );

  // A school's profile page links here with ?compare={slug}&gender={gender}
  // to pre-select it (same plain window.location.search read
  // coaches-view.tsx already uses for its own ?school= deep link — no
  // useSearchParams()/Suspense needed). `ranked` is already gender-filtered
  // by the parent, so a cross-gender deep link (e.g. from a women's program
  // page while this defaults to men's) would silently fail a `ranked`
  // membership check — the slug's own data-file suffix convention isn't
  // reliable enough to infer gender from (schools.ts has no suffix for
  // men, schools-extra.ts uses "-m"), so the profile page passes the
  // school's real `gender` explicitly and this switches the toggle to
  // match before trusting the slug.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const slug = params.get("compare");
    const g = params.get("gender");
    if (!slug) return;
    if ((g === "men" || g === "women") && g !== gender) setGender(g);
    setCompareMode(true);
    setCompareSlugs((prev) => (prev.includes(slug) ? prev : [...prev, slug]));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only read of the ?compare= deep link
  }, []);

  // Restores division/region/academics/search/sort/chip from a previous
  // visit — same localStorage read-on-mount pattern as design-context.tsx.
  // `filtersHydrated` gates the write effect below so it can't fire first
  // with the pre-restore defaults and stomp on what's actually saved (the
  // same guard training-view.tsx uses for its own local draft state).
  const [filtersHydrated, setFiltersHydrated] = useState(false);
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SCHOOLS_FILTERS_STORAGE_KEY);
      if (raw) {
        const stored = JSON.parse(raw) as StoredSchoolsFilters;
        if (stored.division === "all" || divisions.includes(stored.division as Division)) {
          setDivision(stored.division as "all" | Division);
        }
        if (typeof stored.maxRank === "number" && Number.isFinite(stored.maxRank)) {
          setMaxRank(stored.maxRank);
        }
        if (typeof stored.query === "string") setQuery(stored.query);
        if (stored.region === "all" || ALL_REGIONS.includes(stored.region as SchoolRegion)) {
          setRegion(stored.region as "all" | SchoolRegion);
        }
        if (stored.chip && CHIP_VALUES.includes(stored.chip as ChipFilter)) {
          setChip(stored.chip as ChipFilter);
        }
        if (stored.sortOrder && stored.sortOrder in SEEDED_SORT_LABEL) {
          setSort(stored.sortOrder as SeededSchoolSort);
        }
      }
    } catch {
      // Ignore malformed localStorage and keep the default filters.
    }
    setFiltersHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only restore from localStorage; re-running would undo the user's edits
  }, []);

  // Persists on every change, once restore above has actually run. Keeping
  // this to one effect over the plain primitives below (rather than N
  // separate localStorage.setItem callsites inline in each setter) means
  // this page's full filter state is always what's on disk, from whichever
  // control changed it.
  useEffect(() => {
    if (!filtersHydrated) return;
    try {
      const payload: StoredSchoolsFilters = { division, maxRank, query, region, chip, sortOrder: sort };
      window.localStorage.setItem(SCHOOLS_FILTERS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }, [filtersHydrated, division, maxRank, query, region, chip, sort]);

  // A link from the home page ("See the 26 teams", a band of its scale,
  // "See the closest teams") sets the list to one fit group or to its
  // closest-first order: /schools?fit=good-match, /schools?sort=closest
  // (lib/fit-inputs.ts). The UTR, team type and grad year are not in the
  // address: what the visitor typed earlier in this visit is put back from
  // the visit's memory, so nobody types a UTR twice and none is logged. Declared after the
  // restore above so a link's fit group wins over last visit's filters. The
  // link is read once and kept: this effect cleans the address when it is
  // done, and if React runs the mount effects a second time (it does in
  // development) the restore above must not win on the second pass.
  const arrivedWith = useRef<SchoolsFitQuery | null | undefined>(undefined);
  useEffect(() => {
    const years = schoolsFitGradYears();
    if (arrivedWith.current === undefined) arrivedWith.current = parseSchoolsFitQuery(window.location.search, years);
    const linked = arrivedWith.current;
    // The link's own values (an old ?utr= link) win; otherwise the visit's.
    const kept = arrivalFitInputs(linked, readFitInputs());
    if (!kept) return;
    if (kept.utr) setPublicUtrText(kept.utr);
    if (kept.gradYear !== null && years.includes(kept.gradYear)) setPublicGradYear(kept.gradYear);
    if (kept.gender && kept.gender !== gender) setGender(kept.gender);
    if (!linked) return;
    // A group or an order means nothing without a rating to judge it on.
    if (kept.utr && (linked.band || linked.closest)) {
      // The whole group, as the home page counted it: no other filter on.
      reset();
      setRegion("all");
      setChip(linked.band ?? "all");
      // From the home page the list opens on the teams nearest the
      // visitor's level, inside the group they tapped or across every team
      // ("See the closest teams"). It used to open a group in "Fit (best
      // first)" order, which now starts at the weakest team in the country.
      setSort("gap");
    }
    // The link has done its work: a reload keeps whatever the visitor
    // changes next, not the link's filter. An old link's UTR leaves the
    // address here too.
    const params = new URLSearchParams(window.location.search);
    for (const key of SCHOOLS_LINK_KEYS) params.delete(key);
    if (params.get("sort") === SCHOOLS_CLOSEST) params.delete("sort");
    const rest = params.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${rest ? `?${rest}` : ""}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only read of the home page's link and this visit's inputs
  }, []);

  // What a signed-out visitor types here is remembered for the visit, for
  // the home page and the quiz (sessionStorage only; nothing is saved to an
  // account). Only on a real change, never on load.
  const rememberFit = (next: Partial<FitInputs>) => {
    if (isAuthed) return;
    const utr = next.utr ?? publicUtrText;
    writeFitInputs({
      gradYear: publicGradYear,
      gender,
      ...next,
      utr: isUsableUtr(parseFloat(utr.trim())) ? utr.trim() : "",
    });
  };
  const typePublicUtr = (v: string) => {
    setPublicUtrText(v);
    rememberFit({ utr: v });
  };
  const pickPublicGradYear = (v: number | null) => {
    setPublicGradYear(v);
    rememberFit({ gradYear: v });
  };
  const pickGender = (g: Gender) => {
    setGender(g);
    rememberFit({ gender: g });
  };

  const academicValue: AcademicChoice =
    maxRank <= 25 ? "top25" : maxRank <= 50 ? "top50" : maxRank <= 100 ? "top100" : "all";

  // Not computed at all without a rating — a count derived from the
  // sentinel is a number nobody can defend.
  const counts = report?.counts ?? null;
  const savedSlugs = useMemo(() => new Set(player.targetSchoolSlugs), [player.targetSchoolSlugs]);

  // "gap" and "fit" are both distance-from-your-rating orders. Without a
  // rating they would sort the catalogue by distance from zero — the
  // weakest programs first, presented as if it meant something. The SELECT
  // reads this same value, so the control can never claim an order the
  // list is not in (including one restored from localStorage).
  const safeSort: SeededSchoolSort =
    hasFit || sort === "academics" || sort === "default" ? sort : "default";

  const visible = useMemo(() => {
    const filtered = ranked.filter((s) => {
      if (region !== "all" && regionForState(s.state) !== region) return false;
      if (chip === "saved") return savedSlugs.has(s.slug);
      // A band filter is unreachable from the UI without a rating (the band
      // chips aren't rendered), but localStorage can still hand us one from
      // a previous signed-in session — so it is ignored rather than applied
      // against the sentinel, which would have hidden the whole catalogue.
      else if (hasFit && chip !== "all" && !chipHolds(chip, bandFor(s))) return false;
      return true;
    });
    // Ordered by the gap the labels were decided by: the team number on the
    // row minus the report's rating (lib/school-fit.ts fitGap), so the order
    // always matches the pills.
    return sortSchoolsForSeeded(filtered, safeSort, judgingUtr ?? effectiveUtr);
  }, [ranked, region, chip, safeSort, hasFit, effectiveUtr, judgingUtr, bandFor, savedSlugs]);

  // The one expanded row's "Below everyone on this roster today" line (Niran,
  // 2026-11-30): a Good match whose rating is below every reliable player on
  // that roster. Asked for the expanded row only, and only when its label is
  // Good match on a checked team (useBelowRosterLine); the database decides.
  const expandedSchool = useMemo(
    () => (expandedSlug ? (visible.find((s) => s.slug === expandedSlug) ?? null) : null),
    [expandedSlug, visible]
  );
  const expandedBelowRoster = useBelowRosterLine(expandedSchool, expandedSchool ? bandFor(expandedSchool) : null, judging);

  // A materially different list (a filter/sort change) invalidates
  // whatever row the keyboard highlight was pointing at, and starts the
  // list from its first page again.
  useEffect(() => {
    setHighlightedIndex(null);
    setShownCount(SCHOOLS_ROWS_PER_PAGE);
  }, [region, chip, sort, query, division, maxRank, gender]);

  // The rows on screen: the first `shownCount` of the filtered, sorted list.
  const shown = useMemo(() => visible.slice(0, shownCount), [visible, shownCount]);
  const moreToShow = visible.length - shown.length;
  const showMore = useCallback(() => setShownCount((n) => n + SCHOOLS_ROWS_PER_PAGE), []);
  // `j` past the last drawn row draws the next page, so the keyboard can
  // still reach every team.
  useEffect(() => {
    if (highlightedIndex != null && highlightedIndex >= shownCount) {
      setShownCount(highlightedIndex + SCHOOLS_ROWS_PER_PAGE);
    }
  }, [highlightedIndex, shownCount]);
  // The next page arrives a little before the reader reaches the end.
  const moreRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = moreRef.current;
    if (!el || moreToShow <= 0 || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) showMore();
      },
      { rootMargin: "600px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [moreToShow, showMore, shownCount]);

  // `/` focuses search, `j`/`k` move the highlighted row, `s` stars/
  // unstars it — all guarded so typing in the search box (or any other
  // text input) never triggers them. See lib/keyboard-shortcuts.ts.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (isEditableTarget(e.target)) return;
      if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "j" || e.key === "k") {
        if (visible.length === 0) return;
        e.preventDefault();
        setHighlightedIndex((prev) => {
          const base = prev == null ? -1 : prev;
          const next = e.key === "j" ? base + 1 : base - 1;
          return Math.min(Math.max(next, 0), visible.length - 1);
        });
      } else if (e.key === "s") {
        if (highlightedIndex == null) return;
        const s = visible[highlightedIndex];
        if (!s) return;
        e.preventDefault();
        toggleStar(s.slug, s.shortName);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visible, highlightedIndex, toggleStar]);

  const safeHighlightIndex =
    highlightedIndex != null && highlightedIndex < visible.length ? highlightedIndex : null;

  const toggleCompareMode = () => {
    if (compareMode) setCompareSlugs([]);
    setCompareMode(!compareMode);
  };
  const toggleCompare = (slug: string) => {
    setCompareSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : prev.length >= 3 ? prev : [...prev, slug]
    );
  };

  // Bulk action from the compare tray (an earlier phase) — kept as its own
  // single merge+write rather than N individual toggleStar() calls, which
  // would race against each other (each one's closure reads the same
  // pre-loop membership snapshot). Still the exact same real
  // targetSchoolSlugs/updatePlayer() mechanism; a bulk add reasonably gets
  // one bulk write, not N stacked per-item undo toasts.
  const saveSelectedToTargets = () => addManyToTargets(compareSlugs);

  const compareSchools = ranked.filter((s) => compareSlugs.includes(s.slug));

  // Live against the actual rendered rows (`visible`, after every active
  // filter): a column hides only when no visible row has a value for it.
  // Openings: "2 leaving" from the checked roster's class counts
  // (School.leaving); shown once any visible row has class data.
  const showOpenings = visible.some((s) => s.leaving);
  // Checked: the date for a checked roster, "Estimate" for one that isn't
  // (Niran, 2026-12-06), so the column shows whenever there are rows.
  const showDataCol = visible.length > 0;
  // Inline style, not a Tailwind arbitrary-value class — the set of
  // columns (and therefore the template) is only known at runtime, so a
  // dynamically-built `grid-cols-[...]` string wouldn't be visible to
  // Tailwind's build-time class scanner.
  // A7 (2026-11-16): no rating, no "Your fit" column. Without one every
  // row read "Not tracked" — a column of nothing on the page a first-time
  // visitor sees most. It appears the moment a UTR exists.
  // A parent's child rating arrives with the family roster, ~100ms after
  // first paint. Holding the column while that loads keeps every row from
  // sliding sideways when it lands (measured CLS 0.29 at 1440 for persona
  // f before this); it is dropped only once we KNOW there is no rating.
  const parentAwaitingFamily =
    player.role === "parent" && (familyMembersData === undefined || familyPlan === undefined);
  // What this account's /schools looked like last time it resolved
  // (lib/layout-hints.ts) — the same hint the head script used for the
  // pre-session placeholders, so the two stages agree. Read once the
  // session is known (never during hydration, so server and client render
  // the same), and only used while a parent's roster is loading. Unknown
  // means "fit": the placeholders below then hold the bands' space, which
  // is the old behaviour, and only a first visit can be wrong.
  const rememberedShape = useMemo(() => (sessionChecked ? readSchoolsShape() : null), [sessionChecked]);
  const awaitingShape = parentAwaitingFamily ? (rememberedShape ?? "fit") : null;
  const showFitCol = judgingUtr !== null || awaitingShape === "fit";
  // Store the resolved shape for the next load. A parent's is known only
  // once the roster and plan have landed; a player's is also stored by the
  // player context, from their own rating, before they ever open this page.
  const resolvedShape =
    sessionChecked && isAuthed && !parentAwaitingFamily
      ? schoolsShapeFor({
          isParent: player.role === "parent",
          // `hasUtr`, not a second read of the sentinel (see youUtr above).
          hasOwnUtr: hasUtr,
          hasLinkedPlayer: viewingAsParent,
          childHasUtr: playerFacts.currentUtr != null,
        })
      : null;
  useEffect(() => {
    if (resolvedShape) rememberSchoolsShape(resolvedShape);
  }, [resolvedShape]);
  // docs/LAYOUT_RULES.md §4–5: the fit column holds the fixed-width pill;
  // every column is at least as wide as its widest content. The program
  // column keeps PROGRAM_COLUMN_MIN_PX for the name (it was minmax(0, …), and
  // at 1024 wide every name was squeezed to 0px — Niran's sweep, 2026-11-29);
  // below that the table scrolls sideways instead.
  const tableColumns = [
    { min: 28, track: "28px" },
    ...(compareMode ? [{ min: 28, track: "28px" }] : []),
    { min: PROGRAM_COLUMN_MIN_PX, track: `minmax(${PROGRAM_COLUMN_MIN_PX}px,2.2fr)` },
    ...(showFitCol ? [{ min: parseInt(PILL_COLUMN_PX, 10), track: PILL_COLUMN_PX }] : []),
    { min: 260, track: "minmax(260px,2fr)" },
    ...(showOpenings ? [{ min: 96, track: "96px" }] : []),
    { min: 104, track: "104px" },
    ...(showDataCol ? [{ min: 88, track: "88px" }] : []),
  ];
  const tableGridTemplate = tableColumns.map((c) => c.track).join(" ");
  // Columns + the 14px gaps + the row's 18px side padding: the width below
  // which the table scrolls rather than squeezing a column.
  const tableMinWidth =
    tableColumns.reduce((sum, c) => sum + c.min, 0) + (tableColumns.length - 1) * 14 + 2 * 18;
  // Phones (mockup 03, phone): the program and its fit — or, with no fit
  // to show, the team line. The bar, openings, academics and check date are
  // on the school's page.
  const tablePhoneTemplate = ["28px", ...(compareMode ? ["28px"] : []), "minmax(0,1fr)", showFitCol ? "max-content" : "112px"].join(" ");
  const tableGridStyle = { "--cols": tableGridTemplate, "--cols-phone": tablePhoneTemplate } as React.CSSProperties;
  const genderLabel = gender === "men" ? "men's" : "women's";
  // The header counts what the table shows (C25). A remembered filter —
  // "Saved" most often — used to leave "37 men's programs." above a
  // one-row table. Filters still persist (a family that narrowed the list
  // expects it narrowed next visit); the line now says so.
  const sideSchools = useMemo(() => allSchools.filter((s) => s.gender === gender), [allSchools, gender]);
  const catalogCount = sideSchools.length;
  // What a ranking or region filter cannot place, so the panel can say it
  // leaves them out (no silent hiding).
  const unrankedCount = sideSchools.filter((s) => s.usNewsRanking === null).length;
  const noLocationCount = sideSchools.filter((s) => regionForState(s.state) === null).length;
  const countLine =
    visible.length === catalogCount
      ? `${plural(catalogCount, `${genderLabel} program`, `${genderLabel} programs`)}.`
      : `Showing ${visible.length} of ${plural(catalogCount, `${genderLabel} program`, `${genderLabel} programs`)}.`;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-seeded text-[28px] font-bold leading-[1.1] tracking-[-0.02em] text-balance text-ink sm:text-4xl">Schools</h1>
          {/* Just the count. "Sorted by fit for you." used to be prepended
              once the report arrived, which wrapped this line on a 320px
              phone and pushed the whole page down 24px (CLS 0.13). The Sort
              control below already says what the order is. */}
          <p className="mt-1.5 text-stone" aria-live="polite">
            {countLine}
          </p>
        </div>
        <label className="flex w-full max-w-[360px] flex-col gap-1.5 text-xs font-medium text-stone">
          <span className="sr-only">Search</span>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-light" />
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="School, city or conference"
              className="h-11 w-full rounded-lg border border-input bg-card pl-10 pr-3 text-[15px] text-ink placeholder:text-stone-light focus:outline-none focus:ring-2 focus:ring-focus"
            />
          </div>
        </label>
      </div>

      <div className="mt-5">
        {/* Before the session check a signed-in browser used to render the
            signed-out "Enter your UTR" banner here, then swap in the taller
            what-if panel (CLS 0.075 at 375). Same trick as the band chips
            below: a saved session gets an invisible box the panel's height
            (247px where its pace row wraps, 185px from 360px up), an
            anonymous visitor gets the banner. */}
        {!sessionChecked && (
          <>
            <div aria-hidden className="pre-session-block pre-session-player-only hidden min-h-[247px] min-[360px]:min-h-[185px]" />
            <div aria-hidden className={cn("pre-session-block pre-session-parent-only hidden", PARENT_BLOCK_FIT_H)} />
            {/* Shown only for a parent whose last /schools had no fit
                (globals.css, html[data-schools-shape="nofit"]). A "prompt"
                shape needs no placeholder: the banner below IS the
                pre-session render, and globals.css un-hides it. */}
            <div aria-hidden className={cn("pre-session-parent-nofit-only", PARENT_BLOCK_NOFIT_H)} />
          </>
        )}
        <div className={cn(!sessionChecked && "pre-session-hide")}>
        {awaitingShape === "fit" || awaitingShape === "nofit" ? (
          // A parent before the roster lands: the parent block's own height
          // (same measured steps as the pre-session placeholder above), not
          // the signed-out "Enter your UTR" banner, which is a different
          // height and was shown for ~100ms (CLS 0.15 at 375, persona f).
          // A parent whose last visit showed the banner ("prompt": no
          // linked player yet) falls through to the banner instead.
          <div aria-hidden className={awaitingShape === "fit" ? PARENT_BLOCK_FIT_H : PARENT_BLOCK_NOFIT_H} />
        ) : hasUtr && !viewingAsParent ? (
          <PlanUtrControl
            planUtr={planGoal.goal?.value ?? (planGoal.loaded ? null : undefined)}
            loaded={planGoal.loaded}
            currentUtr={todayUtr}
            estimate={planGoal.estimate}
            seniorSummerYear={summerBeforeSeniorYear(player.graduationYear).getFullYear()}
            onSave={planGoal.setGoal}
          />
        ) : viewingAsParent ? (
          // A parent has no rating of their own and the plan UTR is the
          // player's to set (their settings are theirs alone, RLS). The prompt below is addressed to a player, so showing it
          // here asked the wrong person for the wrong thing.
          <div className="space-y-2">
            <p className="px-1 text-sm text-stone">
              {playerFacts.currentUtr != null ? (
                <>Fit below uses {subjectName}&rsquo;s Recruiting UTR, the same number {subjectName} sees.</>
              ) : (
                <>
                  {missingPlayerUtrPhrase(subjectName ?? "Your player", statsLocked)}, so programs
                  below don&rsquo;t show a fit.
                  {statsLocked ? (
                    <>
                      {" "}
                      <Link href="/pricing" className="font-semibold text-ink underline underline-offset-2">
                        See the Family plan
                      </Link>
                    </>
                  ) : null}
                </>
              )}
            </p>
          </div>
        ) : (
          // The plan UTR control needs a rating to plan from (a plan must be
          // above today's), so without one the page asks for it first.
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-line bg-cream/60 px-[18px] py-4">
            {/* A parent has no rating of their own: before their player has
                joined the family, "Enter your UTR" asked the wrong person for
                the wrong thing. Same box, so the remembered layout holds. */}
            <div className="m-0 min-w-0 flex-1 text-[15px] text-ink">
              {/* Before the session check React doesn't know the role, so it
                  renders BOTH sentences and the remembered role's CSS shows
                  one (html[data-role], see globals.css) — otherwise the
                  parent's sentence arrived after hydration and re-wrapped the
                  banner (CLS 0.13 at 375). After the check, only the right one. */}
              {/* A visitor with no account types a UTR and grad year right
                  here and the fit column fills, on the public projection
                  rule (Niran, 2026-12-06). Nothing is saved; a small link
                  offers sign-in to save schools. Before the check, a browser
                  with no saved session shows the form
                  (html:not([data-session]), globals.css). */}
              {!sessionChecked ? (
                <>
                  <div className="pre-session-signedout-text">
                    <SchoolsFitForm
                      utrText={publicUtrText}
                      setUtrText={typePublicUtr}
                      gradYear={publicGradYear}
                      setGradYear={pickPublicGradYear}
                      invalid={publicUtrText.trim() !== "" && !publicUtrUsable}
                    />
                  </div>
                  <span className="pre-session-player-text"><strong className="font-semibold">Enter your UTR to see your fit.</strong></span>
                  <span className="pre-session-parent-text"><strong className="font-semibold">Your player&apos;s fit shows once they join.</strong></span>
                </>
              ) : !isAuthed ? (
                <SchoolsFitForm
                  utrText={publicUtrText}
                  setUtrText={typePublicUtr}
                  gradYear={publicGradYear}
                  setGradYear={pickPublicGradYear}
                  invalid={publicUtrText.trim() !== "" && !publicUtrUsable}
                />
              ) : (
                <strong className="font-semibold">
                  {player.role === "parent" ? "Your player's fit shows once they join." : "Enter your UTR to see your fit."}
                </strong>
              )}
            </div>
            {/* Secondary: the header's "Fit report" link goes to the same
                place, and the compare bar's "Compare side by side" is this
                page's one green button (design system v2 rule 1). */}
            {!sessionChecked ? (
              <>
                <span className="pre-session-player-text"><Link
                  href="/onboarding"
                  className={seededLinkButtonClass("secondary", "shrink-0")}
                >
                  Enter my UTR
                </Link></span>
                <span className="pre-session-parent-text"><Link
                  href="/family"
                  className={seededLinkButtonClass("secondary", "shrink-0")}
                >
                  Go to Family
                </Link></span>
              </>
            ) : isAuthed ? (
              <Link
                href={player.role === "parent" ? "/family" : player.onboarded ? TODAY_UTR_HREF : "/onboarding"}
                className={seededLinkButtonClass("secondary", "shrink-0")}
              >
                {player.role === "parent" ? "Go to Family" : "Enter my UTR"}
              </Link>
            ) : null}
          </div>
        )}
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <ChipButton active={chip === "all" || (!hasFit && chip !== "saved")} onClick={() => setChip("all")} variant="dark">
            All
          </ChipButton>
          {/* Before the session check, a browser with a saved session holds
              the band chips' space (globals.css shows .pre-session-only
              only under html[data-session]); otherwise four chips arriving
              after hydration re-wrapped this row and shifted the whole list
              (measured CLS 0.11 at 375 for a signed-in player). */}
          {/* ...and the same holds while a parent's roster is still loading:
              the counts arrive with the child's rating (persona f, CLS 0.13
              at 375 before this). */}
          {/* ...unless this account's last /schools had no bands (a
              remembered "nofit"/"prompt" shape): holding four chips that
              never arrive was then the shift (CLS 0.08 at 375, pb1/pb4). */}
          {(!sessionChecked || (awaitingShape === "fit" && !counts)) &&
            FILTER_BANDS.map((band) => FIT_BAND_LABEL[band]).map((label) => (
              <span key={label} aria-hidden className="contents">
                <Pill
                  tone="neutral"
                  icon={<span className="inline-block h-3.5 w-3.5" />}
                  className={cn(
                    "invisible h-auto min-h-11 px-3 text-sm sm:min-h-6 sm:py-1.5",
                    !sessionChecked && "pre-session-only pre-session-bands"
                  )}
                >
                  {label} <Num>00</Num>
                </Pill>
              </span>
            ))}
          {counts && (
            <>
              {/* Label, colour and icon from the one fit pill
                  (components/seeded/ui/fit-badge.tsx); these are filter
                  buttons, so they keep the button's size. */}
              {FILTER_BANDS.map((band) => (
                <ChipButton key={band} active={chipHolds(chip, band)} onClick={() => setChip(band)} band={band}>
                  <FitBandIcon band={band} />
                  {FIT_BAND_LABEL[band]} <Num>{band === "out-of-range" ? counts.outOfRange : counts[band]}</Num>
                </ChipButton>
              ))}
            </>
          )}
          <ChipButton active={chip === "saved"} onClick={() => setChip("saved")} variant="plain">
            Saved <Num>{savedSlugs.size}</Num>
          </ChipButton>
        </div>
        {/* One toolbar (docs/LAYOUT_RULES.md): team, filters and sort sit on
            the band chips' line instead of in a second boxed band of their
            own. The Filters panel (Niran, 2026-11-29) is unchanged. */}
        {/* On a phone the team switch, Filters and Compare share one row
            (Niran, 2026-12-13): 8px gaps and tighter sides, every target
            still 44px. Under 390px there is no room for the third, so
            Compare moves into the Filters panel and only "Done" shows here
            while comparing. */}
        <div className="order-first flex flex-wrap items-center gap-2 sm:gap-3" aria-label="Filters" role="group">
          <div role="group" aria-label="Gender">
            <GenderToggle value={gender} onChange={pickGender} dense />
          </div>
          <SchoolsFiltersPanel
            region={region}
            setRegion={setRegion}
            academic={academicValue}
            setAcademic={(v) => setMaxRank(maxRankForAcademic(v))}
            resultCount={visible.length}
            unrankedCount={unrankedCount}
            noLocationCount={noLocationCount}
            compareMode={compareMode}
            onToggleCompare={toggleCompareMode}
          />
          <SeededButton
            type="button"
            variant="secondary"
            aria-pressed={compareMode}
            aria-label={compareMode ? "Done comparing" : undefined}
            onClick={toggleCompareMode}
            className={cn("min-h-11 px-3 sm:min-h-10 sm:px-[18px]", !compareMode && "max-[389px]:hidden")}
          >
            {compareMode ? (
              <>
                <span className="sm:hidden">Done</span>
                <span className="hidden sm:inline">Done comparing</span>
              </>
            ) : (
              "Compare"
            )}
          </SeededButton>
          {/* Division: one tap, always on screen (2026-12-14). On a phone it
              wraps to the line under the team switch, Filters and Compare,
              so those three keep their one row (Niran, 2026-12-13). */}
          <DivisionSwitch value={division} onChange={setDivision} divisions={divisions} />
        <label className="flex items-center gap-1.5 text-xs font-medium text-stone sm:ml-auto">
          Sort
          {/* "Gap (closest first)" and "Fit (band order)" both order the
              list by distance from YOUR rating, so without one they fall
              back to the default order. The control used to accept them
              anyway: it showed "Gap" as selected, persisted it, and left
              the rows in catalogue order — the dropdown asserting something
              about the list that was not true, which is the same class of
              problem as a fabricated band. They are disabled instead, with
              the reason given rather than left to be guessed at. */}
          <select
            value={safeSort}
            onChange={(e) => setSort(e.target.value as SeededSchoolSort)}
            className="h-11 rounded-lg border border-input bg-card px-2 font-sans text-sm text-ink focus:outline-none focus:ring-2 focus:ring-focus sm:h-10"
          >
            {Object.entries(SEEDED_SORT_LABEL).map(([key, label]) => {
              const needsUtr = key === "gap" || key === "fit";
              return (
                <option key={key} value={key} disabled={needsUtr && !hasFit}>
                  {label}
                  {needsUtr && !hasFit ? " — needs a UTR" : ""}
                </option>
              );
            })}
          </select>
        </label>
        </div>
      </div>

      <div className="mt-5">

        {/* `relative` (QA final 2026-12-03, 1T02): the rows' absolutely
            positioned sr-only labels used the page as their containing
            block, escaped this scroller and made the page 865px wide at 768. */}
        <div className="relative overflow-x-auto rounded-card border border-line bg-card">
          <div className="schools-table-min" style={{ "--table-min": `${tableMinWidth}px` } as React.CSSProperties}>
            <div
              className="grid items-end gap-2 border-b border-line px-3 py-3 sm:gap-3.5 sm:px-[18px] text-xs font-semibold uppercase tracking-wide text-stone [grid-template-columns:var(--cols-phone)] sm:[grid-template-columns:var(--cols)]"
              style={tableGridStyle}
            >
              <span aria-hidden />
              {compareMode && <span aria-hidden />}
              <span>Program</span>
              {showFitCol && <span>{viewingAsParent ? `${subjectName}\u2019s fit` : "Your fit"}</span>}
              {/* Estimates are labelled in each row, next to the numbers
                  (CLAUDE.md): "est." on the team line and on the fit pill. */}
              <span className={cn("flex-wrap items-center gap-x-2 gap-y-1", showFitCol ? "hidden sm:flex" : "flex")}>
                {/* Phones: the column is the team's number alone. The
                    header names it (2026-12-14: every team's number is its
                    lineup average) and the note under the table says what
                    that is; a team without one still says "Team est.". */}
                <span className="sm:hidden" title={LINEUP_AVERAGE_HINT}>{LINEUP_AVERAGE_LABEL}</span>
                <span className="hidden sm:inline" title={LINEUP_AVERAGE_HINT}>
                  {viewingAsParent ? `${subjectName} vs lineup average` : "You vs lineup average"}
                </span>
                {judging && (
                  <span className="hidden normal-case tracking-normal sm:inline">{ratingBasisLabel(judging.basis)}</span>
                )}
                {/* No estimate chip here (Niran, 2026-11-30, D4): it pushed this
                    header to three lines, and every estimated row already says
                    "est." beside its own number and on its fit pill. */}
              </span>
              {showOpenings && <span className="hidden sm:block">Openings</span>}
              <span title={ACADEMIC_RANK_SOURCE_LABEL} className="hidden sm:block">Academics</span>
              {/* Mockup 03: the column says what its date is. */}
              {showDataCol && (
                <span title="When the team's number was read from its UTR team page, or its official roster checked" className="hidden sm:block">
                  Data
                </span>
              )}
            </div>
            {shown.map((s, index) => {
              const fit = bandFor(s);
              const range = schoolUtrRange(s);
              const bar = schoolRangeBar(s);

              const expanded = expandedSlug === s.slug;
              // Only the currently-expanded row actually builds the full
              // explanation (real regression + alternatives lookup) — no
              // reason to pay that cost for every row in the list.
              // Without a rating this produced "Gap to team floor: +9.1"
              // and a "closest schools" list that was just the catalogue's
              // five weakest programs — both measured against the sentinel.
              const explanation =
                expanded && hasFit && rowTodayUtr != null
                  ? explainSchoolFit(rowTodayUtr, s, {
                      ...explanationInput,
                      band: fit ?? undefined,
                    })
                  : null;
              return (
                <div key={s.id}>
                  {/* The row was `role="button" tabIndex={0}` wrapping a
                      checkbox, a star button and a link — axe's
                      `nested-interactive`, 74 nodes on this page alone, and a
                      genuine mess to hear: a button that contains a checkbox
                      and two links. The expand control is now the chevron,
                      which is a real button with a real name. The row keeps
                      its click as a mouse convenience only.

                      This does not affect the j/k row highlight: that is a
                      window-level handler (see above) and never depended on
                      the row being focusable. */}
                  <div
                    data-keyboard-highlighted={safeHighlightIndex === index || undefined}
                    onClick={() => setExpandedSlug(expanded ? null : s.slug)}
                    style={tableGridStyle}
                    className={cn(
                      "grid cursor-pointer items-center gap-2 px-3 sm:gap-3.5 sm:px-[18px] [grid-template-columns:var(--cols-phone)] sm:[grid-template-columns:var(--cols)] border-b border-line py-3.5 last:border-b-0 hover:bg-cream/40",
                      safeHighlightIndex === index && "bg-cream/70 ring-2 ring-inset ring-grass/40"
                    )}
                  >
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-label={`${expanded ? "Hide" : "Show"} fit detail for ${s.shortName}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpandedSlug(expanded ? null : s.slug);
                      }}
                      className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-md p-2 hover:bg-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus sm:-m-1 sm:h-7 sm:w-7 sm:p-1"
                    >
                      <ChevronDown
                        className={cn("h-4 w-4 shrink-0 text-stone-light transition-transform", expanded && "rotate-180")}
                        aria-hidden
                      />
                    </button>
                    {/* 13px tall at 375 — the smallest thing on the page
                        and the one a thumb misses. A native checkbox cannot
                        be grown to 44px without looking wrong, so the LABEL
                        is the tap target: clicking it toggles the control,
                        giving a 44px finger area around a 20px box. */}
                    {compareMode && (
                    <label
                      className="-m-2 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center sm:-m-0.5 sm:h-6 sm:w-6"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="sr-only">Compare {s.shortName}</span>
                      <input
                        type="checkbox"
                        className="h-5 w-5 shrink-0 accent-grass sm:h-4 sm:w-4"
                        checked={compareSlugs.includes(s.slug)}
                        onChange={() => toggleCompare(s.slug)}
                        disabled={!compareSlugs.includes(s.slug) && compareSlugs.length >= 3}
                      />
                    </label>
                    )}
                    <div className="flex min-w-0 items-center gap-1">
                      {canStar && (
                        <StarButton
                          starred={isStarred(s.slug)}
                          onToggle={() => toggleStar(s.slug, s.shortName)}
                          label={s.shortName}
                          className="h-11 w-11 sm:h-7 sm:w-7"
                        />
                      )}
                      <Link
                        href={`/schools/${s.slug}`}
                        onClick={(e) => e.stopPropagation()}
                        className="flex min-h-11 min-w-0 items-center text-ink sm:min-h-6"
                      >
                        {/* The name alone (Niran, 2026-11-29): the
                            division and state are on the school's page and
                            in this link's hover title, not packed under it. */}
                        <span className="truncate text-[15px] font-semibold" title={[s.division, s.state].filter(Boolean).join(" · ")}>
                          {s.shortName}
                        </span>
                      </Link>
                    </div>
                    {showFitCol && (fit ? <FitBadge band={fit} estimated={!s.utrRange} className={PILL_COLUMN_WIDTH} /> : <EmptyCell label="No fit" />)}
                    <RangeBar
 checked={Boolean(s.utrRange)}
                      rangeKnown={bar.rangeKnown}
                      lineup={Boolean(s.utrRange?.lineup)}
                      rangeStartPct={bar.rangeStartPct}
                      rangeEndPct={bar.rangeEndPct}
                      medianPct={bar.tickPct}
                      youPct={judgingUtr === null ? null : utrToPct(judgingUtr)}
                      // A lineup average is the number alone ("12.86"):
                      // the column header names it, and every row repeating
                      // "Lineup average" crowded the bar (2026-12-14). A team
                      // without one still labels its own number, "Team est.
                      // 10.5" (Niran, 2026-11-29). The player's rating and
                      // the full range are in the bar's tooltip (hover or
                      // tap) and on the school page.
                      caption={s.utrRange?.lineup && s.utrRange.mean != null ? formatTeamAverage(s.utrRange.mean) : schoolsListTeamLine(s)}
                      captionClassName="text-sm text-ink"
                      captionPlacement="side"
                      className={showFitCol ? "hidden sm:flex" : undefined}
                      low={bar.low}
                      median={bar.middle}
                      mean={s.utrRange?.mean}
                      high={bar.high}
                      you={judgingUtr}
                      youIsEstimate={report?.utr.isProjected ?? false}
                      youLabel={judgingWho}
                      youBasis={judging ? ratingBasisLabel(judging.basis) : null}
                    />
                    {showOpenings && <span className="hidden sm:block">{
                      (s.leaving ? (
                        // Plain text like Academics: a count from the roster,
                        // never "open spots". Source and date in the title.
                        <span className="whitespace-nowrap text-sm text-ink" title={leavingTitle(s.leaving)}>
                          <NumText text={leavingLabel(s.leaving)} />
                        </span>
                      ) : (
                        // No class data: nothing printed on this list (Niran,
                        // 2026-12-06; docs/LAYOUT_RULES.md §4), still read
                        // aloud as "Not tracked".
                        <span className="sr-only">Not tracked</span>
                      ))}</span>}
                    {/* A label, not a control: plain text, so "Top 25"
                        doesn't read as a pill you can press (C25). An
                        untracked rank leaves the cell empty, not "Not
                        tracked" (Niran, 2026-11-29). */}
                    <span className="hidden sm:block">
                      {schoolsListAcademicsCell(s.usNewsRanking) ? (
                        <NumText text={schoolsListAcademicsCell(s.usNewsRanking)} className="whitespace-nowrap text-sm text-stone" />
                      ) : (
                        <EmptyCell />
                      )}
                    </span>
                    {showDataCol && <span className="hidden sm:block">{
                      (s.utrRange ? (
                        // Mockup 03: the check date as plain text, not a
                        // pill — the pills were different widths and the
                        // longer one was cut off at the table edge.
                        <span className={cn("whitespace-nowrap text-sm text-stone", NUM_CLASS)} title={`Roster ${dataVerificationChip(s).label.toLowerCase()}`}>
                          {formatIsoDate(s.utrRange.sourceDate).split(",")[0]}
                        </span>
                      ) : (
                        // No checked roster: "Estimate", once, muted (Niran,
                        // 2026-12-06). The team line and the pill keep their
                        // own "est." marks (CLAUDE.md).
                        <span className="whitespace-nowrap text-sm text-stone-light">Estimate</span>
                      ))}</span>}
                  </div>
                  {expanded && !explanation && (
                    <div className="border-b border-line bg-cream/40 px-[18px] py-4 text-sm text-stone last:border-b-0">
                      {sessionChecked && !isAuthed ? (
                        <p className="m-0">Enter your UTR and grad year above to see your fit.</p>
                      ) : (
                        <p className="m-0">
                          Add your UTR to compare.{" "}
                          <Link href={sessionChecked && player.onboarded ? TODAY_UTR_HREF : "/onboarding"} className="font-semibold text-grass underline underline-offset-4 hover:text-grass-700">
                            Enter my UTR
                          </Link>
                        </p>
                      )}
                    </div>
                  )}
                  {expanded && explanation && (
                    <div className="border-b border-line bg-cream/40 px-[18px] py-4 text-sm text-ink last:border-b-0">
                      {/* The comparison that decided the label, with its gap:
                          "… is 0.47 below the team average of 9.97. Good
                          match." (Niran, 2026-11-30). */}
                      <p>{fitComparisonSentence(judging, s, fit, judgingWho) ?? explanation.summary}</p>
                      {/* What the label means, in plain words (2026-12-14). */}
                      {fit && <FitMeaning band={fit} who={viewingAsParent ? subjectName : null} className="mt-1 text-sm" />}
                      {/* The player's own goal, when it gives a different
                          label: a second, smaller line (2026-12-12). */}
                      {goalLabelLine(report, s.slug) && (
                        <p className="mt-1 text-xs text-stone">
                          <NumText text={goalLabelLine(report, s.slug) ?? ""} />
                        </p>
                      )}
                      {/* A Good match below every reliable player on the
                          roster says so; the label stays (2026-11-30). */}
                      {fit === "target" && expandedBelowRoster && (
                        <p className="mt-1.5 text-stone">
                          <NumText text={expandedBelowRoster} />
                        </p>
                      )}
                      {/* Today's gap too, when the label was judged on the
                          plan or the estimate (final-check A1/A2). */}
                      {whyBandGapLines(judging, rowTodayUtr, s, judgingWho).map((line, i) => (
                        <p key={i} className={i === 0 ? "mt-1.5 text-stone" : "mt-1 text-stone"}>
                          {line}
                        </p>
                      ))}
                      {explanation.nextBand && (
                        <p className="mt-1.5">
                          <strong>What would move it: </strong>
                          {explanation.nextBand.message}
                        </p>
                      )}
                      {explanation.unreachable && explanation.alternatives.length > 0 && (
                        <p className="mt-1.5 text-stone">
                          <strong className="text-ink">Consider instead: </strong>
                          {explanation.alternatives.map((a) => a.shortName).join(", ")}
                        </p>
                      )}
                      {/* One sentence (C16). This printed both of
                          explainSchoolFit()'s "…aren't tracked yet — this
                          isn't factored into your band." notes back to back. */}
                      <p className="mt-1.5 text-xs text-stone-light">
                        Roster openings and admit ranges aren&apos;t part of this fit.
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
            {moreToShow > 0 && (
              <div ref={moreRef} className="flex flex-col items-center gap-2 border-t border-line px-6 py-5 text-center">
                <p className="text-[13px] text-stone" aria-live="polite">
                  <NumText text={`Showing ${shown.length} of ${visible.length} teams`} />
                </p>
                <SeededButton variant="ghost" onClick={showMore}>
                  Show more teams
                </SeededButton>
              </div>
            )}
            {visible.length === 0 && (
              <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
                <p className="text-[15px] font-medium text-ink">No programs match your search and filters.</p>
                {/* A SeededButton, not bare text: 44px to tap on a phone, with
                    the shared hover, pressed and focus states (2026-12-06). */}
                <SeededButton variant="ghost" onClick={() => { reset(); setRegion("all"); setChip("all"); }}>
                  Reset filters
                </SeededButton>
              </div>
            )}
          </div>
        </div>
        {/* The table's one data note (design system v2 rule 2). The team
            side of every row is an estimate with no published source —
            said once here, not on the header and all ~37 rows. */}
        {/* The projection note lives HERE, under the table, not under the
            page title: it arrives when the fit report does, and up there it
            pushed the search box, what-if panel, chips and filters down
            ~100px (CLS 0.13 at 375 for a signed-in player). Below the table
            it moves nothing on screen. */}
        {report ? (
          // One note for a visitor and a signed-in player alike: the same
          // "Recruiting UTR 10.9 (10.00 today)" on every page (2026-12-14).
          <ProjectionNote
            utr={report.utr}
            today={rowTodayUtr}
            who={viewingAsParent ? subjectName : null}
            className="mt-3"
            withEarlyDecisionNote
            after={teamRangeNote(visible, { rowsMarked: true })}
          />
        ) : (
          <DataNote className="mt-3">{teamRangeNote(visible, { rowsMarked: true })}</DataNote>
        )}
      </div>

      {compareSlugs.length > 0 && (
        // Signed in on a phone, the fixed tab bar covered this bar's second
        // row, so "Compare side by side" could not be tapped: it sits above
        // the tab bar there (the verify-email banner's own formula), and above
        // that banner while a parent still has it open.
        <div
          className={cn(
            "sticky mt-5 flex flex-wrap items-center gap-3 rounded-card border border-line bg-card px-[18px] py-3 shadow-card",
            isAuthed
              ? "bottom-[calc(max(18px,env(safe-area-inset-bottom))+68px+var(--verify-banner-clearance,0px))] lg:bottom-[calc(1rem+var(--verify-banner-clearance,0px))]"
              : "bottom-4"
          )}
        >
          <span className="text-sm text-ink">
            <strong>{compareSlugs.length} selected</strong> · {compareSchools.map((s) => s.shortName).join(", ")}
          </span>
          <span className="flex-1" />
          {canStar && (
            <SeededButton variant="secondary" onClick={saveSelectedToTargets}>
              Save to targets
            </SeededButton>
          )}
          <SeededButton variant="primary" onClick={() => setCompareOpen(true)}>
            Compare side by side
          </SeededButton>
        </div>
      )}

      <Drawer open={compareOpen} onClose={() => setCompareOpen(false)} title="Compare schools" widthClass="max-w-xl">
        <div className="flex flex-col gap-4">
          {compareSchools.map((s) => {
            // Gated on hasUtr like every other band on this page. An
            // independent verifier found this one ungated after the rest
            // were fixed: tick two schools, open "Compare side by side",
            // and both cards said "Reach" — the sentinel-derived band,
            // 110 lines below the guard that was supposed to have removed
            // every one of them. A drawer is still the page.
            const fit = bandFor(s);
            return (
              <div key={s.id} className="rounded-xl border border-line p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-ink">{s.shortName}</p>
                  {fit ? <FitBadge band={fit} estimated={!s.utrRange} /> : null}
                </div>
                <p className="mt-1 text-xs text-stone-light">
                  {[s.conference, s.division, placeLine(s)].filter(Boolean).join(" · ")}
                </p>
                {/* The gap the label came from, the same sentence as the
                    list's expanded row. */}
                {fit && judging ? (
                  <p className="mt-2 text-sm text-stone">
                    <NumText text={fitComparisonSentence(judging, s, fit, judgingWho) ?? ""} />
                  </p>
                ) : null}
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  {/* A checked team's exact average (a mean, 056) prints in
                      full; its median and floor stay whole numbers. An
                      unchecked team's numbers are Seeded's own estimates, no
                      player's rating, so they print to one decimal and say
                      "est." (Niran, 2026-11-29). */}
                  {s.utrRange?.mean != null && (
                    <>
                      <dt className="text-stone-light" title={s.utrRange.lineup ? LINEUP_AVERAGE_HINT : undefined}>
                        {s.utrRange.lineup ? LINEUP_AVERAGE_LABEL : "Team average UTR (mean)"}
                      </dt>
                      <dd className="text-right tabular-nums text-ink">{formatTeamAverage(s.utrRange.mean)}</dd>
                    </>
                  )}
                  {/* A team with a lineup average and no checked roster has no
                      middle or floor to print. */}
                  {!s.utrRange?.numberOnly && (
                    <>
                      <dt className="text-stone-light">{s.utrRange ? "Team middle UTR (median)" : "Team average UTR (est.)"}</dt>
                      <dd className="text-right tabular-nums text-ink">
                        {s.utrRange ? formatTeamUtr(s.utrRange.middle) : formatTeamEstimate(s.avgRosterUTR)}
                      </dd>
                      <dt className="text-stone-light">{s.utrRange ? "Team floor UTR (lower quartile)" : "Team floor UTR (est.)"}</dt>
                      <dd className="text-right tabular-nums text-ink">
                        {s.utrRange ? formatTeamUtr(s.minCompetitiveUTR) : formatTeamEstimate(s.minCompetitiveUTR)}
                      </dd>
                    </>
                  )}
                  {/* A rank this school has no figure for is left out, not
                      printed as "Not tracked" (Niran, 2026-11-27). */}
                  {s.usNewsRanking !== null && (
                    <>
                      <dt className="text-stone-light">U.S. News academic rank</dt>
                      <dd className="text-right tabular-nums text-ink">#{s.usNewsRanking}</dd>
                    </>
                  )}
                </dl>
              </div>
            );
          })}
          {compareSchools.length === 0 && <p className="text-sm text-stone">Select up to 3 schools to compare.</p>}
          {compareSchools.length > 0 && (
            <DataNote>{teamRangeNote(compareSchools)}</DataNote>
          )}
        </div>
      </Drawer>

      <Toast open={!!toast} onDismiss={dismissToast} action={toast?.action} duration={STAR_TOAST_DURATION_MS}>
        {toast?.message ?? " "}
      </Toast>
    </div>
  );
}

const CHIP_OFF = "bg-card text-stone border-line";
const CHIP_VARIANT: Record<string, { on: string; off: string }> = {
  dark: { on: "bg-ink text-cream border-ink", off: CHIP_OFF },
  plain: { on: "bg-ink text-cream border-ink", off: CHIP_OFF },
};
// Out of range's pill is card-on-card; as a pressed filter it needs the
// solid "on" state the other plain chips use, or it never looks selected.
const bandChipOn = (band: FilterBand) => (band === "out-of-range" ? "bg-ink text-cream border-ink" : FIT_BAND_TONE[band]);

/** The narrowest the Schools table's program column gets: room for the
 *  school tile and a name ("St. Bonaventure" is 115px). */
const PROGRAM_COLUMN_MIN_PX = 200;

type FilterBand = "reach" | "target" | "likely" | "out-of-range";
const FILTER_BANDS: readonly FilterBand[] = FIT_BAND_ORDER;

function ChipButton({
  active,
  onClick,
  variant,
  band,
  children,
}: {
  active: boolean;
  onClick: () => void;
  variant?: keyof typeof CHIP_VARIANT;
  band?: FilterBand;
  children: React.ReactNode;
}) {
  const on = band ? bandChipOn(band) : CHIP_VARIANT[variant ?? "plain"].on;
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-pill border px-3 text-sm font-semibold transition-colors sm:min-h-6 sm:py-1.5",
        active ? on : CHIP_OFF
      )}
    >
      {children}
    </button>
  );
}
