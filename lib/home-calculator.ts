// The homepage fit card's link into /onboarding.
//
// Niran, 2026-12-06: the card is a live tool, not an example. "Get my full
// fit report" carries every input the card shows into the quiz, which fills
// those answers in (lib/onboarding/diagnostic.ts prefillFromSearchParams);
// the visitor can go Back and change any of them. A field the card does not
// show never travels: the phone card has no GPA field, so it sends no GPA
// (before 2026-11-20 it sent a GPA of 3.7 the visitor never saw).

export type CalculatorField = "utr" | "gradYear" | "gender" | "gpa";

const ORDER: readonly CalculatorField[] = ["utr", "gradYear", "gender", "gpa"];

/** The /onboarding query: the card's values for the fields it shows, in a
 *  fixed order. An empty value is left out. */
export function onboardingQueryFor(
  values: Record<CalculatorField, string>,
  shown: readonly CalculatorField[]
): string {
  const params = new URLSearchParams();
  for (const field of ORDER) {
    const value = values[field].trim();
    if (shown.includes(field) && value) params.set(field, value);
  }
  return params.toString();
}
