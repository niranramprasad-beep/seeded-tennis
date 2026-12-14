// Contrast audit: every piece of visible text on the main pages, measured
// in a real browser against the background actually behind it, in light and
// dark, on a phone and a desktop. WCAG 2.1 AA: 4.5:1, or 3:1 for large text
// (24px and up, or 18.66px and up in bold). Checked with this script, not by
// eye (docs/LAYOUT_RULES.md §10).
//
//   node scripts/contrast-audit.mjs            # public pages
//   AUDIT_STATE=<playwright storage state>     # adds the signed-in pages
//   AUDIT_BASE=http://localhost:3110           # default; a LOCAL server on STAGING
//   AUDIT_JSON=<file>                          # also write the result as JSON
//   AUDIT_MIN=5                                # a stricter bar, to prove the script can fail
//
// Prints one line per failing colour pair (worst first) with a sample of the
// text, and exits 1 when there is any. Disabled controls and text hidden
// from everyone (aria-hidden, zero opacity) are skipped: WCAG exempts them.

import { chromium } from "playwright-core";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.AUDIT_BASE ?? "http://localhost:3110";
const STATE = process.env.AUDIT_STATE && existsSync(process.env.AUDIT_STATE) ? process.env.AUDIT_STATE : undefined;
const CHROME =
  process.env.AUDIT_CHROME ??
  join(process.env.HOME ?? "", "Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell");

const PUBLIC = ["/", "/schools", "/schools/arizona-state-university-men", "/schools/elmhurst-university-men", "/methodology", "/pricing", "/parents", "/onboarding", "/login", "/sample-report", "/tournament-fit"];
const APP = ["/today", "/plan", "/schools", "/outreach", "/events", "/settings"];
// A visitor who has typed a rating, so fit labels, the scale and its notes are on the page.
const VISITOR = `try{sessionStorage.setItem("seeded.fitInputs", JSON.stringify({utr:"6.0",gender:"men",gradYear:2029}))}catch(e){}`;

function measure() {
  const parse = (c) => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const over = (top, under) => ({
    r: top.r * top.a + under.r * (1 - top.a),
    g: top.g * top.a + under.g * (1 - top.a),
    b: top.b * top.a + under.b * (1 - top.a),
    a: 1,
  });
  const lum = ({ r, g, b }) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const hex = ({ r, g, b }) => "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const pageBg = parse(getComputedStyle(document.body).backgroundColor) ?? { r: 255, g: 255, b: 255, a: 1 };
  const backgroundOf = (el) => {
    const layers = [];
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const bg = parse(getComputedStyle(n).backgroundColor);
      if (bg && bg.a > 0) {
        layers.push(bg);
        if (bg.a >= 1) break;
      }
    }
    let base = layers.length && layers[layers.length - 1].a >= 1 ? layers.pop() : { ...pageBg, a: 1 };
    for (const l of layers.reverse()) base = over(l, base);
    return base;
  };
  const out = [];
  let measured = 0;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    const text = t.nodeValue.replace(/\s+/g, " ").trim();
    if (text.length < 2) continue;
    const el = t.parentElement;
    if (!el || el.closest("[aria-hidden='true'], [disabled], [aria-disabled='true'], script, style, noscript, nextjs-portal, option")) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none") continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) continue;
    let opacity = 1;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) opacity *= +getComputedStyle(n).opacity;
    if (opacity < 0.05) continue;
    const fg0 = parse(cs.color);
    if (!fg0) continue;
    const bg = backgroundOf(el);
    const fg = over({ ...fg0, a: fg0.a * opacity }, bg);
    const size = parseFloat(cs.fontSize);
    const large = size >= 24 || (size >= 18.66 && +cs.fontWeight >= 700);
    const r = ratio(fg, bg);
    measured += 1;
    if (r < (window.__min ?? (large ? 3 : 4.5))) out.push({ fg: hex(fg), bg: hex(bg), ratio: Math.round(r * 100) / 100, size, large, text: text.slice(0, 50) });
  }
  return { out, measured };
}

const browser = await chromium.launch({ executablePath: CHROME });
const fails = new Map();
let checked = 0;
let texts = 0;
for (const colorScheme of ["light", "dark"]) {
  for (const width of [390, 1440]) {
    for (const [pages, storageState] of [[PUBLIC, undefined], ...(STATE ? [[APP, STATE]] : [])]) {
      const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme, storageState, reducedMotion: "reduce" });
      if (!storageState) await ctx.addInitScript(VISITOR);
      if (process.env.AUDIT_MIN) await ctx.addInitScript(`window.__min = ${+process.env.AUDIT_MIN}`);
      const page = await ctx.newPage();
      for (const path of pages) {
        await page.goto(BASE + path, { waitUntil: "networkidle", timeout: 120000 }).catch(() => {});
        await page.waitForTimeout(storageState || path.startsWith("/schools") ? 3500 : 1200);
        checked += 1;
        const result = await page.evaluate(measure);
        texts += result.measured;
        for (const f of result.out) {
          const key = `${colorScheme} ${f.fg} on ${f.bg}`;
          const seen = fails.get(key) ?? { ...f, mode: colorScheme, where: new Set() };
          seen.where.add(`${storageState ? "app:" : ""}${path}@${width}`);
          fails.set(key, seen);
        }
      }
      await ctx.close();
    }
  }
}
await browser.close();
const list = [...fails.values()].sort((a, b) => a.ratio - b.ratio).map((f) => ({ ...f, where: [...f.where] }));
for (const f of list) console.log(`${f.ratio.toFixed(2)}:1  ${f.mode}  ${f.fg} on ${f.bg}  ${f.size}px${f.large ? " (large)" : ""}  "${f.text}"  — ${f.where.slice(0, 4).join(", ")}${f.where.length > 4 ? ` +${f.where.length - 4}` : ""}`);
console.log(`${checked} page loads, ${texts} pieces of text measured (light and dark, 390 and 1440). ${list.length} failing colour pair${list.length === 1 ? "" : "s"}.`);
if (process.env.AUDIT_JSON) writeFileSync(process.env.AUDIT_JSON, JSON.stringify({ checked, texts, fails: list }, null, 1));
process.exit(list.length ? 1 : 0);
