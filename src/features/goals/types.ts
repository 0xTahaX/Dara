import type { Money } from "@/features/shared/types";

export type GoalPriority = "high" | "medium" | "low";
export type GoalStatus = "in_progress" | "completed";
export type GoalIconKey = "car" | "plane" | "laptop" | "graduation";

export type GoalContribution = {
  id: string;
  date: string;
  amount: Money;
  status?: "active" | "void";
  note?: string | null;
  voidedAt?: string | null;
  voidReason?: string | null;
};

export type Goal = {
  id: string;
  title: string;
  targetAmount: Money;
  startDate: string;
  dueDate: string;
  priority: GoalPriority;
  status: GoalStatus;
  completed?: boolean;
  icon: GoalIconKey;
  gradient: "green" | "blue" | "violet" | "amber";
  contributions: GoalContribution[];
  note?: string | null;
  currentAmount?: Money;
  remainingAmount?: Money;
  progressBp?: number;
  savedThisMonth?: Money;
  archived?: boolean;
  archivedAt?: string | null;
  archiveReason?: string | null;
};
