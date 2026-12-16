"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getRepositories } from "@/features/shared/data-repositories";
import { isE2eAuthBypassEnabled } from "@/lib/auth/e2e-bypass";
import { getVerifiedAuthUser } from "@/lib/auth/server-user";
import { isIsoDate } from "@/lib/format/jalali-date";
import { getTodayIso } from "@/lib/format/today";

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
  valuedOn: z.string().refine(isIsoDate),
  idempotencyKey: z.string().trim().min(1).max(180),
});

function messageFor(error: unknown) {
  const raw =
    typeof error === "object" && error !== null && "message" in error
      ? String((error as { message?: unknown }).message)
      : "";
  const code = raw.match(/[A-Z][A-Z_]{2,}/)?.[0];
  const known: Record<string, string> = {
    INVALID_NAME: "نام دارایی را بررسی کنید.",
    INVALID_CATEGORY: "دسته‌بندی انتخاب‌شده معتبر نیست.",
    INVALID_AMOUNT: "مبلغ باید یک عدد صحیح مثبت باشد.",
    INVALID_VALUATION_DATE: "تاریخ ارزش‌گذاری معتبر نیست.",
    IDEMPOTENCY_KEY_REUSED:
      "درخواست تکراری با اطلاعات متفاوت بود؛ دوباره تلاش کنید.",
    UNAUTHORIZED: "برای ثبت دارایی وارد حساب شوید.",
  };
  if (code && known[code]) return known[code];
  return "ثبت دارایی انجام نشد؛ دوباره تلاش کنید.";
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
