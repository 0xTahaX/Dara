import { describe, expect, it } from "vitest";
import { getTodayIso } from "@/lib/format/today";

describe("getTodayIso in Asia/Tehran", () => {
  it("changes date at Tehran midnight, including the year boundary", () => {
    expect(getTodayIso(new Date("2026-12-31T20:29:59.999Z"))).toBe(
      "2026-12-31",
    );
    expect(getTodayIso(new Date("2026-12-31T20:30:00.000Z"))).toBe(
      "2027-01-01",
    );
  });

  it("accepts a deterministic instant and rejects invalid dates", () => {
    expect(getTodayIso(new Date("2025-03-20T00:00:00.000Z"))).toBe(
      "2025-03-20",
    );
    expect(() => getTodayIso(new Date(Number.NaN))).toThrow("Invalid date");
  });
});
