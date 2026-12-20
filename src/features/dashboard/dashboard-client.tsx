"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  Circle,
  CalendarDays,
  ChartNoAxesCombined,
  Lightbulb,
  TrendingDown,
  TrendingUp,
  LayoutDashboard,
  PiggyBank,
  WalletCards,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ChartContainer,
  ChartTooltip,
  Legend,
  Pie,
  PieChart,
  Cell,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "@/components/ui/chart";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  EmptyState,
  PageHeader,
  SectionCard,
  StatCard,
} from "@/components/dara";
import type { Category } from "@/features/categories/types";
import { CategoryIcon } from "@/features/shared/category-icon";
import { MoneyText } from "@/features/shared/money-text";
import type { Money } from "@/features/shared/types";
import type {
  ExpenseBreakdown,
  MonthlyTrendPoint,
  PeriodTotals,
} from "@/features/transactions/selectors";
import type { Transaction } from "@/features/transactions/types";
import type { Goal } from "@/features/goals/types";
import type { InAppNotification } from "@/features/notes/types";
import {
  getFeaturedGoal,
  getGoalDisplayMetrics,
} from "@/features/goals/selectors";
import { formatNumberFa } from "@/lib/format/numbers";
import { formatToman } from "@/lib/format/numbers";
import { formatJalaliDate, formatJalaliYear } from "@/lib/format/dates";
import { cn } from "@/lib/utils";

type PeriodOption = "1" | "3" | "6" | "12";

const periodOptions: { value: PeriodOption; label: string }[] = [
  { value: "1", label: "ماه جاری" },
  { value: "3", label: "۳ ماه" },
  { value: "6", label: "۶ ماه" },
  { value: "12", label: "سالانه" },
];

function transactionCategory(transaction: Transaction, categories: Category[]) {
  return transaction.type === "transfer"
    ? undefined
    : categories.find((category) => category.id === transaction.categoryId);
}

// Renders compact recent ledger items without adding dashboard workflows.
function RecentTransaction({
  transaction,
  categories,
}: {
  transaction: Transaction;
  categories: Category[];
}) {
  const category = transactionCategory(transaction, categories);
  const color =
    transaction.type === "income"
      ? "text-success"
      : transaction.type === "expense"
        ? "text-danger"
        : "text-info";
  const displayAmount =
    transaction.type === "expense"
      ? { ...transaction.amount, amount: -transaction.amount.amount }
      : transaction.amount;

  return (
    <li className="border-border flex min-w-0 items-center gap-3 border-b py-3 last:border-0 last:pb-0">
      {category ? (
        <CategoryIcon category={category} />
      ) : (
        <span className="bg-info/10 text-info grid size-9 shrink-0 place-items-center rounded-xl">
          <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">
          {transaction.description}
        </p>
        <p className="text-caption text-muted-foreground mt-0.5 truncate">
          {transaction.type === "transfer"
            ? "انتقال بین حساب‌ها"
            : category?.name}
          <span aria-hidden="true"> · </span>
          {formatJalaliDate(transaction.date, "short")}
        </p>
      </div>
      <p className={cn("text-caption shrink-0 font-semibold", color)} dir="rtl">
        <MoneyText
          value={displayAmount}
          showPositiveSign={transaction.type === "income"}
        />
      </p>
    </li>
  );
}

function monthLabel(month: string) {
  const [year, monthNumber] = month.split("-");
  return `${formatNumberFa(Number(monthNumber))}/${formatJalaliYear(year)}`;
}

// Shows page-level summary, trends, expense mix, and clearly labeled mock cards.
export function DashboardClient({
  userName,
  today,
  totalBalance,
  monthTotals,
  trend,
  expenseBreakdown,
  recentTransactions,
  categories,
  goals,
  goalSavings,
  reminders,
  setupProgress,
}: {
  userName: string;
  today: string;
  totalBalance: Money;
  reminders: InAppNotification[];
  setupProgress: {
    hasAccount: boolean;
    hasTransaction: boolean;
    hasGoal: boolean;
  };
  monthTotals: PeriodTotals;
  trend: MonthlyTrendPoint[];
  expenseBreakdown: ExpenseBreakdown;
  recentTransactions: Transaction[];
  categories: Category[];
  goals: Goal[];
  goalSavings: Money;
}) {
  const [period, setPeriod] = useState<PeriodOption>("3");
  const trendData = useMemo(
    () => trend.slice(-Number(period)),
    [period, trend],
  );
  const breakdownData = expenseBreakdown.items.map((item) => ({
    label: item.category.name,
    amount: item.amount.amount,
    color: `var(${item.category.colorToken})`,
  }));
  const featuredGoal = getFeaturedGoal(goals);
  const featuredMetrics = featuredGoal
    ? getGoalDisplayMetrics(featuredGoal)
    : null;
  const setupItems = [
    {
      done: setupProgress.hasAccount,
      label: "ساخت اولین حساب",
      href: "/accounts",
    },
    {
      done: setupProgress.hasTransaction,
      label: "ثبت اولین تراکنش",
      href: "/transactions?quick=create",
    },
    { done: setupProgress.hasGoal, label: "تعریف اولین هدف", href: "/goals" },
  ];
  const setupDoneCount = setupItems.filter((item) => item.done).length;

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="داشبورد"
        subtitle={`سلام ${userName}، خلاصه دفتر مالی شما.`}
        icon={LayoutDashboard}
      />

      <div className="text-caption text-muted-foreground flex items-center gap-2">
        <CalendarDays className="text-primary size-4" aria-hidden="true" />
        <span>{today}</span>
      </div>

      <SectionCard
        title="کارهای امروز و روزهای نزدیک"
        icon={Bell}
        action={
          <Link
            href="/notes"
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
          >
            همهٔ یادآوری‌ها
          </Link>
        }
      >
        {reminders.length ? (
          <ul className="divide-border divide-y">
            {reminders.slice(0, 3).map((reminder) => (
              <li
                key={reminder.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
              >
                <Link
                  href={
                    reminder.type === "debt_due" ? "/debts" : "/installments"
                  }
                  className="focus-visible:ring-ring min-w-0 flex-1 rounded-md outline-none focus-visible:ring-2"
                >
                  <span className="block truncate text-sm font-medium">
                    {reminder.title}
                  </span>
                  <span className="text-caption text-muted-foreground block truncate">
                    {reminder.body}
                  </span>
                </Link>
                <Badge variant="warning">
                  سررسید {formatJalaliDate(reminder.dueDate, "short")}
                </Badge>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-caption text-muted-foreground">
              یادآوری باز و ثبت‌شده‌ای برای نمایش ندارید.
            </p>
            <Link
              href="/installments"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              بررسی تعهدات
            </Link>
          </div>
        )}
      </SectionCard>

      {setupDoneCount < setupItems.length && (
        <SectionCard
          title="شروع سریع"
          icon={CheckCircle2}
          action={
            <Badge variant="neutral">
              {formatNumberFa(setupDoneCount)} از{" "}
              {formatNumberFa(setupItems.length)} کامل
            </Badge>
          }
        >
          <ul className="grid gap-2 sm:grid-cols-3">
            {setupItems.map((item) => {
              const Icon = item.done ? CheckCircle2 : Circle;
              return (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="hover:bg-accent focus-visible:ring-ring flex min-h-12 items-center gap-2 rounded-lg border px-3 text-sm outline-none focus-visible:ring-2"
                  >
                    <Icon
                      className={cn(
                        "size-4 shrink-0",
                        item.done ? "text-success" : "text-muted-foreground",
                      )}
                      aria-hidden="true"
                    />
                    <span
                      className={cn(
                        "min-w-0 truncate",
                        item.done && "text-muted-foreground line-through",
                      )}
                    >
                      {item.label}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </SectionCard>
      )}

      <section
        aria-label="خلاصه وضعیت مالی"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          title="موجودی حساب‌های تومانی"
          value={<MoneyText value={totalBalance} />}
          icon={WalletCards}
          className="surface-glow"
        />
        <StatCard
          title="درآمد این ماه"
          value={<MoneyText value={monthTotals.income} />}
          icon={TrendingUp}
          changeTone="success"
          className="surface-glow"
        />
        <StatCard
          title="هزینه این ماه"
          value={<MoneyText value={monthTotals.expense} />}
          icon={TrendingDown}
          changeTone="danger"
          className="surface-glow"
        />
        <StatCard
          title="پس‌انداز هدف‌ها"
          value={<MoneyText value={goalSavings} />}
          unit="پس‌انداز هدف؛ جدا از موجودی حساب‌ها"
          icon={PiggyBank}
          className="surface-glow"
        />
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(18rem,1fr)]">
        <SectionCard
          title="روند درآمد و هزینه"
          icon={ChartNoAxesCombined}
          action={
            <Tabs
              value={period}
              onValueChange={(value) => setPeriod(value as PeriodOption)}
              className="max-w-full"
            >
              <TabsList
                variant="pills"
                aria-label="بازه روند مالی"
                className="gap-0.5"
              >
                {periodOptions.map((option) => (
                  <TabsTrigger
                    key={option.value}
                    value={option.value}
                    className="px-2 text-xs sm:px-3"
                  >
                    {option.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          }
          contentClassName="px-2 pb-2 pt-4 sm:px-4"
        >
          <ChartContainer
            config={{
              income: { label: "درآمد", color: "--chart-1" },
              expense: { label: "هزینه", color: "--chart-6" },
            }}
            label="نمودار روند ماهانه درآمد و هزینه به تومان"
            className="h-64 w-full"
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={trendData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="var(--border)"
                  strokeDasharray="3 5"
                  vertical={false}
                />
                <XAxis
                  dataKey="month"
                  tickFormatter={monthLabel}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                  axisLine={{ stroke: "var(--border)" }}
                  tickLine={false}
                />
                <YAxis
                  width={48}
                  tickFormatter={(value: number) =>
                    `${formatNumberFa(BigInt(Math.trunc(value)) / 1_000_000n)} م`
                  }
                  tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <ChartTooltip
                  formatter={(value, name) => [
                    <span dir="rtl" key="value">
                      {formatToman(Number(value ?? 0))}
                    </span>,
                    name === "income" ? "درآمد" : "هزینه",
                  ]}
                  labelFormatter={(label) => monthLabel(String(label))}
                  contentStyle={{
                    borderRadius: 12,
                    borderColor: "var(--border)",
                    backgroundColor: "var(--card)",
                    color: "var(--foreground)",
                    direction: "rtl",
                  }}
                />
                <Legend
                  formatter={(value) =>
                    value === "income" ? "درآمد" : "هزینه"
                  }
                  wrapperStyle={{
                    color: "var(--muted-foreground)",
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="income"
                  stroke="var(--color-income)"
                  fill="var(--color-income)"
                  fillOpacity={0.12}
                  strokeWidth={2.5}
                  activeDot={{ r: 4 }}
                />
                <Area
                  type="monotone"
                  dataKey="expense"
                  stroke="var(--color-expense)"
                  fill="var(--color-expense)"
                  fillOpacity={0.08}
                  strokeWidth={2.5}
                  activeDot={{ r: 4 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartContainer>
        </SectionCard>

        <SectionCard title="ترکیب هزینه‌های این ماه" icon={WalletCards}>
          {expenseBreakdown.items.length ? (
            <div className="grid grid-cols-[minmax(7rem,0.8fr)_minmax(0,1fr)] items-center gap-3">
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
                label="نمودار حلقه‌ای توزیع هزینه‌های این ماه"
                className="h-44 w-full"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={breakdownData}
                      dataKey="amount"
                      nameKey="label"
                      innerRadius={42}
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
                      contentStyle={{
                        borderRadius: 12,
                        borderColor: "var(--border)",
                        backgroundColor: "var(--card)",
                        color: "var(--foreground)",
                        direction: "rtl",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </ChartContainer>
              <ul className="min-w-0 space-y-2">
                {expenseBreakdown.items.map((item) => (
                  <li key={item.category.id} className="flex items-start gap-2">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 size-2 shrink-0 rounded-full"
                      style={{
                        backgroundColor: `var(${item.category.colorToken})`,
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="text-caption truncate">
                          {item.category.name}
                        </span>
                        <span className="text-caption text-muted-foreground shrink-0">
                          {formatNumberFa(item.percentage)}٪
                        </span>
                      </div>
                      <p className="text-caption text-muted-foreground break-words">
                        <MoneyText value={item.amount} />
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <EmptyState title="هزینه‌ای برای این ماه ثبت نشده" />
          )}
          <div className="border-border mt-4 border-t pt-3 text-sm font-semibold">
            جمع هزینه: <MoneyText value={expenseBreakdown.total} />
          </div>
        </SectionCard>
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.8fr)_minmax(18rem,0.8fr)]">
        <SectionCard
          title="تراکنش‌های اخیر"
          icon={WalletCards}
          action={
            <Link
              href="/transactions"
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "gap-1",
              )}
            >
              مشاهده همه
              <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            </Link>
          }
        >
          {recentTransactions.length ? (
            <ul>
              {recentTransactions.map((transaction) => (
                <RecentTransaction
                  key={transaction.id}
                  transaction={transaction}
                  categories={categories}
                />
              ))}
            </ul>
          ) : (
            <EmptyState title="تراکنشی برای نمایش نیست" />
          )}
        </SectionCard>

        <SectionCard title="هدف در مسیر" icon={PiggyBank}>
          {featuredGoal ? (
            <div className="flex min-h-44 flex-col justify-between gap-3">
              <div>
                <h3 className="font-semibold">{featuredGoal.title}</h3>
                <p className="text-caption text-muted-foreground mt-1">
                  پس‌انداز هدف (از حساب‌ها کسر نمی‌شود)
                </p>
              </div>
              <div>
                <div className="text-caption mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <MoneyText value={featuredMetrics!.current} />
                  </span>
                  <span className="text-muted-foreground">
                    از <MoneyText value={featuredGoal.targetAmount} />
                  </span>
                </div>
                <Progress
                  value={featuredMetrics!.progressPercent}
                  aria-label={`پیشرفت هدف ${featuredGoal.title}: ${Math.round(featuredMetrics!.progressPercent)} درصد`}
                />
                <p className="text-caption text-muted-foreground mt-2">
                  باقی‌مانده: <MoneyText value={featuredMetrics!.remaining} />
                </p>
              </div>
              <Link
                href="/goals"
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "self-start",
                )}
              >
                مشاهده هدف‌ها
              </Link>
            </div>
          ) : (
            <EmptyState
              title="هدف در مسیری ندارید"
              description="اولین هدف پس‌انداز خود را بسازید."
              action={
                <Link
                  href="/goals"
                  className={cn(buttonVariants({ size: "sm" }))}
                >
                  ایجاد هدف
                </Link>
              }
            />
          )}
        </SectionCard>

        <SectionCard title="یادداشت نمونه" icon={Lightbulb}>
          <div className="border-primary/15 bg-primary/5 flex min-h-44 flex-col justify-between rounded-xl border p-4">
            <div>
              <Badge variant="info">نمونه</Badge>
              <p className="mt-3 leading-7">
                مرور دوره‌ای تراکنش‌ها می‌تواند به مرتب‌ماندن ثبت‌های مالی کمک
                کند.
              </p>
            </div>
            <p className="text-caption text-muted-foreground mt-4">
              این یادداشت، تحلیل یا توصیهٔ مالی نیست.
            </p>
          </div>
        </SectionCard>
      </section>
    </div>
  );
}
