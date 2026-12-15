import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ client: vi.fn(), rpc: vi.fn(), getUser: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: mocks.client }));
import { goalRowSchema, mapGoalRpcRow, SupabaseGoalsRepository } from "@/features/goals/supabase-repository";

const goalId = "11111111-1111-4111-8111-111111111111";
const contributionId = "22222222-2222-4222-8222-222222222222";
const validRow = {
  goal_id: goalId, title: "سفر", target_amount_minor: "10000000", currency_code: "IRT",
  start_date: "2026-01-01", due_date: "2027-01-01", priority: "high", note: null,
  current_amount_minor: "2500000", remaining_amount_minor: "7500000", progress_bp: 2500,
  completed: false, status: "in_progress", archived: false, archived_at: null,
  archive_reason: null, saved_this_month_minor: "500000", as_of_date: "2026-12-15",
  contributions: [{ contribution_id: contributionId, amount_minor: "2500000", currency_code: "IRT", contributed_on: "2026-12-10", note: "واریز", status: "active", voided_at: null, void_reason: null, created_at: "2026-12-10T10:00:00Z" }],
  created_at: "2026-01-01T10:00:00Z", updated_at: "2026-12-10T10:00:00Z",
};

function installClient() {
  mocks.client.mockResolvedValue({ auth: { getUser: mocks.getUser }, rpc: mocks.rpc });
  mocks.getUser.mockResolvedValue({ data: { user: { id: "session-owner" } }, error: null });
}

describe("Supabase goals repository contract", () => {
  beforeEach(() => { vi.clearAllMocks(); installClient(); mocks.rpc.mockResolvedValue({ data: [validRow], error: null }); });

  it("uses authenticated get_goals with the supplied Tehran/Jalali dates and maps exact amounts", async () => {
    const goals = await new SupabaseGoalsRepository().list({ today: "2026-12-15", monthStart: "2026-11-22", monthEnd: "2026-12-15" });
    expect(mocks.getUser).toHaveBeenCalledOnce();
    expect(mocks.rpc).toHaveBeenCalledWith("get_goals", { p_today: "2026-12-15", p_month_start: "2026-11-22", p_month_end: "2026-12-15" });
    expect(goals[0]).toMatchObject({ currentAmount: { amount: 2_500_000, currency: "IRT" }, remainingAmount: { amount: 7_500_000, currency: "IRT" }, progressBp: 2500, savedThisMonth: { amount: 500_000, currency: "IRT" }, contributions: [{ id: contributionId, amount: { amount: 2_500_000, currency: "IRT" }, status: "active" }] });
  });

  it("preserves minor-unit amounts as text for create, update, and contribution RPCs", async () => {
    mocks.rpc.mockImplementation(async (name: string) => {
      if (name === "add_goal_contribution") return { data: [{ contribution_id: contributionId, idempotent: false }], error: null };
      return { data: goalId, error: null };
    });
    const repo = new SupabaseGoalsRepository();
    await repo.create({ title: "هدف", targetMinor: "9007199254740991", startDate: "2026-12-01", dueDate: null, priority: "medium", note: null });
    expect(mocks.rpc).toHaveBeenLastCalledWith("create_goal", expect.objectContaining({ p_target_amount_minor: "9007199254740991", p_currency_code: "IRT" }));
    await repo.update({ goalId, title: "ویرایش", targetMinor: "10000000", dueDate: null, priority: "low", note: "یادداشت" });
    expect(mocks.rpc).toHaveBeenLastCalledWith("update_goal_details", { p_goal_id: goalId, p_title: "ویرایش", p_note: "یادداشت", p_priority: "low", p_due_date: null, p_target_amount_minor: "10000000" });
    await repo.contribute({ goalId, amountMinor: "9007199254740991", contributedOn: "2026-12-15", note: null, idempotencyKey: "stable-key" });
    expect(mocks.rpc).toHaveBeenLastCalledWith("add_goal_contribution", { p_goal_id: goalId, p_amount_minor: "9007199254740991", p_currency_code: "IRT", p_contributed_on: "2026-12-15", p_note: null, p_idempotency_key: "stable-key" });
  });

  it("validates void and archive UUID results", async () => {
    const repo = new SupabaseGoalsRepository();
    mocks.rpc.mockResolvedValue({ data: contributionId, error: null });
    expect(await repo.voidContribution(contributionId, "reason")).toBe(contributionId);
    expect(mocks.rpc).toHaveBeenLastCalledWith("void_goal_contribution", { p_contribution_id: contributionId, p_reason: "reason" });
    mocks.rpc.mockResolvedValue({ data: goalId, error: null });
    expect(await repo.archive(goalId, null)).toBe(goalId);
  });

  it("rejects malformed rows and inexact display-range money", async () => {
    expect(goalRowSchema.safeParse({ ...validRow, progress_bp: 10_001 }).success).toBe(false);
    expect(goalRowSchema.safeParse({ ...validRow, current_amount_minor: "1.5" }).success).toBe(false);
    expect(goalRowSchema.safeParse({ ...validRow, start_date: "2026-02-30" }).success).toBe(false);
    expect(() => mapGoalRpcRow({ ...validRow, target_amount_minor: "9007199254740992" } as never)).toThrow("نمایش دقیق");
    mocks.rpc.mockResolvedValue({ data: [{ ...validRow, progress_bp: 10001 }], error: null });
    await expect(new SupabaseGoalsRepository().list({ today: "2026-12-15", monthStart: "2026-11-22", monthEnd: "2026-12-15" })).rejects.toThrow();
  });

  it("rejects missing signed-in sessions", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
    await expect(new SupabaseGoalsRepository().list({ today: "2026-12-15", monthStart: "2026-11-22", monthEnd: "2026-12-15" })).rejects.toThrow("UNAUTHORIZED");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
