import { z } from "zod";
import type { Profile, ProfileFormValues } from "./types";

export const profileFormSchema = z.object({
  fullName: z.string().trim().min(1, "نام و نام خانوادگی را وارد کنید."),
  phone: z
    .string()
    .trim()
    .regex(
      /^[+\d۰-۹٠-٩][\d۰-۹٠-٩\s()-]{7,19}$/,
      "شمارهٔ تلفن را به‌شکل معتبر وارد کنید.",
    ),
});

// Derives Persian initials from the mock profile name for its avatar.
export function getProfileInitials(profile: Profile) {
  return profile.fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("");
}

// Validates profile edits without persisting or mutating the supplied record.
export function validateProfileInput(input: unknown): ProfileFormValues {
  return profileFormSchema.parse(input);
}
