"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getRepositories } from "@/features/shared/data-repositories";
import { getVerifiedAuthUser } from "@/lib/auth/server-user";
import { isE2eAuthBypassEnabled } from "@/lib/auth/e2e-bypass";
import { addIsoDays, isIsoDate } from "@/lib/format/jalali-date";
import { getTodayIso } from "@/lib/format/today";
import { ledgerErrorMessages } from "@/lib/ledger/error-messages";

const uuid = z.string().uuid();
const positiveMinor = z.string().max(38).regex(/^[1-9][0-9]*$/);
const note = z.string().trim().max(2000).nullable();
const reason = z.string().trim().max(500).nullable();
const goalFields = z.object({
  title: z.string().trim().min(1).max(120),
  targetMinor: positiveMinor,
  startDate: z.string().refine(isIsoDate),
  dueDate: z.string().refine(isIsoDate).nullable(),
  priority: z.enum(["high", "medium", "low"]),
  note,
});

async function requireOwner() {
  if (isE2eAuthBypassEnabled()) return;
  if (!(await getVerifiedAuthUser())) throw new Error("UNAUTHORIZED");
}

function errorMessage(error: unknown) {
  const raw =
    typeof error === "object" && error !== null && "message" in error
      ? String((error as { message?: unknown }).message)
      : "";
  const code = raw.match(/[A-Z][A-Z_]{2,}/)?.[0] ?? "";
  if (ledgerErrorMessages[code]) return ledgerErrorMessages[code];
  if (raw.includes("محدودهٔ نمایش دقیق")) return raw;
  return "انجام عملیات هدف پس‌انداز ممکن نشد؛ دوباره تلاش کنید.";
}

function revalidateGoalViews() {
  for (const route of ["/goals", "/dashboard", "/reports"])
    revalidatePath(route);
}

async function mutate(operation: () => Promise<string>) {
  try {
    await requireOwner();
    const id = await operation();
    revalidateGoalViews();
    return { ok: true as const, id };
  } catch (error) {
    return { ok: false as const, message: errorMessage(error) };
  }
}

export async function createGoalAction(input: unknown) {
  const parsed = goalFields.safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "اطلاعات هدف را بررسی کنید." };
  if (parsed.data.dueDate && parsed.data.dueDate <= parsed.data.startDate)
    return { ok: false as const, message: "تاریخ پایان باید بعد از شروع هدف باشد." };
  return mutate(() => getRepositories().then((repos) => repos.goals.create(parsed.data)));
}

export async function updateGoalAction(input: unknown) {
  const parsed = z
    .object({ goalId: uuid, ...goalFields.shape })
    .omit({ startDate: true })
    .safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "اطلاعات ویرایش هدف را بررسی کنید." };
  return mutate(() =>
    getRepositories().then((repos) =>
      repos.goals.update({ ...parsed.data, targetMinor: parsed.data.targetMinor }),
    ),
  );
}

export async function addGoalContributionAction(input: unknown) {
  const parsed = z
    .object({
      goalId: uuid,
      amountMinor: positiveMinor,
      contributedOn: z.string().refine(isIsoDate),
      note,
      idempotencyKey: z.string().trim().min(1).max(180),
      goalStartDate: z.string().refine(isIsoDate),
    })
    .safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "اطلاعات پس‌انداز را بررسی کنید." };
  const today = getTodayIso();
  if (parsed.data.contributedOn < parsed.data.goalStartDate)
    return { ok: false as const, message: ledgerErrorMessages.CONTRIBUTION_BEFORE_START };
  if (parsed.data.contributedOn > addIsoDays(today, 30))
    return { ok: false as const, message: ledgerErrorMessages.FUTURE_CONTRIBUTION_DATE };
  return mutate(() =>
    getRepositories().then((repos) =>
      repos.goals.contribute({
        goalId: parsed.data.goalId,
        amountMinor: parsed.data.amountMinor,
        contributedOn: parsed.data.contributedOn,
        note: parsed.data.note,
        idempotencyKey: parsed.data.idempotencyKey,
      }),
    ),
  );
}

export async function voidGoalContributionAction(input: unknown) {
  const parsed = z.object({ contributionId: uuid, reason }).safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "شناسه و دلیل ابطال را بررسی کنید." };
  return mutate(() =>
    getRepositories().then((repos) =>
      repos.goals.voidContribution(
        parsed.data.contributionId,
        parsed.data.reason?.trim() || null,
      ),
    ),
  );
}

export async function archiveGoalAction(input: unknown) {
  const parsed = z.object({ goalId: uuid, reason }).safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "شناسه و دلیل بایگانی را بررسی کنید." };
  return mutate(() =>
    getRepositories().then((repos) =>
      repos.goals.archive(parsed.data.goalId, parsed.data.reason?.trim() || null),
    ),
  );
}
