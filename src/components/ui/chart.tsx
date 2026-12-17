import type { CSSProperties, ReactNode } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";

export type ChartConfig = Record<
  string,
  { label: string; color: `--chart-${1 | 2 | 3 | 4 | 5 | 6}` }
>;

// Supplies token-driven colors and an accessible name around a responsive chart.
export function ChartContainer({
  config,
  label,
  className,
  children,
}: {
  config: ChartConfig;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const style = Object.fromEntries(
    Object.entries(config).map(([key, item]) => [
      `--color-${key}`,
      `var(${item.color})`,
    ]),
  ) as CSSProperties;

  return (
    <div role="img" aria-label={label} className={className}>
      <div className="h-full w-full" style={style}>
        {children}
      </div>
    </div>
  );
}

export {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  RechartsTooltip as ChartTooltip,
  XAxis,
  YAxis,
};
