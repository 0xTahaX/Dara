import { LoadingState } from "@/components/dara";
import { Skeleton } from "@/components/ui/skeleton";

export default function ProfileLoading() {
  return (
    <main
      className="mx-auto w-full max-w-[1200px] space-y-6 px-4 py-6 sm:px-6 lg:px-8"
      aria-label="در حال بارگذاری پروفایل"
    >
      <Skeleton className="h-12 w-64" />
      <div className="grid gap-5 lg:grid-cols-2">
        <LoadingState items={4} />
        <LoadingState items={3} />
      </div>
    </main>
  );
}
