import { describe, expect, it } from "vitest";
import { assertAuthBypassEnvironment } from "@/lib/auth/e2e-bypass";
import { getSupabaseCookieOptions } from "@/lib/supabase/cookie-options";
import { SECURITY_HEADERS } from "@/lib/security/headers";

describe("Phase 16-B application security controls", () => {
  it("fails closed when the E2E identity bypass is configured on Vercel", () => {
    expect(() => assertAuthBypassEnvironment("1", "true")).toThrow(
      "E2E_AUTH_BYPASS must never be configured on Vercel.",
    );
    expect(() => assertAuthBypassEnvironment("1", "false")).toThrow();
    expect(() => assertAuthBypassEnvironment("1", undefined)).not.toThrow();
    expect(() => assertAuthBypassEnvironment(undefined, "true")).not.toThrow();
  });

  it("sets HttpOnly, SameSite=Lax and deployment-appropriate Secure cookies", () => {
    expect(getSupabaseCookieOptions(false)).toEqual({
      path: "/",
      sameSite: "lax",
      httpOnly: true,
      secure: false,
    });
    expect(getSupabaseCookieOptions(true)).toEqual({
      path: "/",
      sameSite: "lax",
      httpOnly: true,
      secure: true,
    });
  });

  it("publishes all required browser security headers", () => {
    const headers = Object.fromEntries(
      SECURITY_HEADERS.map(({ key, value }) => [key.toLowerCase(), value]),
    );
    expect(headers["content-security-policy"]).toContain(
      "frame-ancestors 'none'",
    );
    expect(headers["strict-transport-security"]).toContain("max-age=");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["x-content-type-options"]).toBe("nosniff");
  });
});
