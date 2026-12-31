// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  JalaliDatePicker,
  JalaliDateRangePicker,
  MoneyInput,
} from "@/components/dara";
import {
  formatIsoDateJalali,
  getJalaliRangePreset,
  addIsoDays,
  getTodayIsoDate,
  isIsoDate,
} from "@/lib/format/jalali-date";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { GoalsPageClient } from "@/features/goals/goals-page-client";
import {
  MOCK_INSTALLMENT_PAYMENTS,
  MOCK_INSTALLMENTS,
  MOCK_INSTALLMENT_PLANS,
} from "@/features/installments/mock-data";
import { InstallmentsPageClient } from "@/features/installments/installments-page-client";
import { NewTransactionDialog } from "@/features/transactions/new-transaction-dialog";
import { TransactionsPageClient } from "@/features/transactions/transactions-page-client";
import { MOCK_ACCOUNTS } from "@/features/accounts/mock-data";
import { MOCK_CATEGORIES } from "@/features/categories/mock-data";
import { AccountsPageClient } from "@/features/accounts/accounts-page-client";
import { getAccountOverview } from "@/features/accounts/selectors";
import AppError from "@/app/(app)/error";
import ReportsError from "@/app/(app)/reports/error";

vi.mock("@/components/ui/chart", () => {
  const passthrough = ({ children }: { children?: React.ReactNode }) => (
    <div>{children}</div>
  );
  return {
    Cell: () => null,
    ChartContainer: passthrough,
    ChartTooltip: () => null,
    Pie: passthrough,
    PieChart: passthrough,
    ResponsiveContainer: passthrough,
  };
});

afterEach(() => {
  cleanup();
  window.innerWidth = 1024;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const dateValues = [
  ["undefined", undefined],
  ["null", null],
  ["empty", ""],
  ["valid ISO", "2025-03-20"],
  ["invalid", "not-a-date"],
] as const;

describe.each(dateValues)(
  "JalaliDatePicker opens for %s value",
  (_name, value) => {
    it("renders a calendar without throwing", async () => {
      const user = userEvent.setup();
      render(
        <JalaliDatePicker
          value={value as string | undefined}
          onChange={vi.fn()}
          label="تاریخ آزمایشی"
        />,
      );

      await user.click(screen.getByRole("button", { name: /تاریخ آزمایشی/ }));
      expect(await screen.findByRole("grid")).toBeInTheDocument();
    });
  },
);

describe("Jalali calendar behavior", () => {
  it("uses equal square day and blank cells with Persian digits", async () => {
    const user = userEvent.setup();
    render(
      <JalaliDatePicker
        value="2025-03-21"
        onChange={vi.fn()}
        label="تقویم مربع"
      />,
    );
    await user.click(screen.getByRole("button", { name: /تقویم مربع/ }));
    const grid = await screen.findByRole("grid");
    const cells = within(grid).getAllByRole("gridcell");
    expect(cells.length % 7).toBe(0);
    for (const cell of cells) {
      expect(cell).toHaveClass("size-10");
    }
    const dayButtons = cells.filter((cell) => cell.tagName === "BUTTON");
    expect(
      dayButtons.every((day) => /^[۰-۹]+$/.test(day.textContent ?? "")),
    ).toBe(true);
    expect(
      screen.getByRole("button", { name: "انتخاب ماه یا سال" }),
    ).toHaveTextContent("۱۴۰۴");
  });

  it("has seven weekday headings, 31 day cells, and selects a day", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <JalaliDatePicker
        value="2025-03-21"
        onChange={onChange}
        label="تاریخ انتخابی"
      />,
    );

    await user.click(screen.getByRole("button", { name: /تاریخ انتخابی/ }));
    const dialog = await screen.findByRole("dialog", { name: /تاریخ انتخابی/ });
    expect(dialog).toHaveClass(
      "bg-popover",
      "border-border",
      "shadow-xl",
      "z-50",
    );
    const grid = await screen.findByRole("grid");
    expect(within(grid).getAllByRole("columnheader")).toHaveLength(7);
    const dayButtons = within(grid)
      .getAllByRole("gridcell")
      .filter((cell) => cell.tagName === "BUTTON");
    expect(dayButtons).toHaveLength(31);
    expect(grid.querySelector('[role="row"]')).toHaveClass("grid-cols-7");

    await user.click(
      within(grid).getByRole("gridcell", {
        name: formatIsoDateJalali("2025-03-22", true),
      }),
    );
    expect(onChange).toHaveBeenCalledWith("2025-03-22");
  });

  it("keeps previous/next month controls and chevrons aligned in RTL", async () => {
    const user = userEvent.setup();
    render(
      <JalaliDatePicker
        value="2025-03-21"
        onChange={vi.fn()}
        label="ناوبری ماه"
      />,
    );
    await user.click(screen.getByRole("button", { name: /ناوبری ماه/ }));
    await screen.findByRole("grid");
    const title = screen.getByRole("button", { name: "انتخاب ماه یا سال" });
    expect(title).toHaveTextContent("فروردین ۱۴۰۴");
    expect(screen.getByRole("button", { name: "ماه قبل" })).toContainElement(
      document.querySelector(".lucide-chevron-right"),
    );
    await user.click(screen.getByRole("button", { name: "ماه بعد" }));
    expect(title).toHaveTextContent("اردیبهشت ۱۴۰۴");
    await user.click(screen.getByRole("button", { name: "ماه قبل" }));
    expect(title).toHaveTextContent("فروردین ۱۴۰۴");
  });

  it("supports arrow, Enter and Escape keyboard controls", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <JalaliDatePicker
        value="2025-03-20"
        onChange={onChange}
        label="تاریخ صفحه‌کلید"
      />,
    );

    await user.click(screen.getByRole("button", { name: /تاریخ صفحه‌کلید/ }));
    await screen.findByRole("grid");
    await user.keyboard("{ArrowRight}{Enter}");
    expect(onChange).toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /تاریخ صفحه‌کلید/ }));
    await screen.findByRole("grid");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
  });

  it.each([767, 768])(
    "switches the single picker at the md breakpoint (%ipx)",
    async (width) => {
      const user = userEvent.setup();
      window.innerWidth = width;
      render(
        <JalaliDatePicker
          value="2025-03-21"
          onChange={vi.fn()}
          label="مرز md"
        />,
      );
      await user.click(screen.getByRole("button", { name: /مرز md/ }));
      const dialog = await screen.findByRole("dialog", { name: /مرز md/ });
      if (width === 767) {
        expect(dialog).toHaveAttribute("data-slot", "sheet-content");
      } else {
        expect(dialog).not.toHaveAttribute("data-slot", "sheet-content");
      }
      expect(await screen.findByRole("grid")).toBeInTheDocument();
    },
  );

  it("ignores malformed optional bounds instead of converting them", async () => {
    const user = userEvent.setup();
    render(
      <JalaliDatePicker
        value="2025-03-21"
        min=""
        max="not-an-iso-date"
        onChange={vi.fn()}
        label="تاریخ با مرز نامعتبر"
      />,
    );
    await user.click(
      screen.getByRole("button", { name: /تاریخ با مرز نامعتبر/ }),
    );
    expect(await screen.findByRole("grid")).toBeInTheDocument();
  });

  it("disables days outside the inclusive min/max range", async () => {
    const user = userEvent.setup();
    render(
      <JalaliDatePicker
        value="2025-04-05"
        min="2025-04-03"
        max="2025-04-10"
        onChange={vi.fn()}
        label="تاریخ محدود"
      />,
    );

    await user.click(screen.getByRole("button", { name: /تاریخ محدود/ }));
    const grid = await screen.findByRole("grid");
    expect(
      within(grid).getByRole("gridcell", {
        name: formatIsoDateJalali("2025-04-02", true),
      }),
    ).toBeDisabled();
    expect(
      within(grid).getByRole("gridcell", {
        name: formatIsoDateJalali("2025-04-03", true),
      }),
    ).toBeEnabled();
    expect(
      within(grid).getByRole("gridcell", {
        name: formatIsoDateJalali("2025-04-11", true),
      }),
    ).toBeDisabled();
  });
});

describe("JalaliDateRangePicker", () => {
  it.each([
    ["undefined", undefined],
    ["null", null],
    ["empty range", {}],
    ["empty endpoints", { from: "", to: "" }],
    ["valid ISO", { from: "2025-03-20", to: "2025-03-21" }],
    ["invalid endpoint", { from: "not-a-date", to: undefined }],
  ])("opens for %s range value", async (_name, value) => {
    const user = userEvent.setup();
    render(
      <JalaliDateRangePicker
        value={value as { from?: string; to?: string }}
        onChange={vi.fn()}
        label="بازهٔ آزمایشی"
      />,
    );
    await user.click(screen.getByRole("button", { name: /بازهٔ آزمایشی/ }));
    expect(await screen.findByRole("grid")).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "شنبه" }),
    ).toBeInTheDocument();
  });

  it("applies a preset and keeps the calendar in a seven-column grid", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <JalaliDateRangePicker
        value={{ from: "2025-03-20" }}
        onChange={onChange}
        label="فیلتر تاریخ"
      />,
    );
    await user.click(screen.getByRole("button", { name: /فیلتر تاریخ/ }));
    const dialog = await screen.findByRole("dialog", { name: /فیلتر تاریخ/ });
    expect(dialog).toHaveAttribute("dir", "rtl");
    expect(dialog).toHaveClass("w-[min(44rem,calc(100vw-2rem))]");
    const grid = await screen.findByRole("grid");
    expect(grid.querySelector('[role="row"]')).toHaveClass("grid-cols-7");
    const presets = screen.getByRole("complementary", {
      name: "بازه‌های آماده",
    });
    expect(presets.parentElement?.firstElementChild).toBe(presets);
    expect(
      within(presets).getByRole("button", { name: "۷ روز اخیر" }),
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "انتخاب ماه یا سال" }));
    await user.click(screen.getByRole("button", { name: "سال‌ها" }));
    const yearButton = screen.getByRole("button", { name: "۱۴۰۳" });
    expect(yearButton).toHaveTextContent(/^۱۴۰۳$/);
    await user.click(within(presets).getByRole("button", { name: "امروز" }));
    expect(onChange).toHaveBeenCalledWith(getJalaliRangePreset("today"));
    const trigger = screen.getByRole("button", { name: /فیلتر تاریخ/ });
    expect(trigger).toHaveTextContent(/[۰-۹]/);
    expect(trigger).not.toHaveTextContent(/[0-9]/);
  });

  it("selects a custom ISO date range", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <JalaliDateRangePicker
        value={{}}
        onChange={onChange}
        label="بازه دلخواه"
      />,
    );
    await user.click(screen.getByRole("button", { name: /بازه دلخواه/ }));
    const grid = await screen.findByRole("grid");
    const dayButtons = within(grid)
      .getAllByRole("gridcell")
      .filter((cell) => cell.tagName === "BUTTON");
    await user.click(dayButtons[0]);
    await user.click(dayButtons[1]);
    const selectedRange = onChange.mock.calls.at(-1)?.[0];
    expect(selectedRange?.from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(selectedRange?.to).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(isIsoDate(selectedRange?.from ?? "")).toBe(true);
    expect(isIsoDate(selectedRange?.to ?? "")).toBe(true);
  });

  it.each([375, 900])(
    "uses the bottom Sheet and a stacked range layout at %ipx",
    async (width) => {
      const user = userEvent.setup();
      window.innerWidth = width;
      render(
        <JalaliDateRangePicker
          value={{}}
          onChange={vi.fn()}
          label="بازه گوشی"
        />,
      );
      await user.click(screen.getByRole("button", { name: /بازه گوشی/ }));
      const dialog = await screen.findByRole("dialog", { name: /بازه گوشی/ });
      expect(dialog).toHaveAttribute("data-slot", "sheet-content");
      expect(await screen.findByRole("grid")).toBeInTheDocument();
      const presets = screen.getByRole("complementary", {
        name: "بازه‌های آماده",
      });
      expect(presets.parentElement).toHaveClass(
        "grid",
        "md:grid-cols-[minmax(19rem,1fr)_9rem]",
      );
    },
  );
});

describe("MoneyInput and popover theme token", () => {
  it.each([undefined, null])("renders a blank money value (%s)", (value) => {
    render(<MoneyInput value={value} onChange={vi.fn()} aria-label="مبلغ" />);
    expect(screen.getByRole("textbox", { name: "مبلغ" })).toHaveValue("");
  });

  it("accepts editing while retaining the numeric callback", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<MoneyInput value={1234} onChange={onChange} aria-label="مبلغ" />);
    const input = screen.getByRole("textbox", { name: "مبلغ" });
    await user.click(input);
    await user.keyboard("{Control>}a{/Control}5678");
    expect(onChange).toHaveBeenLastCalledWith(5678);
  });

  it("maps opaque popover colors in both theme palettes and overlay primitives", () => {
    const css = readFileSync(
      resolve(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    expect(css).toContain("--color-popover: var(--popover)");
    expect(css).toContain(
      "--color-popover-foreground: var(--popover-foreground)",
    );
    expect(css).toMatch(/:root\s*\{[^}]*--popover:\s*#[\da-f]{6}/i);
    expect(css).toMatch(/\.dark\s*\{[^}]*--popover:\s*#[\da-f]{6}/i);

    for (const component of [
      "dialog",
      "dropdown-menu",
      "select",
      "sheet",
      "tooltip",
    ]) {
      const source = readFileSync(
        resolve(process.cwd(), `src/components/ui/${component}.tsx`),
        "utf8",
      );
      expect(source).toContain("bg-popover");
      expect(source).toContain("text-popover-foreground");
      expect(source).toContain("border-border");
      expect(source).toContain("z-50");
      expect(source).toContain("shadow-");
    }
  });
});

describe("real form picker entry points", () => {
  it("selects ISO start and valid later end dates in the goal dialog", async () => {
    const user = userEvent.setup();
    render(<GoalsPageClient goals={[]} today={getTodayIsoDate()} />);
    await user.click(
      screen.getAllByRole("button", { name: "ایجاد هدف جدید" })[0],
    );

    const start = screen.getByRole("button", { name: /تاریخ شروع هدف/ });
    await user.click(start);
    await user.click(await screen.findByRole("button", { name: "امروز" }));
    const today = getTodayIsoDate();
    expect(start).toHaveTextContent(formatIsoDateJalali(today));

    const end = screen.getByRole("button", { name: /تاریخ پایان هدف/ });
    await user.click(end);
    const todayButton = await screen.findByRole("button", { name: "امروز" });
    expect(todayButton).toBeDisabled();
    const tomorrow = addIsoDays(today, 1);
    await user.click(
      await screen.findByRole("gridcell", {
        name: formatIsoDateJalali(tomorrow, true),
      }),
    );
    expect(end).toHaveTextContent(formatIsoDateJalali(tomorrow));
  });

  it("changes a date through the real new-transaction modal", async () => {
    const user = userEvent.setup();
    render(
      <NewTransactionDialog
        accounts={MOCK_ACCOUNTS}
        categories={MOCK_CATEGORIES}
        isMockData
      />,
    );
    await user.click(screen.getByRole("button", { name: "ثبت تراکنش جدید" }));
    const description = screen.getByLabelText("شرح");
    await user.type(description, "خرید روزانه");
    await user.type(screen.getByLabelText("مبلغ"), "150000");

    const category = screen.getByRole("combobox", { name: "دسته‌بندی" });
    await user.click(category);
    await user.click(
      await screen.findByRole("option", { name: "خرید روزانه" }),
    );
    expect(category).toHaveTextContent("خرید روزانه");
    const account = screen.getByRole("combobox", { name: "حساب" });
    await user.click(account);
    await user.click(
      await screen.findByRole("option", { name: "حساب بانکی ملی" }),
    );
    expect(account).toHaveTextContent("حساب بانکی ملی");

    const trigger = screen.getByRole("button", { name: /تاریخ تراکنش/ });
    await user.click(trigger);
    const grid = await screen.findByRole("grid");
    const activeDay = grid.querySelector<HTMLButtonElement>(
      "button[tabindex='0']",
    );
    expect(activeDay).not.toBeNull();
    await user.click(activeDay!);
    expect(trigger).toHaveTextContent(formatIsoDateJalali(getTodayIsoDate()));

    await user.click(screen.getByRole("button", { name: "ثبت نمایشی" }));
    expect(description).toHaveValue("");
    expect(trigger).toHaveTextContent("انتخاب تاریخ");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("opens the date picker in the new-transaction dialog", async () => {
    const user = userEvent.setup();
    render(
      <NewTransactionDialog
        accounts={MOCK_ACCOUNTS}
        categories={MOCK_CATEGORIES}
        isMockData
      />,
    );
    await user.click(screen.getByRole("button", { name: "ثبت تراکنش جدید" }));
    await user.click(screen.getByRole("button", { name: /تاریخ تراکنش/ }));
    expect(await screen.findByRole("grid")).toBeInTheDocument();
  });

  it("opens the date picker in the installment creation dialog", async () => {
    const user = userEvent.setup();
    render(
      <InstallmentsPageClient
        plans={MOCK_INSTALLMENT_PLANS}
        installments={MOCK_INSTALLMENTS}
        payments={MOCK_INSTALLMENT_PAYMENTS}
        today="2026-12-07"
      />,
    );
    await user.click(screen.getByRole("button", { name: "افزودن خرید قسطی" }));
    const dateTrigger = screen.getByRole("button", {
      name: /تاریخ شروع طرح اقساط/,
    });
    await user.click(dateTrigger);
    expect(await screen.findByRole("grid")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "امروز" }));
    expect(dateTrigger).toHaveTextContent(
      formatIsoDateJalali(getTodayIsoDate()),
    );
  });

  it("opens the date picker in quick-pay and the transactions filter", async () => {
    const user = userEvent.setup();
    render(
      <InstallmentsPageClient
        plans={MOCK_INSTALLMENT_PLANS}
        installments={MOCK_INSTALLMENTS}
        payments={MOCK_INSTALLMENT_PAYMENTS}
        today="2026-12-07"
      />,
    );
    const paymentDate = screen.getByRole("button", {
      name: /تاریخ پرداخت/,
    });
    await user.click(paymentDate);
    expect(await screen.findByRole("grid")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "امروز" }));
    expect(paymentDate).toHaveTextContent(
      formatIsoDateJalali(getTodayIsoDate()),
    );
    cleanup();

    render(
      <TransactionsPageClient
        transactions={[]}
        accounts={MOCK_ACCOUNTS}
        categories={MOCK_CATEGORIES}
        period={{ startDate: "1405-09-01", endDate: "1405-09-30" }}
        aggregateTransactions={[]}
        pageInfo={{ page: 1, pageSize: 25, total: 0 }}
        initialFilters={{
          dateRange: {},
          type: "all",
          categoryId: "all",
          accountId: "all",
          query: "",
        }}
        isMockData
      />,
    );
    await user.click(
      screen.getByRole("button", { name: /بازهٔ تاریخ تراکنش‌ها/ }),
    );
    expect(await screen.findByRole("grid")).toBeInTheDocument();
    expect(
      screen.getByRole("complementary", { name: "بازه‌های آماده" }),
    ).toBeInTheDocument();
  });

  it("renders the account transfer form with its actual money input", () => {
    const overview = getAccountOverview(MOCK_ACCOUNTS, []);
    render(
      <AccountsPageClient
        accounts={overview.balances}
        transactions={[]}
        isMockData
        recentMovements={[]}
        summary={{
          total: [overview.total],
          cash: [overview.cash],
          wallets: [overview.wallets],
          banks: [overview.banks],
        }}
      />,
    );
    expect(
      screen.getByRole("textbox", { name: "مبلغ انتقال" }),
    ).toBeInTheDocument();
  });
});

describe("app error boundaries", () => {
  it("never logs or renders the app error details", () => {
    const error = new Error("internal test detail");
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubEnv("NODE_ENV", "development");
    render(<AppError error={error} retry={vi.fn()} />);
    expect(log).toHaveBeenCalledWith("App route rendering failed.");
    expect(log).not.toHaveBeenCalledWith(error);
    expect(screen.queryByText("internal test detail")).not.toBeInTheDocument();

    cleanup();
    vi.stubEnv("NODE_ENV", "production");
    render(<AppError error={error} retry={vi.fn()} />);
    expect(screen.queryByText("internal test detail")).not.toBeInTheDocument();
  });

  it("never logs or renders report error details", () => {
    const error = new Error("database secret detail");
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<ReportsError error={error} reset={vi.fn()} />);
    expect(log).toHaveBeenCalledWith("Reports page failed to load.");
    expect(log).not.toHaveBeenCalledWith("Reports page failed to load.", error);
    expect(
      screen.queryByText("database secret detail"),
    ).not.toBeInTheDocument();
  });
});
