"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getRepositories } from "@/features/shared/data-repositories";
import { isE2eAuthBypassEnabled } from "@/lib/auth/e2e-bypass";
import { getVerifiedAuthUser } from "@/lib/auth/server-user";
import { NOTE_TARGET_TYPES } from "@/features/notes/types";

const uuid = z.string().uuid();
const noteSchema = z
  .object({
    id: uuid.optional(),
    title: z.string().trim().min(1).max(120),
    content: z.string().trim().min(1).max(10000),
    targetType: z.enum(NOTE_TARGET_TYPES).nullable(),
    targetId: uuid.nullable(),
    isPinned: z.boolean(),
    idempotencyKey: uuid.optional(),
  })
  .refine((v) => (v.targetType === null) === (v.targetId === null));

const errorMessages: Record<string, string> = {
  UNAUTHORIZED: "برای انجام این کار وارد حساب شوید.",
  NOTE_NOT_FOUND: "یادداشت پیدا نشد.",
  NOTE_ARCHIVED: "یادداشت بایگانی‌شده قابل ویرایش نیست.",
  INVALID_NOTE_TARGET: "پیوند یادداشت معتبر نیست.",
  IDEMPOTENCY_KEY_REUSED: "درخواست تکراری با محتوای متفاوت بود.",
};

async function run(
  operation: (
    repos: Awaited<ReturnType<typeof getRepositories>>,
  ) => Promise<string>,
) {
  try {
    if (!isE2eAuthBypassEnabled() && !(await getVerifiedAuthUser()))
      throw new Error("UNAUTHORIZED");
    const id = await operation(await getRepositories());
    revalidatePath("/notes");
    revalidatePath("/");
    return { ok: true as const, id };
  } catch (error) {
    const raw = error instanceof Error ? error.message : "";
    const code = raw.match(/[A-Z][A-Z_]{2,}/)?.[0];
    return {
      ok: false as const,
      message:
        (code && errorMessages[code]) ||
        "عملیات انجام نشد؛ اطلاعات را بررسی کنید.",
    };
  }
}

export async function saveNoteAction(input: unknown) {
  const parsed = noteSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false as const,
      message: "عنوان، متن و پیوند یادداشت را بررسی کنید.",
    };
  return run((repos) => repos.notes.createOrUpdate(parsed.data));
}

export async function archiveNoteAction(input: unknown) {
  const parsed = z.object({ id: uuid }).safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "یادداشت انتخاب‌شده معتبر نیست." };
  return run((repos) => repos.notes.archive(parsed.data.id));
}

export async function markNotificationReadAction(input: unknown) {
  const parsed = z.object({ id: uuid }).safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "اعلان انتخاب‌شده معتبر نیست." };
  return run((repos) => repos.notes.markNotificationRead(parsed.data.id));
}

export async function dismissNotificationAction(input: unknown) {
  const parsed = z.object({ id: uuid }).safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "اعلان انتخاب‌شده معتبر نیست." };
  return run((repos) => repos.notes.dismissNotification(parsed.data.id));
}

export async function setInstallmentReminderDaysAction(input: unknown) {
  const parsed = z
    .object({ days: z.number().int().min(0).max(30) })
    .safeParse(input);
  if (!parsed.success)
    return {
      ok: false as const,
      message: "مهلت یادآوری باید بین صفر تا ۳۰ روز باشد.",
    };
  try {
    if (!isE2eAuthBypassEnabled() && !(await getVerifiedAuthUser()))
      throw new Error("UNAUTHORIZED");
    const days = await (
      await getRepositories()
    ).notes.setInstallmentReminderDays(parsed.data.days);
    revalidatePath("/notes");
    return { ok: true as const, days };
  } catch {
    return { ok: false as const, message: "ذخیرهٔ تنظیم یادآوری انجام نشد." };
  }
}
