"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getRepositories } from "@/features/shared/data-repositories";
import { isE2eAuthBypassEnabled } from "@/lib/auth/e2e-bypass";
import { getVerifiedAuthUser } from "@/lib/auth/server-user";
import { isIsoDate } from "@/lib/format/jalali-date";
import { getTodayIso } from "@/lib/format/today";
import { ASSET_MARKET_SYMBOLS } from "@/lib/market-data/market-link";

const inputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  category: z.enum(["crypto", "investment", "gold_fx", "other"]),
  amountMinor: z
    .string()
    .max(16)
    .regex(/^[1-9][0-9]*$/)
    .refine(
      (text) =>
        /^[1-9][0-9]*$/.test(text) &&
        BigInt(text) <= BigInt(Number.MAX_SAFE_INTEGER),
    ),
  costBasisMinor: z
    .string()
    .max(16)
    .regex(/^(0|[1-9][0-9]*)$/)
    .refine(
      (text) =>
        /^(0|[1-9][0-9]*)$/.test(text) &&
        BigInt(text) <= BigInt(Number.MAX_SAFE_INTEGER),
    ),
  quantity: z
    .string()
    .max(50)
    .optional()
    .refine(
      (text) =>
        text === undefined ||
        (/^(0|[1-9]\d*)(?:\.\d{1,18})?$/.test(text) &&
          BigInt(text.replace(".", "")) > 0n),
    ),
  unit: z.string().trim().max(40).optional(),
  note: z.string().max(2000).optional(),
  valuedOn: z.string().refine(isIsoDate),
  idempotencyKey: z.string().trim().min(1).max(180),
});

function messageFor(error: unknown) {
  const raw =
    typeof error === "object" && error !== null && "message" in error
      ? String((error as { message?: unknown }).message)
      : "";
  const code = raw.match(/[A-Z][A-Z_]{2,}/)?.[0];
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "PGRST202"
  )
    return "اتصال نمادهای بازار هنوز در پایگاه داده فعال نشده است؛ فعلاً تغییری ذخیره نشد.";
  const known: Record<string, string> = {
    INVALID_NAME: "نام دارایی را بررسی کنید.",
    INVALID_CATEGORY: "دسته‌بندی انتخاب‌شده معتبر نیست.",
    INVALID_AMOUNT: "مبلغ باید یک عدد صحیح مثبت باشد.",
    INVALID_QUANTITY: "مقدار دارایی را بررسی کنید.",
    INVALID_UNIT: "واحد دارایی را بررسی کنید.",
    INVALID_NOTE: "یادداشت از حد مجاز طولانی‌تر است.",
    INVALID_VALUATION_DATE: "تاریخ ارزش‌گذاری معتبر نیست.",
    INVALID_OPENED_DATE: "تاریخ شروع دارایی معتبر نیست.",
    INVALID_ARCHIVE_REASON: "دلیل بایگانی معتبر نیست.",
    IDEMPOTENCY_KEY_REUSED:
      "درخواست تکراری با اطلاعات متفاوت بود؛ دوباره تلاش کنید.",
    UNAUTHORIZED: "برای ثبت دارایی وارد حساب شوید.",
    INVALID_MARKET_SYMBOL: "نماد بازار انتخاب‌شده پشتیبانی نمی‌شود.",
    UNSUPPORTED_MARKET_CURRENCY:
      "اتصال بازار فقط برای دارایی‌های با واحد پول تومان (IRT) مجاز است.",
    ASSET_NOT_FOUND: "دارایی پیدا نشد.",
    ASSET_ARCHIVED: "دارایی بایگانی‌شده قابل تغییر نیست.",
  };
  if (code && known[code]) return known[code];
  return "ثبت دارایی انجام نشد؛ دوباره تلاش کنید.";
}

export async function setAssetMarketSymbolAction(value: unknown) {
  const parsed = z
    .object({
      assetId: z.string().uuid(),
      currencyCode: z.enum(["IRT", "USD", "IRR"]),
      marketSymbol: z
        .string()
        .nullable()
        .refine(
          (symbol) =>
            symbol === null ||
            ASSET_MARKET_SYMBOLS.some(([candidate]) => candidate === symbol),
        ),
    })
    .safeParse(value);
  if (!parsed.success)
    return { ok: false as const, message: "نماد بازار انتخاب‌شده معتبر نیست." };
  if (parsed.data.currencyCode !== "IRT")
    return {
      ok: false as const,
      message:
        "اتصال بازار فقط برای دارایی‌های با واحد پول تومان (IRT) مجاز است.",
    };
  try {
    if (!isE2eAuthBypassEnabled() && !(await getVerifiedAuthUser()))
      throw new Error("UNAUTHORIZED");
    const repositories = await getRepositories();
    const id = await repositories.assets.setMarketSymbol(
      parsed.data.assetId,
      parsed.data.marketSymbol,
      parsed.data.currencyCode,
    );
    for (const route of ["/assets", "/dashboard", "/reports"])
      revalidatePath(route);
    return { ok: true as const, id };
  } catch (error) {
    return { ok: false as const, message: messageFor(error) };
  }
}

export async function addAssetValuationAction(value: unknown) {
  const parsed = z
    .object({
      assetId: z.string().uuid(),
      currencyCode: z.enum(["IRT", "USD", "IRR"]),
      amountMinor: z
        .string()
        .max(38)
        .regex(/^[1-9][0-9]*$/),
      valuedOn: z.string().refine(isIsoDate),
      note: z.string().max(2000),
      idempotencyKey: z.string().uuid(),
    })
    .safeParse(value);
  if (
    !parsed.success ||
    BigInt(parsed.success ? parsed.data.amountMinor : "0") >= 10n ** 38n
  )
    return { ok: false as const, message: "مبلغ ارزش‌گذاری معتبر نیست." };
  if (parsed.data.currencyCode !== "IRT")
    return {
      ok: false as const,
      message: "ثبت ارزش با نرخ بازار فقط برای دارایی IRT مجاز است.",
    };
  if (parsed.data.valuedOn > getTodayIso())
    return {
      ok: false as const,
      message: "تاریخ ارزش‌گذاری نمی‌تواند در آینده باشد.",
    };
  try {
    if (!isE2eAuthBypassEnabled() && !(await getVerifiedAuthUser()))
      throw new Error("UNAUTHORIZED");
    const repositories = await getRepositories();
    const id = await repositories.assets.addValuation(parsed.data);
    for (const route of ["/assets", "/dashboard", "/reports"])
      revalidatePath(route);
    return { ok: true as const, id };
  } catch (error) {
    return { ok: false as const, message: messageFor(error) };
  }
}

export async function createAssetAction(value: unknown) {
  const parsed = inputSchema.safeParse(value);
  if (!parsed.success)
    return { ok: false as const, message: "اطلاعات دارایی را بررسی کنید." };
  if (parsed.data.valuedOn > getTodayIso())
    return {
      ok: false as const,
      message: "تاریخ ارزش‌گذاری نمی‌تواند در آینده باشد.",
    };
  try {
    if (!isE2eAuthBypassEnabled() && !(await getVerifiedAuthUser()))
      throw new Error("UNAUTHORIZED");
    const repositories = await getRepositories();
    const id = await repositories.assets.create(parsed.data);
    for (const route of ["/assets", "/dashboard", "/reports"])
      revalidatePath(route);
    return { ok: true as const, id };
  } catch (error) {
    return { ok: false as const, message: messageFor(error) };
  }
}

const updateAssetSchema = z.object({
  assetId: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  category: z.enum(["crypto", "investment", "gold_fx", "other"]),
  quantity: z
    .string()
    .max(50)
    .optional()
    .refine(
      (text) =>
        text === undefined ||
        (/^(0|[1-9]\d*)(?:\.\d{1,18})?$/.test(text) &&
          BigInt(text.replace(".", "")) > 0n),
    ),
  unit: z.string().trim().max(40).optional(),
  costBasisMinor: z
    .string()
    .max(16)
    .regex(/^(0|[1-9][0-9]*)$/)
    .refine(
      (text) =>
        /^(0|[1-9][0-9]*)$/.test(text) &&
        BigInt(text) <= BigInt(Number.MAX_SAFE_INTEGER),
    ),
  openedOn: z
    .string()
    .nullable()
    .optional()
    .refine((date) => date === undefined || date === null || isIsoDate(date)),
  note: z.string().max(2000).nullable().optional(),
});

export async function updateAssetDetailsAction(value: unknown) {
  const parsed = updateAssetSchema.safeParse(value);
  if (!parsed.success)
    return { ok: false as const, message: "اطلاعات دارایی را بررسی کنید." };
  try {
    if (!isE2eAuthBypassEnabled() && !(await getVerifiedAuthUser()))
      throw new Error("UNAUTHORIZED");
    const repositories = await getRepositories();
    const id = await repositories.assets.updateDetails(parsed.data);
    for (const route of ["/assets", "/dashboard", "/reports"])
      revalidatePath(route);
    return { ok: true as const, id };
  } catch (error) {
    return { ok: false as const, message: messageFor(error) };
  }
}

export async function archiveAssetAction(value: unknown) {
  const parsed = z
    .object({
      assetId: z.string().uuid(),
      reason: z.string().trim().min(1).max(500),
    })
    .safeParse(value);
  if (!parsed.success)
    return {
      ok: false as const,
      message: "درخواست بایگانی دارایی معتبر نیست.",
    };
  try {
    if (!isE2eAuthBypassEnabled() && !(await getVerifiedAuthUser()))
      throw new Error("UNAUTHORIZED");
    const repositories = await getRepositories();
    const archivedAt = await repositories.assets.archive(
      parsed.data.assetId,
      parsed.data.reason,
    );
    for (const route of ["/assets", "/dashboard", "/reports"])
      revalidatePath(route);
    return { ok: true as const, archivedAt };
  } catch (error) {
    return { ok: false as const, message: messageFor(error) };
  }
}
