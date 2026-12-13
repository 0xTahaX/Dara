import { describe, expect, it } from "vitest";
import {
  getProfileInitials,
  validateProfileInput,
} from "@/features/profile/selectors";
import type { Profile } from "@/features/profile/types";

const profile: Profile = {
  fullName: "علی رضایی",
  email: "ali.sample@example.test",
  phone: "۰۹۱۲۰۰۰۰۰۰۰۰",
  role: "کاربر نمونه",
};

describe("profile selectors", () => {
  it("derives initials and validates required names and Persian phone input", () => {
    expect(getProfileInitials(profile)).toBe("عر");
    expect(
      validateProfileInput({ fullName: "نام نمونه", phone: "۰۹۱۲۰۰۰۰۰۰۰۰" }),
    ).toEqual({
      fullName: "نام نمونه",
      phone: "۰۹۱۲۰۰۰۰۰۰۰۰",
    });
  });

  it("returns Persian validation errors for missing names and malformed phones", () => {
    expect(() =>
      validateProfileInput({ fullName: "  ", phone: "09120000000" }),
    ).toThrow("نام و نام خانوادگی");
    expect(() =>
      validateProfileInput({ fullName: "نام نمونه", phone: "abc" }),
    ).toThrow("شمارهٔ تلفن");
  });
});
