import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ repos: vi.fn(), user: vi.fn(), bypass: vi.fn(), revalidate: vi.fn(), create: vi.fn(), update: vi.fn(), contribute: vi.fn(), voidContribution: vi.fn(), archive: vi.fn(), accountWrite: vi.fn(), transactionWrite: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("@/features/shared/data-repositories", () => ({ getRepositories: mocks.repos }));
vi.mock("@/lib/auth/server-user", () => ({ getVerifiedAuthUser: mocks.user }));
vi.mock("@/lib/auth/e2e-bypass", () => ({ isE2eAuthBypassEnabled: mocks.bypass }));
vi.mock("@/lib/format/today", () => ({ getTodayIso: () => "2026-12-15" }));
import { addGoalContributionAction, archiveGoalAction, createGoalAction, updateGoalAction, voidGoalContributionAction } from "@/app/actions/goals";

const goalId = "11111111-1111-4111-8111-111111111111";
const contributionId = "22222222-2222-4222-8222-222222222222";
const goalPayload = { title: "سفر", targetMinor: "10000000", startDate: "2026-12-01", dueDate: "2027-06-01", priority: "high", note: null };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.bypass.mockReturnValue(false);
  mocks.user.mockResolvedValue({ id: "verified-owner" });
  mocks.create.mockResolvedValue(goalId); mocks.update.mockResolvedValue(goalId);
  mocks.contribute.mockResolvedValue(contributionId); mocks.voidContribution.mockResolvedValue(contributionId); mocks.archive.mockResolvedValue(goalId);
  mocks.repos.mockResolvedValue({ goals: { create: mocks.create, update: mocks.update, contribute: mocks.contribute, voidContribution: mocks.voidContribution, archive: mocks.archive }, accounts: { create: mocks.accountWrite, update: mocks.accountWrite }, transactions: { create: mocks.transactionWrite, void: mocks.transactionWrite } });
});

describe("goals Server Actions", () => {
  it("rejects unauthenticated mutations and invalid form values", async () => {
    mocks.user.mockResolvedValue(null);
    const unauth = await createGoalAction(goalPayload);
    expect(unauth).toEqual({ ok: false, message: "برای انجام این کار وارد حساب شوید." });
    const invalid = await createGoalAction({ ...goalPayload, targetMinor: "0" });
    expect(invalid.ok).toBe(false);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("calls create with validated input and invalidates all goal views", async () => {
    expect(await createGoalAction(goalPayload)).toEqual({ ok: true, id: goalId });
    expect(mocks.create).toHaveBeenCalledWith(goalPayload);
    for (const route of ["/goals", "/dashboard", "/reports"]) expect(mocks.revalidate).toHaveBeenCalledWith(route);
  });

  it("validates date and start-date immutability for edit and contribution", async () => {
    const badDue = await createGoalAction({ ...goalPayload, dueDate: "2026-12-01" });
    expect(badDue).toMatchObject({ ok: false, message: "تاریخ پایان باید بعد از شروع هدف باشد." });
    const updated = await updateGoalAction({ goalId, title: "سفر تازه", targetMinor: "12000000", dueDate: null, priority: "medium", note: null });
    expect(updated.ok).toBe(true);
    expect(mocks.update).toHaveBeenCalledWith({ goalId, title: "سفر تازه", targetMinor: "12000000", dueDate: null, priority: "medium", note: null });
    const beforeStart = await addGoalContributionAction({ goalId, amountMinor: "100", contributedOn: "2026-11-30", goalStartDate: "2026-12-01", note: null, idempotencyKey: "retry-key" });
    expect(beforeStart).toMatchObject({ ok: false, message: "تاریخ مشارکت نمی‌تواند پیش از شروع هدف باشد." });
    const tooFuture = await addGoalContributionAction({ goalId, amountMinor: "100", contributedOn: "2027-01-15", goalStartDate: "2026-12-01", note: null, idempotencyKey: "retry-key" });
    expect(tooFuture).toMatchObject({ ok: false, message: "تاریخ مشارکت نمی‌تواند بیش از ۳۰ روز آینده باشد." });
    expect(mocks.contribute).not.toHaveBeenCalled();
  });

  it("reuses the validated idempotency key and maps domain errors to Persian", async () => {
    expect(await addGoalContributionAction({ goalId, amountMinor: "2500000", contributedOn: "2026-12-15", goalStartDate: "2026-12-01", note: null, idempotencyKey: "stable-key" })).toEqual({ ok: true, id: contributionId });
    expect(mocks.contribute).toHaveBeenCalledWith({ goalId, amountMinor: "2500000", contributedOn: "2026-12-15", note: null, idempotencyKey: "stable-key" });
    mocks.archive.mockRejectedValue(new Error("GOAL_ARCHIVED"));
    expect(await archiveGoalAction({ goalId, reason: null })).toEqual({ ok: false, message: "هدف بایگانی شده و دیگر قابل ویرایش یا پس‌انداز نیست." });
  });

  it("keeps contribution and void actions standalone from account and transaction writes", async () => {
    expect(await addGoalContributionAction({ goalId, amountMinor: "2500000", contributedOn: "2026-12-15", goalStartDate: "2026-12-01", note: null, idempotencyKey: "standalone-key" })).toMatchObject({ ok: true });
    expect(await voidGoalContributionAction({ contributionId, reason: "اصلاح" })).toMatchObject({ ok: true });
    expect(mocks.contribute).toHaveBeenCalledOnce();
    expect(mocks.voidContribution).toHaveBeenCalledOnce();
    expect(mocks.accountWrite).not.toHaveBeenCalled();
    expect(mocks.transactionWrite).not.toHaveBeenCalled();
    expect(mocks.revalidate.mock.calls.map(([route]) => route)).toEqual(expect.arrayContaining(["/goals", "/dashboard", "/reports"]));
  });

  it("supports archive with an optional reason", async () => {
    expect(await archiveGoalAction({ goalId, reason: null })).toMatchObject({ ok: true });
    expect(mocks.archive).toHaveBeenCalledWith(goalId, null);
  });
});
