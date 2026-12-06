import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// The production CSP must upgrade insecure requests. SEEDED_LOCAL_HTTP_AUDIT
// exists only so WebKit can audit a production build over plain
// http://localhost (it applies the directive to localhost; Chromium and
// Firefox do not). Nothing that configures a deployment may set it.
const ROOT = join(__dirname, "..");

describe("Content-Security-Policy", () => {
  it("keeps upgrade-insecure-requests in a production build", async () => {
    const prev = { env: process.env.NODE_ENV, audit: process.env.SEEDED_LOCAL_HTTP_AUDIT };
    delete process.env.SEEDED_LOCAL_HTTP_AUDIT;
    const mod = await import("../next.config.mjs?prod=" + Date.now());
    const config = mod.default;
    const all = await config.headers();
    const csp = all
      .flatMap((h: { headers: { key: string; value: string }[] }) => h.headers)
      .find((h: { key: string }) => h.key.toLowerCase() === "content-security-policy");
    expect(csp?.value).toContain("upgrade-insecure-requests");
    if (prev.audit !== undefined) process.env.SEEDED_LOCAL_HTTP_AUDIT = prev.audit;
  });

  it("no deployment config sets the local audit switch", () => {
    const candidates = ["vercel.json", "vercel.ts", ".env.example", ".env.local.example", "package.json"]
      .concat(readdirSync(join(ROOT, ".github", "workflows")).map((f) => join(".github", "workflows", f)));
    for (const f of candidates) {
      let src = "";
      try {
        src = readFileSync(join(ROOT, f), "utf8");
      } catch {
        continue;
      }
      expect(src, f).not.toMatch(/SEEDED_LOCAL_HTTP_AUDIT/);
    }
  });
});

describe("the Vercel toolbar (vercel.live) is allowed, and nothing else new", () => {
  // Vercel adds its toolbar to every page for a signed-in member of the
  // project's team; the CSP blocked it and logged an error on every page
  // (TODO 2026-11-30, fixed 2026-12-05). frame-ancestors stays 'none'.
  it("each directive the toolbar needs names vercel.live, and only Vercel's hosts were added", async () => {
    const mod = await import("../next.config.mjs?toolbar=" + Date.now());
    const headers = await mod.default.headers();
    const csp: string = headers.flatMap((h: { headers: { key: string; value: string }[] }) => h.headers).find((h: { key: string }) => h.key === "Content-Security-Policy").value;
    const directive = (name: string) => csp.split("; ").find((d) => d.startsWith(name + " ")) ?? "";
    for (const name of ["script-src", "connect-src", "img-src", "frame-src", "style-src", "font-src"]) {
      expect(directive(name), name).toContain("https://vercel.live");
    }
    expect(directive("frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(directive("frame-src")).toBe("frame-src 'self' https://vercel.live");
    expect(directive("default-src")).toBe("default-src 'self'");
  });
});
