import { AlertTriangle } from "lucide-react";
import { PageHeader, ThemeToggle } from "@/components/dara";
import { DesignSystemShowcase } from "@/components/dara/design-system-showcase";

export const metadata = {
  title: "Design System | Dara",
  description: "مرجع داخلی سیستم طراحی دارا",
};

// Keeps the design catalog separate from the placeholder home route.
export default function DesignSystemPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[1600px] flex-col gap-6 px-4 py-6 text-start sm:px-6 lg:px-8">
      <div
        role="note"
        className="border-warning/30 bg-warning/10 text-warning flex items-center gap-2 rounded-xl border px-4 py-3 text-sm"
      >
        <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
        <span>
          Phase 12 reminder: remove or protect this internal page before
          production
        </span>
      </div>
      <PageHeader
        title="سیستم طراحی دارا"
        subtitle="توکن‌ها و کامپوننت‌های پایه در دو پوستهٔ روشن و تیره"
        action={<ThemeToggle />}
      />
      <p className="text-caption text-muted-foreground -mt-3">
        این صفحه فقط برای بازبینی بصری داخلی است؛ همهٔ مقادیر نمونه و غیرواقعی
        هستند.
      </p>
      <DesignSystemShowcase />
    </main>
  );
}
