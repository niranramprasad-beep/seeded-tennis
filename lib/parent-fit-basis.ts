/**
 * The one line a parent's screens carry wherever they show fit labels
 * (Niran, 2026-11-30, D3). A parent's labels are judged on the player's
 * estimate, never the Plan UTR the player set: that lives in the player's own
 * settings, which RLS keeps own-row only (docs/TODO.md, "Parents see fit on
 * the estimate"). So a parent and their player can see different labels for
 * one school, and the parent's screen says why. Niran's wording, verbatim.
 */
export const PARENT_FIT_BASIS_LINE = "Based on current pace, not the player's own plan.";
