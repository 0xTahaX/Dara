// SAMPLE ONLY: the profile is local placeholder data until authentication exists.
import { currentUser } from "@/lib/mock/current-user";
import type { Profile } from "./types";

export const MOCK_PROFILE: Profile = {
  fullName: currentUser.name,
  email: currentUser.email,
  phone: currentUser.phone,
  role: currentUser.role,
};
