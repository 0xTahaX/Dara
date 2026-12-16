"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getRepositories } from "@/features/shared/data-repositories";
import { isE2eAuthBypassEnabled } from "@/lib/auth/e2e-bypass";
import { getVerifiedAuthUser } from "@/lib/auth/server-user";
import { isIsoDate } from "@/lib/format/jalali-date";
import { mapDebtError } from "@/features/debts/supabase-repository";

const uuid = z.string().uuid();
const positiveMinor = z
  .string()
  .max(38)
  .regex(/^[1-9][0-9]*$/)
  .refine((text) => /^[1-9][0-9]*$/.test(text) && BigInt(text) < 10n ** 38n);
const details = z.object({
  direction: z.enum(["i_owe", "owed_to_me"]),
  counterparty: z.string().trim().min(1).max(200),
  principalMinor: positiveMinor,
  dueDate: z.string().refine(isIsoDate).nullable(),
  reminderDays: z.number().int().min(0).max(365).nullable(),
  note: z.string().trim().max(2000).nullable(),
  rateBasisPoints: z.number().int().min(0).max(1_000_000).nullable(),
});

async function requireOwner() {
  if (isE2eAuthBypassEnabled()) return;
  if (!(await getVerifiedAuthUser())) throw new Error("UNAUTHORIZED");
}

function refreshDebtLedger() {
  for (const route of [
    "/debts",
    "/accounts",
    "/transactions",
    "/reports",
    "/dashboard",
  ])
    revalidatePath(route);
}

async function mutate(
  operation: () => Promise<
    string | { paymentId: string; transactionId: string }
  >,
) {
  try {
    await requireOwner();
    const result = await operation();
    refreshDebtLedger();
    return { ok: true as const, result };
  } catch (error) {
    return { ok: false as const, message: mapDebtError(error) };
  }
}

export async function createDebtAction(input: unknown) {
  const parsed = details.safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "اطلاعات بدهی را بررسی کنید." };
  return mutate(() =>
    getRepositories().then((repositories) =>
      repositories.debts.create(parsed.data),
    ),
  );
}

export async function updateDebtAction(input: unknown) {
  const parsed = z.object({ debtId: uuid, ...details.shape }).safeParse(input);
  if (!parsed.success)
    return {
      ok: false as const,
      message: "اطلاعات ویرایش بدهی را بررسی کنید.",
    };
  const { debtId, ...inputDetails } = parsed.data;
  return mutate(() =>
    getRepositories().then((repositories) =>
      repositories.debts.update(debtId, inputDetails),
    ),
  );
}

export async function addDebtChargeAction(input: unknown) {
  const parsed = z
    .object({
      debtId: uuid,
      chargeType: z.enum(["interest", "fee", "adjustment"]),
      amountMinor: positiveMinor,
      chargedOn: z.string().refine(isIsoDate),
      note: z.string().trim().max(2000).nullable(),
    })
    .safeParse(input);
  if (!parsed.success)
    return {
      ok: false as const,
      message: "اطلاعات افزایش بدهی را بررسی کنید.",
    };
  return mutate(() =>
    getRepositories().then((repositories) =>
      repositories.debts.addCharge(parsed.data),
    ),
  );
}

export async function voidDebtChargeAction(input: unknown) {
  const parsed = z
    .object({ chargeId: uuid, reason: z.string().trim().max(500).nullable() })
    .safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "شناسه و دلیل ابطال را بررسی کنید." };
  return mutate(() =>
    getRepositories().then((repositories) =>
      repositories.debts.voidCharge(
        parsed.data.chargeId,
        parsed.data.reason?.trim() || "ابطال هزینهٔ بدهی به درخواست کاربر",
      ),
    ),
  );
}

export async function addDebtPaymentAction(input: unknown) {
  const parsed = z
    .object({
      debtId: uuid,
      amountMinor: positiveMinor,
      accountId: uuid,
      paidOn: z.string().refine(isIsoDate),
      idempotencyKey: z.string().trim().min(1).max(180),
    })
    .safeParse(input);
  if (!parsed.success)
    return {
      ok: false as const,
      message: "اطلاعات پرداخت بدهی را بررسی کنید.",
    };
  return mutate(() =>
    getRepositories().then((repositories) =>
      repositories.debts.pay(parsed.data),
    ),
  );
}

export async function voidDebtPaymentAction(input: unknown) {
  const parsed = z
    .object({ paymentId: uuid, reason: z.string().trim().max(500).nullable() })
    .safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "شناسه و دلیل ابطال را بررسی کنید." };
  return mutate(() =>
    getRepositories().then((repositories) =>
      repositories.debts.voidPayment(
        parsed.data.paymentId,
        parsed.data.reason?.trim() || "ابطال پرداخت بدهی به درخواست کاربر",
      ),
    ),
  );
}

export async function archiveDebtAction(input: unknown) {
  const parsed = z
    .object({ debtId: uuid, reason: z.string().trim().max(500).nullable() })
    .safeParse(input);
  if (!parsed.success)
    return {
      ok: false as const,
      message: "شناسه و دلیل بایگانی را بررسی کنید.",
    };
  return mutate(() =>
    getRepositories().then((repositories) =>
      repositories.debts.archive(
        parsed.data.debtId,
        parsed.data.reason?.trim() || "بایگانی بدهی به درخواست کاربر",
      ),
    ),
  );
}
