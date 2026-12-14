// DESIGN PREVIEW: the "Baseline" direction. Hidden, noindex, linked from nowhere.
// Personality: blunt, sporting, exact.
// Type: Big Shoulders (display) is stadium-scoreboard lettering, condensed
// with squared numerals, so a rating reads like a score. Besley (text) is a
// Clarendon, the slab of college pennants and printed tournament programmes,
// so a sentence reads as the college side of "college tennis". Neither is the
// live site's Inter Tight / Inter / JetBrains Mono.
// Signature: the fit scale drawn as a court. Four coloured zones bounded by
// white lines on court green, a heavy baseline marked at every whole UTR, and
// the player as the lime centre mark. Everything about fit sits on the court;
// everything else is a plain sheet. One component, both screens (fit-court.tsx).
import type { Metadata } from "next";
import Link from "next/link";
import localFont from "next/font/local";
import { getSchool, getSchoolsLite, utrSourceShortLabel } from "@/lib/db/schools";
import { loadProgramRosterPage } from "@/lib/db/roster";
import { LINEUP_AVERAGE_HINT, LINEUP_AVERAGE_LABEL, teamsWithRosterRange } from "@/lib/catalog/power6";
import { formatIsoDate } from "@/lib/catalog/programs";
import {
  DIVISION_ONE_MOSTLY,
  divisionMix,
  HERO_SCALE_ORDER,
  heroAnswer,
  heroBasisLine,
  heroButtonLabel,
  heroCountsSentence,
  heroDivisionLine,
  heroMarkerLabel,
  heroMarkerSentence,
  heroScale,
  heroSentence,
  heroTeams,
  landingProjectionCaps,
} from "@/lib/landing-fit";
import { buildFitReport } from "@/lib/fit";
import { fitComparisonSentence, judgingRatingFor, recruitingUtrLine } from "@/lib/fit-copy";
import { explainSchoolFit, FIT_RATING_ONLY_NOTE, SCHOOL_FIT_BAND_LABEL, SCHOOL_FIT_BAND_MEANING, schoolRangeBar, teamFitNumber } from "@/lib/school-fit";
import { FIT_BAND_SOLID } from "@/components/seeded/ui/fit-badge";
import { cn, formatTeamAverage, formatTeamUtr } from "@/lib/utils";
import { FitCourt } from "./fit-court";
import styles from "./preview.module.css";

// Self-hosted, like every face on the site (app/layout.tsx says why: a
// build must not depend on a fetch from Google). Both are the latin subset of
// the variable file Google Fonts serves, both under the SIL Open Font
// License: Big Shoulders (weights 100 to 900, with its optical-size axis)
// and Besley (400 to 900). They load on this page only, never preloaded
// anywhere else.
const display = localFont({ src: "./fonts/BigShoulders-Variable.woff2", weight: "100 900", variable: "--font-dp-display", display: "swap" });
const text = localFont({ src: "./fonts/Besley-Variable.woff2", weight: "400 900", variable: "--font-dp-text", display: "swap" });

export const metadata: Metadata = {
  title: "Design preview",
  robots: { index: false, follow: false },
};

// The one example both screens show. These are the inputs a visitor would
// type; every number on the page is computed from them below.
const EXAMPLE = { utrText: "6.0", gradYear: 2029, gender: "men" } as const;
const EXAMPLE_SCHOOL_SLUG = "arizona-state-university-men";

export default async function DesignPreviewPage() {
  const today = new Date();
  const catalog = await getSchoolsLite();

  /* ---- Screen 1: the home hero, by the home page's own code path
     (app/page.tsx, components/seeded/home/fit-hero.tsx). ---- */
  const caps = landingProjectionCaps(teamsWithRosterRange(catalog));
  const teams = heroTeams(catalog).filter((s) => s.gender === EXAMPLE.gender);
  const { answer } = heroAnswer({
    utrText: EXAMPLE.utrText,
    graduationYear: EXAMPLE.gradYear,
    gender: EXAMPLE.gender,
    schools: teams,
    today,
    cap: caps[EXAMPLE.gender],
  });
  const scale = heroScale(teams, answer);
  const sentence = heroSentence(answer, EXAMPLE.utrText, divisionMix(teams).d1Share > DIVISION_ONE_MOSTLY);
  const divisionLine = heroDivisionLine(teams);
  const lineSentence =
    answer && scale
      ? `${heroMarkerSentence(answer)}, ${scale.markerOff === "below" ? "below" : scale.markerOff === "above" ? "above" : "on"} a line of lineup average UTR from ${scale.min} to ${scale.max}.`
      : "";

  /* ---- Screen 2: one school, by the school page's own code path
     (app/schools/[slug]/page.tsx, seeded-school-detail.tsx). ---- */
  const school = await getSchool(EXAMPLE_SCHOOL_SLUG);
  const roster = school ? await loadProgramRosterPage(school.utrRange?.numberOnly ? undefined : school.programSlug) : null;
  const report =
    school && answer
      ? buildFitReport({
          currentUtr: answer.currentUtr,
          graduationYear: EXAMPLE.gradYear,
          gender: "male",
          schools: [school],
          cap: caps[EXAMPLE.gender],
          now: today,
        })
      : null;
  // The label is the fit report's, as on the real school page.
  const reportBand = school ? report?.bandBySlug.get(school.slug) : undefined;
  const band = reportBand;
  const judging = judgingRatingFor({ report });
  // A team with no lineup average would say "est."; this page leaves the
  // sentence out instead (it never happens for a team with a utrRange).
  const fitSentence = school?.utrRange && band ? fitComparisonSentence(judging, school, band) : null;
  const explanation =
    school && answer && report && band
      ? explainSchoolFit(answer.currentUtr, school, { band: reportBand, graduationYear: EXAMPLE.gradYear, estimate: report.utr, now: today })
      : null;
  const mean = school?.utrRange?.mean ?? null;
  const teamNumber = school?.utrRange ? teamFitNumber(school) : null;
  const teamAt =
    scale && teamNumber && teamNumber.kind === "average"
      ? Math.min(1, Math.max(0, (teamNumber.value - scale.min) / (scale.max - scale.min)))
      : null;
  // Floor and top as the school page reads them: whole numbers only.
  const rangeBar = school?.utrRange ? schoolRangeBar(school) : null;
  const place = school ? (school.city && school.state ? `${school.city}, ${school.state}` : school.state) : null;
  const details = school?.details;
  const staff = roster?.staff ?? [];
  const staffSources = [...new Map(staff.map((s) => [s.sourceUrl, s.readDate])).entries()];

  return (
    <div className={cn(display.variable, text.variable, styles.root)}>
      <header className={styles.chrome}>
        <div className={cn("mx-auto max-w-content px-6", styles.chromeInner)}>
          <h1 className={styles.chromeTitle}>Design preview. A bolder direction to compare with the live site. Not linked from anywhere.</h1>
          <p className={styles.chromeNote}>
            Two screens, one example: men&apos;s teams, a UTR of {EXAMPLE.utrText}, class of {EXAMPLE.gradYear}. Every number is worked out from the
            catalogue as the live pages do it. The menus and the button are drawn, not wired.
          </p>
        </div>
      </header>

      {/* ------------------------------------------------ 1. the home hero */}
      <p className={cn("mx-auto max-w-content px-6", styles.screenTag)}>Screen 1 of 2. Home page, top.</p>
      <section className={styles.courtSection} aria-labelledby="dp-hero-heading">
        <div className="mx-auto max-w-content px-6">
          <div className={styles.measure}>
            <p className={styles.picks}>
              <span className={styles.pick}>Men&apos;s teams</span>
              <span className={styles.pick}>Class of {EXAMPLE.gradYear}</span>
            </p>
            <h2 id="dp-hero-heading" className={styles.heroSentence}>
              {sentence.article} <span className={styles.typed}>{answer?.utrText ?? EXAMPLE.utrText}</span> {sentence.middle}
              {sentence.count && (
                <>
                  {" "}
                  {sentence.count} {sentence.tail}
                </>
              )}
            </h2>
            {answer && (
              <div className={styles.heroUnder}>
                <span className={styles.drawnButton}>{heroButtonLabel(answer, teams.length)}</span>
                <p className={styles.basis}>
                  {heroBasisLine(answer)}{" "}
                  <Link href="/methodology#public-projection" className={styles.courtLink}>
                    How we calculate fit
                  </Link>
                </p>
              </div>
            )}

            {answer && scale && (
              <FitCourt
                scale={scale}
                youLabel={heroMarkerLabel(answer, scale.markerOff)}
                summary={`${heroCountsSentence(answer)} ${lineSentence}`}
                axisLabel={`${LINEUP_AVERAGE_LABEL} UTR. ${LINEUP_AVERAGE_HINT}`}
                entries={HERO_SCALE_ORDER.map((b) => ({
                  band: b,
                  figure: String(scale.bands.find((x) => x.band === b)?.count ?? 0),
                  meaning: true,
                }))}
              />
            )}
            <p className={styles.courtNote}>
              {FIT_RATING_ONLY_NOTE}
              {divisionLine ? ` ${divisionLine}` : ""}
            </p>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------- 2. one school page */}
      <p className={cn("mx-auto max-w-content px-6", styles.screenTag)}>Screen 2 of 2. One school&apos;s page.</p>
      {school && (
        <article aria-labelledby="dp-school-heading">
          <div className={styles.sheet}>
            <div className="mx-auto max-w-content px-6">
              <div className={styles.measure}>
                <h2 id="dp-school-heading" className={styles.schoolName}>
                  {school.name}
                </h2>
                <ul className={styles.schoolMeta}>
                  <li>{school.gender === "women" ? "Women's" : "Men's"} tennis</li>
                  <li>{school.division}</li>
                  {school.conference && <li>{school.conference}</li>}
                  {place && <li>{place}</li>}
                </ul>
              </div>
            </div>
          </div>

          <section className={styles.courtSection} aria-label="Your fit at this team">
            <div className="mx-auto max-w-content px-6">
              <div className={styles.measure}>
                <div className={styles.verdictRow}>
                  {band && (
                    <div className={styles.verdict}>
                      <p className={styles.verdictLabel}>
                        <span aria-hidden className={cn(styles.verdictSwatch, FIT_BAND_SOLID[band])} />
                        {SCHOOL_FIT_BAND_LABEL[band]}
                      </p>
                      {fitSentence && <p className={styles.verdictSentence}>{fitSentence}</p>}
                      <p className={styles.verdictMeaning}>{SCHOOL_FIT_BAND_MEANING[band]}</p>
                      {report && answer && (
                        <p className={styles.verdictBasis}>{recruitingUtrLine({ value: report.utr.value, isProjected: report.utr.isProjected }, answer.currentUtr)}</p>
                      )}
                      {explanation?.nextBand && <p className={styles.verdictNext}>{explanation.nextBand.message}</p>}
                    </div>
                  )}
                  {mean != null && school.utrRange && (
                    <div className={styles.average}>
                      <p className={styles.averageLabel}>{LINEUP_AVERAGE_LABEL}</p>
                      <p className={styles.averageFigure}>{formatTeamAverage(mean)}</p>
                      <p className={styles.averageNote}>
                        {LINEUP_AVERAGE_HINT} {capitalize(utrSourceShortLabel(school))}.
                        {rangeBar?.rangeKnown && (
                          <>
                            {" "}
                            Floor {formatTeamUtr(rangeBar.low)}, top of range {formatTeamUtr(rangeBar.high)}.
                          </>
                        )}
                        {school.utrRange.sourceUrl && (
                          <>
                            {" "}
                            <a href={school.utrRange.sourceUrl} target="_blank" rel="noopener noreferrer" className={styles.courtLink}>
                              {/utrsports\.net/i.test(school.utrRange.sourceUrl) ? "Team UTR page" : "Source"}
                            </a>
                          </>
                        )}
                      </p>
                    </div>
                  )}
                </div>

                {answer && scale && band && (
                  <FitCourt
                    scale={scale}
                    youLabel={heroMarkerLabel(answer, scale.markerOff)}
                    summary={`${lineSentence}${teamNumber ? ` ${school.shortName} is at ${teamNumber.text}.` : ""}`}
                    axisLabel={`${LINEUP_AVERAGE_LABEL} UTR. ${LINEUP_AVERAGE_HINT}`}
                    team={teamAt !== null && teamNumber ? { at: teamAt, label: `${school.shortName} ${teamNumber.text}` } : null}
                    entries={HERO_SCALE_ORDER.map((b) => ({ band: b, you: b === band }))}
                  />
                )}
                <p className={styles.courtNote}>{FIT_RATING_ONLY_NOTE}</p>
              </div>
            </div>
          </section>

          <div className={styles.sheet}>
            <div className="mx-auto max-w-content px-6">
              <div className={styles.measure}>
               <div className={styles.facts}>
                {details && (
                  <section aria-labelledby="dp-academics-heading">
                    <h3 id="dp-academics-heading" className={styles.factsHeading}>
                      Academics and cost
                    </h3>
                    <dl className={styles.factList}>
                      {details.costOfAttendanceUsd !== null && (
                        <div className={styles.factRow}>
                          <dt>Cost of attendance</dt>
                          <dd>
                            <span className={styles.factFigure}>${details.costOfAttendanceUsd.toLocaleString("en-US")}</span>
                            <span className={styles.factUnit}> a year{details.coaYear ? ` (${details.coaYear})` : ""}</span>
                          </dd>
                        </div>
                      )}
                      {details.undergradEnrollment !== null && (
                        <div className={styles.factRow}>
                          <dt>Undergraduates</dt>
                          <dd>
                            <span className={styles.factFigure}>{details.undergradEnrollment.toLocaleString("en-US")}</span>
                          </dd>
                        </div>
                      )}
                    </dl>
                    <p className={styles.sheetNote}>
                      {details.scorecardSourceUrl && (
                        <>
                          Enrollment:{" "}
                          <a href={details.scorecardSourceUrl} target="_blank" rel="noopener noreferrer" className={styles.sheetLink}>
                            College Scorecard
                          </a>
                          .{" "}
                        </>
                      )}
                      Read {formatIsoDate(details.readDate)}. Cost of attendance is the figure on the{" "}
                      {details.coaSourceUrl ? (
                        <a href={details.coaSourceUrl} target="_blank" rel="noopener noreferrer" className={styles.sheetLink}>
                          linked source page
                        </a>
                      ) : (
                        "source page"
                      )}
                      , before any aid; for a public school it may be the in-state figure.
                    </p>
                  </section>
                )}

                {staff.length > 0 && (
                  <section aria-labelledby="dp-staff-heading">
                    <h3 id="dp-staff-heading" className={styles.factsHeading}>
                      Coaching staff
                    </h3>
                    <ul className={styles.staffList}>
                      {staff.map((s) => (
                        <li key={s.name} className={styles.factRow}>
                          <span className={styles.staffName}>{s.name}</span>
                          {s.title && <span className={styles.staffTitle}>{s.title}</span>}
                        </li>
                      ))}
                    </ul>
                    <p className={styles.sheetNote}>
                      As listed on the school&apos;s official{" "}
                      {staffSources.map(([url, date], i) => (
                        <span key={url}>
                          {i > 0 ? " and " : null}
                          <a href={url} target="_blank" rel="noopener noreferrer" className={styles.sheetLink}>
                            staff page
                          </a>{" "}
                          ({formatIsoDate(date)})
                        </span>
                      ))}
                      .
                    </p>
                  </section>
                )}
               </div>
              </div>
            </div>
          </div>
        </article>
      )}
    </div>
  );
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
