// Staging-only check of the REAL billing code: every Whop membership status
// through applyMembershipToProfile (lib/whop-sync.ts), against the STAGING
// database, on two throwaway profiles it creates and deletes.
//
//   npx vite-node --config vitest.config.ts scripts/staging-billing-check.ts
//
// The key: SUPABASE_SERVICE_ROLE_KEY, STAGING's, from the environment or
// from an untracked `.env.staging-admin.local` in the repo root (one line,
// `SUPABASE_SERVICE_ROLE_KEY=...`; every `.env*` file is git-ignored). Copy
// it from the Supabase dashboard (staging project → Settings → API keys).
// `vercel env pull` cannot give it to you: the variable is Sensitive, and
// Vercel returns the placeholder "[SENSITIVE]" instead.
//
// What it cannot touch: anything but staging. The URL is fixed in
// lib/staging-billing-target.ts (it is not an input), and the key is refused
// before any client exists if it names or belongs to another project.
// It never prints the key.
//
// What it does: creates `fake-billing-check-player@example.com` and
// `fake-billing-check-family@example.com` (no usable password), runs each
// case below from a known starting tier, reads the row back, prints PASS or
// FAIL, and deletes both accounts whatever happened. Exit code 1 on any
// FAIL or leftover row.
//
// STATUS (2026-11-29): written and type-checked; its guard is unit-tested;
// it has NOT been run, because no staging key was available. Treat the
// first run as a test of this script as well as of the billing code.

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../lib/db/database.types";
import { applyMembershipToProfile } from "../lib/whop-sync";
import { checkStagingServiceKey, STAGING_SUPABASE_URL } from "../lib/staging-billing-target";

type Admin = SupabaseClient<Database>;
type Tier = "free" | "player" | "family";

const FAKE_PREFIX = "fake-billing-check-";
const KEY_FILE = ".env.staging-admin.local";

// Plan ids only this script uses, so tierForPlanId resolves them without any
// real Whop configuration.
const PLAN = { player: "plan_staging_check_player", family: "plan_staging_check_family" } as const;
process.env.WHOP_PLAN_PLAYER_MONTHLY = PLAN.player;
process.env.WHOP_PLAN_FAMILY_MONTHLY = PLAN.family;

function readKey(): string | null {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) return process.env.SUPABASE_SERVICE_ROLE_KEY;
  const file = resolve(process.cwd(), KEY_FILE);
  if (!existsSync(file)) return null;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = /^SUPABASE_SERVICE_ROLE_KEY=(.*)$/.exec(line.trim());
    if (m) return m[1].replace(/^["']|["']$/g, "");
  }
  return null;
}

async function removeFakeUsers(admin: Admin): Promise<number> {
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) throw new Error(`could not list staging users: ${error.message}`);
  const mine = data.users.filter((u) => (u.email ?? "").startsWith(FAKE_PREFIX) && (u.email ?? "").endsWith("@example.com"));
  for (const u of mine) {
    // profiles.id references auth.users ON DELETE CASCADE.
    const del = await admin.auth.admin.deleteUser(u.id);
    if (del.error) throw new Error(`could not delete ${u.email}: ${del.error.message}`);
  }
  return mine.length;
}

async function createFake(admin: Admin, which: "player" | "family"): Promise<string> {
  const email = `${FAKE_PREFIX}${which}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (error || !data.user) throw new Error(`could not create ${email}: ${error?.message ?? "no user returned"}`);
  const { error: insertError } = await admin
    .from("profiles")
    .upsert({ id: data.user.id, email, name: `Fake Billing ${which}`, role: "player", birth_year: 1990, subscription_tier: "free" } as never);
  if (insertError) throw new Error(`could not create the profile for ${email}: ${insertError.message}`);
  return data.user.id;
}

async function setState(admin: Admin, id: string, tier: Tier, membershipId: string | null): Promise<void> {
  const { error } = await admin.from("profiles").update({ subscription_tier: tier, whop_membership_id: membershipId }).eq("id", id);
  if (error) throw new Error(`could not set the starting state: ${error.message}`);
}

async function readTier(admin: Admin, id: string): Promise<Tier> {
  const { data, error } = await admin.from("profiles").select("subscription_tier").eq("id", id).single();
  if (error) throw new Error(`could not read the profile back: ${error.message}`);
  return data.subscription_tier as Tier;
}

interface Case {
  name: string;
  who: "player" | "family";
  /** Starting tier and membership on record. */
  start: { tier: Tier; membership: string | null };
  /** The membership the event is about, its status and (optionally) period end. */
  event: { membership: string; plan: string | null; status: string; periodEnd?: string | null };
  expect: Tier;
  /** Which shipped change this case proves, if any. */
  proves?: string;
}

const NOW = new Date();
const PAST = new Date(NOW.getTime() - 14 * 24 * 3600 * 1000).toISOString();
const FUTURE = new Date(NOW.getTime() + 14 * 24 * 3600 * 1000).toISOString();

function casesFor(who: "player" | "family"): Case[] {
  const tier: Tier = who;
  const plan = PLAN[who];
  const paying = { tier, membership: "mem_check_1" };
  return [
    { name: "active (first payment)", who, start: { tier: "free", membership: null }, event: { membership: "mem_check_1", plan, status: "active" }, expect: tier },
    { name: "active (renewal, same membership)", who, start: paying, event: { membership: "mem_check_1", plan, status: "active" }, expect: tier },
    { name: "canceling, period end ahead", who, start: paying, event: { membership: "mem_check_1", plan, status: "canceling", periodEnd: FUTURE }, expect: tier, proves: "PR #79: canceling keeps the paid tier" },
    { name: "canceling, no period end given", who, start: paying, event: { membership: "mem_check_1", plan, status: "canceling", periodEnd: null }, expect: tier, proves: "PR #79 / #80: never cut off on a missing date" },
    { name: "canceling, period end passed", who, start: paying, event: { membership: "mem_check_1", plan, status: "canceling", periodEnd: PAST }, expect: "free", proves: "PR #80: the period-end safety net" },
    { name: "canceled", who, start: paying, event: { membership: "mem_check_1", plan, status: "canceled" }, expect: "free" },
    { name: "expired", who, start: paying, event: { membership: "mem_check_1", plan, status: "expired" }, expect: "free" },
    { name: "past_due", who, start: paying, event: { membership: "mem_check_1", plan, status: "past_due" }, expect: "free" },
    { name: "canceled, but for a membership they already left", who, start: paying, event: { membership: "mem_check_old", plan, status: "canceled" }, expect: tier, proves: "never downgrade on someone else's or an old membership" },
    { name: "canceling past its end, but an old membership", who, start: paying, event: { membership: "mem_check_old", plan, status: "canceling", periodEnd: PAST }, expect: tier, proves: "PR #80 stays scoped to the membership on record" },
    { name: "active on a plan we cannot identify", who, start: paying, event: { membership: "mem_check_1", plan: "plan_not_ours", status: "active" }, expect: tier, proves: "an unknown plan revokes nothing" },
  ];
}

async function main(): Promise<number> {
  const key = readKey();
  const check = checkStagingServiceKey(key);
  if (!check.ok || !key) {
    console.error(check.ok ? "No key." : check.reason);
    console.error(`Put STAGING's service-role key in ${KEY_FILE} (one line: SUPABASE_SERVICE_ROLE_KEY=...).`);
    return 2;
  }
  console.log(
    `Target: ${STAGING_SUPABASE_URL} (staging). Project ref read from the key: ${check.refInKey ?? "none (sb_secret_ key; the fixed URL decides)"}.`
  );
  const admin = createClient<Database>(STAGING_SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });

  // A key for another project fails here, before anything is written.
  const probe = await admin.from("profiles").select("id", { count: "exact", head: true });
  if (probe.error) {
    console.error(`Staging refused this key (${probe.error.message}). Nothing was written.`);
    return 2;
  }

  let failed = 0;
  const rows: string[] = [];
  try {
    const stale = await removeFakeUsers(admin);
    if (stale > 0) console.log(`Removed ${stale} leftover fake account(s) from an earlier run.`);
    const ids = { player: await createFake(admin, "player"), family: await createFake(admin, "family") };

    for (const who of ["player", "family"] as const) {
      for (const c of casesFor(who)) {
        await setState(admin, ids[who], c.start.tier, c.start.membership);
        const outcome = await applyMembershipToProfile(admin, {
          supabaseUserId: ids[who],
          membershipId: c.event.membership,
          planId: c.event.plan,
          status: c.event.status,
          periodEnd: c.event.periodEnd,
          now: NOW,
        });
        const got = await readTier(admin, ids[who]);
        const ok = got === c.expect;
        if (!ok) failed++;
        rows.push(
          `${ok ? "PASS" : "FAIL"}  ${who.padEnd(6)}  ${c.name.padEnd(50)}  ${c.start.tier} → ${got} (expected ${c.expect}; ${outcome.reason})${c.proves ? `  [${c.proves}]` : ""}`
        );
      }
    }
  } finally {
    const removed = await removeFakeUsers(admin);
    console.log(`Cleaned up ${removed} fake account(s).`);
  }

  console.log(rows.join("\n"));
  const left = await admin.from("profiles").select("id", { count: "exact", head: true }).like("email", `${FAKE_PREFIX}%`);
  const leftover = left.count ?? 0;
  if (leftover > 0) console.error(`${leftover} fake profile row(s) are still on staging: remove them by hand.`);
  console.log(failed === 0 && leftover === 0 ? `All ${rows.length} cases passed.` : `${failed} of ${rows.length} cases FAILED.`);
  return failed === 0 && leftover === 0 ? 0 : 1;
}

main()
  .then((code) => process.exit(code))
  .catch((e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  });
