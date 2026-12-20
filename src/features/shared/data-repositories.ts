import "server-only";

import { z } from "zod";
import { isE2eAuthBypassEnabled } from "@/lib/auth/e2e-bypass";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { MockAccountsRepository } from "@/features/accounts/repository";
import type { Account } from "@/features/accounts/types";
import { MockCategoriesRepository } from "@/features/categories/repository";
import type { Category } from "@/features/categories/types";
import { MockTransactionsRepository } from "@/features/transactions/repository";
import type { Transaction } from "@/features/transactions/types";
import { assetsRepository } from "@/features/assets/repository";
import type { AssetsRepository } from "@/features/assets/repository";
import { SupabaseAssetsRepository } from "@/features/assets/supabase-repository";
import { MockDebtsRepository } from "@/features/debts/repository";
import type { DebtsRepository } from "@/features/debts/repository";
import { SupabaseDebtsRepository } from "@/features/debts/supabase-repository";
import { goalsRepository } from "@/features/goals/repository";
import type { GoalsRepository } from "@/features/goals/repository";
import { SupabaseGoalsRepository } from "@/features/goals/supabase-repository";
import { MockInstallmentsRepository } from "@/features/installments/repository";
import { SupabaseInstallmentsRepository } from "@/features/installments/supabase-repository";
import type { InstallmentsDataRepository } from "@/features/installments/data";
import {
  portfolioRepository,
  type PortfolioRepository,
} from "@/features/portfolio/repository";
import { SupabasePortfolioRepository } from "@/features/portfolio/supabase-repository";
import {
  MockNotesRepository,
  type NotesRepository,
} from "@/features/notes/repository";
import { SupabaseNotesRepository } from "@/features/notes/supabase-repository";
import type { AccountsRepository } from "@/features/accounts/repository";
import type { CategoriesRepository } from "@/features/categories/repository";
import type {
  TransactionsRepository,
  TransactionListFilters,
  TransactionPage,
} from "@/features/transactions/repository";
import { paginateTransactionRows } from "@/features/transactions/pagination";
import { MockReportsRepository } from "@/features/reports/mock-repository";
import type {
  ReportsRepository,
  ReportPeriodTotalsRow,
  ReportAccountBalanceRow,
  ReportTransactionBatch,
  ReportMonthRange,
  ReportMonthlyTotalsRow,
  ReportCategoryTotalsRow,
  ReportActivityFlags,
} from "@/features/reports/repository";
import type { LedgerTransaction } from "@/lib/ledger";
import { isIsoDate } from "@/lib/format/jalali-date";

const uuid = z.string().uuid();
const moneyText = z.string().regex(/^(0|[1-9][0-9]*)$/);
const currencies = ["IRT", "USD", "EUR", "AED", "USDT", "BTC", "ETH"] as const;
const currency = z.enum(currencies);
const accountRowSchema = z.object({
  id: uuid,
  name: z.string(),
  account_type: z.enum(["cash", "wallet", "bank"]),
  institution: z.string().nullable(),
  currency_code: currency,
});
const accountBalanceSchema = z.array(
  z.object({
    account_id: uuid,
    currency_code: currency,
    balance_minor: moneyText,
  }),
);
const categoryRowSchema = z.object({
  id: uuid,
  name: z.string(),
  category_type: z.enum(["income", "expense"]),
  icon_key: z.enum([
    "briefcase",
    "sparkles",
    "coins",
    "shopping-bag",
    "home",
    "car",
    "heart",
    "coffee",
    "credit-card",
  ]),
  color_token: z.enum([
    "--chart-1",
    "--chart-2",
    "--chart-3",
    "--chart-4",
    "--chart-5",
    "--chart-6",
  ]),
});
const transactionRowSchema = z
  .object({
    id: uuid,
    type: z.enum(["income", "expense", "transfer"]),
    status: z.enum(["active", "void"]),
    transaction_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine(isIsoDate),
    amount_minor: moneyText,
    currency_code: currency,
    description: z.string().nullable(),
    account_id: uuid.nullable(),
    category_id: uuid.nullable(),
    from_account_id: uuid.nullable(),
    to_account_id: uuid.nullable(),
    voided_at: z.string().nullable(),
    void_reason: z.string().nullable(),
    created_at: z.string(),
    updated_at: z.string(),
    replaces_transaction_id: uuid.nullable().optional(),
    replaced_by_transaction_id: uuid.nullable().optional(),
  })
  .superRefine((row, context) => {
    const validShape =
      row.type === "transfer"
        ? row.account_id === null &&
          row.category_id === null &&
          Boolean(
            row.from_account_id &&
            row.to_account_id &&
            row.from_account_id !== row.to_account_id,
          )
        : Boolean(
            row.account_id &&
            row.from_account_id === null &&
            row.to_account_id === null,
          );
    if (!validShape)
      context.addIssue({
        code: "custom",
        message: "Invalid transaction relationship shape.",
      });
    const validVoidState =
      row.status === "active"
        ? row.voided_at === null && row.void_reason === null
        : Boolean(row.voided_at && row.void_reason?.trim());
    if (!validVoidState)
      context.addIssue({
        code: "custom",
        message: "Invalid transaction status metadata.",
      });
  });
const periodTotalsSchema = z.array(
  z.object({
    currency_code: currency,
    income_minor: moneyText,
    expense_minor: moneyText,
    net_minor: z.string().regex(/^-?(0|[1-9][0-9]*)$/),
  }),
);
const reportMonthlyTotalsSchema = z.array(
  z.object({
    month_key: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    from_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine(isIsoDate),
    to_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine(isIsoDate),
    income_minor: moneyText,
    expense_minor: moneyText,
    net_minor: z.string().regex(/^-?(0|[1-9][0-9]*)$/),
  }),
);
const reportCategoryTotalsSchema = z.array(
  z.object({
    category_id: uuid.nullable(),
    category_name: z.string().nullable(),
    color_token: z
      .enum([
        "--chart-1",
        "--chart-2",
        "--chart-3",
        "--chart-4",
        "--chart-5",
        "--chart-6",
      ])
      .nullable(),
    expense_minor: moneyText,
  }),
);
const reportActivityFlagsSchema = z.array(
  z.object({
    has_active_irt_transactions: z.boolean(),
    has_non_irt_transactions: z.boolean(),
  }),
);

function exactAmount(text: string): number {
  const value = BigInt(text);
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error("مبلغ این رکورد از محدودهٔ نمایش امن این نسخه بیشتر است.");
  }
  return Number(value);
}

export function mapAccountRow(row: z.infer<typeof accountRowSchema>): Account {
  return {
    id: row.id,
    name: row.name,
    type: row.account_type,
    ...(row.institution ? { institution: row.institution } : {}),
    currency: row.currency_code,
    // The authenticated SELECT grant intentionally excludes opening_balance_minor.
    // Current account amounts are read only through get_account_balances().
  };
}

export function mapTransactionRow(
  row: z.infer<typeof transactionRowSchema>,
): Transaction {
  if (row.currency_code !== "IRT") {
    throw new TypeError(
      "Non-IRT rows are excluded from the IRT transaction UI.",
    );
  }
  const common = {
    id: row.id,
    description: row.description ?? "",
    date: row.transaction_date,
    amount: { amount: exactAmount(row.amount_minor), currency: "IRT" as const },
    status: row.status,
    ...(row.replaces_transaction_id
      ? { replacesTransactionId: row.replaces_transaction_id }
      : {}),
    ...(row.replaced_by_transaction_id
      ? { replacedByTransactionId: row.replaced_by_transaction_id }
      : {}),
  };
  if (row.type === "transfer") {
    if (!row.from_account_id || !row.to_account_id)
      throw new Error("Invalid transfer response.");
    return {
      ...common,
      type: "transfer",
      fromAccountId: row.from_account_id,
      toAccountId: row.to_account_id,
    };
  }
  if (!row.account_id) throw new Error("Invalid transaction response.");
  return {
    ...common,
    type: row.type,
    accountId: row.account_id,
    ...(row.category_id ? { categoryId: row.category_id } : {}),
  };
}

function mapLedgerTransactionRow(
  row: z.infer<typeof transactionRowSchema>,
): LedgerTransaction {
  const common = {
    id: row.id,
    status: row.status,
    date: row.transaction_date,
    amount: { amount: BigInt(row.amount_minor), currency: row.currency_code },
    description: row.description ?? "",
    ...(row.voided_at ? { voidedAt: row.voided_at } : {}),
  };
  if (row.type === "transfer") {
    if (!row.from_account_id || !row.to_account_id)
      throw new Error("Invalid transfer response.");
    return {
      ...common,
      type: "transfer",
      fromAccountId: row.from_account_id,
      toAccountId: row.to_account_id,
    };
  }
  if (!row.account_id) throw new Error("Invalid transaction response.");
  return {
    ...common,
    type: row.type,
    accountId: row.account_id,
    ...(row.category_id ? { categoryId: row.category_id } : {}),
  };
}

async function ownerClient() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("پیکربندی Supabase کامل نیست.");
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user)
    throw new Error("برای مشاهدهٔ دفتر مالی وارد حساب شوید.");
  return supabase;
}

class SupabaseAccountsRepository implements AccountsRepository {
  async list() {
    const supabase = await ownerClient();
    const { data, error } = await supabase
      .from("accounts")
      .select("id,name,account_type,institution,currency_code")
      .order("created_at");
    if (error) throw new Error("خواندن حساب‌ها انجام نشد.");
    return z.array(accountRowSchema).parse(data).map(mapAccountRow);
  }

  async create(input: {
    name: string;
    type: Account["type"];
    openingBalanceMinor: string;
    institution?: string;
  }) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("create_account", {
      p_name: input.name,
      p_account_type: input.type,
      p_currency_code: "IRT",
      p_opening_balance_minor: input.openingBalanceMinor,
      p_institution: input.institution ?? null,
    });
    if (error) throw error;
    return uuid.parse(data);
  }

  async getBalances() {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("get_account_balances");
    if (error) throw new Error("خواندن موجودی حساب‌ها انجام نشد.");
    return accountBalanceSchema.parse(data).map((row) => ({
      accountId: row.account_id,
      currency: row.currency_code,
      balanceMinor: row.balance_minor,
    }));
  }
}

class SupabaseCategoriesRepository implements CategoriesRepository {
  async list(): Promise<Category[]> {
    const supabase = await ownerClient();
    const { data, error } = await supabase
      .from("categories")
      .select("id,name,category_type,icon_key,color_token")
      .order("created_at");
    if (error) throw new Error("خواندن دسته‌بندی‌ها انجام نشد.");
    return z
      .array(categoryRowSchema)
      .parse(data)
      .map((row) => ({
        id: row.id,
        name: row.name,
        type: row.category_type,
        icon: row.icon_key,
        colorToken: row.color_token,
      }));
  }
}

class SupabaseTransactionsRepository implements TransactionsRepository {
  async recent() {
    // Read only the dashboard's bounded activity window from the owner-scoped RPC.
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("get_recent_transactions");
    if (error?.code === "PGRST202") {
      // Keep dashboards available while the additive RPC migration is rolling out.
      const rows = await this.list();
      return rows
        .sort((left, right) => right.date.localeCompare(left.date))
        .slice(0, 5);
    }
    if (error) throw new Error("خواندن تراکنش‌های اخیر انجام نشد.");
    return z
      .array(transactionRowSchema)
      .parse(data)
      .filter((row) => row.currency_code === "IRT")
      .map(mapTransactionRow);
  }

  async list(filters: TransactionListFilters = {}) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("get_transactions", {
      p_from_date: filters.fromDate && filters.toDate ? filters.fromDate : null,
      p_to_date: filters.fromDate && filters.toDate ? filters.toDate : null,
    });
    if (error) throw new Error("خواندن تراکنش‌ها انجام نشد.");
    const rows = z
      .array(transactionRowSchema)
      .parse(data)
      .filter((row) => row.currency_code === "IRT")
      .map(mapTransactionRow);
    const [accountResult, categoryResult] = await Promise.all([
      supabase.from("accounts").select("id,name"),
      supabase.from("categories").select("id,name"),
    ]);
    if (accountResult.error || categoryResult.error) {
      throw new Error("خواندن نام حساب‌ها و دسته‌بندی‌ها انجام نشد.");
    }
    const accountData = accountResult.data;
    const categoryData = categoryResult.data;
    const accountNames = new Map(
      z
        .array(z.object({ id: uuid, name: z.string() }))
        .parse(accountData)
        .map((row) => [row.id, row.name]),
    );
    const categoryNames = new Map(
      z
        .array(z.object({ id: uuid, name: z.string() }))
        .parse(categoryData)
        .map((row) => [row.id, row.name]),
    );
    const query = filters.query?.trim().toLocaleLowerCase("fa-IR");
    return rows.filter((tx) => {
      if (filters.transactionId && tx.id !== filters.transactionId)
        return false;
      if (filters.fromDate && tx.date < filters.fromDate) return false;
      if (filters.toDate && tx.date > filters.toDate) return false;
      if (filters.type && tx.type !== filters.type) return false;
      if (
        filters.categoryId &&
        (tx.type === "transfer" || tx.categoryId !== filters.categoryId)
      )
        return false;
      if (
        filters.accountId &&
        (tx.type === "transfer"
          ? tx.fromAccountId !== filters.accountId &&
            tx.toAccountId !== filters.accountId
          : tx.accountId !== filters.accountId)
      )
        return false;
      if (query) {
        const relatedNames =
          tx.type === "transfer"
            ? [
                accountNames.get(tx.fromAccountId),
                accountNames.get(tx.toAccountId),
              ]
            : [
                accountNames.get(tx.accountId),
                tx.categoryId ? categoryNames.get(tx.categoryId) : undefined,
              ];
        if (
          ![tx.description, ...relatedNames]
            .filter(Boolean)
            .join(" ")
            .toLocaleLowerCase("fa-IR")
            .includes(query)
        )
          return false;
      }
      return true;
    });
  }

  async page(filters: TransactionListFilters = {}): Promise<TransactionPage> {
    const filtered = await this.list(filters);
    return paginateTransactionRows(filtered, filters.page);
  }

  async create(input: {
    type: "income" | "expense";
    date: string;
    amountMinor: string;
    accountId: string;
    categoryId: string;
    description: string | null;
    idempotencyKey: string;
  }) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("create_transaction", {
      p_type: input.type,
      p_transaction_date: input.date,
      p_amount_minor: input.amountMinor,
      p_currency_code: "IRT",
      p_account_id: input.accountId,
      p_category_id: input.categoryId,
      p_description: input.description,
      p_idempotency_key: input.idempotencyKey,
    });
    if (error) throw error;
    return uuid.parse(data);
  }

  async transfer(input: {
    date: string;
    amountMinor: string;
    fromAccountId: string;
    toAccountId: string;
    description: string | null;
    idempotencyKey: string;
  }) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("create_transfer", {
      p_from_account_id: input.fromAccountId,
      p_to_account_id: input.toAccountId,
      p_amount_minor: input.amountMinor,
      p_currency_code: "IRT",
      p_transaction_date: input.date,
      p_idempotency_key: input.idempotencyKey,
      p_description: input.description,
    });
    if (error) throw error;
    return uuid.parse(data);
  }

  async amend(input: {
    transactionId: string;
    type: Transaction["type"];
    date: string;
    amountMinor: string;
    accountId: string | null;
    categoryId: string | null;
    fromAccountId: string | null;
    toAccountId: string | null;
    description: string | null;
    voidReason: string;
    idempotencyKey: string;
  }) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("amend_transaction", {
      p_transaction_id: input.transactionId,
      p_type: input.type,
      p_transaction_date: input.date,
      p_amount_minor: input.amountMinor,
      p_currency_code: "IRT",
      p_account_id: input.accountId,
      p_category_id: input.categoryId,
      p_from_account_id: input.fromAccountId,
      p_to_account_id: input.toAccountId,
      p_description: input.description,
      p_void_reason: input.voidReason,
      p_idempotency_key: input.idempotencyKey,
    });
    if (error) throw error;
    const result = z
      .array(
        z.object({
          original_transaction_id: uuid,
          replacement_transaction_id: uuid,
        }),
      )
      .parse(data);
    if (
      result.length !== 1 ||
      result[0]?.original_transaction_id !== input.transactionId
    )
      throw new Error("پاسخ ویرایش تراکنش نامعتبر است.");
    return result[0].replacement_transaction_id;
  }

  async void(transactionId: string, reason = "ابطال به درخواست کاربر") {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("void_transaction", {
      p_transaction_id: transactionId,
      p_void_reason: reason,
    });
    if (error) throw error;
    return uuid.parse(data);
  }

  async periodTotals(fromDate: string, toDate: string) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("get_period_totals", {
      p_from_date: fromDate,
      p_to_date: toDate,
    });
    if (error) throw new Error("خواندن جمع دوره انجام نشد.");
    return periodTotalsSchema.parse(data);
  }
}

class SupabaseReportsRepository implements ReportsRepository {
  async periodTotals(
    from: string,
    to: string,
  ): Promise<ReportPeriodTotalsRow[]> {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("get_period_totals", {
      p_from_date: from,
      p_to_date: to,
    });
    if (error) throw new Error("خواندن جمع گزارش انجام نشد.");
    return periodTotalsSchema.parse(data);
  }

  async accountBalances(): Promise<ReportAccountBalanceRow[]> {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("get_account_balances");
    if (error) throw new Error("خواندن موجودی گزارش انجام نشد.");
    return accountBalanceSchema.parse(data);
  }

  async monthlyTotals(
    ranges: ReportMonthRange[],
  ): Promise<ReportMonthlyTotalsRow[]> {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("get_report_monthly_totals", {
      p_month_ranges: ranges,
    });
    if (error) throw new Error("خواندن روند ماهانه انجام نشد.");
    const rows = reportMonthlyTotalsSchema.parse(data);
    if (
      rows.length !== ranges.length ||
      rows.some((row, index) => {
        const range = ranges[index];
        return (
          !range ||
          row.month_key !== range.month ||
          row.from_date !== range.from ||
          row.to_date !== range.to ||
          BigInt(row.income_minor) - BigInt(row.expense_minor) !==
            BigInt(row.net_minor)
        );
      })
    )
      throw new Error("پاسخ روند ماهانه با بازه‌های درخواستی سازگار نیست.");
    return rows.map((row) => ({
      month: row.month_key,
      from: row.from_date,
      to: row.to_date,
      income_minor: row.income_minor,
      expense_minor: row.expense_minor,
      net_minor: row.net_minor,
    }));
  }

  async categoryTotals(
    from: string,
    to: string,
  ): Promise<ReportCategoryTotalsRow[]> {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("get_report_category_totals", {
      p_from_date: from,
      p_to_date: to,
    });
    if (error) throw new Error("خواندن جمع دسته‌بندی گزارش انجام نشد.");
    return reportCategoryTotalsSchema.parse(data);
  }

  async activityFlags(from: string, to: string): Promise<ReportActivityFlags> {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("get_report_activity_flags", {
      p_from_date: from,
      p_to_date: to,
    });
    if (error) throw new Error("خواندن وضعیت تراکنش‌های گزارش انجام نشد.");
    const rows = reportActivityFlagsSchema.parse(data);
    if (rows.length !== 1)
      throw new Error("پاسخ وضعیت تراکنش‌های گزارش نامعتبر است.");
    return rows[0]!;
  }

  async transactions(
    from: string,
    to: string,
  ): Promise<ReportTransactionBatch> {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("get_transactions", {
      p_from_date: from,
      p_to_date: to,
    });
    if (error) throw new Error("خواندن تراکنش‌های گزارش انجام نشد.");
    const rows = z.array(transactionRowSchema).parse(data);
    if (
      rows.some(
        (row) => row.transaction_date < from || row.transaction_date > to,
      )
    )
      throw new Error("پاسخ تراکنش‌ها خارج از بازهٔ درخواستی است.");
    const reportRows = rows.filter(
      (row) =>
        row.currency_code === "IRT" &&
        row.status === "active" &&
        row.type !== "transfer",
    );
    return {
      rows: reportRows.map(mapLedgerTransactionRow),
      rowsFetched: reportRows.length,
      hasNonIrtTransactions: rows.some((row) => row.currency_code !== "IRT"),
      hasActiveIrtTransactions: rows.some(
        (row) => row.currency_code === "IRT" && row.status === "active",
      ),
    };
  }
}

export type DaraRepositories = {
  isMockData: boolean;
  accounts: AccountsRepository;
  categories: CategoriesRepository;
  transactions: TransactionsRepository;
  reports: ReportsRepository;
  assets: AssetsRepository;
  debts: DebtsRepository;
  goals: GoalsRepository;
  installments: InstallmentsDataRepository;
  portfolio: PortfolioRepository;
  notes: NotesRepository;
};

// Only the CI-only auth bypass receives mocks for every repository domain.
export async function getRepositories(): Promise<DaraRepositories> {
  if (isE2eAuthBypassEnabled()) {
    return {
      isMockData: true,
      accounts: new MockAccountsRepository(),
      categories: new MockCategoriesRepository(),
      transactions: new MockTransactionsRepository(),
      reports: new MockReportsRepository(),
      assets: assetsRepository,
      debts: new MockDebtsRepository(),
      goals: goalsRepository,
      installments: new MockInstallmentsRepository(),
      portfolio: portfolioRepository,
      notes: new MockNotesRepository(),
    };
  }
  return {
    isMockData: false,
    accounts: new SupabaseAccountsRepository(),
    categories: new SupabaseCategoriesRepository(),
    transactions: new SupabaseTransactionsRepository(),
    reports: new SupabaseReportsRepository(),
    assets: new SupabaseAssetsRepository(),
    debts: new SupabaseDebtsRepository(),
    goals: new SupabaseGoalsRepository(),
    installments: new SupabaseInstallmentsRepository(),
    portfolio: new SupabasePortfolioRepository(),
    notes: new SupabaseNotesRepository(),
  };
}

export const repositorySchemas = {
  accountRowSchema,
  accountBalanceSchema,
  categoryRowSchema,
  transactionRowSchema,
  periodTotalsSchema,
};
