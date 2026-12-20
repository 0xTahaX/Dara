"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { voidTransactionAction } from "@/app/actions/ledger";
import { AmendTransactionDialog } from "@/features/transactions/amend-transaction-dialog";
import {
  ArrowLeftRight,
  Ellipsis,
  FileDown,
  FilterX,
  Search,
} from "lucide-react";
import {
  Cell,
  ChartContainer,
  ChartTooltip,
  Pie,
  PieChart,
  ResponsiveContainer,
} from "@/components/ui/chart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  EmptyState,
  JalaliDateRangePicker,
  PageHeader,
  SectionCard,
} from "@/components/dara";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Account } from "@/features/accounts/types";
import type { Category } from "@/features/categories/types";
import { CategoryIcon } from "@/features/shared/category-icon";
import { MoneyText } from "@/features/shared/money-text";
import { NewTransactionDialog } from "@/features/transactions/new-transaction-dialog";
import {
  getExpenseBreakdownByCategory,
  getPeriodTotals,
  type PeriodRange,
} from "@/features/transactions/selectors";
import type {
  Transaction,
  TransactionType,
} from "@/features/transactions/types";
import { formatJalaliDate } from "@/lib/format/dates";
import type { IsoDateRange } from "@/lib/format/jalali-date";
import { formatNumberFa } from "@/lib/format/numbers";
import { cn } from "@/lib/utils";
import { serializeTransactionsCsv } from "@/features/transactions/csv-export";

type Filters = {
  dateRange: IsoDateRange;
  type: "all" | TransactionType;
  categoryId: string;
  accountId: string;
  query: string;
};

const emptyFilters: Filters = {
  dateRange: {},
  type: "all",
  categoryId: "all",
  accountId: "all",
  query: "",
};

function transactionKindLabel(type: TransactionType) {
  if (type === "income") return "درآمد";
  if (type === "expense") return "هزینه";
  return "انتقال";
}

function accountLabel(accounts: Account[], id: string) {
  return accounts.find((account) => account.id === id)?.name ?? "حساب";
}

function getAccountText(transaction: Transaction, accounts: Account[]) {
  if (transaction.type === "transfer") {
    return `${accountLabel(accounts, transaction.fromAccountId)} ← ${accountLabel(accounts, transaction.toAccountId)}`;
  }
  return accountLabel(accounts, transaction.accountId);
}

function amountTone(type: TransactionType) {
  return type === "income"
    ? "text-success"
    : type === "expense"
      ? "text-danger"
      : "text-info";
}

function typeBadge(type: TransactionType) {
  const variant =
    type === "income" ? "success" : type === "expense" ? "danger" : "info";
  return <Badge variant={variant}>{transactionKindLabel(type)}</Badge>;
}

export function TransactionActions({
  transaction,
  isMockData,
  accounts,
  categories,
}: {
  transaction: Transaction;
  isMockData: boolean;
  accounts: Account[];
  categories: Category[];
}) {
  const [amendOpen, setAmendOpen] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`گزینه‌های ${transaction.description}`}
            className="size-8"
          >
            <Ellipsis className="size-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {!isMockData && transaction.status === "active" && (
            <DropdownMenuItem
              onSelect={(event) => {
                event.preventDefault();
                setAmendOpen(true);
              }}
            >
              ویرایش تراکنش
            </DropdownMenuItem>
          )}
          {!isMockData && transaction.status === "active" && (
            <DropdownMenuItem
              onSelect={async (event) => {
                event.preventDefault();
                const result = await voidTransactionAction({
                  transactionId: transaction.id,
                });
                if (result.ok) toast.success("تراکنش باطل شد.");
                else if (
                  result.code === "INSTALLMENT_PAYMENT_REQUIRES_DEDICATED_VOID"
                )
                  toast.error(result.message, {
                    description: (
                      <Link
                        href="/installments"
                        className="text-primary underline underline-offset-4"
                      >
                        رفتن به صفحهٔ اقساط
                      </Link>
                    ),
                  });
                else if (result.code === "DEBT_PAYMENT_REQUIRES_DEDICATED_VOID")
                  toast.error(result.message, {
                    description: (
                      <Link
                        href="/debts"
                        className="text-primary underline underline-offset-4"
                      >
                        رفتن به صفحهٔ بدهی‌ها
                      </Link>
                    ),
                  });
                else toast.error(result.message);
              }}
            >
              ابطال تراکنش
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <AmendTransactionDialog
        transaction={transaction}
        accounts={accounts}
        categories={categories}
        open={amendOpen}
        onOpenChange={setAmendOpen}
      />
    </>
  );
}

function transactionCategory(transaction: Transaction, categories: Category[]) {
  return transaction.type === "transfer"
    ? undefined
    : categories.find((category) => category.id === transaction.categoryId);
}

// Renders the server-filtered transaction page and keeps its filters URL-synced.
export function TransactionsPageClient({
  transactions,
  aggregateTransactions,
  pageInfo,
  initialFilters,
  isMockData,
  accounts,
  categories,
  period,
  initialCreateOpen = false,
}: {
  transactions: Transaction[];
  aggregateTransactions: Transaction[];
  pageInfo: { page: number; pageSize: number; total: number };
  initialFilters: Filters;
  isMockData: boolean;
  accounts: Account[];
  categories: Category[];
  period: PeriodRange;
  initialCreateOpen?: boolean;
}) {
  const router = useRouter();
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const totals = useMemo(
    () => getPeriodTotals(aggregateTransactions, period),
    [aggregateTransactions, period],
  );
  const expenseBreakdown = useMemo(
    () =>
      getExpenseBreakdownByCategory(aggregateTransactions, categories, period),
    [aggregateTransactions, categories, period],
  );
  const filteredTransactions = useMemo(() => {
    const { from, to } = filters.dateRange;
    const query = filters.query.trim().toLocaleLowerCase("fa-IR");

    return [...transactions]
      .filter((transaction) => {
        if (filters.type !== "all" && transaction.type !== filters.type)
          return false;
        if (
          filters.categoryId !== "all" &&
          (transaction.type === "transfer" ||
            transaction.categoryId !== filters.categoryId)
        ) {
          return false;
        }
        if (
          filters.accountId !== "all" &&
          (transaction.type === "transfer"
            ? transaction.fromAccountId !== filters.accountId &&
              transaction.toAccountId !== filters.accountId
            : transaction.accountId !== filters.accountId)
        ) {
          return false;
        }

        const dateKey = transaction.date.slice(0, 10);
        if (from && dateKey < from) return false;
        if (to && dateKey > to) return false;
        if (query) {
          const category = transactionCategory(transaction, categories);
          const searchable = [
            transaction.description,
            category?.name,
            getAccountText(transaction, accounts),
          ]
            .filter(Boolean)
            .join(" ")
            .toLocaleLowerCase("fa-IR");
          if (!searchable.includes(query)) return false;
        }
        return true;
      })
      .sort((left, right) => right.date.localeCompare(left.date));
  }, [transactions, accounts, categories, filters]);
  const breakdownChart = expenseBreakdown.items.map((item) => ({
    label: item.category.name,
    amount: item.amount.amount,
    color: `var(${item.category.colorToken})`,
  }));

  const syncFilters = (next: Filters, page = 1) => {
    setFilters(next);
    const params = new URLSearchParams();
    if (next.dateRange.from) params.set("from", next.dateRange.from);
    if (next.dateRange.to) params.set("to", next.dateRange.to);
    if (next.type !== "all") params.set("type", next.type);
    if (next.categoryId !== "all") params.set("category", next.categoryId);
    if (next.accountId !== "all") params.set("account", next.accountId);
    if (next.query.trim()) params.set("q", next.query.trim());
    if (page > 1) params.set("page", String(page));
    router.replace(
      `/transactions${params.size ? `?${params.toString()}` : ""}`,
    );
  };
  const updateFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    syncFilters({ ...filters, [key]: value });
  };
  const clearFilters = () => syncFilters(emptyFilters);
  const changePage = (page: number) => syncFilters(filters, page);

  function downloadCurrentPage() {
    const csv = serializeTransactionsCsv(
      filteredTransactions,
      accounts,
      categories,
    );
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "dara-transactions-page.csv";
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="تراکنش‌ها"
        subtitle="مرور تراکنش‌های ثبت‌شده در دفتر مالی"
        icon={ArrowLeftRight}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {isMockData && <Badge variant="info">داده نمایشی</Badge>}
            <Button
              type="button"
              variant="outline"
              onClick={downloadCurrentPage}
              disabled={filteredTransactions.length === 0}
              title="فقط ردیف‌های همین صفحهٔ فعلی خروجی گرفته می‌شوند."
            >
              <FileDown className="me-2 size-4" aria-hidden="true" />
              خروجی CSV این صفحه
            </Button>
            <NewTransactionDialog
              accounts={accounts}
              categories={categories}
              isMockData={isMockData}
              openOnMount={initialCreateOpen}
            />
          </div>
        }
      />

      <SectionCard
        title="فیلتر تراکنش‌ها"
        icon={Search}
        contentClassName="p-3 sm:p-4"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          <div className="min-w-0 space-y-1">
            <label
              className="text-caption text-muted-foreground"
              htmlFor="filter-date-range"
            >
              بازهٔ تاریخ
            </label>
            <JalaliDateRangePicker
              id="filter-date-range"
              value={filters.dateRange}
              onChange={(value) => updateFilter("dateRange", value)}
              label="بازهٔ تاریخ تراکنش‌ها"
            />
          </div>
          <div className="min-w-0 space-y-1">
            <label
              className="text-caption text-muted-foreground"
              htmlFor="filter-type-trigger"
            >
              نوع
            </label>
            <Select
              value={filters.type}
              onValueChange={(value) =>
                updateFilter("type", value as Filters["type"])
              }
            >
              <SelectTrigger id="filter-type-trigger" aria-label="فیلتر نوع">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">همه انواع</SelectItem>
                <SelectItem value="income">درآمد</SelectItem>
                <SelectItem value="expense">هزینه</SelectItem>
                <SelectItem value="transfer">انتقال</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-0 space-y-1">
            <label
              className="text-caption text-muted-foreground"
              htmlFor="filter-category-trigger"
            >
              دسته‌بندی
            </label>
            <Select
              value={filters.categoryId}
              onValueChange={(value) => updateFilter("categoryId", value)}
            >
              <SelectTrigger
                id="filter-category-trigger"
                aria-label="فیلتر دسته‌بندی"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">همه دسته‌ها</SelectItem>
                {categories.map((category) => (
                  <SelectItem key={category.id} value={category.id}>
                    {category.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-0 space-y-1">
            <label
              className="text-caption text-muted-foreground"
              htmlFor="filter-account-trigger"
            >
              حساب
            </label>
            <Select
              value={filters.accountId}
              onValueChange={(value) => updateFilter("accountId", value)}
            >
              <SelectTrigger
                id="filter-account-trigger"
                aria-label="فیلتر حساب"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">همه حساب‌ها</SelectItem>
                {accounts.map((account) => (
                  <SelectItem key={account.id} value={account.id}>
                    {account.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-0 space-y-1">
            <label
              htmlFor="filter-query"
              className="text-caption text-muted-foreground"
            >
              جستجوی متن
            </label>
            <Input
              id="filter-query"
              type="search"
              maxLength={100}
              value={filters.query}
              onChange={(event) => updateFilter("query", event.target.value)}
              placeholder="شرح تراکنش..."
              className="bg-card"
            />
          </div>
        </div>
        <div className="mt-3 flex justify-end">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clearFilters}
          >
            <FilterX className="size-4" aria-hidden="true" />
            پاک‌کردن فیلترها
          </Button>
        </div>
      </SectionCard>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <SectionCard
          title={`تراکنش‌ها (${formatNumberFa(pageInfo.total)})`}
          contentClassName="p-0"
        >
          {filteredTransactions.length ? (
            <>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>شرح</TableHead>
                      <TableHead>دسته‌بندی</TableHead>
                      <TableHead>نوع</TableHead>
                      <TableHead>حساب</TableHead>
                      <TableHead>مبلغ</TableHead>
                      <TableHead className="whitespace-nowrap">
                        تاریخ شمسی
                      </TableHead>
                      <TableHead className="w-12">
                        <span className="sr-only">گزینه‌ها</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredTransactions.map((transaction) => {
                      const category = transactionCategory(
                        transaction,
                        categories,
                      );
                      return (
                        <TableRow
                          key={transaction.id}
                          id={`transaction-${transaction.id}`}
                        >
                          <TableCell className="min-w-36 font-medium">
                            <div className="flex flex-col items-start gap-1">
                              <div className="flex items-center gap-2">
                                <span className="truncate">
                                  {transaction.description}
                                </span>
                                {transaction.status === "void" && (
                                  <Badge variant="neutral">باطل</Badge>
                                )}
                              </div>
                              {transaction.replacedByTransactionId && (
                                <Link
                                  href={`/transactions?focus=${transaction.replacedByTransactionId}#transaction-${transaction.replacedByTransactionId}`}
                                  className="text-caption text-primary underline underline-offset-2"
                                >
                                  دیدن تراکنش جایگزین
                                </Link>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex min-w-32 items-center gap-2">
                              {category ? (
                                <CategoryIcon
                                  category={category}
                                  className="size-4"
                                />
                              ) : (
                                <span className="bg-info/10 text-info grid size-9 place-items-center rounded-xl">
                                  <ArrowLeftRight
                                    className="size-4"
                                    aria-hidden="true"
                                  />
                                </span>
                              )}
                              <span className="text-caption truncate">
                                {category?.name ??
                                  (transaction.type === "transfer"
                                    ? "انتقال بین حساب‌ها"
                                    : "بدون دسته‌بندی")}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>{typeBadge(transaction.type)}</TableCell>
                          <TableCell className="text-caption min-w-32">
                            {getAccountText(transaction, accounts)}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "font-financial text-sm font-semibold",
                              amountTone(transaction.type),
                            )}
                          >
                            <MoneyText
                              value={
                                transaction.type === "expense"
                                  ? {
                                      ...transaction.amount,
                                      amount: -transaction.amount.amount,
                                    }
                                  : transaction.amount
                              }
                              showPositiveSign={transaction.type === "income"}
                            />
                          </TableCell>
                          <TableCell className="text-caption whitespace-nowrap">
                            {formatJalaliDate(transaction.date, "short")}
                          </TableCell>
                          <TableCell>
                            <TransactionActions
                              transaction={transaction}
                              isMockData={isMockData}
                              accounts={accounts}
                              categories={categories}
                            />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              <ul className="divide-border divide-y px-4 md:hidden">
                {filteredTransactions.map((transaction) => {
                  const category = transactionCategory(transaction, categories);
                  return (
                    <li
                      key={transaction.id}
                      id={`transaction-${transaction.id}`}
                      className="flex min-w-0 items-center gap-3 py-3"
                    >
                      {category ? (
                        <CategoryIcon category={category} />
                      ) : (
                        <span className="bg-info/10 text-info grid size-9 shrink-0 place-items-center rounded-xl">
                          <ArrowLeftRight
                            className="size-4"
                            aria-hidden="true"
                          />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-medium">
                            {transaction.description}
                          </p>
                          {transaction.status === "void" && (
                            <Badge variant="neutral">باطل</Badge>
                          )}
                        </div>
                        <p className="text-caption text-muted-foreground mt-1 truncate">
                          {category?.name ??
                            (transaction.type === "transfer"
                              ? "انتقال"
                              : "بدون دسته‌بندی")}{" "}
                          · {formatJalaliDate(transaction.date, "short")}
                        </p>
                        {transaction.replacedByTransactionId && (
                          <Link
                            href={`/transactions?focus=${transaction.replacedByTransactionId}#transaction-${transaction.replacedByTransactionId}`}
                            className="text-caption text-primary mt-1 inline-block underline underline-offset-2"
                          >
                            دیدن تراکنش جایگزین
                          </Link>
                        )}
                      </div>
                      <div className="shrink-0 text-end">
                        <p
                          className={cn(
                            "text-caption font-semibold",
                            amountTone(transaction.type),
                          )}
                          dir="rtl"
                        >
                          <MoneyText
                            value={
                              transaction.type === "expense"
                                ? {
                                    ...transaction.amount,
                                    amount: -transaction.amount.amount,
                                  }
                                : transaction.amount
                            }
                            showPositiveSign={transaction.type === "income"}
                          />
                        </p>
                        {typeBadge(transaction.type)}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <div className="p-5">
              <EmptyState
                title="تراکنشی با این فیلترها پیدا نشد"
                description="بازهٔ تاریخ یا گزینه‌های فیلتر را تغییر دهید."
                action={
                  <Button variant="outline" onClick={clearFilters}>
                    پاک‌کردن فیلترها
                  </Button>
                }
              />
            </div>
          )}
          <div className="flex items-center justify-between gap-3 border-t px-4 py-3">
            <span className="text-caption text-muted-foreground">
              صفحهٔ {formatNumberFa(pageInfo.page)} از{" "}
              {formatNumberFa(
                Math.max(1, Math.ceil(pageInfo.total / pageInfo.pageSize)),
              )}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={pageInfo.page <= 1}
                onClick={() => changePage(pageInfo.page - 1)}
              >
                قبلی
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={pageInfo.page * pageInfo.pageSize >= pageInfo.total}
                onClick={() => changePage(pageInfo.page + 1)}
              >
                بعدی
              </Button>
            </div>
          </div>
        </SectionCard>

        <div className="space-y-5">
          <SectionCard title="خلاصه سه ماه اخیر" icon={ArrowLeftRight}>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-caption text-muted-foreground">
                  خالص درآمد و هزینه
                </span>
                <MoneyText
                  value={totals.net}
                  className={cn(
                    "text-sm font-bold",
                    totals.net.amount >= 0 ? "text-success" : "text-danger",
                  )}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-caption text-muted-foreground">
                  جمع درآمد
                </span>
                <MoneyText
                  value={totals.income}
                  className="text-success text-caption font-semibold"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-caption text-muted-foreground">
                  جمع هزینه
                </span>
                <MoneyText
                  value={totals.expense}
                  className="text-danger text-caption font-semibold"
                />
              </div>
              {expenseBreakdown.items.length ? (
                <>
                  <ChartContainer
                    config={Object.fromEntries(
                      expenseBreakdown.items.map((item, index) => [
                        `category${index}`,
                        {
                          label: item.category.name,
                          color: item.category.colorToken,
                        },
                      ]),
                    )}
                    label="نمودار حلقه‌ای جمع هزینه‌های سه ماه اخیر"
                    className="mx-auto h-40 w-full max-w-56"
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={breakdownChart}
                          dataKey="amount"
                          nameKey="label"
                          innerRadius={44}
                          outerRadius={68}
                          paddingAngle={2}
                          stroke="none"
                        >
                          {expenseBreakdown.items.map((item) => (
                            <Cell
                              key={item.category.id}
                              fill={`var(${item.category.colorToken})`}
                            />
                          ))}
                        </Pie>
                        <ChartTooltip
                          formatter={(value) => [
                            `${formatNumberFa(Number(value ?? 0))} تومان`,
                            "هزینه",
                          ]}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </ChartContainer>
                  <ul className="space-y-2">
                    {expenseBreakdown.items.slice(0, 4).map((item) => (
                      <li
                        key={item.category.id}
                        className="text-caption flex items-center justify-between gap-2"
                      >
                        <span className="flex min-w-0 items-center gap-2 truncate">
                          <span
                            className="size-2 shrink-0 rounded-full"
                            style={{
                              backgroundColor: `var(${item.category.colorToken})`,
                            }}
                            aria-hidden="true"
                          />
                          {item.category.name}
                        </span>
                        <span className="text-muted-foreground shrink-0">
                          {formatNumberFa(item.percentage)}٪
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <EmptyState title="هزینه‌ای برای دسته‌بندی نیست" />
              )}
              <div className="border-border bg-muted/50 rounded-xl border p-3">
                <Badge variant="neutral">محاسبهٔ دفتر</Badge>
                <p className="text-caption text-muted-foreground mt-2 leading-6">
                  انتقال‌ها و تراکنش‌های باطل‌شده در جمع درآمد و هزینه محاسبه
                  نمی‌شوند.
                </p>
              </div>
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
