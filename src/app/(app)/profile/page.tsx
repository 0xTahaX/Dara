import { redirect } from "next/navigation";
import { ProfilePageClient } from "@/features/profile/profile-page-client";
import { getAuthenticatedContext } from "@/lib/auth/server-user";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const { appUser, profile } = await getAuthenticatedContext();
  if (!appUser) redirect("/login?next=%2Fprofile");
  return (
    <ProfilePageClient
      profile={{
        fullName: appUser.name,
        email: appUser.email,
        role: appUser.role,
        locale: profile?.locale ?? "fa-IR",
        timezone: profile?.timezone ?? "Asia/Tehran",
        baseCurrencyCode: profile?.base_currency_code ?? "IRT",
      }}
    />
  );
}
