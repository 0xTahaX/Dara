export function AuthNotConfiguredNotice() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="border-warning/40 bg-warning/10 text-foreground rounded-xl border p-3 text-sm leading-7"
    >
      احراز هویت هنوز پیکربندی نشده است. برای فعال‌شدن ورود، متغیرهای Supabase
      را در محیط اجرا تنظیم کنید.
    </div>
  );
}
