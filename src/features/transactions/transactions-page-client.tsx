"use client";

import { useMemo, useState } from "react";
import { ArrowLeftRight, Ellipsis, FilterX, Search } from "lucide-react";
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

function TransactionActions({ description }: { description: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`گزینه‌های ${description}`}
          className="size-8"
        >
          <Ellipsis className="size-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem>جزئیات نمایشی</DropdownMenuItem>
        <DropdownMenuItem>ویرایش (به‌زودی)</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function transactionCategory(transaction: Transaction, categories: Category[]) {
  return transaction.type === "transfer"
    ? undefined
    : categories.find((category) => category.id === transaction.categoryId);
}

// Filters all mock rows in the browser; it never writes back to the repository.
export function TransactionsPageClient({
  transactions,
  accounts,
  categories,
  period,
}: {
  transactions: Transaction[];
  accounts: Account[];
  categories: Category[];
  period: PeriodRange;
}) {
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const totals = useMemo(
    () => getPeriodTotals(transactions, period),
    [transactions, period],
  );
  const expenseBreakdown = useMemo(
    () => getExpenseBreakdownByCategory(transactions, categories, period),
    [transactions, categories, period],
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

  const updateFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((current) => ({ ...current, [key]: value }));
  };

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="تراکنش‌ها"
        subtitle="مرور نمونهٔ درآمدها، هزینه‌ها و انتقال‌ها"
        icon={ArrowLeftRight}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="info">داده نمایشی</Badge>
            <NewTransactionDialog accounts={accounts} categories={categories} />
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
            onClick={() => setFilters(emptyFilters)}
          >
            <FilterX className="size-4" aria-hidden="true" />
            پاک‌کردن فیلترها
          </Button>
        </div>
      </SectionCard>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <SectionCard
          title={`تراکنش‌ها (${formatNumberFa(filteredTransactions.length)})`}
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
                        <TableRow key={transaction.id}>
                          <TableCell className="min-w-36 font-medium">
                            <div className="flex items-center gap-2">
                              <span className="truncate">
                                {transaction.description}
                              </span>
                              {transaction.status === "void" && (
                                <Badge variant="neutral">باطل</Badge>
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
                                {category?.name ?? "انتقال بین حساب‌ها"}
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
                              description={transaction.description}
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
                          {category?.name ?? "انتقال"} ·{" "}
                          {formatJalaliDate(transaction.date, "short")}
                        </p>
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
                  <Button
                    variant="outline"
                    onClick={() => setFilters(emptyFilters)}
                  >
                    پاک‌کردن فیلترها
                  </Button>
                }
              />
            </div>
          )}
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
                <Badge variant="warning">نکتهٔ نمونه</Badge>
                <p className="text-caption text-muted-foreground mt-2 leading-6">
                  انتقال‌ها در جمع درآمد و هزینه محاسبه نمی‌شوند؛ این خلاصه فقط
                  از داده‌های نمایشی ساخته شده است.
                </p>
              </div>
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
