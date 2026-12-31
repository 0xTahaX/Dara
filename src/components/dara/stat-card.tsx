import type { LucideIcon } from "lucide-react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type StatCardProps = {
  title: string;
  badge?: string;
  value: React.ReactNode;
  unit?: string;
  icon?: LucideIcon;
  change?: string;
  changeDirection?: "up" | "down";
  changeTone?: "success" | "danger" | "neutral";
  sparkline?: React.ReactNode;
  className?: string;
};

// Summarizes a display-only metric with an optional trend and sparkline slot.
export function StatCard({
  title,
  badge,
  value,
  unit,
  icon: Icon,
  change,
  changeDirection = "up",
  changeTone,
  sparkline,
  className,
}: StatCardProps) {
  const tone = changeTone ?? (changeDirection === "up" ? "success" : "danger");
  const TrendIcon = changeDirection === "up" ? ArrowUp : ArrowDown;

  return (
    <Card
      className={cn(
        "relative flex min-h-36 flex-col justify-between p-4",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-caption text-muted-foreground">{title}</p>
            {badge && <Badge variant="neutral">{badge}</Badge>}
          </div>
          <div className="text-foreground mt-2 max-w-full text-[clamp(1rem,2.2vw,1.75rem)] leading-tight font-bold break-words">
            {value}
          </div>
          {unit && (
            <p className="text-caption text-muted-foreground mt-1">{unit}</p>
          )}
        </div>
        {Icon && (
          <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-xl">
            <Icon size={20} aria-hidden="true" />
          </span>
        )}
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        {change ? (
          <span
            className={cn(
              "text-caption inline-flex items-center gap-1 font-semibold",
              tone === "success" && "text-success",
              tone === "danger" && "text-danger",
              tone === "neutral" && "text-muted-foreground",
            )}
          >
            <TrendIcon size={14} aria-hidden="true" />
            {change}
          </span>
        ) : (
          <span />
        )}
        {sparkline && <div className="min-w-12">{sparkline}</div>}
      </div>
    </Card>
  );
}
