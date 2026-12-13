"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpLeft,
  Award,
  CalendarDays,
  CircleDollarSign,
  FileChartColumnIncreasing,
  Lightbulb,
  Target,
  WalletCards,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  ChartContainer,
  ChartTooltip,
  Legend,
  Pie,
  PieChart,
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
import type { AccountSummary } from "@/features/accounts/types";
import type { Money } from "@/features/shared/types";
import { MoneyText } from "@/features/shared/money-text";
import type { Category } from "@/features/categories/types";
import type { Goal } from "@/features/goals/types";
import {
  getGoalCurrentAmount,
  getGoalProgressPercent,
} from "@/features/goals/selectors";
import {
  getExpenseBreakdownByCategory,
  getMonthlyTrend,
  getPeriodTotals,
  getRecentJalaliMonthKeys,
} from "@/features/transactions/selectors";
import type { Transaction } from "@/features/transactions/types";
import {
  getBestMonth,
  getBestMonthNet,
  getSavingsRateBp,
} from "@/features/reports/selectors";
import { formatJalaliYear } from "@/lib/format/dates";
import { formatNumberFa } from "@/lib/format/numbers";
import { cn } from "@/lib/utils";

type ReportPeriod = "1" | "3" | "6" | "12";
const periodOptions: Array<{ value: ReportPeriod; label: string }> = [
  { value: "1", label: "ماه اخیر" },
  { value: "3", label: "۳ ماه" },
  { value: "6", label: "۶ ماه" },
  { value: "12", label: "سالانه" },
];

function roundedSavingsPercent(basisPoints: bigint): bigint {
  if (basisPoints >= 0n) return (basisPoints + 5_000n) / 10_000n;
  return -((-basisPoints + 4_999n) / 10_000n);
}

function monthLabel(month: string) {
  const [year, monthNumber] = month.split("-");
  return `${formatNumberFa(Number(monthNumber))}/${formatJalaliYear(year)}`;
}

// Applies one period selection to every report metric and chart.
export function ReportsPageClient({
  transactions,
  categories,
  goals,
  currentMonth,
  accountSummaries,
  accountBalance,
}: {
  transactions: Transaction[];
  categories: Category[];
  goals: Goal[];
  currentMonth: string;
  accountSummaries: AccountSummary[];
  accountBalance: Money;
}) {
  const [period, setPeriod] = useState<ReportPeriod>("3");
  const monthKeys = useMemo(
    () => getRecentJalaliMonthKeys(currentMonth, Number(period)),
    [currentMonth, period],
  );
  const range = useMemo(
    () => ({
      startDate: `${monthKeys[0]}-01`,
      endDate: `${monthKeys[monthKeys.length - 1]}-31`,
    }),
    [monthKeys],
  );
  const totals = useMemo(
    () => getPeriodTotals(transactions, range),
    [transactions, range],
  );
  const trend = useMemo(
    () => getMonthlyTrend(transactions, monthKeys),
    [transactions, monthKeys],
  );
  const breakdown = useMemo(
    () => getExpenseBreakdownByCategory(transactions, categories, range),
    [transactions, categories, range],
  );
  const savingsRateBp = getSavingsRateBp(totals.income, totals.expense);
  const bestMonth = getBestMonth(trend);
  const chartItems = breakdown.items.map((item) => ({
    label: item.category.name,
    amount: item.amount.amount,
    color: `var(${item.category.colorToken})`,
  }));
  const goalHighlights = goals
    .map((goal) => ({
      goal,
      progress: getGoalProgressPercent(goal),
      current: getGoalCurrentAmount(goal),
    }))
    .sort((left, right) => right.progress - left.progress)
    .slice(0, 2);

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="گزارش‌ها و تحلیل مالی"
        subtitle="مروری نمایشی بر جریان‌های مالی و پس‌انداز"
        icon={FileChartColumnIncreasing}
        action={<Badge variant="info">داده نمایشی</Badge>}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-caption text-muted-foreground flex items-center gap-2">
          <CalendarDays className="text-primary size-4" aria-hidden="true" />
          <span>بازهٔ گزارش</span>
        </div>
        <Tabs
          value={period}
          onValueChange={(value) => setPeriod(value as ReportPeriod)}
        >
          <TabsList
            variant="pills"
            aria-label="بازه گزارش"
            className="flex-wrap"
          >
            {periodOptions.map((option) => (
              <TabsTrigger
                key={option.value}
                value={option.value}
                className="px-3 text-xs"
              >
                {option.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      <section
        aria-label="خلاصه گزارش"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          title="کل درآمد"
          value={<MoneyText value={totals.income} />}
          icon={ArrowDownLeft}
          changeTone="success"
          className="surface-glow"
        />
        <StatCard
          title="کل هزینه"
          value={<MoneyText value={totals.expense} />}
          icon={ArrowUpLeft}
          changeTone="danger"
          className="surface-glow"
        />
        <StatCard
          title="سود / زیان"
          value={<MoneyText value={totals.net} />}
          icon={CircleDollarSign}
          changeTone={totals.net.amount >= 0 ? "success" : "danger"}
          className="surface-glow"
        />
        <StatCard
          title="نرخ پس‌انداز"
          value={
            savingsRateBp === null ? (
              "—"
            ) : (
              <bdi dir="ltr">
                {formatNumberFa(roundedSavingsPercent(savingsRateBp))}٪
              </bdi>
            )
          }
          unit="محاسبه‌شده از درآمد و هزینهٔ همین بازه"
          icon={Target}
          className="surface-glow"
        />
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(20rem,1fr)]">
        <SectionCard
          title="روند درآمد و هزینه"
          icon={FileChartColumnIncreasing}
        >
          {trend.length ? (
            <ChartContainer
              config={{
                income: { label: "درآمد", color: "--chart-1" },
                expense: { label: "هزینه", color: "--chart-6" },
              }}
              label="نمودار روند ماهانه درآمد و هزینه به تومان"
              className="h-72 w-full"
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={trend}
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
                    width={52}
                    tickFormatter={(value: number) =>
                      `${formatNumberFa(Math.trunc(value / 1_000_000))} م`
                    }
                    tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <ChartTooltip
                    formatter={(value, name) => [
                      <span dir="rtl" key="value">
                        <MoneyText
                          value={{
                            amount: Number(value ?? 0),
                            currency: "IRT",
                          }}
                        />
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
          ) : (
            <EmptyState title="داده‌ای برای این بازه نیست" />
          )}
        </SectionCard>

        <SectionCard title="ترکیب هزینه‌ها" icon={WalletCards}>
          {breakdown.items.length ? (
            <>
              <ChartContainer
                config={Object.fromEntries(
                  breakdown.items.map((item, index) => [
                    `cat${index}`,
                    {
                      label: item.category.name,
                      color: item.category.colorToken,
                    },
                  ]),
                )}
                label="نمودار حلقه‌ای هزینه‌ها بر اساس دسته‌بندی"
                className="h-56 w-full"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={chartItems}
                      dataKey="amount"
                      nameKey="label"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {breakdown.items.map((item) => (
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
                {breakdown.items.map((item) => (
                  <li
                    key={item.category.id}
                    className="flex items-start justify-between gap-3 text-sm"
                  >
                    <span className="min-w-0 break-words">
                      {item.category.name}
                    </span>
                    <span className="text-muted-foreground shrink-0">
                      {formatNumberFa(item.percentage)}٪
                    </span>
                  </li>
                ))}
              </ul>
              <div className="border-border mt-4 border-t pt-3 font-semibold">
                جمع هزینه: <MoneyText value={breakdown.total} />
              </div>
            </>
          ) : (
            <EmptyState title="هزینه‌ای برای این بازه ثبت نشده" />
          )}
        </SectionCard>
      </section>

      <section className="grid gap-5 lg:grid-cols-3">
        <SectionCard title="خلاصه مالی" icon={WalletCards}>
          <p className="text-caption text-muted-foreground">
            موجودی خالص حساب‌ها
          </p>
          <p className="mt-2 text-[clamp(1.1rem,2vw,1.65rem)] font-bold">
            <MoneyText value={accountBalance} />
          </p>
          <p className="text-caption text-muted-foreground mt-2">
            این عدد از selector حساب‌ها می‌آید و مربوط به ماندهٔ فعلی داده‌های
            نمایشی است.
          </p>
          {accountSummaries.length ? (
            <ul className="divide-border mt-4 divide-y">
              {accountSummaries.map(({ account, balance }) => (
                <li
                  key={account.id}
                  className="flex flex-wrap items-start justify-between gap-2 py-2"
                >
                  <span className="min-w-0 break-words">{account.name}</span>
                  <MoneyText value={balance} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="حسابی برای نمایش نیست" />
          )}
        </SectionCard>

        <SectionCard
          title="وضعیت اهداف"
          icon={Target}
          action={
            <Link
              href="/goals"
              className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
            >
              همهٔ اهداف
            </Link>
          }
        >
          {goalHighlights.length ? (
            <ul className="space-y-4">
              {goalHighlights.map(({ goal, progress, current }) => (
                <li key={goal.id} className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 break-words">{goal.title}</span>
                    <span className="text-muted-foreground shrink-0">
                      {formatNumberFa(Math.round(progress))}٪
                    </span>
                  </div>
                  <Progress
                    value={progress}
                    aria-label={`پیشرفت ${goal.title}: ${progress} درصد`}
                  />
                  <p className="text-caption text-muted-foreground">
                    <MoneyText value={current} />
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="هدفی برای نمایش نیست" />
          )}
        </SectionCard>

        <SectionCard title="بهترین ماه" icon={Award}>
          {bestMonth ? (
            <div className="space-y-3">
              <Badge variant="success">{monthLabel(bestMonth.month)}</Badge>
              <p className="text-caption text-muted-foreground">
                بیشترین خالص درآمد در بازهٔ انتخاب‌شده
              </p>
              <p className="text-[clamp(1.1rem,2vw,1.65rem)] font-bold">
                <MoneyText value={getBestMonthNet(bestMonth)} />
              </p>
            </div>
          ) : (
            <EmptyState title="ماه قابل مقایسه نیست" />
          )}
        </SectionCard>
      </section>

      <p className="text-caption text-muted-foreground flex items-center gap-2">
        <Lightbulb className="text-warning size-4" aria-hidden="true" />
        گزارش‌ها فقط از داده‌های نمایشی ساخته شده‌اند و مبنای تصمیم مالی نیستند.
      </p>
    </main>
  );
}
