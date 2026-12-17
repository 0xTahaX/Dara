import { Badge } from "@/components/ui/badge";

export type FinancialStatus =
  "income" | "expense" | "transfer" | "paid" | "pending" | "completed";

const statusLabels: Record<FinancialStatus, string> = {
  income: "درآمد",
  expense: "هزینه",
  transfer: "انتقال",
  paid: "پرداخت‌شده",
  pending: "در انتظار",
  completed: "تکمیل‌شده",
};

const statusVariants = {
  income: "success",
  expense: "danger",
  transfer: "info",
  paid: "success",
  pending: "warning",
  completed: "neutral",
} as const;

// Maps common display statuses to accessible semantic badge colors and labels.
export function StatusBadge({
  status,
  label,
}: {
  status: FinancialStatus;
  label?: string;
}) {
  return (
    <Badge variant={statusVariants[status]}>
      {label ?? statusLabels[status]}
    </Badge>
  );
}
