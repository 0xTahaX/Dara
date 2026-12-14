"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getVerifiedAuthUser } from "@/lib/auth/server-user";
import { getRepositories } from "@/features/shared/data-repositories";
import { isIsoDate } from "@/lib/format/jalali-date";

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

export const ledgerErrorMessages: Record<string, string> = {
  UNAUTHORIZED: "برای انجام این کار وارد حساب شوید.",
  INVALID_ACCOUNT: "اطلاعات حساب معتبر نیست.",
  INVALID_CATEGORY: "اطلاعات دسته‌بندی معتبر نیست.",
  INVALID_AMOUNT: "مبلغ واردشده معتبر نیست.",
  ACCOUNT_NOT_FOUND: "حساب انتخاب‌شده پیدا نشد.",
  CATEGORY_NOT_FOUND: "دسته‌بندی انتخاب‌شده پیدا نشد.",
  CATEGORY_TYPE_MISMATCH: "دسته‌بندی با نوع تراکنش هم‌خوانی ندارد.",
  CURRENCY_MISMATCH: "ارز مبلغ با ارز حساب یکسان نیست.",
  CROSS_CURRENCY_TRANSFER_UNSUPPORTED:
    "انتقال فقط بین حساب‌های هم‌ارز ممکن است.",
  TRANSFER_SAME_ACCOUNT: "حساب مبدأ و مقصد باید متفاوت باشند.",
  INSUFFICIENT_FUNDS: "موجودی حساب مبدأ کافی نیست.",
  DUPLICATE_TRANSACTION_ID:
    "کلید ثبت تکراری با اطلاعات متفاوت استفاده شده است.",
  ALREADY_VOID: "این تراکنش قبلاً باطل شده است.",
  INVALID_VOID_REASON: "دلیل ابطال معتبر نیست.",
  INVALID_DATE: "تاریخ تراکنش معتبر نیست.",
  INVALID_DATE_RANGE: "بازهٔ تاریخ معتبر نیست.",
  INVALID_DESCRIPTION: "شرح تراکنش بیش از حد مجاز است.",
  INVALID_IDEMPOTENCY_KEY: "شناسهٔ ثبت تکراری معتبر نیست؛ دوباره تلاش کنید.",
  INVALID_TRANSACTION_TYPE: "نوع تراکنش معتبر نیست.",
  TRANSACTION_NOT_FOUND: "تراکنش پیدا نشد.",
  UNKNOWN_CURRENCY: "در این فاز فقط تومان پشتیبانی می‌شود.",
};

function safeMessage(error: unknown) {
  const code =
    typeof error === "object" && error !== null && "message" in error
      ? String((error as { message?: unknown }).message).split(" ")[0]
      : "";
  return (
    ledgerErrorMessages[code] ??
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
    return { ok: false as const, message: safeMessage(error) };
  }
}
