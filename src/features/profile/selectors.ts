import { profileNameSchema } from "@/lib/auth/schemas";
import type { Profile, ProfileFormValues } from "./types";

export const profileFormSchema = profileNameSchema;

// Derives Persian initials from the authenticated display name.
export function getProfileInitials(profile: Profile) {
  return profile.fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("");
}

export function validateProfileInput(input: unknown): ProfileFormValues {
  return profileFormSchema.parse(input);
}
