import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loginAction, signupAction } from "@/app/actions/auth";

vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(),
}));
vi.mock("@/lib/auth/server-user", () => ({ getVerifiedAuthUser: vi.fn() }));

const mockedClient = vi.mocked(createSupabaseServerClient);
const mockedRedirect = vi.mocked(redirect);

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

function makeClient({
  signInWithPassword = vi.fn().mockResolvedValue({ error: null }),
  signUp = vi.fn().mockResolvedValue({
    data: { session: null, user: { id: "auth-user" } },
    error: null,
  }),
  update = vi
    .fn()
    .mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
}: {
  signInWithPassword?: ReturnType<typeof vi.fn>;
  signUp?: ReturnType<typeof vi.fn>;
  update?: ReturnType<typeof vi.fn>;
} = {}) {
  return {
    auth: { signInWithPassword, signUp },
    from: vi.fn(() => ({ update })),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://dara.example");
});

afterEach(() => vi.unstubAllEnvs());

describe("auth server actions with mocked Supabase", () => {
  it("validates credentials, signs in, and redirects only to a safe path", async () => {
    const client = makeClient();
    mockedClient.mockResolvedValue(client as never);
    const result = await loginAction(
      undefined,
      form({
        email: "person@example.test",
        password: "any-password",
        next: "//evil.example",
      }),
    );
    expect(result).toBeUndefined();
    expect(client.auth.signInWithPassword).toHaveBeenCalledWith({
      email: "person@example.test",
      password: "any-password",
    });
    expect(mockedRedirect).toHaveBeenCalledWith("/dashboard");
  });

  it("maps login credential failures to the generic Persian response", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockedClient.mockResolvedValue(
      makeClient({
        signInWithPassword: vi.fn().mockResolvedValue({
          error: {
            code: "invalid_credentials",
            message: "sensitive provider detail",
          },
        }),
      }) as never,
    );
    const result = await loginAction(
      undefined,
      form({ email: "person@example.test", password: "bad-password" }),
    );
    expect(result).toEqual({
      kind: "auth-error",
      message: "ایمیل یا رمز عبور اشتباه است.",
    });
    expect(JSON.stringify(result)).not.toContain("sensitive provider detail");
    expect(warn).toHaveBeenCalledWith(
      "Auth action failed",
      { action: "login", code: "invalid_credentials", status: null, name: null },
    );
    expect(mockedRedirect).not.toHaveBeenCalled();
  });

  it("handles confirmation-enabled signup without a session", async () => {
    const client = makeClient();
    mockedClient.mockResolvedValue(client as never);
    const result = await signupAction(
      undefined,
      form({
        fullName: "نام کامل",
        email: "person@example.test",
        password: "StrongPass8",
        passwordConfirmation: "StrongPass8",
      }),
    );
    expect(result).toEqual({
      kind: "confirmation",
      message: "ایمیل خود را بررسی کنید و پیوند تأیید را باز کنید.",
    });
    expect(client.auth.signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "person@example.test",
        options: expect.objectContaining({
          emailRedirectTo:
            "https://dara.example/auth/callback?next=%2Fdashboard",
        }),
      }),
    );
    expect(mockedRedirect).not.toHaveBeenCalled();
  });

  it("handles confirmation-disabled signup with a returned session", async () => {
    const update = vi
      .fn()
      .mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) });
    const client = makeClient({
      signUp: vi.fn().mockResolvedValue({
        data: { session: {}, user: { id: "auth-user" } },
        error: null,
      }),
      update,
    });
    mockedClient.mockResolvedValue(client as never);
    await signupAction(
      undefined,
      form({
        fullName: "نام کامل",
        email: "person@example.test",
        password: "StrongPass8",
        passwordConfirmation: "StrongPass8",
      }),
    );
    expect(update).toHaveBeenCalledWith({ display_name: "نام کامل" });
    expect(mockedRedirect).toHaveBeenCalledWith("/dashboard");
  });
});
