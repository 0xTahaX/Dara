import { describe, expect, it } from "vitest";
import {
  getProfileInitials,
  validateProfileInput,
} from "@/features/profile/selectors";
import type { Profile } from "@/features/profile/types";

const profile: Profile = {
  fullName: "علی رضایی",
  email: "ali@example.test",
  role: "حساب شخصی",
  locale: "fa-IR",
  timezone: "Asia/Tehran",
  baseCurrencyCode: "IRT",
};

describe("profile selectors", () => {
  it("derives initials and validates only the writable display name", () => {
    expect(getProfileInitials(profile)).toBe("عر");
    expect(validateProfileInput({ fullName: "نام نمونه" })).toEqual({
      fullName: "نام نمونه",
    });
  });

  it("returns Persian errors for empty or overlong names", () => {
    expect(() => validateProfileInput({ fullName: " " })).toThrow("نام");
    expect(() => validateProfileInput({ fullName: "نام".repeat(80) })).toThrow(
      "نام",
    );
  });
});
