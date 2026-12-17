import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  changePasswordAction,
  deleteAccountAction,
  loginAction,
  signOutOtherSessionsAction,
  signupAction,
} from "@/app/actions/auth";
import { getVerifiedAuthUser } from "@/lib/auth/server-user";

vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(),
}));
vi.mock("@/lib/auth/server-user", () => ({ getVerifiedAuthUser: vi.fn() }));

const mockedUser = vi.mocked(getVerifiedAuthUser);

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
  updateUser = vi.fn().mockResolvedValue({ error: null }),
  signOut = vi.fn().mockResolvedValue({ error: null }),
  rpc = vi.fn().mockResolvedValue({ error: null }),
}: {
  signInWithPassword?: ReturnType<typeof vi.fn>;
  signUp?: ReturnType<typeof vi.fn>;
  updateUser?: ReturnType<typeof vi.fn>;
  signOut?: ReturnType<typeof vi.fn>;
  rpc?: ReturnType<typeof vi.fn>;
} = {}) {
  return {
    auth: { signInWithPassword, signUp, updateUser, signOut },
    rpc,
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
    expect(warn).toHaveBeenCalledWith("Auth action failed", {
      action: "login",
      code: "invalid_credentials",
      status: null,
      name: null,
    });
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
    const rpc = vi.fn().mockResolvedValue({ error: null });
    const client = makeClient({
      signUp: vi.fn().mockResolvedValue({
        data: { session: {}, user: { id: "auth-user" } },
        error: null,
      }),
      rpc,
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
    expect(rpc).toHaveBeenCalledWith("update_my_profile_name", {
      p_display_name: "نام کامل",
    });
    expect(mockedRedirect).toHaveBeenCalledWith("/dashboard");
  });

  it("verifies the current password before updating it", async () => {
    mockedUser.mockResolvedValue({
      id: "auth-user",
      email: "person@example.test",
    } as never);
    const signInWithPassword = vi.fn().mockResolvedValue({
      data: { user: { id: "auth-user" } },
      error: null,
    });
    const updateUser = vi.fn().mockResolvedValue({ error: null });
    const client = makeClient({ signInWithPassword, updateUser });
    mockedClient.mockResolvedValue(client as never);

    const result = await changePasswordAction(
      undefined,
      form({
        currentPassword: "OldPass8",
        password: "NewPass9",
        passwordConfirmation: "NewPass9",
      }),
    );

    expect(signInWithPassword).toHaveBeenCalledWith({
      email: "person@example.test",
      password: "OldPass8",
    });
    expect(updateUser).toHaveBeenCalledWith({ password: "NewPass9" });
    expect(result).toEqual({ kind: "success", message: "رمز عبور تغییر کرد." });
  });

  it("does not update a password when current-password verification fails", async () => {
    mockedUser.mockResolvedValue({
      id: "auth-user",
      email: "person@example.test",
    } as never);
    const updateUser = vi.fn().mockResolvedValue({ error: null });
    mockedClient.mockResolvedValue(
      makeClient({
        signInWithPassword: vi.fn().mockResolvedValue({
          data: { user: null },
          error: { code: "invalid_credentials", message: "invalid" },
        }),
        updateUser,
      }) as never,
    );

    const result = await changePasswordAction(
      undefined,
      form({
        currentPassword: "WrongPass8",
        password: "NewPass9",
        passwordConfirmation: "NewPass9",
      }),
    );

    expect(updateUser).not.toHaveBeenCalled();
    expect(result).toMatchObject({ kind: "auth-error" });
  });

  it("signs out only other sessions", async () => {
    mockedUser.mockResolvedValue({
      id: "auth-user",
      email: "person@example.test",
    } as never);
    const signOut = vi.fn().mockResolvedValue({ error: null });
    mockedClient.mockResolvedValue(makeClient({ signOut }) as never);

    const result = await signOutOtherSessionsAction(undefined, form({}));

    expect(signOut).toHaveBeenCalledWith({ scope: "others" });
    expect(result).toMatchObject({ kind: "success" });
  });

  it("requires the authenticated email before calling account deletion", async () => {
    mockedUser.mockResolvedValue({
      id: "auth-user",
      email: "person@example.test",
    } as never);
    const rpc = vi.fn().mockResolvedValue({ error: null });
    const client = makeClient({ rpc });
    mockedClient.mockResolvedValue(client as never);

    const result = await deleteAccountAction(
      undefined,
      form({ confirmationEmail: "someone@example.test" }),
    );

    expect(rpc).not.toHaveBeenCalled();
    expect(result).toMatchObject({ kind: "validation" });
  });

  it("calls caller-scoped deletion, signs out locally, and redirects", async () => {
    mockedUser.mockResolvedValue({
      id: "auth-user",
      email: "person@example.test",
    } as never);
    const rpc = vi.fn().mockResolvedValue({ error: null });
    const signOut = vi.fn().mockResolvedValue({ error: null });
    mockedClient.mockResolvedValue(makeClient({ rpc, signOut }) as never);

    await deleteAccountAction(
      undefined,
      form({ confirmationEmail: "PERSON@example.test" }),
    );

    expect(rpc).toHaveBeenCalledWith("delete_my_account");
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(mockedRedirect).toHaveBeenCalledWith("/login?accountDeleted=1");
  });
});
