// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GlobalSearch } from "@/features/search/global-search";

const { push, searchRecordsAction } = vi.hoisted(() => ({
  push: vi.fn(),
  searchRecordsAction: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/app/actions/search", () => ({ searchRecordsAction }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("global search and quick actions", () => {
  it("opens with Ctrl+K, filters destinations, and offers a quick transaction", async () => {
    const user = userEvent.setup();
    render(<GlobalSearch />);
    await user.keyboard("{Control>}k{/Control}");
    expect(screen.getByRole("dialog")).toBeVisible();
    expect(
      screen.getByRole("button", { name: /ثبت تراکنش جدید/ }),
    ).toBeVisible();
    await user.type(
      screen.getByRole("textbox", { name: "عبارت جستجو" }),
      "حساب",
    );
    expect(screen.getByRole("link", { name: "حساب‌ها" })).toHaveAttribute(
      "href",
      "/accounts",
    );
    await user.clear(screen.getByRole("textbox", { name: "عبارت جستجو" }));
    await user.click(screen.getByRole("button", { name: /ثبت تراکنش جدید/ }));
    expect(push).toHaveBeenCalledWith("/transactions?quick=create");
  });

  it("shows owner-scoped record results and partial-source status", async () => {
    searchRecordsAction.mockResolvedValue({
      ok: true,
      partial: true,
      results: [
        {
          id: "note-1",
          kind: "note",
          title: "برنامه ماهانه",
          description: "یادداشت",
          href: "/notes",
        },
      ],
    });
    render(<GlobalSearch />);
    fireEvent.click(screen.getByRole("button", { name: "جستجوی سراسری" }));
    fireEvent.change(screen.getByRole("textbox", { name: "عبارت جستجو" }), {
      target: { value: "برنامه" },
    });
    fireEvent.click(screen.getByRole("button", { name: "جستجو" }));
    await waitFor(() =>
      expect(screen.getByText("برنامه ماهانه")).toBeVisible(),
    );
    expect(screen.getByText(/ممکن است کامل نباشند/)).toBeVisible();
    expect(searchRecordsAction).toHaveBeenCalledWith("برنامه");
  });
});
