import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isIsoDate } from "@/lib/format/jalali-date";
import { ledgerErrorMessages } from "@/lib/ledger/error-messages";
import type { Debt, DebtCharge, DebtPayment } from "./types";
import type { DebtsRepository } from "./repository";

const uuid = z.string().uuid();
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isIsoDate);
const minorText = z
  .string()
  .max(38)
  .regex(/^(0|[1-9][0-9]*)$/)
  .refine(
    (text) => /^(0|[1-9][0-9]*)$/.test(text) && BigInt(text) < 10n ** 38n,
  );
const positiveMinorText = z
  .string()
  .max(38)
  .regex(/^[1-9][0-9]*$/)
  .refine((text) => /^[1-9][0-9]*$/.test(text) && BigInt(text) < 10n ** 38n);
const chargeSchema = z
  .object({
    charge_id: uuid,
    charge_type: z.enum(["interest", "fee", "adjustment"]),
    amount_minor: positiveMinorText,
    charged_on: isoDate,
    note: z.string().nullable(),
    status: z.enum(["active", "void"]),
    voided_at: z.string().nullable(),
    void_reason: z.string().nullable(),
  })
  .superRefine((item, context) => {
    const valid =
      item.status === "active"
        ? item.voided_at === null && item.void_reason === null
        : Boolean(item.voided_at && item.void_reason?.trim());
    if (!valid)
      context.addIssue({
        code: "custom",
        message: "Invalid debt charge void metadata.",
      });
  });
const paymentSchema = z
  .object({
    payment_id: uuid,
    paid_on: isoDate,
    amount_minor: positiveMinorText,
    account_id: uuid,
    transaction_id: uuid,
    status: z.enum(["active", "void"]),
    voided_at: z.string().nullable(),
    void_reason: z.string().nullable(),
  })
  .superRefine((item, context) => {
    const valid =
      item.status === "active"
        ? item.voided_at === null && item.void_reason === null
        : Boolean(item.voided_at && item.void_reason?.trim());
    if (!valid)
      context.addIssue({
        code: "custom",
        message: "Invalid debt payment void metadata.",
      });
  });
export const debtRowSchema = z
  .object({
    debt_id: uuid,
    direction: z.enum(["i_owe", "owed_to_me"]),
    counterparty: z.string(),
    principal_amount_minor: positiveMinorText,
    currency_code: z.literal("IRT"),
    due_date: isoDate.nullable(),
    reminder_days: z.number().int().min(0).max(365).nullable(),
    note: z.string().nullable(),
    rate_basis_points: z.number().int().min(0).max(1_000_000).nullable(),
    remaining_amount_minor: minorText,
    status: z.enum(["active", "overdue", "paid"]),
    is_archived: z.boolean(),
    archived_at: z.string().nullable(),
    archive_reason: z.string().nullable(),
    charges: z.array(chargeSchema),
    payments: z.array(paymentSchema),
    created_at: z.string(),
    updated_at: z.string(),
  })
  .superRefine((row, context) => {
    if (row.is_archived !== (row.archived_at !== null)) {
      context.addIssue({
        code: "custom",
        message: "Debt archive metadata disagrees.",
      });
    }
    if (row.status === "paid" && row.remaining_amount_minor !== "0") {
      context.addIssue({
        code: "custom",
        message: "Paid debt must have zero remaining.",
      });
    }
  });
const uuidResult = uuid;
const paymentResult = z.array(
  z.object({ payment_id: uuid, transaction_id: uuid }),
);

function exactAmount(text: string) {
  const amount = BigInt(text);
  if (amount > BigInt(Number.MAX_SAFE_INTEGER))
    throw new Error("مبلغ از محدودهٔ نمایش دقیق این نسخه بیشتر است.");
  return { amount: Number(amount), currency: "IRT" as const };
}

export function mapDebtRow(
  row: z.infer<typeof debtRowSchema>,
  today?: string,
): Debt {
  const charges: DebtCharge[] = row.charges.map((charge) => ({
    id: charge.charge_id,
    type: charge.charge_type,
    date: charge.charged_on,
    amount: exactAmount(charge.amount_minor),
    note: charge.note,
    status: charge.status,
    voidedAt: charge.voided_at,
    voidReason: charge.void_reason,
  }));
  const payments: DebtPayment[] = row.payments.map((payment) => ({
    id: payment.payment_id,
    date: payment.paid_on,
    amount: exactAmount(payment.amount_minor),
    accountId: payment.account_id,
    transactionId: payment.transaction_id,
    status: payment.status,
    voidedAt: payment.voided_at,
    voidReason: payment.void_reason,
  }));
  const principal = exactAmount(row.principal_amount_minor);
  const principalMinor = BigInt(row.principal_amount_minor);
  const activeChargesMinor = row.charges
    .filter((charge) => charge.status === "active")
    .reduce((total, charge) => total + BigInt(charge.amount_minor), 0n);
  const activePaymentsMinor = row.payments
    .filter((payment) => payment.status === "active")
    .reduce((total, payment) => total + BigInt(payment.amount_minor), 0n);
  const computedRemaining =
    principalMinor + activeChargesMinor - activePaymentsMinor;
  const maxSafe = BigInt(Number.MAX_SAFE_INTEGER);
  if (
    principalMinor <= 0n ||
    activeChargesMinor > maxSafe ||
    activePaymentsMinor > maxSafe ||
    principalMinor + activeChargesMinor > maxSafe ||
    computedRemaining < 0n ||
    computedRemaining.toString() !== row.remaining_amount_minor
  )
    throw new Error(
      "Debt history does not reconcile with its remaining amount.",
    );
  if (today) {
    const expectedStatus =
      computedRemaining === 0n
        ? "paid"
        : row.due_date && row.due_date < today
          ? "overdue"
          : "active";
    if (row.status !== expectedStatus)
      throw new Error("Debt status disagrees with the supplied business date.");
  }
  return {
    id: row.debt_id,
    direction: row.direction,
    counterparty: row.counterparty,
    totalAmount: principal,
    dueDate: row.due_date,
    reminderDays: row.reminder_days,
    rateBasisPoints: row.rate_basis_points,
    note: row.note,
    charges,
    payments,
    archivedAt: row.archived_at,
    archiveReason: row.archive_reason,
  };
}

function getCode(error: unknown) {
  const message =
    typeof error === "object" && error !== null && "message" in error
      ? String((error as { message?: unknown }).message)
      : "";
  return message.match(/[A-Z][A-Z_]{2,}/)?.[0] ?? "";
}

export function mapDebtError(error: unknown): string {
  const raw =
    typeof error === "object" && error !== null && "message" in error
      ? String((error as { message?: unknown }).message)
      : "";
  const code = getCode(error);
  if (ledgerErrorMessages[code]) return ledgerErrorMessages[code];
  if (raw.includes("محدودهٔ نمایش دقیق")) return raw;
  return "عملیات بدهی انجام نشد؛ اطلاعات را بررسی و دوباره تلاش کنید.";
}

async function ownerClient() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("پیکربندی Supabase کامل نیست.");
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("UNAUTHORIZED");
  return supabase;
}

export class SupabaseDebtsRepository implements DebtsRepository {
  async list(today: string): Promise<Debt[]> {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("get_debts", { p_today: today });
    if (error) throw error;
    const rows = z.array(debtRowSchema).parse(data);
    return rows.map((row) => mapDebtRow(row, today));
  }

  async create(input: Parameters<DebtsRepository["create"]>[0]) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("create_debt", {
      p_direction: input.direction,
      p_counterparty: input.counterparty,
      p_principal_minor: input.principalMinor,
      p_due_date: input.dueDate,
      p_reminder_days: input.reminderDays,
      p_note: input.note,
      p_rate_basis_points: input.rateBasisPoints,
    });
    if (error) throw error;
    return uuidResult.parse(data);
  }

  async update(
    debtId: string,
    input: Parameters<DebtsRepository["update"]>[1],
  ) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("update_debt_details", {
      p_debt_id: debtId,
      p_direction: input.direction,
      p_counterparty: input.counterparty,
      p_principal_minor: input.principalMinor,
      p_due_date: input.dueDate,
      p_reminder_days: input.reminderDays,
      p_note: input.note,
      p_rate_basis_points: input.rateBasisPoints,
    });
    if (error) throw error;
    return uuidResult.parse(data);
  }

  async addCharge(input: Parameters<DebtsRepository["addCharge"]>[0]) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("add_debt_charge", {
      p_debt_id: input.debtId,
      p_charge_type: input.chargeType,
      p_amount_minor: input.amountMinor,
      p_charged_on: input.chargedOn,
      p_note: input.note,
    });
    if (error) throw error;
    return uuidResult.parse(data);
  }

  async voidCharge(chargeId: string, reason: string) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("void_debt_charge", {
      p_charge_id: chargeId,
      p_void_reason: reason,
    });
    if (error) throw error;
    return uuidResult.parse(data);
  }

  async pay(input: Parameters<DebtsRepository["pay"]>[0]) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("add_debt_payment", {
      p_debt_id: input.debtId,
      p_amount_minor: input.amountMinor,
      p_account_id: input.accountId,
      p_paid_on: input.paidOn,
      p_idempotency_key: input.idempotencyKey,
    });
    if (error) throw error;
    const [result] = paymentResult.parse(data);
    if (!result) throw new Error("Invalid debt payment response.");
    return {
      paymentId: result.payment_id,
      transactionId: result.transaction_id,
    };
  }

  async voidPayment(paymentId: string, reason: string) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("void_debt_payment", {
      p_payment_id: paymentId,
      p_void_reason: reason,
    });
    if (error) throw error;
    const [result] = paymentResult.parse(data);
    if (!result) throw new Error("Invalid debt void response.");
    return {
      paymentId: result.payment_id,
      transactionId: result.transaction_id,
    };
  }

  async archive(debtId: string, reason: string) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("archive_debt", {
      p_debt_id: debtId,
      p_archive_reason: reason,
    });
    if (error) throw error;
    return z.string().datetime({ offset: true }).parse(data);
  }
}
