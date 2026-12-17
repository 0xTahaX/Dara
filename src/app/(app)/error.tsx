"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/dara";
import { Button } from "@/components/ui/button";

export default function AppError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const technicalMessage =
    process.env.NODE_ENV === "development" && error instanceof Error
      ? error.message
      : undefined;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <ErrorState
        title="مشکلی در نمایش این صفحه پیش آمد"
        description="لطفاً دوباره تلاش کنید. اگر مشکل ادامه داشت، کمی بعد بازگردید."
        action={
          <Button onClick={() => retry()} type="button">
            تلاش مجدد
          </Button>
        }
      />
      {technicalMessage && (
        <p
          className="border-border bg-muted text-caption mt-4 rounded-lg border p-3 text-start"
          dir="ltr"
        >
          {technicalMessage}
        </p>
      )}
    </div>
  );
}
