"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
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
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpLeft,
  Award,
  CalendarDays,
  CircleDollarSign,
  FileChartColumnIncreasing,
  Target,
  WalletCards,
} from "lucide-react";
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
import { MoneyText } from "@/features/shared/money-text";
import type { ReportPageData } from "@/features/reports/loader";
import { reportPeriods } from "@/features/reports/report-period";
import type { ReportPeriod } from "@/features/reports/report-period";
import type { Goal } from "@/features/goals/types";
import { getGoalDisplayMetrics } from "@/features/goals/selectors";
import { formatJalaliYear } from "@/lib/format/dates";
import { formatBasisPointsForDisplay } from "@/lib/money/display";
import { formatNumberFa } from "@/lib/format/numbers";
import { cn } from "@/lib/utils";

type TrendChartPoint = ReportPageData["trend"][number] & {
  income: number;
  expense: number;
};

const periodOptions: Array<{ value: ReportPeriod; label: string }> = [
  { value: "1m", label: "ماه اخیر" },
  { value: "3m", label: "۳ ماه" },
  { value: "6m", label: "۶ ماه" },
  { value: "12m", label: "سالانه" },
];

function chartScale(values: string[]) {
  const max = values.reduce((current, value) => {
    const amount = BigInt(value);
    return amount > current ? amount : current;
  }, 0n);
  const digits = max === 0n ? 1 : max.toString().length;
  const power = Math.max(0, Math.floor((digits - 10) / 3) * 3);
  const divisor = 10n ** BigInt(power);
  return {
    power,
    value: (amount: string) => Number(BigInt(amount) / divisor),
  };
}

function monthLabel(month: string) {
  const [year, monthNumber] = month.split("-");
  return `${formatNumberFa(Number(monthNumber))}/${formatJalaliYear(year)}`;
}

// Renders exact signed IRT text without converting database amounts to number.
function ReportMoney({ amountMinor }: { amountMinor: string }) {
  return (
    <span
      className="inline-flex max-w-full flex-wrap items-baseline gap-x-1"
      dir="rtl"
    >
      <bdi className="font-financial whitespace-nowrap" dir="ltr">
        {formatNumberFa(amountMinor)}
      </bdi>
      <span className="text-[0.78em] whitespace-nowrap">تومان</span>
    </span>
  );
}

function roundedSavingsPercent(basisPoints: bigint): bigint {
  if (basisPoints >= 0n) return (basisPoints + 5_000n) / 10_000n;
  return -((-basisPoints + 4_999n) / 10_000n);
}

function percentLabel(basisPoints: string) {
  return `${formatNumberFa(formatBasisPointsForDisplay(BigInt(basisPoints)))}٪`;
}

function chartUnit(power: number) {
  const units: Record<number, string> = {
    0: "تومان",
    3: "هزار تومان",
    6: "میلیون تومان",
    9: "میلیارد تومان",
    12: "هزار میلیارد تومان",
  };
  return units[power] ?? `تومان × ۱۰^${formatNumberFa(power)}`;
}

// Renders real ledger summaries alongside the same live goal aggregates as other pages.
export function ReportsPageClient({ data }: { data: ReportPageData }) {
  const router = useRouter();
  const goals = data.goals as Goal[];
  const goalHighlights = goals
    .filter((goal) => !goal.archived)
    .map((goal) => ({
      goal,
      completed: goal.completed ?? goal.status === "completed",
      ...getGoalDisplayMetrics(goal),
    }))
    .sort((left, right) =>
      right.progressPercent - left.progressPercent ||
      (left.goal.dueDate || "9999-12-31").localeCompare(right.goal.dueDate || "9999-12-31") ||
      left.goal.title.localeCompare(right.goal.title, "fa"),
    )
    .slice(0, 2);
  const scale = chartScale(
    data.trend.flatMap((point) => [point.incomeMinor, point.expenseMinor]),
  );
  const trend: TrendChartPoint[] = data.trend.map((point) => ({
    ...point,
    income: scale.value(point.incomeMinor),
    expense: scale.value(point.expenseMinor),
  }));
  const pieData = data.breakdown.map((item) => ({
    ...item,
    share: Number(BigInt(item.percentageBp)),
  }));
  const savingsRate =
    data.savingsRateBp === null
      ? null
      : roundedSavingsPercent(BigInt(data.savingsRateBp));

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="گزارش‌ها و تحلیل مالی"
        subtitle="خلاصهٔ دفتر مالی شما بر پایهٔ تراکنش‌های واقعی"
        icon={FileChartColumnIncreasing}
      />

      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="text-caption text-muted-foreground flex items-center gap-2">
          <CalendarDays className="text-primary size-4" aria-hidden="true" />
          <span>بازهٔ گزارش</span>
        </div>
        <Tabs
          value={data.period}
          onValueChange={(value) => {
            if (reportPeriods.some((period) => period === value))
              router.push(`/reports?period=${value}`, { scroll: false });
          }}
        >
          <TabsList
            variant="pills"
            aria-label="بازه گزارش"
            className="max-w-full flex-wrap"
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

      {data.hasOtherCurrencies && (
        <div className="border-info/25 bg-info/5 text-caption flex items-start gap-2 rounded-xl border p-3">
          <AlertTriangle
            className="text-info mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          />
          <p>
            این صفحه فقط گزارش‌های تومانی را نشان می‌دهد؛ تراکنش‌ها و موجودی‌های
            ارزهای دیگر با تومان جمع نشده‌اند.
          </p>
        </div>
      )}
      {data.transactionCapHit && (
        <div className="border-warning/30 bg-warning/5 text-caption flex items-start gap-2 rounded-xl border p-3">
          <AlertTriangle
            className="text-warning mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          />
          <p>
            برای حفظ سرعت، تحلیل نمودار و دسته‌بندی به ۵٬۰۰۰ تراکنش اخیر محدود
            شده است؛ کارت‌های جمع دوره از محاسبهٔ کامل پایگاه داده استفاده
            می‌کنند.
          </p>
        </div>
      )}

      {!data.hasTransactions && (
        <EmptyState
          title="هنوز تراکنشی در این بازه ثبت نشده است"
          description="پس از ثبت تراکنش، روند درآمد و هزینه و تفکیک دسته‌ها در اینجا نمایش داده می‌شود."
          action={
            <Link
              href="/transactions"
              className={cn(buttonVariants({ variant: "default", size: "sm" }))}
            >
              رفتن به ثبت تراکنش
            </Link>
          }
        />
      )}

      <section
        aria-label="خلاصه گزارش"
        className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          title="کل درآمد"
          value={<ReportMoney amountMinor={data.totals.incomeMinor} />}
          icon={ArrowDownLeft}
          changeTone="success"
          className="surface-glow min-w-0"
        />
        <StatCard
          title="کل هزینه"
          value={<ReportMoney amountMinor={data.totals.expenseMinor} />}
          icon={ArrowUpLeft}
          changeTone="danger"
          className="surface-glow min-w-0"
        />
        <StatCard
          title="سود / زیان"
          value={<ReportMoney amountMinor={data.totals.netMinor} />}
          icon={CircleDollarSign}
          changeTone={BigInt(data.totals.netMinor) >= 0n ? "success" : "danger"}
          className="surface-glow min-w-0"
        />
        <StatCard
          title="نرخ پس‌انداز"
          value={
            savingsRate === null ? (
              "—"
            ) : (
              <bdi dir="ltr">{formatNumberFa(savingsRate)}٪</bdi>
            )
          }
          unit="محاسبه‌شده از درآمد و هزینهٔ همین بازه"
          icon={Target}
          className="surface-glow min-w-0"
        />
      </section>

      <section className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <SectionCard
          title="روند درآمد و هزینه"
          icon={FileChartColumnIncreasing}
          className="min-w-0"
        >
          <p className="text-caption text-muted-foreground mb-2">
            محور نمودار: {chartUnit(scale.power)}
          </p>
          <ChartContainer
            config={{
              income: { label: "درآمد", color: "--chart-1" },
              expense: { label: "هزینه", color: "--chart-6" },
            }}
            label="نمودار روند ماهانه درآمد و هزینه به تومان"
            className="h-72 max-w-full min-w-0"
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={trend}
                margin={{ top: 8, right: 2, left: -18, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="var(--border)"
                  strokeDasharray="3 5"
                  vertical={false}
                />
                <XAxis
                  dataKey="month"
                  tickFormatter={monthLabel}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 9 }}
                  axisLine={{ stroke: "var(--border)" }}
                  tickLine={false}
                  interval="preserveStartEnd"
                  minTickGap={8}
                />
                <YAxis
                  width={42}
                  tickFormatter={(value: number) =>
                    formatNumberFa(Math.round(value))
                  }
                  tick={{ fill: "var(--muted-foreground)", fontSize: 9 }}
                  axisLine={false}
                  tickLine={false}
                />
                <ChartTooltip
                  content={({ active, payload, label }) => {
                    const item = payload?.[0]?.payload as
                      TrendChartPoint | undefined;
                    if (!active || !item) return null;
                    return (
                      <div className="bg-popover text-popover-foreground border-border space-y-1 rounded-lg border p-3 text-xs shadow-lg">
                        <p className="mb-2 font-semibold">
                          {monthLabel(String(label))}
                        </p>
                        <p className="text-chart-1 flex items-center justify-between gap-4">
                          <span>درآمد</span>
                          <ReportMoney amountMinor={item.incomeMinor} />
                        </p>
                        <p className="text-chart-6 flex items-center justify-between gap-4">
                          <span>هزینه</span>
                          <ReportMoney amountMinor={item.expenseMinor} />
                        </p>
                      </div>
                    );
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
                />
                <Area
                  type="monotone"
                  dataKey="expense"
                  stroke="var(--color-expense)"
                  fill="var(--color-expense)"
                  fillOpacity={0.08}
                  strokeWidth={2.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartContainer>
        </SectionCard>

        <SectionCard
          title="ترکیب هزینه‌ها"
          icon={WalletCards}
          className="min-w-0"
        >
          {data.breakdown.length ? (
            <>
              <ChartContainer
                config={Object.fromEntries(
                  data.breakdown.map((item, index) => [
                    `cat${index}`,
                    { label: item.name, color: item.colorToken },
                  ]),
                )}
                label="نمودار سهم دسته‌بندی‌های هزینه"
                className="mx-auto h-56 max-w-full min-w-0"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="share"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {data.breakdown.map((item) => (
                        <Cell
                          key={item.categoryId}
                          fill={`var(${item.colorToken})`}
                        />
                      ))}
                    </Pie>
                    <ChartTooltip
                      formatter={(_, name) => [String(name), "دستهٔ هزینه"]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </ChartContainer>
              <ul className="mt-3 space-y-2">
                {data.breakdown.map((item) => (
                  <li
                    key={item.categoryId}
                    className="flex min-w-0 items-start justify-between gap-3 text-sm"
                  >
                    <span className="min-w-0 break-words">{item.name}</span>
                    <span className="shrink-0 text-end">
                      <span className="text-muted-foreground">
                        {percentLabel(item.percentageBp)}
                      </span>
                      <span
                        className="text-muted-foreground mx-1"
                        aria-hidden="true"
                      >
                        ·
                      </span>
                      <ReportMoney amountMinor={item.amountMinor} />
                    </span>
                  </li>
                ))}
              </ul>
              <div className="border-border mt-4 border-t pt-3 font-semibold">
                جمع هزینه:{" "}
                <ReportMoney amountMinor={data.totals.expenseMinor} />
              </div>
            </>
          ) : (
            <EmptyState title="هزینه‌ای برای این بازه ثبت نشده است" />
          )}
        </SectionCard>
      </section>

      <section className="grid min-w-0 gap-5 lg:grid-cols-3">
        <SectionCard title="خلاصه مالی" icon={WalletCards} className="min-w-0">
          <p className="text-caption text-muted-foreground">
            موجودی خالص حساب‌های تومانی
          </p>
          <p className="mt-2 text-[clamp(1.1rem,2vw,1.65rem)] font-bold">
            <ReportMoney amountMinor={data.netBalanceMinor} />
          </p>
          {data.accountBalances.length ? (
            <ul className="divide-border mt-4 divide-y">
              {data.accountBalances.map((account) => (
                <li
                  key={account.accountId}
                  className="flex min-w-0 flex-wrap items-start justify-between gap-2 py-2"
                >
                  <span className="min-w-0 break-words">{account.name}</span>
                  <ReportMoney amountMinor={account.balanceMinor} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="حساب تومانی برای نمایش نیست" />
          )}
        </SectionCard>

        <SectionCard title="وضعیت اهداف" icon={Target} className="min-w-0">
          {goalHighlights.length ? (
            <ul className="space-y-4">
              {goalHighlights.map(({ goal, completed, progressPercent, current }) => (
                <li key={goal.id} className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 break-words">{goal.title}</span>
                    <span className="flex shrink-0 items-center gap-2">
                      <Badge variant={completed ? "success" : "info"}>
                        {completed ? "تکمیل‌شده" : "در مسیر"}
                      </Badge>
                      <span className="text-muted-foreground">
                        {formatNumberFa(Math.round(progressPercent))}٪
                      </span>
                    </span>
                  </div>
                  <Progress
                    value={progressPercent}
                    aria-label={`پیشرفت ${goal.title}: ${progressPercent} درصد`}
                  />
                  <p className="text-caption text-muted-foreground flex flex-wrap gap-x-2">
                    <span>پس‌انداز: <MoneyText value={current} /></span>
                    <span>از <MoneyText value={goal.targetAmount} /></span>
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="هدفی برای نمایش نیست" />
          )}
        </SectionCard>

        <SectionCard title="بهترین ماه" icon={Award} className="min-w-0">
          {data.bestMonth ? (
            <div className="space-y-3">
              <Badge variant="success">
                {monthLabel(data.bestMonth.month)}
              </Badge>
              <p className="text-caption text-muted-foreground">
                بیشترین خالص درآمد در بازهٔ انتخاب‌شده
              </p>
              <p className="text-[clamp(1.1rem,2vw,1.65rem)] font-bold">
                <ReportMoney amountMinor={data.bestMonth.netMinor} />
              </p>
            </div>
          ) : (
            <EmptyState title="ماه قابل مقایسه نیست" />
          )}
        </SectionCard>
      </section>

    </main>
  );
}
