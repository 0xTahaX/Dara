import { ProfilePageClient } from "@/features/profile/profile-page-client";
import { profileRepository } from "@/features/profile/repository";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const profile = await profileRepository.get();
  return <ProfilePageClient profile={profile} />;
}
