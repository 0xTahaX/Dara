import { redirect } from "next/navigation";
import { getAuthenticatedContext } from "@/lib/auth/server-user";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { appUser } = await getAuthenticatedContext();
  redirect(appUser ? "/dashboard" : "/login");
}
