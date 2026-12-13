import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Logo, ThemeToggle } from "@/components/dara";

export function AuthCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className="relative flex min-h-dvh w-full items-center justify-center overflow-hidden px-4 py-10 sm:px-6">
      <div
        aria-hidden="true"
        className="from-primary/15 pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] via-transparent to-transparent"
      />
      <div
        aria-hidden="true"
        className="bg-primary/10 absolute -start-24 top-1/4 size-64 rounded-full blur-3xl"
      />
      <div
        aria-hidden="true"
        className="bg-accent/10 absolute -end-24 bottom-1/4 size-72 rounded-full blur-3xl"
      />
      <Card className="bg-card/85 border-border/70 relative z-10 w-full max-w-md space-y-6 rounded-3xl p-6 shadow-2xl backdrop-blur-xl sm:p-8">
        <div className="flex items-center justify-between gap-4">
          <Logo className="text-2xl" />
          <ThemeToggle />
        </div>
        <div className="space-y-2 text-start">
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          <p className="text-muted-foreground text-sm leading-7">
            {description}
          </p>
        </div>
        {children}
      </Card>
    </main>
  );
}
