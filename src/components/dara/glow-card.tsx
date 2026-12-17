import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

// Adds a restrained green ambient highlight to selected feature cards.
export function GlowCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("surface-glow border-primary/15", className)}>
      {children}
    </Card>
  );
}
