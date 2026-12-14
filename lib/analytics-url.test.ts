import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { analyticsUrl, withoutQuery } from "./analytics-url";

describe("what the Vercel analytics scripts are told about a page (Niran, 2026-12-13)", () => {
  it("is the origin and the path: no query string, no fragment", () => {
    expect(analyticsUrl("https://seededtennis.com/schools?utr=6.0&gradYear=2029&gender=men&fit=stretch")).toBe("https://seededtennis.com/schools");
    expect(analyticsUrl("https://seededtennis.com/onboarding?utr=9.4#x")).toBe("https://seededtennis.com/onboarding");
    expect(analyticsUrl("https://seededtennis.com/")).toBe("https://seededtennis.com/");
    expect(analyticsUrl("/schools/stanford-m?compare=a")).toBe("/schools/stanford-m");
    expect(analyticsUrl("not a url#frag")).toBe("not a url");
  });

  it("beforeSend keeps every other field of the event", () => {
    const event = { type: "pageview" as const, url: "https://seededtennis.com/schools?utr=6.0" };
    expect(withoutQuery(event)).toEqual({ type: "pageview", url: "https://seededtennis.com/schools" });
    expect(event.url).toContain("utr=6.0"); // the caller's object is not changed
  });

  it("both scripts are mounted only through the wrapper that passes beforeSend", () => {
    const layout = readFileSync(join("app", "layout.tsx"), "utf8");
    expect(layout).toMatch(/<VercelAnalytics \/>/);
    expect(layout).not.toMatch(/@vercel\/analytics|@vercel\/speed-insights|<Analytics|<SpeedInsights/);
    const wrapper = readFileSync(join("components", "shared", "vercel-analytics.tsx"), "utf8");
    expect(wrapper).toMatch(/<Analytics beforeSend=\{withoutQuery\} \/>/);
    expect(wrapper).toMatch(/<SpeedInsights beforeSend=\{withoutQuery\} \/>/);
    // No other file mounts either script.
    let hits: string[] = [];
    try {
      hits = execFileSync("grep", ["-rlE", "@vercel/(analytics|speed-insights)", "app", "components"], { encoding: "utf8" }).trim().split("\n").filter(Boolean);
    } catch {
      // grep exits 1 when nothing matches.
    }
    expect(hits).toEqual([join("components", "shared", "vercel-analytics.tsx")]);
  });
});
