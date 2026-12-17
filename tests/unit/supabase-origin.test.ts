import { describe, expect, it } from "vitest";
import { isSupabaseOrigin } from "@/lib/supabase/origin";
import { safeAuthLogFields } from "@/lib/auth/safe-auth-log";

describe("strict Supabase origin validation", () => {
  it.each([
    "https://project.supabase.co",
    "http://localhost",
    "http://localhost:54321",
  ])("accepts %s", (value) => expect(isSupabaseOrigin(value)).toBe(true));

  it.each([
    "http://project.supabase.co",
    "https://localhost/path",
    "https://project.supabase.co/",
    "https://project.supabase.co/path",
    "https://project.supabase.co?x=1",
    "https://project.supabase.co#fragment",
    " https://project.supabase.co",
    "https://user:secret@project.supabase.co",
    "not a URL",
  ])("rejects %s without normalizing it", (value) =>
    expect(isSupabaseOrigin(value)).toBe(false),
  );
});

describe("safe auth logging fields", () => {
  it("keeps only action, code, status, and name", () => {
    const error = Object.assign(new Error("private message"), {
      code: "invalid_credentials",
      status: 401,
      email: "private@example.test",
      password: "do-not-log",
    });
    expect(safeAuthLogFields("login", error)).toEqual({
      action: "login",
      code: "invalid_credentials",
      status: 401,
      name: "Error",
    });
    expect(JSON.stringify(safeAuthLogFields("login", error))).not.toMatch(
      /private|password|email|do-not-log/i,
    );
  });

  it("uses null for missing or invalid metadata", () => {
    expect(safeAuthLogFields("sign-out", "failure")).toEqual({
      action: "sign-out",
      code: null,
      status: null,
      name: null,
    });
  });
});
