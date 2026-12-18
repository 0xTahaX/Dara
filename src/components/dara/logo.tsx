import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

// Shared brand artwork keeps app chrome and authentication surfaces consistent.
export function Logo({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <span
      className={cn(
        "text-foreground inline-flex min-w-0 items-center gap-2 font-black tracking-[0.14em]",
        className,
      )}
    >
      <Image
        src="/brand/logo-512.png"
        width={512}
        height={512}
        alt=""
        aria-hidden="true"
        className="size-8 shrink-0 rounded-lg object-cover"
        priority
      />
      <span className={cn(compact && "sr-only")}>DARA</span>
    </span>
  );
}

// The app-shell wordmark is a real route link for pointer and keyboard users.
export function BrandLogo({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <Link
      href="/dashboard"
      aria-label="DARA — رفتن به داشبورد"
      className={cn(
        "focus-visible:ring-ring inline-flex min-h-10 min-w-10 items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
        className,
      )}
    >
      <Logo compact={compact} />
    </Link>
  );
}
