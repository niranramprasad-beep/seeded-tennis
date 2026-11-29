import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkStagingServiceKey, STAGING_PROJECT_REF, STAGING_SUPABASE_URL } from "./staging-billing-target";

// The staging billing check writes subscription tiers with a service-role
// key. These pin that it can only ever be pointed at staging.

const PRODUCTION_REF = "tfpjssmhiptbwigarxpx";

/** A JWT-shaped key with the given payload. Not a real credential. */
function fakeJwt(payload: Record<string, unknown>): string {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64(payload)}.c2lnbmF0dXJl`;
}

describe("checkStagingServiceKey", () => {
  it("accepts a staging service-role JWT and reports the ref it read", () => {
    expect(checkStagingServiceKey(fakeJwt({ ref: STAGING_PROJECT_REF, role: "service_role" }))).toEqual({
      ok: true,
      refInKey: STAGING_PROJECT_REF,
    });
  });

  it("refuses a production key, however it is spelled", () => {
    const prod = checkStagingServiceKey(fakeJwt({ ref: PRODUCTION_REF, role: "service_role" }));
    expect(prod.ok).toBe(false);
    expect(checkStagingServiceKey(`sb_secret_${PRODUCTION_REF}_x`).ok).toBe(false);
  });

  it("refuses a key for any other project, a ref-less JWT, junk, and nothing", () => {
    expect(checkStagingServiceKey(fakeJwt({ ref: "aaaaaaaaaaaaaaaaaaaa" })).ok).toBe(false);
    expect(checkStagingServiceKey(fakeJwt({ role: "service_role" })).ok).toBe(false);
    expect(checkStagingServiceKey("hunter2").ok).toBe(false);
    expect(checkStagingServiceKey("").ok).toBe(false);
    expect(checkStagingServiceKey(null).ok).toBe(false);
  });

  it("refuses Vercel's redaction placeholder and says where the key really comes from", () => {
    const out = checkStagingServiceKey("[SENSITIVE]");
    expect(out.ok).toBe(false);
    expect(out.ok === false && out.reason).toContain("Supabase dashboard");
  });

  it("accepts an sb_secret_ key (no ref inside): the fixed staging URL is what protects it", () => {
    expect(checkStagingServiceKey("sb_secret_abcdefghijklmnopqrstuvwx")).toEqual({ ok: true, refInKey: null });
  });

  it("never puts the key in a refusal", () => {
    const key = fakeJwt({ ref: PRODUCTION_REF });
    const out = checkStagingServiceKey(key);
    expect(out.ok === false && out.reason.includes(key)).toBe(false);
  });
});

describe("scripts/staging-billing-check.ts", () => {
  const src = readFileSync("scripts/staging-billing-check.ts", "utf8");

  it("talks to the fixed staging URL only, and checks the key before creating a client", () => {
    expect(STAGING_SUPABASE_URL).toBe(`https://${STAGING_PROJECT_REF}.supabase.co`);
    expect(src).toContain("createClient<Database>(STAGING_SUPABASE_URL, key");
    // No URL is read from the environment or the command line.
    expect(src.includes("NEXT_PUBLIC_SUPABASE_URL")).toBe(false);
    expect(src.includes("process.env.SUPABASE_URL")).toBe(false);
    expect(src.indexOf("checkStagingServiceKey(")).toBeLessThan(src.indexOf("createClient<Database>("));
  });

  it("runs the real billing function, not a copy of it", () => {
    expect(src).toContain('import { applyMembershipToProfile } from "../lib/whop-sync"');
  });

  it("only ever creates and deletes its own clearly-fake accounts, and always cleans up", () => {
    expect(src).toContain('const FAKE_PREFIX = "fake-billing-check-"');
    expect(src).toContain("@example.com");
    expect(src).toContain("} finally {");
    expect(src).toContain("await removeFakeUsers(admin)");
  });

  it("never prints the key", () => {
    expect(src.includes("console.log(key")).toBe(false);
    expect(src.includes("${key}")).toBe(false);
  });
});
