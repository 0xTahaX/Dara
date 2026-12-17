// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GoalsPageClient } from "@/features/goals/goals-page-client";
import type { Goal } from "@/features/goals/types";

const actions = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn(), contribute: vi.fn(), voidContribution: vi.fn(), archive: vi.fn() }));
vi.mock("@/app/actions/goals", () => ({
  createGoalAction: actions.create, updateGoalAction: actions.update,
  addGoalContributionAction: actions.contribute, voidGoalContributionAction: actions.voidContribution,
  archiveGoalAction: actions.archive,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const contributionId = "22222222-2222-4222-8222-222222222222";
const goal = (): Goal => ({
  id: "11111111-1111-4111-8111-111111111111", title: "هدف نمونهٔ تست", targetAmount: { amount: 10_000_000, currency: "IRT" },
  currentAmount: { amount: 10_000_001, currency: "IRT" }, remainingAmount: { amount: 0, currency: "IRT" }, progressBp: 10_000, completed: true,
  startDate: "2026-12-01T12:00:00", dueDate: "2027-06-01T12:00:00", priority: "high", status: "completed", icon: "car", gradient: "green",
  contributions: [{ id: contributionId, date: "2026-12-10T12:00:00", amount: { amount: 10_000_001, currency: "IRT" }, status: "active", note: null }],
});

describe("goals page workflows", () => {
  it("shows the first-goal empty state and an empty archive notice", async () => {
    const user = userEvent.setup();
    render(<GoalsPageClient goals={[]} today="2026-12-15" />);
    expect(screen.getByText("اولین هدف پس‌انداز خود را بسازید")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /نمایش بایگانی‌شده‌ها/ }));
    expect(screen.getByText("هدف بایگانی‌شده‌ای وجود ندارد")).toBeInTheDocument();
  });

  it("validates the create dialog and keeps zero contribution blocked with the standalone explanation", async () => {
    const user = userEvent.setup();
    render(<GoalsPageClient goals={[goal()]} today="2026-12-15" />);
    expect(screen.getByLabelText(/پیشرفت هدف نمونهٔ تست/)).toHaveAttribute("aria-valuenow", "100");
    expect(screen.getByText(/باقی‌مانده:/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "ایجاد هدف جدید" }));
    await user.click(screen.getByRole("button", { name: "ایجاد هدف" }));
    expect(await screen.findByText("عنوان هدف را وارد کنید.")).toBeInTheDocument();
    expect(actions.create).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "افزودن پس‌انداز" }));
    expect(screen.getAllByText("این مبلغ از موجودی حساب‌ها کم نمی‌شود؛ فقط به عنوان پس‌انداز این هدف ثبت می‌شود.")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "ثبت پس‌انداز" }));
    expect(actions.contribute).not.toHaveBeenCalled();
  });

  it("uses confirmation dialogs for void and archive operations", async () => {
    const user = userEvent.setup();
    actions.voidContribution.mockResolvedValue({ ok: true });
    actions.archive.mockResolvedValue({ ok: true });
    render(<GoalsPageClient goals={[goal()]} today="2026-12-15" />);
    await user.click(screen.getByRole("button", { name: "جزئیات" }));
    await user.click(await screen.findByRole("button", { name: "ابطال" }));
    expect(screen.getByText("این مشارکت در تاریخچه باقی می‌ماند و از مبلغ فعال کم می‌شود.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "تأیید" }));
    expect(actions.voidContribution).toHaveBeenCalledWith({ contributionId, reason: null });
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "بایگانی" }));
    expect(screen.getByText("هدف و سابقهٔ مشارکت‌ها حفظ می‌شوند و افزودن پس‌انداز جدید غیرفعال خواهد شد.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "تأیید" }));
    expect(actions.archive).toHaveBeenCalledWith({ goalId: goal().id, reason: null });
  });
});
