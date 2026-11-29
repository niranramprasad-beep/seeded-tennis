// Where scripts/staging-billing-check.ts may write: the STAGING project and
// nothing else. Pure, so every refusal is tested
// (lib/staging-billing-target.test.ts).
//
// The check writes subscription tiers with a service-role key, which
// bypasses RLS. So it trusts no single signal:
//   * the URL is not an input at all: it is the staging project's, fixed here;
//   * a key that names production anywhere is refused;
//   * a legacy JWT key carries its project `ref`, which must be staging's;
//   * a key with no readable ref (the newer sb_secret_ format) is accepted
//     only because the URL is fixed: a key for any other project is simply
//     rejected by staging's API, and the script probes that before writing.

import { projectRefFromJwtKey } from "@/lib/catalog/import-target";

export const STAGING_PROJECT_REF = "gnlcpnsweqbtwpaqhqqg";
const PRODUCTION_PROJECT_REF = "tfpjssmhiptbwigarxpx";

/** The only URL the billing check ever talks to. */
export const STAGING_SUPABASE_URL = `https://${STAGING_PROJECT_REF}.supabase.co`;

/** Vercel returns this for a Sensitive variable: not a key at all. */
const REDACTION_PLACEHOLDERS = ["[SENSITIVE]", "[REDACTED]", "<sensitive>"];

export type KeyCheck = { ok: true; refInKey: string | null } | { ok: false; reason: string };

/** Decides whether `key` may be used for the staging billing check. Never
 *  echoes the key: reasons name what was wrong, not the value. */
export function checkStagingServiceKey(key: string | null | undefined): KeyCheck {
  const value = (key ?? "").trim();
  if (!value) return { ok: false, reason: "No SUPABASE_SERVICE_ROLE_KEY was given." };
  if (REDACTION_PLACEHOLDERS.includes(value)) {
    return {
      ok: false,
      reason:
        "That is a redaction placeholder, not a key. Vercel never returns a Sensitive variable; copy the staging key from the Supabase dashboard instead.",
    };
  }
  if (value.includes(PRODUCTION_PROJECT_REF)) return { ok: false, reason: "Refusing: that key names the PRODUCTION project." };
  const ref = projectRefFromJwtKey(value);
  if (ref === PRODUCTION_PROJECT_REF) return { ok: false, reason: "Refusing: that key belongs to the PRODUCTION project." };
  if (ref && ref !== STAGING_PROJECT_REF) {
    return { ok: false, reason: `Refusing: that key is for project ${ref}, not staging (${STAGING_PROJECT_REF}).` };
  }
  if (!ref && value.split(".").length === 3) {
    return { ok: false, reason: "Refusing: that looks like a JWT but carries no project ref." };
  }
  if (!ref && !value.startsWith("sb_secret_")) {
    return { ok: false, reason: "Refusing: that is neither a legacy service-role JWT nor an sb_secret_ key." };
  }
  return { ok: true, refInKey: ref };
}
