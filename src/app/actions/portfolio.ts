"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getRepositories } from "@/features/shared/data-repositories";
import { isE2eAuthBypassEnabled } from "@/lib/auth/e2e-bypass";
import { getVerifiedAuthUser } from "@/lib/auth/server-user";
import { isIsoDate } from "@/lib/format/jalali-date";
import { getTodayIso } from "@/lib/format/today";
import { TRADE_MARKET_SYMBOLS } from "@/lib/market-data/market-link";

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
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "PGRST202"
    )
      return {
        ok: false as const,
        message:
          "اتصال نمادهای بازار هنوز در پایگاه داده فعال نشده است؛ تغییری ذخیره نشد.",
      };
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
      INVALID_MARKET_SYMBOL: "نماد بازار انتخاب‌شده پشتیبانی نمی‌شود.",
      TRADE_MARKET_SYMBOL_MISMATCH:
        "نماد بازار باید با نماد همین معامله مطابقت داشته باشد.",
      UNSUPPORTED_MARKET_CURRENCY:
        "اتصال بازار و ثبت قیمت فقط برای معاملات با واحد پول تومان (IRT) مجاز است.",
      TRADE_NOT_OPEN: "فقط برای معاملهٔ باز می‌توان نماد یا قیمت مرجع ثبت کرد.",
      MARKET_SYMBOL_REQUIRED: "ابتدا نماد بازار را به معامله متصل کنید.",
      INVALID_MARK_PRICE: "قیمت بازار معتبر نیست.",
      INVALID_MARK_DATE: "تاریخ قیمت بازار معتبر نیست.",
      INVALID_MARK_PROVENANCE: "منبع یا زمان دریافت قیمت معتبر نیست.",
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

export async function setPortfolioTradeMarketSymbolAction(input: unknown) {
  const parsed = z
    .object({
      tradeId: uuid,
      currencyCode: z.enum(["IRT", "USD", "IRR"]),
      marketSymbol: z
        .string()
        .nullable()
        .refine(
          (symbol) =>
            symbol === null ||
            TRADE_MARKET_SYMBOLS.some(([candidate]) => candidate === symbol),
        ),
    })
    .safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "نماد بازار انتخاب‌شده معتبر نیست." };
  if (parsed.data.currencyCode !== "IRT")
    return {
      ok: false as const,
      message:
        "اتصال بازار و ثبت قیمت فقط برای معاملات با واحد پول تومان (IRT) مجاز است.",
    };
  return run(() =>
    getRepositories().then((repos) =>
      repos.portfolio.setMarketSymbol(parsed.data),
    ),
  );
}

export async function savePortfolioMarkPriceAction(input: unknown) {
  const parsed = z
    .object({
      tradeId: uuid,
      currencyCode: z.enum(["IRT", "USD", "IRR"]),
      markPriceMinor: z
        .string()
        .max(38)
        .regex(/^[1-9][0-9]*$/)
        .nullable(),
      markPriceOn: date.nullable(),
      source: z.literal("Nobitex").nullable(),
      fetchedAt: z.string().datetime({ offset: true }).nullable(),
    })
    .refine(
      (value) =>
        (value.markPriceMinor === null &&
          value.markPriceOn === null &&
          value.source === null &&
          value.fetchedAt === null) ||
        (value.markPriceMinor !== null &&
          value.markPriceOn !== null &&
          ((value.source === null && value.fetchedAt === null) ||
            (value.source === "Nobitex" && value.fetchedAt !== null))),
    )
    .safeParse(input);
  if (
    !parsed.success ||
    BigInt(
      parsed.success && parsed.data.markPriceMinor
        ? parsed.data.markPriceMinor
        : "0",
    ) >=
      10n ** 38n
  )
    return { ok: false as const, message: "قیمت یا زمان دریافت معتبر نیست." };
  if (parsed.data.currencyCode !== "IRT")
    return {
      ok: false as const,
      message:
        "اتصال بازار و ثبت قیمت فقط برای معاملات با واحد پول تومان (IRT) مجاز است.",
    };
  if (parsed.data.markPriceOn && parsed.data.markPriceOn > getTodayIso())
    return {
      ok: false as const,
      message: "تاریخ قیمت بازار نمی‌تواند در آینده باشد.",
    };
  return run(() =>
    getRepositories().then((repos) =>
      repos.portfolio.setMarkPrice(parsed.data),
    ),
  );
}
