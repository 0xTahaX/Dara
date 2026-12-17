"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getVerifiedAuthUser } from "@/lib/auth/server-user";
import { getRepositories } from "@/features/shared/data-repositories";
import { isIsoDate } from "@/lib/format/jalali-date";
import { ledgerErrorMessages } from "@/lib/ledger/error-messages";

const accountInput = z.object({
  name: z.string().trim().min(1).max(120),
  type: z.enum(["cash", "wallet", "bank"]),
  openingBalanceMinor: z
    .string()
    .max(38)
    .regex(/^(0|[1-9][0-9]*)$/),
  institution: z.string().trim().max(120).optional(),
});
const transactionInput = z.object({
  type: z.enum(["income", "expense"]),
  date: z.string().refine(isIsoDate),
  amountMinor: z
    .string()
    .max(38)
    .regex(/^[1-9][0-9]*$/),
  accountId: z.string().uuid(),
  categoryId: z.string().uuid(),
  description: z.string().trim().max(1000).nullable(),
  idempotencyKey: z.string().uuid(),
});
const transferInput = z.object({
  date: z.string().refine(isIsoDate),
  amountMinor: z
    .string()
    .max(38)
    .regex(/^[1-9][0-9]*$/),
  fromAccountId: z.string().uuid(),
  toAccountId: z.string().uuid(),
  description: z.string().trim().max(1000).nullable(),
  idempotencyKey: z.string().uuid(),
});
const voidInput = z.object({
  transactionId: z.string().uuid(),
  reason: z.string().trim().max(500).optional(),
});
const amendInput = z
  .object({
    transactionId: z.string().uuid(),
    type: z.enum(["income", "expense", "transfer"]),
    date: z.string().refine(isIsoDate),
    amountMinor: z
      .string()
      .max(38)
      .regex(/^[1-9][0-9]*$/),
    accountId: z.string().uuid().nullable(),
    categoryId: z.string().uuid().nullable(),
    fromAccountId: z.string().uuid().nullable(),
    toAccountId: z.string().uuid().nullable(),
    description: z.string().trim().max(1000).nullable(),
    voidReason: z.string().trim().min(1).max(500),
    idempotencyKey: z.string().uuid(),
  })
  .superRefine((value, context) => {
    const validShape =
      value.type === "transfer"
        ? value.accountId === null &&
          value.categoryId === null &&
          Boolean(
            value.fromAccountId &&
            value.toAccountId &&
            value.fromAccountId !== value.toAccountId,
          )
        : Boolean(value.accountId) &&
          value.fromAccountId === null &&
          value.toAccountId === null;
    if (!validShape)
      context.addIssue({
        code: "custom",
        path: ["type"],
        message: "ساختار تراکنش معتبر نیست.",
      });
  });

function safeCode(error: unknown) {
  const raw =
    typeof error === "object" && error !== null && "message" in error
      ? String((error as { message?: unknown }).message)
      : "";
  return raw.match(/[A-Z][A-Z_]{2,}/)?.[0] ?? "";
}

function safeMessage(error: unknown) {
  return (
    ledgerErrorMessages[safeCode(error)] ??
    "ثبت اطلاعات انجام نشد. ورودی‌ها را بررسی و دوباره تلاش کنید."
  );
}

async function requireOwner() {
  if (!(await getVerifiedAuthUser())) throw new Error("UNAUTHORIZED");
}

export async function createAccountAction(input: unknown) {
  const parsed = accountInput.safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "اطلاعات حساب را بررسی کنید." };
  try {
    await requireOwner();
    const repositories = await getRepositories();
    const id = await repositories.accounts.create?.(parsed.data);
    if (!id)
      return {
        ok: false as const,
        message: "ثبت حساب در حالت نمایشی در دسترس نیست.",
      };
    revalidatePath("/accounts");
    revalidatePath("/dashboard");
    return { ok: true as const, id };
  } catch (error) {
    return { ok: false as const, message: safeMessage(error) };
  }
}

export async function createTransactionAction(input: unknown) {
  const parsed = transactionInput.safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "اطلاعات تراکنش را بررسی کنید." };
  try {
    await requireOwner();
    const repositories = await getRepositories();
    const id = await repositories.transactions.create?.(parsed.data);
    if (!id)
      return {
        ok: false as const,
        message: "ثبت تراکنش در حالت نمایشی در دسترس نیست.",
      };
    revalidatePath("/transactions");
    revalidatePath("/accounts");
    revalidatePath("/dashboard");
    return { ok: true as const, id };
  } catch (error) {
    return { ok: false as const, message: safeMessage(error) };
  }
}

export async function createTransferAction(input: unknown) {
  const parsed = transferInput.safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "اطلاعات انتقال را بررسی کنید." };
  try {
    await requireOwner();
    const repositories = await getRepositories();
    const id = await repositories.transactions.transfer?.(parsed.data);
    if (!id)
      return {
        ok: false as const,
        message: "ثبت انتقال در حالت نمایشی در دسترس نیست.",
      };
    revalidatePath("/transactions");
    revalidatePath("/accounts");
    revalidatePath("/dashboard");
    return { ok: true as const, id };
  } catch (error) {
    return { ok: false as const, message: safeMessage(error) };
  }
}

export async function amendTransactionAction(input: unknown) {
  const parsed = amendInput.safeParse(input);
  if (!parsed.success)
    return {
      ok: false as const,
      message: "اطلاعات ویرایش تراکنش را بررسی کنید.",
    };
  try {
    await requireOwner();
    const repositories = await getRepositories();
    const id = await repositories.transactions.amend?.(parsed.data);
    if (!id)
      return {
        ok: false as const,
        message: "ویرایش تراکنش در حالت نمایشی در دسترس نیست.",
      };
    revalidatePath("/transactions");
    revalidatePath("/accounts");
    revalidatePath("/reports");
    revalidatePath("/dashboard");
    return { ok: true as const, id };
  } catch (error) {
    return {
      ok: false as const,
      message: safeMessage(error),
      code: safeCode(error),
    };
  }
}

export async function voidTransactionAction(input: unknown) {
  const parsed = voidInput.safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "شناسهٔ تراکنش معتبر نیست." };
  try {
    await requireOwner();
    const repositories = await getRepositories();
    const id = await repositories.transactions.void?.(
      parsed.data.transactionId,
      parsed.data.reason || "ابطال به درخواست کاربر",
    );
    if (!id)
      return {
        ok: false as const,
        message: "ابطال در حالت نمایشی در دسترس نیست.",
      };
    revalidatePath("/transactions");
    revalidatePath("/accounts");
    revalidatePath("/dashboard");
    return { ok: true as const, id };
  } catch (error) {
    return {
      ok: false as const,
      message: safeMessage(error),
      code: safeCode(error),
    };
  }
}
