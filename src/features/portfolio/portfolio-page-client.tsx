"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  ArrowDownLeft,
  ArrowUpLeft,
  ChartNoAxesCombined,
  CircleDollarSign,
  Trophy,
  WalletCards,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  ChartContainer,
  ChartTooltip,
  Pie,
  PieChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "@/components/ui/chart";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  EmptyState,
  PageHeader,
  SectionCard,
  StatCard,
} from "@/components/dara";
import { MoneyText } from "@/features/shared/money-text";
import { formatJalaliDate } from "@/lib/format/dates";
import { formatNumberFa } from "@/lib/format/numbers";
import {
  getPortfolioDistribution,
  getPortfolioSummary,
  getTradeNotional,
} from "./selectors";
import type { PortfolioPeriod, Trade } from "./types";

const periods: Array<{ value: PortfolioPeriod; label: string }> = [
  { value: "1m", label: "۱ ماه" },
  { value: "3m", label: "۳ ماه" },
  { value: "6m", label: "۶ ماه" },
  { value: "all", label: "همه" },
];
const colors = [
  "--chart-1",
  "--chart-2",
  "--chart-3",
  "--chart-4",
  "--chart-5",
  "--chart-6",
] as const;

function percentLabel(basisPoints: bigint | null) {
  if (basisPoints === null) return "—";
  const negative = basisPoints < 0n;
  const magnitude = negative ? -basisPoints : basisPoints;
  const tenths = (magnitude + 5n) / 10n;
  const value = `${tenths / 10n}.${tenths % 10n}`;
  return `${negative ? "−" : ""}${formatNumberFa(value)}٪`;
}

function formatQuantity(milliunits: number) {
  if (!Number.isSafeInteger(milliunits) || milliunits < 0) {
    throw new RangeError("Quantity must be non-negative safe milliunits.");
  }
  const amount = BigInt(milliunits);
  const whole = amount / 1_000n;
  const fraction = String(amount % 1_000n)
    .padStart(3, "0")
    .replace(/0+$/, "");
  return formatNumberFa(fraction ? `${whole}.${fraction}` : String(whole));
}

function TinySparkline({ values }: { values: number[] }) {
  if (values.length < 2)
    return (
      <span
        className="bg-primary inline-block size-2 rounded-full"
        aria-hidden="true"
      />
    );
  const min = Math.min(...values);
  const range = Math.max(1, Math.max(...values) - min);
  const points = values
    .map(
      (value, index) =>
        `${(index * 100) / (values.length - 1)},${28 - ((value - min) / range) * 24}`,
    )
    .join(" ");
  return (
    <svg
      viewBox="0 0 100 32"
      className="text-primary h-8 w-20"
      aria-hidden="true"
    >
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TradeSideBadge({ trade }: { trade: Trade }) {
  const buy = trade.side === "buy";
  const Icon = buy ? ArrowDownLeft : ArrowUpLeft;
  return (
    <Badge variant={buy ? "success" : "danger"}>
      <Icon className="size-3" aria-hidden="true" />
      {buy ? "خرید" : "فروش"}
    </Badge>
  );
}

// Presents trade performance; live reference quotes affect saved marks only after explicit confirmation.
export function PortfolioPageClient({
  trades,
  today,
  isMockData,
}: {
  trades: Trade[];
  today: string;
  isMockData: boolean;
}) {
  const [period, setPeriod] = useState<PortfolioPeriod>("all");
  const summary = useMemo(
    () => getPortfolioSummary(trades, period, today),
    [trades, period, today],
  );
  const distribution = useMemo(
    () => getPortfolioDistribution(summary),
    [summary],
  );
  const pnlTone =
    summary.realizedProfitLoss.amount > 0
      ? "text-success"
      : summary.realizedProfitLoss.amount < 0
        ? "text-danger"
        : "";
  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="پورتفولیو معاملاتی"
        subtitle={
          isMockData
            ? "مرور عملکرد معاملات نمونه؛ نرخ‌های مرجع در محاسبات نمونه استفاده نمی‌شوند"
            : "ارزش موقعیت باز با قیمت نشان‌گذاری‌شدهٔ تأییدشده محاسبه می‌شود؛ نرخ مرجع به‌تنهایی اثری بر سابقه ندارد"
        }
        icon={ChartNoAxesCombined}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Badge variant="info">
          {isMockData ? "داده نمایشی" : "معاملات ثبت‌شده"}
        </Badge>
        <Tabs
          value={period}
          onValueChange={(value) => setPeriod(value as PortfolioPeriod)}
        >
          <TabsList variant="pills" aria-label="بازهٔ عملکرد معاملات">
            {periods.map((item) => (
              <TabsTrigger key={item.value} value={item.value}>
                {item.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      <section className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title={isMockData ? "ارزش نمونهٔ سبد" : "ارزش سبد برآوردی"}
          value={<MoneyText value={summary.portfolioValue} />}
          unit="قیمت نشان‌گذاری‌شدهٔ تأییدشده برای موقعیت‌های باز (در نبود آن بهای ورود) + سود و زیان محقق‌شده"
          icon={WalletCards}
          className="surface-glow"
        />
        <StatCard
          title="سود و زیان محقق‌شده"
          value={
            <MoneyText value={summary.realizedProfitLoss} className={pnlTone} />
          }
          unit="کارمزدهای ثبت‌شده کسر شده‌اند"
          icon={CircleDollarSign}
        />
        <StatCard
          title="بازده دوره"
          value={percentLabel(summary.returnBasisPoints)}
          unit="محاسبه بر مبنای بهای معاملات بسته"
          icon={Activity}
        />
        <StatCard
          title="نرخ معاملات برنده"
          value={percentLabel(summary.winRateBasisPoints)}
          unit={`${formatNumberFa(summary.winningTrades)} از ${formatNumberFa(summary.closedTrades)} معاملهٔ بسته`}
          icon={Trophy}
        />
      </section>

      <section className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(18rem,1fr)]">
        <SectionCard
          title={isMockData ? "روند عملکرد نمونه" : "روند عملکرد"}
          icon={Activity}
        >
          {summary.chart.length ? (
            <ChartContainer
              config={{
                portfolio: {
                  label: isMockData ? "ارزش نمونه" : "ارزش برآوردی",
                  color: "--chart-1",
                },
              }}
              label={
                isMockData
                  ? "نمودار روند نمونهٔ پورتفولیو بر حسب تومان"
                  : "نمودار روند برآوردی پورتفولیو بر حسب تومان"
              }
              className="h-72 w-full min-w-0"
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={summary.chart}
                  margin={{ top: 8, right: 8, left: 8, bottom: 0 }}
                >
                  <CartesianGrid
                    stroke="var(--border)"
                    strokeDasharray="3 5"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(value) =>
                      formatJalaliDate(String(value), "short")
                    }
                    tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                    axisLine={{ stroke: "var(--border)" }}
                    tickLine={false}
                  />
                  <YAxis
                    width={90}
                    tickFormatter={(value: number) =>
                      formatNumberFa(Math.round(value))
                    }
                    tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <ChartTooltip
                    formatter={(value) => [
                      <MoneyText
                        key="value"
                        value={{ amount: Number(value ?? 0), currency: "IRT" }}
                      />,
                      isMockData ? "ارزش نمونه" : "ارزش برآوردی",
                    ]}
                    labelFormatter={(value) =>
                      formatJalaliDate(String(value), "long")
                    }
                    contentStyle={{
                      borderRadius: 12,
                      borderColor: "var(--border)",
                      backgroundColor: "var(--popover)",
                      color: "var(--popover-foreground)",
                      direction: "rtl",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    name="portfolio"
                    stroke="var(--color-portfolio)"
                    fill="var(--color-portfolio)"
                    fillOpacity={0.14}
                    strokeWidth={2.5}
                    activeDot={{ r: 4 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </ChartContainer>
          ) : (
            <EmptyState title="معامله‌ای در این بازه نیست" />
          )}
          <p className="text-caption text-muted-foreground mt-3">
            {isMockData
              ? "روند از معاملات نمونه و بهای ورود ساخته شده؛ قیمت بازار زنده نمایش داده نمی‌شود."
              : "ارزش بازها بر مبنای بهای ورود و ارزش بسته‌ها بر مبنای قیمت خروج است؛ قیمت بازار زنده نمایش داده نمی‌شود."}
          </p>
        </SectionCard>

        <SectionCard title="ترکیب موقعیت‌های باز" icon={WalletCards}>
          {distribution.length ? (
            <>
              <ChartContainer
                config={Object.fromEntries(
                  distribution.map((item, index) => [
                    `asset${index}`,
                    { label: item.name, color: colors[index % colors.length] },
                  ]),
                )}
                label={
                  isMockData
                    ? "توزیع موقعیت‌های باز نمونه"
                    : "ترکیب برآوردی موقعیت‌های باز"
                }
                className="h-48 w-full"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={distribution}
                      dataKey="value.amount"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {distribution.map((item, index) => (
                        <Cell
                          key={item.symbol}
                          fill={`var(${colors[index % colors.length]})`}
                        />
                      ))}
                    </Pie>
                    <ChartTooltip
                      formatter={(value) => [
                        <MoneyText
                          key="value"
                          value={{
                            amount: Number(value ?? 0),
                            currency: "IRT",
                          }}
                        />,
                        isMockData ? "بهای نمونه" : "بهای ورود",
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </ChartContainer>
              <ul className="space-y-3">
                {distribution.map((item, index) => (
                  <li
                    key={item.symbol}
                    className="flex min-w-0 items-center justify-between gap-2 text-sm"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor: `var(${colors[index % colors.length]})`,
                        }}
                      />
                      <span className="break-words">{item.name}</span>
                    </span>
                    <span className="shrink-0">
                      {formatNumberFa(item.percentage)}٪
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-caption text-muted-foreground mt-3">
                جمع بهای موقعیت‌ها:{" "}
                <MoneyText value={summary.openPositionsValue} />
              </p>
            </>
          ) : (
            <EmptyState title="موقعیت بازی برای نمایش نیست" />
          )}
        </SectionCard>
      </section>

      <section className="grid min-w-0 gap-5 xl:grid-cols-[minmax(18rem,0.9fr)_minmax(0,1.6fr)]">
        <SectionCard title="عملکرد دارایی‌ها" icon={Trophy}>
          {summary.positions.length ? (
            <ul className="space-y-4">
              {summary.positions.map((position) => (
                <li
                  key={position.symbol}
                  className="flex min-w-0 items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{position.name}</p>
                    <p className="text-caption text-muted-foreground" dir="ltr">
                      {position.symbol}
                    </p>
                  </div>
                  <TinySparkline values={position.sparkline} />
                  <div className="min-w-0 text-end">
                    <MoneyText
                      value={position.openValue}
                      className="text-sm font-semibold"
                    />
                    <p className="text-caption text-muted-foreground mt-1">
                      باز
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="عملکردی برای نمایش نیست" />
          )}
          <p className="text-caption text-muted-foreground mt-4">
            {isMockData
              ? "ارزش موقعیت‌های باز بر اساس قیمت ورود نمونه است."
              : "این برآورد بر اساس قیمت ورود ثبت‌شده است، نه قیمت زندهٔ بازار."}
          </p>
        </SectionCard>

        <SectionCard title="معاملات اخیر" icon={Activity}>
          {summary.recentTrades.length ? (
            <div
              role="region"
              aria-label="جدول معاملات"
              tabIndex={0}
              className="focus-visible:ring-ring overflow-x-auto focus-visible:ring-2 focus-visible:outline-none"
            >
              <table className="w-full min-w-[44rem] text-sm">
                <thead>
                  <tr className="border-border text-muted-foreground border-b">
                    <th className="px-3 py-3 text-start font-medium">دارایی</th>
                    <th className="px-3 py-3 text-start font-medium">نوع</th>
                    <th className="px-3 py-3 text-start font-medium">مقدار</th>
                    <th className="px-3 py-3 text-start font-medium">
                      قیمت ورود
                    </th>
                    <th className="px-3 py-3 text-start font-medium">
                      ارزش معامله
                    </th>
                    <th className="px-3 py-3 text-start font-medium">تاریخ</th>
                    <th className="px-3 py-3 text-start font-medium">وضعیت</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.recentTrades.map((trade) => (
                    <tr
                      key={trade.id}
                      className="border-border border-b last:border-0"
                    >
                      <td className="px-3 py-3">
                        <span className="font-medium">{trade.name}</span>
                        <span
                          className="text-caption text-muted-foreground ms-2"
                          dir="ltr"
                        >
                          {trade.symbol}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <TradeSideBadge trade={trade} />
                      </td>
                      <td className="px-3 py-3">
                        <bdi dir="ltr">{formatQuantity(trade.quantity)}</bdi>
                      </td>
                      <td className="px-3 py-3">
                        <MoneyText value={trade.pricePerUnit} />
                      </td>
                      <td className="px-3 py-3">
                        <MoneyText value={getTradeNotional(trade)} />
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {formatJalaliDate(trade.date, "short")}
                      </td>
                      <td className="px-3 py-3">
                        <Badge
                          variant={trade.status === "open" ? "info" : "neutral"}
                        >
                          {trade.status === "open" ? "باز" : "بسته"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="معامله‌ای برای نمایش نیست" />
          )}
        </SectionCard>
      </section>
      <p className="text-caption text-muted-foreground">
        {isMockData
          ? "همهٔ معاملات، کارمزدها و ارزش‌ها نمونه‌اند؛ در این صفحه هیچ قیمت زنده‌ای دریافت نمی‌شود."
          : "ارزش‌ها بر اساس اطلاعات ثبت‌شده محاسبه شده‌اند؛ در این صفحه قیمت زنده دریافت نمی‌شود."}
      </p>
    </main>
  );
}
