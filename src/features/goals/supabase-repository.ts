import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { money } from "@/lib/money";
import { isIsoDate } from "@/lib/format/jalali-date";
import { unwrapOrThrow } from "@/lib/money";
import type { Goal } from "./types";
import type {
  AddGoalContributionInput,
  CreateGoalInput,
  GoalListOptions,
  GoalsRepository,
  UpdateGoalInput,
} from "./repository";

const uuid = z.string().uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isIsoDate);
const minorText = z.string().regex(/^(0|[1-9][0-9]*)$/);
const contributionSchema = z.object({
  contribution_id: uuid,
  amount_minor: minorText,
  currency_code: z.literal("IRT"),
  contributed_on: isoDate,
  note: z.string().nullable(),
  status: z.enum(["active", "void"]),
  voided_at: z.string().nullable(),
  void_reason: z.string().nullable(),
  created_at: z.string(),
});
export const goalRowSchema = z.object({
  goal_id: uuid,
  title: z.string(),
  target_amount_minor: minorText,
  currency_code: z.literal("IRT"),
  start_date: isoDate,
  due_date: isoDate.nullable(),
  priority: z.enum(["high", "medium", "low"]),
  note: z.string().nullable(),
  current_amount_minor: minorText,
  remaining_amount_minor: minorText,
  progress_bp: z.number().int().min(0).max(10_000),
  completed: z.boolean(),
  status: z.enum(["in_progress", "completed"]),
  archived: z.boolean(),
  archived_at: z.string().nullable(),
  archive_reason: z.string().nullable(),
  saved_this_month_minor: minorText.nullable(),
  as_of_date: isoDate,
  contributions: z.array(contributionSchema),
  created_at: z.string(),
  updated_at: z.string(),
});
const uuidResultSchema = uuid;
const contributionResultSchema = z.array(
  z.object({ contribution_id: uuid, idempotent: z.boolean() }),
);

function toViewAmount(text: string) {
  const value = unwrapOrThrow(money(BigInt(text), "IRT"));
  if (value.amount > BigInt(Number.MAX_SAFE_INTEGER))
    throw new Error("مبلغ هدف از محدودهٔ نمایش دقیق این نسخه بیشتر است.");
  return { amount: Number(value.amount), currency: value.currency } as const;
}

export function mapGoalRpcRow(row: z.infer<typeof goalRowSchema>): Goal {
  return {
    id: row.goal_id,
    title: row.title,
    targetAmount: toViewAmount(row.target_amount_minor),
    currentAmount: toViewAmount(row.current_amount_minor),
    remainingAmount: toViewAmount(row.remaining_amount_minor),
    progressBp: row.progress_bp,
    savedThisMonth: toViewAmount(row.saved_this_month_minor ?? "0"),
    startDate: `${row.start_date}T12:00:00`,
    dueDate: row.due_date ? `${row.due_date}T12:00:00` : "",
    priority: row.priority,
    status: row.completed ? "completed" : "in_progress",
    completed: row.completed,
    icon: "graduation",
    gradient: "green",
    note: row.note,
    archived: row.archived,
    archivedAt: row.archived_at,
    archiveReason: row.archive_reason,
    contributions: row.contributions.map((item) => ({
      id: item.contribution_id,
      date: `${item.contributed_on}T12:00:00`,
      amount: toViewAmount(item.amount_minor),
      status: item.status,
      note: item.note,
      voidedAt: item.voided_at,
      voidReason: item.void_reason,
    })),
  };
}

async function ownerClient() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("پیکربندی Supabase کامل نیست.");
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("UNAUTHORIZED");
  return supabase;
}

// Calls only the caller-scoped goals RPC and maps its validated aggregate contract.
export class SupabaseGoalsRepository implements GoalsRepository {
  async list(options: GoalListOptions) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("get_goals", {
      p_today: options.today,
      p_month_start: options.monthStart,
      p_month_end: options.monthEnd,
    });
    if (error) throw error;
    return z.array(goalRowSchema).parse(data).map(mapGoalRpcRow);
  }

  async create(input: CreateGoalInput) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("create_goal", {
      p_title: input.title,
      p_target_amount_minor: input.targetMinor,
      p_currency_code: "IRT",
      p_start_date: input.startDate,
      p_due_date: input.dueDate,
      p_priority: input.priority,
      p_note: input.note,
    });
    if (error) throw error;
    return uuidResultSchema.parse(data);
  }

  async update(input: UpdateGoalInput) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("update_goal_details", {
      p_goal_id: input.goalId,
      p_title: input.title,
      p_note: input.note,
      p_priority: input.priority,
      p_due_date: input.dueDate,
      p_target_amount_minor: input.targetMinor,
    });
    if (error) throw error;
    return uuidResultSchema.parse(data);
  }

  async contribute(input: AddGoalContributionInput) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("add_goal_contribution", {
      p_goal_id: input.goalId,
      p_amount_minor: input.amountMinor,
      p_currency_code: "IRT",
      p_contributed_on: input.contributedOn,
      p_note: input.note,
      p_idempotency_key: input.idempotencyKey,
    });
    if (error) throw error;
    const [row] = contributionResultSchema.parse(data);
    if (!row) throw new Error("Invalid RPC response.");
    return row.contribution_id;
  }

  async voidContribution(id: string, reason: string | null) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("void_goal_contribution", {
      p_contribution_id: id,
      p_reason: reason,
    });
    if (error) throw error;
    return uuidResultSchema.parse(data);
  }

  async archive(id: string, reason: string | null) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("archive_goal", {
      p_goal_id: id,
      p_reason: reason,
    });
    if (error) throw error;
    return uuidResultSchema.parse(data);
  }
}
