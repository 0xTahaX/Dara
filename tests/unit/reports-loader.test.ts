import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createSupabaseServerClient: vi.fn(),
  isE2eAuthBypassEnabled: vi.fn(() => false),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/e2e-bypass", () => ({
  isE2eAuthBypassEnabled: mocks.isE2eAuthBypassEnabled,
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: mocks.createSupabaseServerClient,
}));

import { loadReportsPage } from "@/features/reports/loader";
import {
  getReportPeriodBounds,
  parseReportPeriod,
} from "@/features/reports/report-period";
import { getJalaliMonthLength } from "@/lib/format/jalali-date";
import { getJalaliDateKey, getJalaliMonthKey } from "@/lib/format/dates";
import { toLedgerRange } from "@/features/shared/ledger-adapter";
import { getPeriodTotals } from "@/features/transactions/selectors";
import {
  mapTransactionRow,
  repositorySchemas,
} from "@/features/shared/data-repositories";
import type { ReportPeriodTotalsRow } from "@/features/reports/repository";

const ownerId = "80000000-0000-4000-8000-000000000001";
const accountId = "80000000-0000-4000-8000-000000000002";
const destinationId = "80000000-0000-4000-8000-000000000003";
const usdAccountId = "80000000-0000-4000-8000-000000000004";
const incomeCategoryId = "80000000-0000-4000-8000-000000000005";
const expenseCategoryId = "80000000-0000-4000-8000-000000000006";
const date = "2025-03-20";

type RpcTransaction = {
  id: string;
  type: "income" | "expense" | "transfer";
  status: "active" | "void";
  transaction_date: string;
  amount_minor: string | number;
  currency_code: string;
  description: string | null;
  account_id: string | null;
  category_id: string | null;
  from_account_id: string | null;
  to_account_id: string | null;
  voided_at: string | null;
  void_reason: string | null;
  created_at: string;
  updated_at: string;
};

function row(
  id: string,
  type: RpcTransaction["type"],
  amount: string | number,
  options: Partial<RpcTransaction> = {},
): RpcTransaction {
  return {
    id,
    type,
    status: "active",
    transaction_date: date,
    amount_minor: amount,
    currency_code: "IRT",
    description: id,
    account_id: type === "transfer" ? null : accountId,
    category_id:
      type === "income"
        ? incomeCategoryId
        : type === "expense"
          ? expenseCategoryId
          : null,
    from_account_id: type === "transfer" ? accountId : null,
    to_account_id: type === "transfer" ? destinationId : null,
    voided_at: null,
    void_reason: null,
    created_at: `${date}T12:00:00Z`,
    updated_at: `${date}T12:00:00Z`,
    ...options,
  };
}

const normalRows: RpcTransaction[] = [
  row("80000000-0000-4000-8000-000000000011", "income", "1000"),
  row("80000000-0000-4000-8000-000000000012", "expense", "250"),
  row("80000000-0000-4000-8000-000000000013", "transfer", "50"),
  row("80000000-0000-4000-8000-000000000014", "expense", "30", {
    status: "void",
    voided_at: `${date}T13:00:00Z`,
    void_reason: "corrected",
  }),
  row("80000000-0000-4000-8000-000000000015", "income", "900", {
    currency_code: "USD",
    account_id: usdAccountId,
  }),
];

let rpc: ReturnType<typeof vi.fn>;
let transactionRows: RpcTransaction[];
let periodTotalsRows: ReportPeriodTotalsRow[];

function installSupabaseClient() {
  rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    if (name === "get_period_totals")
      return { data: periodTotalsRows, error: null };
    if (name === "get_report_monthly_totals") {
      const ranges = args.p_month_ranges as Array<{
        month: string;
        from: string;
        to: string;
      }>;
      return {
        data: ranges.map((range) => {
          const matching = transactionRows.filter(
            (transaction) =>
              transaction.transaction_date >= range.from &&
              transaction.transaction_date <= range.to &&
              transaction.currency_code === "IRT" &&
              transaction.status === "active" &&
              transaction.type !== "transfer",
          );
          const income = matching
            .filter((transaction) => transaction.type === "income")
            .reduce(
              (sum, transaction) => sum + BigInt(transaction.amount_minor),
              0n,
            );
          const expense = matching
            .filter((transaction) => transaction.type === "expense")
            .reduce(
              (sum, transaction) => sum + BigInt(transaction.amount_minor),
              0n,
            );
          return {
            month_key: range.month,
            from_date: range.from,
            to_date: range.to,
            income_minor: income.toString(),
            expense_minor: expense.toString(),
            net_minor: (income - expense).toString(),
          };
        }),
        error: null,
      };
    }
    if (name === "get_report_category_totals") {
      const groups = new Map<string, { id: string | null; amount: bigint }>();
      for (const transaction of transactionRows) {
        if (
          transaction.type !== "expense" ||
          transaction.status !== "active" ||
          transaction.currency_code !== "IRT" ||
          transaction.transaction_date < String(args.p_from_date) ||
          transaction.transaction_date > String(args.p_to_date)
        )
          continue;
        const id = transaction.category_id;
        const key = id ?? "none";
        const group = groups.get(key) ?? { id, amount: 0n };
        group.amount += BigInt(transaction.amount_minor);
        groups.set(key, group);
      }
      return {
        data: [...groups.values()].map((group) => ({
          category_id: group.id,
          category_name: group.id === expenseCategoryId ? "خوراک" : null,
          color_token: group.id === expenseCategoryId ? "--chart-2" : null,
          expense_minor: group.amount.toString(),
        })),
        error: null,
      };
    }
    if (name === "get_report_activity_flags") {
      const matching = transactionRows.filter(
        (transaction) =>
          transaction.transaction_date >= String(args.p_from_date) &&
          transaction.transaction_date <= String(args.p_to_date),
      );
      return {
        data: [
          {
            has_active_irt_transactions: matching.some(
              (transaction) =>
                transaction.currency_code === "IRT" &&
                transaction.status === "active",
            ),
            has_non_irt_transactions: matching.some(
              (transaction) => transaction.currency_code !== "IRT",
            ),
          },
        ],
        error: null,
      };
    }
    if (name === "get_goals") return { data: [], error: null };
    if (name === "get_account_balances")
      return {
        data: [
          {
            account_id: accountId,
            currency_code: "IRT",
            balance_minor: "1500",
          },
          {
            account_id: destinationId,
            currency_code: "IRT",
            balance_minor: "200",
          },
          {
            account_id: usdAccountId,
            currency_code: "USD",
            balance_minor: "500",
          },
        ],
        error: null,
      };
    if (name === "get_transactions") {
      const from = args.p_from_date ?? "0000-00-00";
      const to = args.p_to_date ?? "9999-99-99";
      return {
        data: transactionRows.filter(
          (transaction) =>
            transaction.transaction_date >= from &&
            transaction.transaction_date <= to,
        ),
        error: null,
      };
    }
    throw new Error(`Unexpected RPC: ${name}`);
  });

  const accounts = {
    select: () => ({
      order: async () => ({
        data: [
          {
            id: accountId,
            name: "حساب اصلی",
            account_type: "cash",
            institution: null,
            currency_code: "IRT",
          },
          {
            id: destinationId,
            name: "کیف پول",
            account_type: "wallet",
            institution: null,
            currency_code: "IRT",
          },
          {
            id: usdAccountId,
            name: "دلار",
            account_type: "bank",
            institution: null,
            currency_code: "USD",
          },
        ],
        error: null,
      }),
    }),
  };
  const categories = {
    select: () => ({
      order: async () => ({
        data: [
          {
            id: incomeCategoryId,
            name: "حقوق",
            category_type: "income",
            icon_key: "briefcase",
            color_token: "--chart-1",
          },
          {
            id: expenseCategoryId,
            name: "خوراک",
            category_type: "expense",
            icon_key: "home",
            color_token: "--chart-2",
          },
        ],
        error: null,
      }),
    }),
  };
  mocks.createSupabaseServerClient.mockResolvedValue({
    auth: {
      getUser: async () => ({ data: { user: { id: ownerId } }, error: null }),
    },
    rpc,
    from: (table: string) => (table === "accounts" ? accounts : categories),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  transactionRows = [...normalRows];
  periodTotalsRows = [
    {
      currency_code: "IRT",
      income_minor: "1000",
      expense_minor: "250",
      net_minor: "750",
    },
    {
      currency_code: "USD",
      income_minor: "900",
      expense_minor: "0",
      net_minor: "900",
    },
  ];
  installSupabaseClient();
});

describe("report URL periods and Jalali boundaries", () => {
  it("validates URL periods and safely defaults malformed values", () => {
    expect(parseReportPeriod("1m")).toBe("1m");
    expect(parseReportPeriod("12m")).toBe("12m");
    expect(parseReportPeriod("tomorrow")).toBe("3m");
    expect(parseReportPeriod(["1m", "6m"])).toBe("3m");
    expect(parseReportPeriod(undefined)).toBe("3m");
  });

  it.each(["1m", "3m", "6m", "12m"] as const)(
    "builds inclusive month ranges for %s",
    (period) => {
      const bounds = getReportPeriodBounds(period, date);
      expect(bounds.months).toHaveLength(Number(period.slice(0, -1)));
      expect(bounds.from).toBe(bounds.months[0]?.from);
      expect(bounds.to).toBe(date);
      expect(bounds.months.at(-1)?.to).toBe(date);
      expect(bounds.months.every((month) => month.from <= month.to)).toBe(true);
    },
  );

  it("matches dashboard month-to-date and transactions 3-month summary bounds", () => {
    const todayJalali = getJalaliDateKey(date);
    const dashboardMonth = getReportPeriodBounds("1m", date);
    expect(
      toLedgerRange({
        startDate: `${getJalaliMonthKey(date)}-01`,
        endDate: todayJalali,
      }),
    ).toEqual({ from: dashboardMonth.from, to: dashboardMonth.to });

    const transactionMonths = getReportPeriodBounds("3m", date);
    expect(transactionMonths.months).toHaveLength(3);
    expect(
      toLedgerRange({
        startDate: `${transactionMonths.months[0]?.month}-01`,
        endDate: todayJalali,
      }),
    ).toEqual({ from: transactionMonths.from, to: transactionMonths.to });
  });

  it("covers the leap day in Jalali year 1403 and crosses the new year continuously", () => {
    expect(getJalaliMonthLength(1403, 12)).toBe(30);
    const leapEnd = getReportPeriodBounds("1m", "2025-03-20");
    expect(leapEnd.months[0]?.month).toBe("1403-12");
    const newYear = getReportPeriodBounds("3m", "2025-04-01");
    expect(newYear.months.map((month) => month.month)).toEqual([
      "1403-11",
      "1403-12",
      "1404-01",
    ]);
  });
});

describe("real reports loader", () => {
  it("calls aggregate RPCs for period, balances, monthly and category totals", async () => {
    const data = await loadReportsPage("3m", date);
    const bounds = getReportPeriodBounds("3m", date);

    expect(rpc).toHaveBeenCalledWith("get_period_totals", {
      p_from_date: bounds.from,
      p_to_date: bounds.to,
    });
    expect(rpc).toHaveBeenCalledWith("get_report_monthly_totals", {
      p_month_ranges: expect.arrayContaining(
        bounds.months.map((month) => ({
          month: month.month,
          from: month.from,
          to: month.to,
        })),
      ),
    });
    expect(rpc).toHaveBeenCalledWith("get_report_category_totals", {
      p_from_date: bounds.from,
      p_to_date: bounds.to,
    });
    expect(rpc).not.toHaveBeenCalledWith("get_transactions", expect.anything());
    expect(data.totals).toEqual({
      incomeMinor: "1000",
      expenseMinor: "250",
      netMinor: "750",
    });
    expect(data.trend).toHaveLength(3);
    expect(data.trend.find((point) => point.month === "1403-12")).toEqual({
      month: "1403-12",
      incomeMinor: "1000",
      expenseMinor: "250",
    });
    expect(
      data.trend
        .filter((point) => point.month !== "1403-12")
        .every(
          (point) => point.incomeMinor === "0" && point.expenseMinor === "0",
        ),
    ).toBe(true);
    expect(data.breakdown).toEqual([
      expect.objectContaining({
        name: "خوراک",
        amountMinor: "250",
        percentageBp: "10000",
      }),
    ]);
    expect(
      data.breakdown.reduce((sum, item) => sum + BigInt(item.percentageBp), 0n),
    ).toBe(10_000n);
    expect(data.savingsRateBp).toBe("7500");
    expect(data.netBalanceMinor).toBe("1700");
    expect(data.bestMonth).toEqual({ month: "1403-12", netMinor: "750" });
    expect(data.hasOtherCurrencies).toBe(true);

    const irtRows = normalRows
      .filter((item) => item.currency_code === "IRT")
      .map((item) =>
        mapTransactionRow(repositorySchemas.transactionRowSchema.parse(item)),
      );
    const summary = getPeriodTotals(irtRows, {
      startDate: getJalaliDateKey(bounds.from),
      endDate: getJalaliDateKey(bounds.to),
    });
    expect(summary.income.amount).toBe(Number(data.totals.incomeMinor));
    expect(summary.expense.amount).toBe(Number(data.totals.expenseMinor));
    expect(data.netBalanceMinor).toBe(
      data.accountBalances
        .reduce((sum, account) => sum + BigInt(account.balanceMinor), 0n)
        .toString(),
    );
    expect(data.netBalanceMinor).toBe("1700");
  });

  it("handles empty periods, a single income, transfers-only, and void-only histories", async () => {
    transactionRows = [];
    periodTotalsRows = [];
    const empty = await loadReportsPage("1m", date);
    expect(empty.totals).toEqual({
      incomeMinor: "0",
      expenseMinor: "0",
      netMinor: "0",
    });
    expect(empty.savingsRateBp).toBeNull();
    expect(empty.hasTransactions).toBe(false);
    expect(empty.bestMonth).toBeNull();
    expect(empty.trend[0]).toEqual({
      month: "1403-12",
      incomeMinor: "0",
      expenseMinor: "0",
    });
    expect(empty.breakdown).toEqual([]);

    transactionRows = [
      row("80000000-0000-4000-8000-000000000031", "income", "600"),
    ];
    periodTotalsRows = [
      {
        currency_code: "IRT",
        income_minor: "600",
        expense_minor: "0",
        net_minor: "600",
      },
    ];
    const single = await loadReportsPage("1m", date);
    expect(single.totals.incomeMinor).toBe("600");
    expect(single.savingsRateBp).toBe("10000");

    transactionRows = [
      row("80000000-0000-4000-8000-000000000032", "transfer", "70"),
    ];
    periodTotalsRows = [];
    const transfersOnly = await loadReportsPage("1m", date);
    expect(transfersOnly.totals).toEqual({
      incomeMinor: "0",
      expenseMinor: "0",
      netMinor: "0",
    });
    expect(transfersOnly.hasTransactions).toBe(true);
    expect(transfersOnly.bestMonth).toBeNull();

    transactionRows = [
      row("80000000-0000-4000-8000-000000000033", "expense", "40", {
        status: "void",
        voided_at: `${date}T13:00:00Z`,
        void_reason: "voided",
      }),
    ];
    const voidOnly = await loadReportsPage("1m", date);
    expect(voidOnly.hasTransactions).toBe(false);
    expect(voidOnly.totals.expenseMinor).toBe("0");
    expect(voidOnly.breakdown).toEqual([]);
    expect(voidOnly.bestMonth).toBeNull();
  });

  it("preserves a negative net and rejects duplicate transactions rather than double-counting", async () => {
    transactionRows = [
      row("80000000-0000-4000-8000-000000000041", "income", "100"),
      row("80000000-0000-4000-8000-000000000042", "expense", "200"),
    ];
    periodTotalsRows = [
      {
        currency_code: "IRT",
        income_minor: "100",
        expense_minor: "200",
        net_minor: "-100",
      },
    ];
    const negative = await loadReportsPage("1m", date);
    expect(negative.totals.netMinor).toBe("-100");
    expect(negative.savingsRateBp).toBe("-10000");

    transactionRows = [transactionRows[0]!, transactionRows[0]!];
    await expect(loadReportsPage("1m", date)).rejects.toThrow("جمع ماهانه");
  });

  it("chooses the earliest Jalali month when net results tie", async () => {
    transactionRows = [
      row("80000000-0000-4000-8000-000000000051", "income", "100", {
        transaction_date: "2025-02-18",
      }),
      row("80000000-0000-4000-8000-000000000052", "income", "100", {
        transaction_date: "2025-03-20",
      }),
    ];
    periodTotalsRows = [
      {
        currency_code: "IRT",
        income_minor: "200",
        expense_minor: "0",
        net_minor: "200",
      },
    ];
    const data = await loadReportsPage("3m", date);
    expect(data.bestMonth).toEqual({ month: "1403-11", netMinor: "100" });
  });

  it("uses SQL monthly aggregates for histories beyond the former 5,000-row cap", async () => {
    transactionRows = Array.from({ length: 5_001 }, (_, index) =>
      row(
        `90000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
        "income",
        "1",
      ),
    );
    periodTotalsRows = [
      {
        currency_code: "IRT",
        income_minor: "5001",
        expense_minor: "0",
        net_minor: "5001",
      },
    ];
    const data = await loadReportsPage("1m", date);
    expect(data.totals.incomeMinor).toBe("5001");
    expect(data.trend[0]?.incomeMinor).toBe("5001");
    expect(rpc).not.toHaveBeenCalledWith("get_transactions", expect.anything());
  });

  it("rejects malformed RPC money and corrupt transaction rows with Zod", async () => {
    periodTotalsRows = [
      {
        currency_code: "IRT",
        income_minor: "1.2",
        expense_minor: "0",
        net_minor: "1",
      },
    ];
    await expect(loadReportsPage("1m", date)).rejects.toThrow();

    periodTotalsRows = [
      {
        currency_code: "IRT",
        income_minor: "1000",
        expense_minor: "250",
        net_minor: "750",
      },
    ];
    transactionRows = [
      row("80000000-0000-4000-8000-000000000021", "income", 1000),
    ];
    await expect(loadReportsPage("1m", date)).rejects.toThrow();
  });
});
