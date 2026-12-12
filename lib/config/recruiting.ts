// Single source of truth for recruiting-calendar rules. If an NCAA rule
// changes (e.g. the contact-period open date), update it here only —
// nothing else in the app should hardcode a recruiting-calendar date.


// The school year advances a grade on this date. August 1 is used because
// most US high seasons/semesters are underway by then even though the
// calendar start date varies by district.
export const SCHOOL_YEAR_ROLLOVER_MONTH = 8; // August (1-indexed)
export const SCHOOL_YEAR_ROLLOVER_DAY = 1;

// ---------------------------------------------------------------------
// NCAA RECRUITING-CONTACT CALENDAR — general rules, not tennis-specific
// ---------------------------------------------------------------------
// Tennis has no sport-specific NCAA recruiting calendar, so the dates below
// are the GENERAL contact-period rules that apply across sports. They are
// real, verified-at-the-time-of-writing NCAA bylaws, but recruiting rules
// do change — every UI surface that shows one of these dates must caption
// it as general guidance and point the player to ncaa.org to confirm the
// current rule, never present it as a permanently fixed calendar.

// D1: coaches may initiate recruiting correspondence/calls starting June 15
// following a recruit's sophomore year (i.e. the summer before 11th grade).
export const CONTACT_PERIOD_OPEN_MONTH = 6; // June (1-indexed)
export const CONTACT_PERIOD_OPEN_DAY = 15;
export const CONTACT_PERIOD_OPENS_BEFORE_GRADE = 11;

// D1: off-campus contact, official visits, and unofficial visits with
// athletics-staff involvement may begin August 1 of junior year — modeled
// as Aug 1 of the same "summer before 11th grade" calendar year as the
// contact-period date above (that Aug 1 is the day junior year's school
// year begins).
export const D1_OFFCAMPUS_CONTACT_MONTH = 8;
export const D1_OFFCAMPUS_CONTACT_DAY = 1;
export const D1_OFFCAMPUS_CONTACT_BEFORE_GRADE = 11;

// D1: written offers of athletic aid may be provided from August 1 of
// senior year — Aug 1 of the "summer before 12th grade" calendar year.
export const D1_WRITTEN_OFFER_MONTH = 8;
export const D1_WRITTEN_OFFER_DAY = 1;
export const D1_WRITTEN_OFFER_BEFORE_GRADE = 12;

// D3: in-person off-campus contact may begin once the prospect has
// completed sophomore year — modeled as June 1 of the same "summer before
// 11th grade" window the D1 dates above use (sophomore year wraps up
// around then).
export const D3_OFFCAMPUS_CONTACT_MONTH = 6;
export const D3_OFFCAMPUS_CONTACT_DAY = 1;
export const D3_OFFCAMPUS_CONTACT_BEFORE_GRADE = 11;

// D3: official visits may begin January 1 of junior year — the January
// that falls INSIDE the junior-year school year, one calendar year after
// the "summer before 11th grade" window above.
export const D3_OFFICIAL_VISIT_MONTH = 1;
export const D3_OFFICIAL_VISIT_DAY = 1;
export const D3_OFFICIAL_VISIT_BEFORE_GRADE = 11;
export const D3_OFFICIAL_VISIT_YEAR_OFFSET = 1;

// Default verbal-commitment target: September 1 of senior year. A realistic
// planning target, not a hard rule. Written to profiles.commitment_date at
// sign-up; as of 2026-11-20 no screen displays it (audit for 049).
export const DEFAULT_COMMIT_MONTH = 9; // September (1-indexed)
export const DEFAULT_COMMIT_DAY = 1;
export const DEFAULT_COMMIT_BEFORE_GRADE = 12;

