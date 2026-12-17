"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/dara";

export default function ReportsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Reports page failed to load.", error);
  }, [error]);

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <ErrorState
        title="گزارش‌ها بارگذاری نشدند"
        description="اتصال را بررسی کنید و دوباره تلاش کنید."
        action={
          <Button onClick={reset} type="button">
            تلاش مجدد
          </Button>
        }
      />
    </main>
  );
}
