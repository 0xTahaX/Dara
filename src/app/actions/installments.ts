"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { buildSchedule } from "@/features/installments/domain";
import { getRepositories } from "@/features/shared/data-repositories";
import { getTodayIso } from "@/lib/format/today";
import { isIsoDate } from "@/lib/format/jalali-date";
import { getVerifiedAuthUser } from "@/lib/auth/server-user";
import { isE2eAuthBypassEnabled } from "@/lib/auth/e2e-bypass";
import { mapInstallmentError } from "@/features/installments/supabase-repository";

const minor = z
  .string()
  .max(38)
  .regex(/^(0|[1-9][0-9]*)$/);
const positiveMinor = z
  .string()
  .max(38)
  .regex(/^[1-9][0-9]*$/);
const uuid = z.string().uuid();
const planFields = z.object({
  title: z.string().trim().min(1).max(120),
  store: z.string().trim().min(1).max(120),
  note: z.string().trim().max(2000).nullable(),
  totalMinor: positiveMinor,
  prepaymentMinor: minor,
  installmentCount: z.number().int().positive().max(600),
  intervalMonths: z.number().int().positive().max(120),
  firstDueDate: z.string().refine(isIsoDate),
  prepaymentAccountId: uuid.nullable(),
  prepaymentPaidOn: z.string().refine(isIsoDate),
  idempotencyKey: z.string().trim().min(1).max(180),
});

async function requireOwner() {
  if (isE2eAuthBypassEnabled()) return;
  if (!(await getVerifiedAuthUser())) throw new Error("UNAUTHORIZED");
}

function buildRpcSchedule(input: {
  totalMinor: string;
  prepaymentMinor: string;
  installmentCount: number;
  intervalMonths: number;
  firstDueDate: string;
}) {
  const result = buildSchedule({
    total: { amount: BigInt(input.totalMinor), currency: "IRT" },
    prepayment: { amount: BigInt(input.prepaymentMinor), currency: "IRT" },
    count: input.installmentCount,
    intervalMonths: input.intervalMonths,
    firstDueDate: input.firstDueDate,
  });
  if (!result.ok) throw new Error(result.error.code);
  return result.value.map((row, index) => ({
    sequenceNo: index + 1,
    dueDate: row.dueDate,
    amountMinor: row.amount.amount.toString(),
  }));
}

function refreshLedgerViews() {
  for (const path of [
    "/installments",
    "/accounts",
    "/transactions",
    "/reports",
    "/dashboard",
  ])
    revalidatePath(path);
}

async function runMutation(operation: () => Promise<string>) {
  try {
    await requireOwner();
    const id = await operation();
    refreshLedgerViews();
    return { ok: true as const, id };
  } catch (error) {
    return { ok: false as const, message: mapInstallmentError(error) };
  }
}

export async function createInstallmentPlanAction(input: unknown) {
  const parsed = planFields.safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "اطلاعات طرح اقساط را بررسی کنید." };
  return runMutation(async () => {
    const repositories = await getRepositories();
    const schedule = buildRpcSchedule(parsed.data);
    return repositories.installments.createPlan({
      ...parsed.data,
      schedule,
    });
  });
}

export async function payInstallmentAction(input: unknown) {
  const parsed = z
    .object({
      installmentId: uuid,
      amountMinor: positiveMinor,
      accountId: uuid,
      paidOn: z.string().refine(isIsoDate),
      idempotencyKey: z.string().trim().min(1).max(180),
    })
    .safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "اطلاعات پرداخت قسط را بررسی کنید." };
  return runMutation(async () =>
    (await getRepositories()).installments.pay(parsed.data),
  );
}

export async function voidInstallmentPaymentAction(input: unknown) {
  const parsed = z
    .object({
      paymentId: uuid,
      reason: z.string().trim().max(500).optional(),
    })
    .safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "شناسه و دلیل ابطال را بررسی کنید." };
  return runMutation(async () =>
    (await getRepositories()).installments.voidPayment(
      parsed.data.paymentId,
      parsed.data.reason?.trim() || "ابطال پرداخت به درخواست کاربر",
    ),
  );
}

export async function cancelInstallmentPlanAction(input: unknown) {
  const parsed = z
    .object({
      planId: uuid,
      reason: z.string().trim().max(500).optional(),
    })
    .safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "شناسه و دلیل لغو را بررسی کنید." };
  return runMutation(async () =>
    (await getRepositories()).installments.cancelPlan(
      parsed.data.planId,
      parsed.data.reason?.trim() || "لغو طرح به درخواست کاربر",
    ),
  );
}

export async function updateInstallmentDetailsAction(input: unknown) {
  const parsed = z
    .object({
      planId: uuid,
      title: z.string().trim().min(1).max(120),
      store: z.string().trim().min(1).max(120),
      note: z.string().trim().max(2000).nullable(),
    })
    .safeParse(input);
  if (!parsed.success)
    return {
      ok: false as const,
      message: "عنوان، فروشگاه یا یادداشت معتبر نیست.",
    };
  return runMutation(async () =>
    (await getRepositories()).installments.updateDetails(parsed.data),
  );
}

export async function updateInstallmentScheduleAction(input: unknown) {
  const parsed = z
    .object({
      planId: uuid,
      totalMinor: positiveMinor,
      installmentCount: z.number().int().positive().max(600),
      intervalMonths: z.number().int().positive().max(120),
      firstDueDate: z.string().refine(isIsoDate),
    })
    .safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "اطلاعات برنامهٔ اقساط معتبر نیست." };
  return runMutation(async () => {
    const repository = (await getRepositories()).installments;
    const current = await repository.load(getTodayIso());
    const plan = current.plans.find(
      (candidate) => candidate.id === parsed.data.planId,
    );
    if (!plan) throw new Error("PLAN_NOT_FOUND");
    const schedule = buildRpcSchedule({
      ...parsed.data,
      prepaymentMinor: String(plan.prepayment.amount),
    });
    return repository.updateSchedule({ ...parsed.data, schedule });
  });
}
