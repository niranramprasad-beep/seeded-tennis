// Design audit: one screenshot per page × signed-out/in × light/dark ×
// desktop (1440) / phone (375), plus a few layout measurements a person
// would otherwise eyeball (fonts in use, numbers without tabular figures,
// clipped text, table rows whose cells sit on different baselines).
//
//   node scripts/design-audit.mjs <label> [page-slug …]
//
// Writes to ~/seeded-evidence/design-revamp/<label>/ (AUDIT_OUT overrides):
// PNGs named <page>-<who>-<mode>-<width>.png and findings.json.
// Targets a LOCAL server pointed at STAGING (AUDIT_BASE, default :3102,
// the catalog-on dev config). Signed-in shots use disposable staging
// personas; the password is read from <evidence>/.persona-pass and never
// printed.

import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.AUDIT_BASE ?? "http://localhost:3102";
const LABEL = process.argv[2] ?? "before";
const ONLY = process.argv.slice(3);
const EVIDENCE = join(process.env.HOME ?? "", "seeded-evidence/design-revamp");
const OUT = process.env.AUDIT_OUT ?? join(EVIDENCE, LABEL);
const PASS_FILE = join(EVIDENCE, ".persona-pass");
const PASSWORD = existsSync(PASS_FILE) ? readFileSync(PASS_FILE, "utf8").trim() : null;
const SCHOOL = process.env.AUDIT_SCHOOL ?? "/schools/stanford-m";
const CHROME =
  process.env.AUDIT_CHROME ??
  join(
    process.env.HOME ?? "",
    "Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell"
  );

const PLAYER = process.env.AUDIT_PLAYER ?? "fake-persona-a@example.com";
const PARENT = "fake-persona-f@example.com";

// who: "out" = signed out, "player", "parent"
const PAGES = [
  { slug: "home", path: "/", who: ["out", "player"] },
  { slug: "pricing", path: "/pricing", who: ["out"] },
  { slug: "signup", path: "/signup", who: ["out"] },
  { slug: "diagnostic", path: "/onboarding", who: ["out"] },
  { slug: "today", path: "/today", who: ["player"] },
  { slug: "plan", path: "/plan", who: ["player"] },
  { slug: "schools", path: "/schools", who: ["out", "player"] },
  { slug: "school", path: SCHOOL, who: ["out", "player"] },
  { slug: "compare", path: "/schools", who: ["player"], compare: true },
  { slug: "events", path: "/events", who: ["player"] },
  { slug: "outreach", path: "/outreach", who: ["player"] },
  { slug: "tournament", path: "/tournament-fit", who: ["out", "player"] },
  { slug: "parent", path: "/family", who: ["parent"] },
  { slug: "settings", path: "/settings", who: ["player"] },
  { slug: "billing", path: "/settings/billing", who: ["player"] },
].filter((p) => ONLY.length === 0 || ONLY.includes(p.slug));

const MODES = (process.env.AUDIT_MODES ?? "light,dark").split(",");
const WIDTHS = (process.env.AUDIT_WIDTHS ?? "1440,375").split(",").map(Number);

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME });
const findings = [];
const sessions = new Map();

async function storageFor(who) {
  if (who === "out") return undefined;
  if (sessions.has(who)) return sessions.get(who);
  if (!PASSWORD) throw new Error("no persona password file");
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  // networkidle + a pause: before hydration the form submits as a plain GET.
  await page.goto(BASE + "/login", { waitUntil: "networkidle", timeout: 90000 });
  await page.waitForTimeout(2500);
  await page.fill('input[type="email"]', who === "parent" ? PARENT : PLAYER);
  await page.fill('input[type="password"]', PASSWORD);
  await Promise.all([
    page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }),
    page.click('button[type="submit"]'),
  ]);
  await page.waitForTimeout(1500);
  const state = await ctx.storageState();
  await ctx.close();
  sessions.set(who, state);
  return state;
}

async function measure(page) {
  return page.evaluate(() => {
    const vis = (el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none";
    };
    const leafText = [...document.querySelectorAll("body *")].filter(
      (el) => vis(el) && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
    );
    const fonts = {};
    const untabular = new Set();
    const clipped = [];
    for (const el of leafText) {
      const cs = getComputedStyle(el);
      const fam = cs.fontFamily.split(",")[0].replace(/["']/g, "").trim();
      fonts[fam] = (fonts[fam] ?? 0) + 1;
      const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
      if (/\d+\.\d\d\b|\$\d/.test(own) && !/tabular-nums/.test(cs.fontVariantNumeric) && untabular.size < 15)
        untabular.add(`${el.tagName.toLowerCase()}.${(el.className?.toString?.() ?? "").slice(0, 40)} "${own.slice(0, 30)}"`);
      if (
        (cs.overflow === "hidden" || cs.textOverflow === "ellipsis" || cs.overflowX === "hidden") &&
        el.scrollWidth > el.clientWidth + 1 &&
        clipped.length < 15
      )
        clipped.push(`"${own.slice(0, 30)}" ${el.scrollWidth}>${el.clientWidth}`);
    }
    const misaligned = [];
    for (const row of [...document.querySelectorAll("tr, [role=row]")].slice(0, 40)) {
      if (!vis(row)) continue;
      const tops = [...row.querySelectorAll("td, [role=cell], [role=gridcell]")]
        .filter(vis)
        .map((c) => {
          const first = [...c.querySelectorAll("*")].find((x) => vis(x) && x.textContent.trim()) ?? c;
          return Math.round(first.getBoundingClientRect().top);
        });
      if (tops.length > 1 && Math.max(...tops) - Math.min(...tops) > 6) misaligned.push(tops.join("/"));
    }
    return {
      fonts,
      untabular: [...untabular],
      clipped,
      misalignedRows: misaligned.slice(0, 8),
      hScroll: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
  });
}

// AUDIT_WHO=out for the live site: signed out only (personas are staging
// accounts; never sign in on production).
const WHO = process.env.AUDIT_WHO ? process.env.AUDIT_WHO.split(",") : null;

for (const p of PAGES) {
  for (const who of p.who.filter((w) => !WHO || WHO.includes(w))) {
    const storageState = await storageFor(who);
    for (const mode of MODES) {
      for (const width of WIDTHS) {
        const ctx = await browser.newContext({
          viewport: { width, height: width < 768 ? 812 : 900 },
          deviceScaleFactor: 1,
          colorScheme: mode,
          storageState,
        });
        await ctx.addInitScript((m) => {
          try {
            window.localStorage.setItem("seeded.mode", m);
            window.localStorage.setItem("seeded.mode.system", "0");
          } catch {}
        }, mode);
        const page = await ctx.newPage();
        const name = `${p.slug}-${who}-${mode}-${width}`;
        try {
          await page.goto(BASE + p.path, { waitUntil: "networkidle", timeout: 90000 });
          await page.waitForTimeout(Number(process.env.AUDIT_WAIT ?? 1200));
          if (p.compare) {
            const boxes = page.locator('input[type="checkbox"]:not([disabled])');
            const n = Math.min(await boxes.count(), 2);
            for (let i = 0; i < n; i++) await boxes.nth(i).check({ force: true }).catch(() => {});
            await page.getByRole("button", { name: /compare/i }).last().click().catch(() => {});
            await page.waitForTimeout(800);
          }
          const m = await measure(page);
          await page.screenshot({ path: join(OUT, name + ".png"), fullPage: true });
          findings.push({ name, url: page.url(), ...m });
          process.stdout.write(".");
        } catch (e) {
          findings.push({ name, error: String(e.message).slice(0, 200) });
          process.stdout.write("x");
        }
        await ctx.close();
      }
    }
  }
}

writeFileSync(join(OUT, "findings.json"), JSON.stringify(findings, null, 2));
await browser.close();
console.log(`\n${findings.length} shots → ${OUT}`);
