"use client";

import { Button } from "@/components/ui/button";

export default function GoalsError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="mx-auto grid min-h-[50vh] max-w-xl place-items-center px-4"><div className="space-y-3 text-center"><h1 className="text-lg font-semibold">خواندن هدف‌ها انجام نشد</h1><p className="text-muted-foreground text-sm">اتصال را بررسی کنید و دوباره تلاش کنید.</p><Button onClick={reset}>تلاش دوباره</Button></div></main>;
}
