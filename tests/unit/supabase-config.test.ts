import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getSupabasePublicConfig,
  isSupabaseConfigured,
} from "@/lib/supabase/config";

afterEach(() => vi.unstubAllEnvs());

describe("public Supabase configuration", () => {
  it("does not configure clients when URL or key is missing", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    expect(getSupabasePublicConfig()).toBeNull();
    expect(isSupabaseConfigured()).toBe(false);
  });

  it("refuses a URL with a path instead of silently stripping it", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.example.test/path");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "public-key");
    expect(getSupabasePublicConfig()).toBeNull();
  });

  it("prefers the publishable key and falls back to the public anon key", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.example.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", " publishable ");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "legacy");
    expect(getSupabasePublicConfig()).toEqual({
      url: "https://project.example.test",
      key: "publishable",
    });
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    expect(getSupabasePublicConfig()?.key).toBe("legacy");
  });
});
