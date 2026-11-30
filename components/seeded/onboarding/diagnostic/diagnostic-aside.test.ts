import { describe, expect, it } from "vitest";
import { typedUtr } from "./diagnostic-aside";

// D6 (Niran, 2026-11-30): every player rating prints two decimals, the
// "Your profile so far" echo of a typed rating included.
describe("typedUtr", () => {
  it("prints a usable rating at two decimals", () => {
    expect(typedUtr("8.2")).toBe("8.20");
    expect(typedUtr(" 12 ")).toBe("12.00");
    expect(typedUtr("9.45")).toBe("9.45");
  });
  it("echoes anything else as typed, and a dash for nothing", () => {
    expect(typedUtr("")).toBe("—");
    expect(typedUtr("25")).toBe("25");
    expect(typedUtr("8.2x")).toBe("8.2x");
  });
});
