export type ProfileIdentity =
  | {
      display_name?: string | null;
    }
  | null
  | undefined;

// Uses the stored name first and the email local part as the stable fallback.
export function getProfileDisplayName(
  profile: ProfileIdentity,
  email: string | null | undefined,
) {
  const storedName = profile?.display_name?.trim();
  if (storedName) return storedName;
  const localPart = email?.split("@", 1)[0]?.trim();
  return localPart || "کاربر";
}

export function getUserInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("") || "ک"
  );
}
