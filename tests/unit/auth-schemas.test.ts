import { describe, expect, it } from "vitest";
import {
  forgotPasswordSchema,
  loginSchema,
  profileNameSchema,
  resetPasswordSchema,
  signupSchema,
} from "@/lib/auth/schemas";

describe("server auth schemas", () => {
  it("accepts and normalizes valid email, and rejects malformed email", () => {
    expect(
      loginSchema.parse({ email: " Person@Example.test ", password: "secret" })
        .email,
    ).toBe("person@example.test");
    expect(
      forgotPasswordSchema.safeParse({ email: "not-an-email" }).success,
    ).toBe(false);
  });

  it("requires an eight-character password different from the email", () => {
    expect(
      signupSchema.safeParse({
        fullName: "نام کامل",
        email: "a@example.test",
        password: "short",
        passwordConfirmation: "short",
      }).success,
    ).toBe(false);
    expect(
      signupSchema.safeParse({
        fullName: "نام کامل",
        email: "person@example.test",
        password: "person@example.test",
        passwordConfirmation: "person@example.test",
      }).success,
    ).toBe(false);
    expect(
      signupSchema.safeParse({
        fullName: "نام کامل",
        email: "person@example.test",
        password: "StrongPass8",
        passwordConfirmation: "StrongPass8",
      }).success,
    ).toBe(true);
  });

  it("checks confirmation equality for signup and password reset", () => {
    expect(
      signupSchema.safeParse({
        fullName: "نام کامل",
        email: "a@example.test",
        password: "StrongPass8",
        passwordConfirmation: "different",
      }).success,
    ).toBe(false);
    expect(
      resetPasswordSchema.safeParse({
        email: "a@example.test",
        password: "StrongPass8",
        passwordConfirmation: "StrongPass8",
      }).success,
    ).toBe(true);
  });

  it("validates only profile columns that the authenticated grant allows", () => {
    expect(profileNameSchema.parse({ fullName: "  نام ویرایش‌شده  " })).toEqual(
      { fullName: "نام ویرایش‌شده" },
    );
  });
});
