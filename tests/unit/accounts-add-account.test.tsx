// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(),
  createAccount: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastInfo: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh }),
}));
vi.mock("@/app/actions/ledger", () => ({
  createAccountAction: mocks.createAccount,
  createTransferAction: vi.fn(),
}));
vi.mock("sonner", () => ({
  toast: {
    success: mocks.toastSuccess,
    error: mocks.toastError,
    info: mocks.toastInfo,
  },
}));

import { AccountsPageClient } from "@/features/accounts/accounts-page-client";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderAccountsPage() {
  return render(
    <AccountsPageClient
      accounts={[]}
      transactions={[]}
      isMockData={false}
      recentMovements={[]}
      summary={{ total: [], cash: [], wallets: [], banks: [] }}
    />,
  );
}

describe("account creation feedback", () => {
  it("submits the exact opening amount and refreshes the account list on success", async () => {
    const user = userEvent.setup();
    mocks.createAccount.mockResolvedValue({ ok: true, id: "account-id" });
    renderAccountsPage();

    await user.click(screen.getAllByRole("button", { name: "افزودن حساب" })[0]);
    await user.type(screen.getByLabelText("نام حساب"), "مالی");
    await user.type(screen.getByLabelText("موجودی آغازین (تومان)"), "10000000");
    await user.click(screen.getByRole("button", { name: "ثبت حساب" }));

    await waitFor(() => {
      expect(mocks.createAccount).toHaveBeenCalledWith({
        name: "مالی",
        type: "bank",
        openingBalanceMinor: "10000000",
      });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith("حساب ثبت شد.");
    expect(mocks.refresh).toHaveBeenCalledOnce();
  });

  it("shows a safe message when the Server Action request itself rejects", async () => {
    const user = userEvent.setup();
    mocks.createAccount.mockRejectedValue(new Error("network unavailable"));
    renderAccountsPage();

    await user.click(screen.getAllByRole("button", { name: "افزودن حساب" })[0]);
    await user.type(screen.getByLabelText("نام حساب"), "مالی");
    await user.type(screen.getByLabelText("موجودی آغازین (تومان)"), "10000000");
    await user.click(screen.getByRole("button", { name: "ثبت حساب" }));

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        "ثبت حساب انجام نشد. اتصال را بررسی و دوباره تلاش کنید.",
      ),
    );
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});
