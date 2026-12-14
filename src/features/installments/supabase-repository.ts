import "server-only";

import { z } from "zod";
import { addIsoDays, isIsoDate } from "@/lib/format/jalali-date";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Account } from "@/features/accounts/types";
import type {
  Installment,
  InstallmentItemStatus,
  InstallmentPayment,
  InstallmentPlan,
} from "@/features/installments/types";
import type {
  CreateInstallmentPlanInput,
  InstallmentScheduleRow,
  InstallmentSnapshot,
  InstallmentsDataRepository,
} from "./data";

const uuid = z.string().uuid();
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isIsoDate);
const minorText = z.string().regex(/^(0|[1-9][0-9]*)$/);
const planStatus = z.enum([
  "completed",
  "overdue",
  "in_progress",
  "pending",
  "cancelled",
]);
const itemStatus = z.enum(["upcoming", "partial", "overdue", "paid"]);
const paymentStatus = z.enum(["active", "void"]);
const installmentJson = z.object({
  installment_id: uuid,
  sequence_no: z.number().int().positive(),
  due_date: date,
  amount_minor: minorText,
  paid_minor: minorText,
  remaining_minor: minorText,
  partial: z.boolean(),
  status: itemStatus,
});
const paymentJson = z.object({
  payment_id: uuid,
  installment_id: uuid.nullable(),
  kind: z.enum(["prepayment", "installment"]),
  paid_on: date,
  amount_minor: minorText,
  currency_code: z.literal("IRT"),
  account_id: uuid,
  transaction_id: uuid,
  status: paymentStatus,
  voided_at: z.string().nullable(),
  void_reason: z.string().nullable(),
});
export const installmentPlanRowSchema = z.object({
  plan_id: uuid,
  title: z.string(),
  store: z.string(),
  note: z.string().nullable(),
  total_minor: minorText,
  prepayment_minor: minorText,
  currency_code: z.literal("IRT"),
  installment_count: z.number().int().positive(),
  interval_months: z.number().int().positive(),
  first_due_date: date,
  paid_minor: minorText,
  remaining_minor: minorText,
  outstanding_minor: minorText,
  status: planStatus,
  cancelled_at: z.string().nullable(),
  cancel_reason: z.string().nullable(),
  installments: z.array(installmentJson),
  payments: z.array(paymentJson),
  created_at: z.string(),
  updated_at: z.string(),
});
export const installmentsDueRowSchema = z.object({
  plan_id: uuid,
  title: z.string(),
  store: z.string(),
  installment_id: uuid,
  sequence_no: z.number().int().positive(),
  due_date: date,
  amount_minor: minorText,
  paid_minor: minorText,
  remaining_minor: minorText,
  status: z.enum(["upcoming", "partial", "overdue"]),
  partial: z.boolean(),
});
const createResultSchema = z.array(
  z.object({
    plan_id: uuid,
    prepayment_payment_id: uuid.nullable(),
    prepayment_transaction_id: uuid.nullable(),
    installment_ids: z.array(uuid),
  }),
);
const paymentResultSchema = z.array(
  z.object({ payment_id: uuid, transaction_id: uuid }),
);
const accountRowSchema = z.object({
  id: uuid,
  name: z.string(),
  account_type: z.enum(["cash", "wallet", "bank"]),
  institution: z.string().nullable(),
  currency_code: z.enum(["IRT", "USD", "EUR", "AED", "USDT", "BTC", "ETH"]),
});

function exactAmount(text: string): number {
  const amount = BigInt(text);
  if (amount > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error("این مبلغ از محدودهٔ دقیق نمایش پشتیبانی‌شده بیشتر است.");
  }
  return Number(amount);
}

function mapItemStatus(
  status: z.infer<typeof itemStatus>,
): InstallmentItemStatus {
  return status === "upcoming" ? "pending" : status;
}

export function mapInstallmentPlanRow(
  row: z.infer<typeof installmentPlanRowSchema>,
) {
  const prepayment = row.payments.find(
    (payment) => payment.kind === "prepayment",
  );
  const plan: InstallmentPlan = {
    id: row.plan_id,
    title: row.title,
    store: row.store,
    totalAmount: { amount: exactAmount(row.total_minor), currency: "IRT" },
    prepayment: { amount: exactAmount(row.prepayment_minor), currency: "IRT" },
    prepaymentTransactionId: prepayment?.transaction_id ?? null,
    prepaymentActive:
      row.prepayment_minor === "0" || prepayment?.status === "active",
    installmentCount: row.installment_count,
    startDate: `${row.first_due_date}T12:00:00`,
    status:
      row.status === "completed"
        ? "completed"
        : row.status === "cancelled"
          ? "cancelled"
          : "active",
    note: row.note,
    intervalMonths: row.interval_months,
    cancelledAt: row.cancelled_at,
  };
  const installments: Installment[] = row.installments.map((item) => ({
    id: item.installment_id,
    planId: row.plan_id,
    dueDate: `${item.due_date}T12:00:00`,
    amount: { amount: exactAmount(item.amount_minor), currency: "IRT" },
    paidAmount: { amount: exactAmount(item.paid_minor), currency: "IRT" },
    status: mapItemStatus(item.status),
  }));
  const payments: InstallmentPayment[] = row.payments.map((payment) => ({
    id: payment.payment_id,
    planId: row.plan_id,
    installmentId: payment.installment_id,
    kind: payment.kind,
    date: `${payment.paid_on}T12:00:00`,
    amount: { amount: exactAmount(payment.amount_minor), currency: "IRT" },
    transactionId: payment.transaction_id,
    accountId: payment.account_id,
    status: payment.status,
    voidReason: payment.void_reason,
  }));
  return { plan, installments, payments };
}

export function mapInstallmentError(error: unknown): string {
  const raw =
    typeof error === "object" && error !== null && "message" in error
      ? String((error as { message?: unknown }).message)
      : "";
  const code = raw.match(/[A-Z][A-Z_]{2,}/)?.[0] ?? "";
  const messages: Record<string, string> = {
    UNAUTHORIZED: "برای انجام این کار وارد حساب شوید.",
    INVALID_TITLE: "عنوان خرید معتبر نیست.",
    INVALID_STORE: "نام فروشگاه معتبر نیست.",
    INVALID_NOTE: "یادداشت بیش از حد طولانی است.",
    INVALID_TOTAL: "مبلغ کل باید یک عدد صحیح مثبت باشد.",
    INVALID_AMOUNT: "مبلغ باید یک عدد صحیح مثبت باشد.",
    INVALID_PREPAYMENT: "مبلغ پیش‌پرداخت معتبر نیست.",
    INVALID_IDEMPOTENCY_KEY: "شناسهٔ یکتای درخواست معتبر نیست.",
    INVALID_INSTALLMENT_COUNT: "تعداد اقساط معتبر نیست.",
    INVALID_INTERVAL: "فاصلهٔ اقساط معتبر نیست.",
    INVALID_DATE: "تاریخ انتخاب‌شده معتبر نیست.",
    INVALID_DATE_RANGE: "بازهٔ تاریخ معتبر نیست.",
    INVALID_SCHEDULE: "پیش‌نمایش اقساط با اطلاعات واردشده سازگار نیست.",
    MISSING_ACCOUNT: "برای این پرداخت یک حساب انتخاب کنید.",
    ACCOUNT_NOT_FOUND: "حساب انتخاب‌شده پیدا نشد.",
    CURRENCY_MISMATCH: "واحد پول حساب با این پرداخت سازگار نیست.",
    INSUFFICIENT_FUNDS: "موجودی حساب برای این پرداخت کافی نیست.",
    INSTALLMENT_NOT_FOUND: "قسط انتخاب‌شده پیدا نشد.",
    PLAN_NOT_FOUND: "طرح اقساط پیدا نشد.",
    PAYMENT_NOT_FOUND: "پرداخت انتخاب‌شده پیدا نشد.",
    PAYMENT_TRANSACTION_MISMATCH: "تراکنش مرتبط با پرداخت با سابقهٔ اقساط سازگار نیست.",
    OVERPAYMENT: "مبلغ پرداخت از ماندهٔ قسط بیشتر است.",
    ZERO_AMOUNT: "مبلغ پرداخت باید بیشتر از صفر باشد.",
    PLAN_ALREADY_COMPLETED: "این طرح یا قسط تسویه شده است.",
    PLAN_CANCELLED: "طرح لغوشده قابل تغییر یا پرداخت نیست.",
    ALREADY_VOID: "این پرداخت قبلاً باطل شده است.",
    INVALID_VOID_REASON: "برای ابطال، دلیل کوتاهی وارد کنید.",
    INVALID_CANCEL_REASON: "برای لغو، دلیل کوتاهی وارد کنید.",
    IDEMPOTENCY_KEY_REUSED:
      "درخواست تکراری با اطلاعات متفاوت شناسایی شد؛ دوباره تلاش کنید.",
    SCHEDULE_LOCKED_AFTER_PAYMENT:
      "پس از ثبت پرداخت، برنامهٔ اقساط قابل ویرایش نیست.",
    SCHEDULE_HISTORY_PRESERVATION:
      "این تغییر برنامه با سابقهٔ پرداخت سازگار نیست.",
  };
  return (
    messages[code] ??
    (raw.includes("محدودهٔ دقیق")
      ? raw
      : "انجام عملیات اقساطی ممکن نشد. لطفاً دوباره تلاش کنید.")
  );
}

async function ownerClient() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("پیکربندی Supabase کامل نیست.");
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("UNAUTHORIZED");
  return supabase;
}

function toSchedule(rows: InstallmentScheduleRow[]) {
  return rows.map((row) => ({
    sequence_no: row.sequenceNo,
    due_date: row.dueDate,
    amount_minor: row.amountMinor,
  }));
}

export class SupabaseInstallmentsRepository implements InstallmentsDataRepository {
  async load(today: string): Promise<InstallmentSnapshot> {
    const supabase = await ownerClient();
    const [plansResult, dueResult, accountsResult] = await Promise.all([
      supabase.rpc("get_installment_plans", { p_today: today }),
      supabase.rpc("get_installments_due", {
        p_from_date: today,
        p_to_date: addIsoDays(today, 30),
        p_today: today,
      }),
      supabase
        .from("accounts")
        .select("id,name,account_type,institution,currency_code")
        .order("created_at"),
    ]);
    if (plansResult.error) throw plansResult.error;
    if (dueResult.error) throw dueResult.error;
    if (accountsResult.error) throw accountsResult.error;
    const rows = z.array(installmentPlanRowSchema).parse(plansResult.data);
    const dueRows = z.array(installmentsDueRowSchema).parse(dueResult.data);
    const accounts = z
      .array(accountRowSchema)
      .parse(accountsResult.data)
      .map((row): Account => ({
        id: row.id,
        name: row.name,
        type: row.account_type,
        ...(row.institution ? { institution: row.institution } : {}),
        currency: row.currency_code,
      }));
    const mapped = rows.map(mapInstallmentPlanRow);
    const dueById = new Map(dueRows.map((row) => [row.installment_id, row]));
    const installments = mapped.flatMap(({ installments: planItems }) =>
      planItems.map((item) => {
        const due = dueById.get(item.id);
        if (!due) return item;
        if (
          due.plan_id !== item.planId ||
          due.due_date !== item.dueDate.slice(0, 10) ||
          BigInt(due.amount_minor) !== BigInt(item.amount.amount) ||
          BigInt(due.paid_minor) !== BigInt(item.paidAmount.amount)
        ) {
          throw new Error("Installment RPC responses disagree.");
        }
        return {
          ...item,
          paidAmount: {
            amount: exactAmount(due.paid_minor),
            currency: "IRT" as const,
          },
          status: mapItemStatus(due.status),
        };
      }),
    );
    return {
      plans: mapped.map(({ plan }) => plan),
      installments,
      payments: mapped.flatMap(({ payments }) => payments),
      accounts: accounts.filter((account) => account.currency === "IRT"),
    };
  }

  async createPlan(input: CreateInstallmentPlanInput) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("create_installment_plan", {
      p_title: input.title,
      p_store: input.store,
      p_note: input.note,
      p_total_minor: input.totalMinor,
      p_prepayment_minor: input.prepaymentMinor,
      p_installment_count: input.installmentCount,
      p_interval_months: input.intervalMonths,
      p_first_due_date: input.firstDueDate,
      p_prepayment_account_id: input.prepaymentAccountId,
      p_schedule: toSchedule(input.schedule),
      p_idempotency_key: input.idempotencyKey,
      p_prepayment_paid_on: input.prepaymentPaidOn,
    });
    if (error) throw error;
    const [row] = createResultSchema.parse(data);
    if (!row) throw new Error("Invalid RPC response.");
    return row.plan_id;
  }

  async pay(input: {
    installmentId: string;
    amountMinor: string;
    accountId: string;
    paidOn: string;
    idempotencyKey: string;
  }) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("pay_installment", {
      p_installment_id: input.installmentId,
      p_amount_minor: input.amountMinor,
      p_account_id: input.accountId,
      p_paid_on: input.paidOn,
      p_idempotency_key: input.idempotencyKey,
    });
    if (error) throw error;
    const [row] = paymentResultSchema.parse(data);
    if (!row) throw new Error("Invalid RPC response.");
    return row.payment_id;
  }

  async voidPayment(paymentId: string, reason: string) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("void_installment_payment", {
      p_payment_id: paymentId,
      p_void_reason: reason,
    });
    if (error) throw error;
    const [row] = paymentResultSchema.parse(data);
    if (!row) throw new Error("Invalid RPC response.");
    return row.payment_id;
  }

  async cancelPlan(planId: string, reason: string) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("cancel_installment_plan", {
      p_plan_id: planId,
      p_cancel_reason: reason,
    });
    if (error) throw error;
    return uuid.parse(data);
  }

  async updateDetails(input: {
    planId: string;
    title: string;
    store: string;
    note: string | null;
  }) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc(
      "update_installment_plan_details",
      {
        p_plan_id: input.planId,
        p_title: input.title,
        p_store: input.store,
        p_note: input.note,
      },
    );
    if (error) throw error;
    return uuid.parse(data);
  }

  async updateSchedule(input: {
    planId: string;
    totalMinor: string;
    installmentCount: number;
    intervalMonths: number;
    firstDueDate: string;
    schedule: InstallmentScheduleRow[];
  }) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc(
      "update_installment_plan_schedule",
      {
        p_plan_id: input.planId,
        p_total_minor: input.totalMinor,
        p_installment_count: input.installmentCount,
        p_interval_months: input.intervalMonths,
        p_first_due_date: input.firstDueDate,
        p_schedule: toSchedule(input.schedule),
      },
    );
    if (error) throw error;
    return uuid.parse(data);
  }
}
