import { afterEach, describe, expect, it, vi } from "vitest";
import { getSafeRedirectPath } from "@/lib/auth/redirect";
import { isE2eAuthBypassEnabled } from "@/lib/auth/e2e-bypass";
import { getProfileDisplayName, getUserInitials } from "@/lib/auth/profile";

const originalBypass = process.env.E2E_AUTH_BYPASS;
const originalVercel = process.env.VERCEL;

afterEach(() => {
  vi.unstubAllEnvs();
  if (originalBypass === undefined) delete process.env.E2E_AUTH_BYPASS;
  else process.env.E2E_AUTH_BYPASS = originalBypass;
  if (originalVercel === undefined) delete process.env.VERCEL;
  else process.env.VERCEL = originalVercel;
});

describe("safe post-auth redirects", () => {
  it.each([
    ["/dashboard", "/dashboard"],
    ["/reports?range=month", "/reports?range=month"],
    ["/profile#details", "/profile#details"],
    ["/%2F%2Fevil.example", "/dashboard"],
    ["/%252f%252fevil.example", "/dashboard"],
    ["/%25252f%25252fevil.example", "/dashboard"],
    ["/%2e%2e//evil.example", "/dashboard"],
    ["/%2e%2e%2f%2fevil.example", "/dashboard"],
    ["//evil.example/path", "/dashboard"],
    ["///evil.example", "/dashboard"],
    ["/\\\\evil.example", "/dashboard"],
    ["/%5c%5cevil.example", "/dashboard"],
    ["https://evil.example/steal", "/dashboard"],
    ["javascript:alert(1)", "/dashboard"],
    ["https%3A%2F%2Fevil.example", "/dashboard"],
    ["/%00evil", "/dashboard"],
    ["/\n//evil.example", "/dashboard"],
    [null, "/dashboard"],
    ["", "/dashboard"],
    ["/\u0025E0\u0025A4", "/dashboard"],
  ])("normalizes %s safely", (input, expected) => {
    expect(getSafeRedirectPath(input)).toBe(expected);
  });
});

describe("CI-only auth bypass guard", () => {
  it("is off by default and when the flag is missing", () => {
    delete process.env.E2E_AUTH_BYPASS;
    delete process.env.VERCEL;
    expect(isE2eAuthBypassEnabled()).toBe(false);
  });

  it("only activates for the exact true value", () => {
    delete process.env.VERCEL;
    vi.stubEnv("E2E_AUTH_BYPASS", "true");
    expect(isE2eAuthBypassEnabled()).toBe(true);
    vi.stubEnv("E2E_AUTH_BYPASS", "1");
    expect(isE2eAuthBypassEnabled()).toBe(false);
  });

  it("fails closed whenever the bypass is set on Vercel", () => {
    vi.stubEnv("E2E_AUTH_BYPASS", "true");
    vi.stubEnv("VERCEL", "1");
    expect(() => isE2eAuthBypassEnabled()).toThrow(
      "E2E_AUTH_BYPASS must never be configured on Vercel.",
    );
  });
});

describe("profile identity display", () => {
  it("prefers a stored name and falls back to email local part", () => {
    expect(
      getProfileDisplayName({ display_name: "  نیلوفر  " }, "n@example.test"),
    ).toBe("نیلوفر");
    expect(getProfileDisplayName(null, "niloofar@example.test")).toBe(
      "niloofar",
    );
    expect(getProfileDisplayName({ display_name: " " }, null)).toBe("کاربر");
    expect(getUserInitials("نیلوفر احمدی")).toBe("نا");
  });
});
