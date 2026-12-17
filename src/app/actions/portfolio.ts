"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getRepositories } from "@/features/shared/data-repositories";
import { isE2eAuthBypassEnabled } from "@/lib/auth/e2e-bypass";
import { getVerifiedAuthUser } from "@/lib/auth/server-user";
import { isIsoDate } from "@/lib/format/jalali-date";

const uuid = z.string().uuid();
const minor = z
  .string()
  .max(38)
  .regex(/^(0|[1-9][0-9]*)$/);
const positiveMinor = z
  .string()
  .max(38)
  .regex(/^[1-9][0-9]*$/);
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isIsoDate);
async function requireOwner() {
  if (isE2eAuthBypassEnabled()) return;
  if (!(await getVerifiedAuthUser())) throw new Error("UNAUTHORIZED");
}
async function run(operation: () => Promise<string>) {
  try {
    await requireOwner();
    const id = await operation();
    revalidatePath("/portfolio");
    return { ok: true as const, id };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const code = message.match(/[A-Z][A-Z_]{2,}/)?.[0];
    const messages: Record<string, string> = {
      UNAUTHORIZED: "برای انجام این کار وارد حساب شوید.",
      INVALID_AMOUNT: "مبلغ واردشده معتبر نیست.",
      INVALID_QUANTITY: "مقدار باید حداکثر سه رقم اعشار داشته باشد.",
      INVALID_SYMBOL: "نماد دارایی معتبر نیست.",
      INVALID_NAME: "نام دارایی معتبر نیست.",
      INVALID_JOURNAL_ENTRY: "یادداشت معاملاتی را بررسی کنید.",
      TRADE_NOT_FOUND: "معامله پیدا نشد.",
      TRADE_ALREADY_CLOSED: "این معامله قبلاً بسته شده است.",
      TRADE_VOIDED: "معاملهٔ ابطال‌شده قابل ویرایش نیست.",
      INVALID_VOID_REASON: "برای ابطال، دلیل معتبری وارد کنید.",
      TRADE_ALREADY_VOID: "این معامله قبلاً باطل شده است.",
      IDEMPOTENCY_KEY_REUSED:
        "درخواست تکراری با اطلاعات متفاوت بود؛ دوباره تلاش کنید.",
    };
    return {
      ok: false as const,
      message:
        (code && messages[code]) ||
        "عملیات انجام نشد؛ اطلاعات را بررسی و دوباره تلاش کنید.",
    };
  }
}

export async function createPortfolioTradeAction(input: unknown) {
  const parsed = z
    .object({
      symbol: z
        .string()
        .trim()
        .min(1)
        .max(20)
        .regex(/^[A-Za-z0-9._-]+$/),
      name: z.string().trim().min(1).max(120),
      side: z.enum(["buy", "sell"]),
      quantityMilliunits: z.string().regex(/^[1-9][0-9]{0,14}$/),
      priceMinor: positiveMinor,
      feeMinor: minor,
      date,
      idempotencyKey: uuid,
    })
    .safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "اطلاعات معامله را بررسی کنید." };
  return run(() =>
    getRepositories().then((repos) => repos.portfolio.create(parsed.data)),
  );
}

export async function savePortfolioJournalAction(input: unknown) {
  const parsed = z
    .object({
      tradeId: uuid,
      date,
      strategy: z.string().trim().max(120),
      mentalState: z.string().trim().max(120),
      thesis: z.string().trim().max(2000),
      notes: z.string().trim().max(4000),
    })
    .refine((value) =>
      Boolean(
        value.strategy || value.mentalState || value.thesis || value.notes,
      ),
    )
    .safeParse(input);
  if (!parsed.success)
    return {
      ok: false as const,
      message: "حداقل یک بخش از یادداشت معاملاتی را تکمیل کنید.",
    };
  return run(() =>
    getRepositories().then((repos) => repos.portfolio.saveJournal(parsed.data)),
  );
}

export async function voidPortfolioTradeAction(input: unknown) {
  const parsed = z
    .object({ tradeId: uuid, reason: z.string().trim().min(1).max(500) })
    .safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "دلیل ابطال را وارد کنید." };
  return run(() =>
    getRepositories().then((repos) =>
      repos.portfolio.void(parsed.data.tradeId, parsed.data.reason),
    ),
  );
}

export async function closePortfolioTradeAction(input: unknown) {
  const parsed = z
    .object({
      tradeId: uuid,
      exitPriceMinor: positiveMinor,
    })
    .safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "قیمت خروج معتبر نیست." };
  return run(() =>
    getRepositories().then((repos) =>
      repos.portfolio.close(parsed.data.tradeId, parsed.data.exitPriceMinor),
    ),
  );
}
