/** The home hero's UTR input (components/seeded/home/fit-hero.tsx). */
export const HERO_UTR_ID = "your-utr";

/** Scrolls to the top of the page and puts the cursor in the hero's UTR
 *  input, its number selected: the header's "Check my fit". False when the
 *  input is not on this page. */
export function focusHeroUtr(): boolean {
  const input = document.getElementById(HERO_UTR_ID);
  if (!(input instanceof HTMLInputElement)) return false;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
  input.focus({ preventScroll: true });
  input.select();
  return true;
}
