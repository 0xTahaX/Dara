import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { getNavigationHref } from "@/config/navigation";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-primary text-5xl font-bold" aria-hidden="true">
        ۴۰۴
      </p>
      <h1 className="text-page-title font-bold">این صفحه پیدا نشد</h1>
      <p className="text-muted-foreground max-w-md">
        آدرسی که وارد کرده‌اید وجود ندارد یا جابه‌جا شده است.
      </p>
      <Link href={getNavigationHref("dashboard")} className={buttonVariants()}>
        بازگشت به داشبورد
      </Link>
    </main>
  );
}
