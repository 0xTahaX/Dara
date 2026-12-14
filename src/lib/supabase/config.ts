import { isSupabaseOrigin } from "./origin";

export const SUPABASE_URL_CONFIGURATION_MESSAGE =
  "پیکربندی نشانی Supabase معتبر نیست. NEXT_PUBLIC_SUPABASE_URL باید فقط مبدأ HTTPS (یا HTTP برای localhost) باشد؛ مسیر، اسلش پایانی، query یا fragment را حذف و مقدار را اصلاح کنید.";

export function getSupabasePublicConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  return url && key && isSupabaseOrigin(url) ? { url, key } : null;
}

export function isSupabaseConfigured() {
  return getSupabasePublicConfig() !== null;
}
