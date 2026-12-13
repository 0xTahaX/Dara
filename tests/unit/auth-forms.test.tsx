// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LoginForm, SignupForm } from "@/features/auth/auth-forms";
import type { AuthServerAction } from "@/lib/auth/action-state";

afterEach(() => cleanup());

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe("auth form components", () => {
  it("disables login while pending and shows a generic provider failure", async () => {
    const user = userEvent.setup();
    const result = deferred<{ kind: "auth-error"; message: string }>();
    const action = vi.fn(() => result.promise) as unknown as AuthServerAction;
    render(<LoginForm nextPath="/dashboard" action={action} />);
    await user.type(screen.getByLabelText("ایمیل"), "nobody@example.test");
    await user.type(screen.getByLabelText("رمز عبور"), "wrong-password");
    const submit = screen.getByRole("button", { name: "ورود" });
    await user.click(submit);
    expect(
      screen.getByRole("button", { name: "در حال بررسی…" }),
    ).toBeDisabled();
    result.resolve({
      kind: "auth-error",
      message: "ایمیل یا رمز عبور اشتباه است.",
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "ایمیل یا رمز عبور اشتباه است.",
    );
  });

  it("renders the email-confirmation signup outcome", async () => {
    const user = userEvent.setup();
    const action = vi.fn(async () => ({
      kind: "confirmation" as const,
      message: "ایمیل خود را بررسی کنید و پیوند تأیید را باز کنید.",
    })) as unknown as AuthServerAction;
    render(<SignupForm action={action} />);
    await user.type(screen.getByLabelText("نام و نام خانوادگی"), "نام کامل");
    await user.type(screen.getByLabelText("ایمیل"), "person@example.test");
    await user.type(screen.getByLabelText("رمز عبور"), "StrongPass8");
    await user.type(screen.getByLabelText("تکرار رمز عبور"), "StrongPass8");
    await user.click(screen.getByRole("button", { name: "ساخت حساب" }));
    expect(await screen.findByText("ایمیل خود را بررسی کنید")).toBeVisible();
  });

  it("renders the immediate-session signup outcome", async () => {
    const user = userEvent.setup();
    const action = vi.fn(async () => ({
      kind: "success" as const,
      message: "حساب ساخته شد.",
    })) as unknown as AuthServerAction;
    render(<SignupForm action={action} />);
    await user.click(screen.getByRole("button", { name: "ساخت حساب" }));
    expect(await screen.findByText("حساب ساخته شد.")).toBeVisible();
  });
});
