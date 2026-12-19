"use client";

import { useMemo, useState } from "react";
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
import { ArrowUpRight, Coins, Gem, Landmark, WalletCards } from "lucide-react";
import { AssetCreateDialog } from "./asset-create-dialog";
import { getAssetSummary, getAssetValueHistory } from "./selectors";
import { AssetRowActions } from "./asset-row-actions";
import { useUsdDisplay } from "./usd-display-setting";
import { USD_IRT_SYMBOL } from "./usd-equivalent";
import { UsdEquivalentLine } from "./usd-equivalent-display";
import type {
  MarketQuote,
  ProviderMarketSnapshot,
} from "@/lib/market-data/types";
import type {
  Asset,
  AssetCategory,
  AssetDistributionGroup,
  AssetPeriod,
} from "./types";

const periods: Array<{ value: AssetPeriod; label: string }> = [
  { value: "1m", label: "۱ ماه" },
  { value: "3m", label: "۳ ماه" },
  { value: "1y", label: "۱ سال" },
  { value: "all", label: "همه" },
];
const categoryLabels: Record<AssetCategory, string> = {
  cash: "وجه نقد و حساب‌ها",
  crypto: "رمزارزها",
  investment: "سرمایه‌گذاری",
  gold_fx: "طلا و ارز",
  other: "سایر دارایی‌ها",
};
const groupLabels: Record<AssetDistributionGroup, string> = {
  cash: "وجه نقد",
  crypto: "رمزارزها",
  investment: "سرمایه‌گذاری",
  other: "سایر دارایی‌ها",
};
const groupColors: Record<
  AssetDistributionGroup,
  `--chart-${1 | 2 | 3 | 4 | 5 | 6}`
> = {
  cash: "--chart-1",
  crypto: "--chart-2",
  investment: "--chart-3",
  other: "--chart-5",
};
const icons = {
  cash: WalletCards,
  crypto: Coins,
  investment: Landmark,
  gold_fx: Gem,
  other: Gem,
};

function periodDate(date: string) {
  return formatJalaliDate(date, "short");
}

function growthLabel(basisPoints?: bigint) {
  if (basisPoints === undefined) return "بدون مبنای هزینه";
  const negative = basisPoints < 0n;
  const magnitude = negative ? -basisPoints : basisPoints;
  const roundedPercent = (magnitude + 50n) / 100n;
  const sign = negative ? "−" : roundedPercent > 0n ? "+" : "";
  return `${sign}${formatNumberFa(roundedPercent)}٪`;
}

// Presents reconciled sample assets, category shares, and period-filtered history.
export function AssetsPageClient({
  assets,
  today,
  isMockData,
  marketLinksAvailable,
  marketQuotes,
  marketProvider,
  marketNow,
  usdDisplayDefault,
}: {
  assets: Asset[];
  today: string;
  isMockData: boolean;
  marketLinksAvailable: boolean;
  marketQuotes: MarketQuote[];
  marketProvider?: ProviderMarketSnapshot;
  marketNow: string;
  usdDisplayDefault: boolean;
}) {
  const [period, setPeriod] = useState<AssetPeriod>("1m");
  const [usdDisplay, setUsdDisplay] = useUsdDisplay(usdDisplayDefault);
  const summary = useMemo(() => getAssetSummary(assets), [assets]);
  const history = useMemo(
    () => getAssetValueHistory(assets, period, today),
    [assets, period, today],
  );
  const maxValue = Math.max(1, ...assets.map((asset) => asset.value.amount));
  const distributionData = summary.distribution.map((item) => ({
    ...item,
    label: groupLabels[item.category],
  }));
  const dollarQuote = marketQuotes.find(
    (quote) => quote.symbol === USD_IRT_SYMBOL,
  );

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="دارایی‌ها"
        subtitle="نمایش یکپارچهٔ دارایی‌های غیرنقدی و موجودی حساب‌ها"
        icon={Gem}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <label className="border-border bg-card flex min-h-10 items-center gap-2 rounded-lg border px-3 text-sm">
              <input
                type="checkbox"
                checked={usdDisplay}
                onChange={(event) => setUsdDisplay(event.target.checked)}
                className="accent-primary size-4"
              />
              نمایش معادل دلار
            </label>
            <AssetCreateDialog
              today={today}
              isMockData={isMockData}
              marketLinksAvailable={marketLinksAvailable}
              marketQuotes={marketQuotes}
              marketProvider={marketProvider}
              marketNow={marketNow}
              usdDisplay={usdDisplay}
            />
          </div>
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        {isMockData ? (
          <Badge variant="info">دادهٔ نمایشی</Badge>
        ) : (
          <Badge variant="success">متصل به حساب شما</Badge>
        )}
        <p className="text-caption text-muted-foreground">
          نرخ مرجع جداگانه نمایش داده می‌شود و ارزش ثبت‌شده را خودکار تغییر
          نمی‌دهد.
        </p>
      </div>

      <section className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="ارزش کل دارایی‌ها"
          value={
            <div className="min-w-0">
              <MoneyText value={summary.total} />
              <UsdEquivalentLine
                amount={summary.total.amount}
                quote={dollarQuote}
                provider={marketProvider}
                now={marketNow}
                enabled={usdDisplay}
              />
            </div>
          }
          unit="جمع ارزش همهٔ گروه‌ها"
          icon={WalletCards}
          className="surface-glow"
        />
        <StatCard
          title={`وجه نقد · ${formatNumberFa(summary.categoryShares.cash)}٪`}
          value={
            <div className="min-w-0">
              <MoneyText value={summary.categoryTotals.cash} />
              <UsdEquivalentLine
                amount={summary.categoryTotals.cash.amount}
                quote={dollarQuote}
                provider={marketProvider}
                now={marketNow}
                enabled={usdDisplay}
              />
            </div>
          }
          unit="از ارزش کل"
          icon={WalletCards}
        />
        <StatCard
          title={`رمزارزها · ${formatNumberFa(summary.categoryShares.crypto)}٪`}
          value={
            <div className="min-w-0">
              <MoneyText value={summary.categoryTotals.crypto} />
              <UsdEquivalentLine
                amount={summary.categoryTotals.crypto.amount}
                quote={dollarQuote}
                provider={marketProvider}
                now={marketNow}
                enabled={usdDisplay}
              />
            </div>
          }
          unit="از ارزش کل"
          icon={Coins}
        />
        <StatCard
          title={`سرمایه‌گذاری · ${formatNumberFa(summary.categoryShares.investment)}٪`}
          value={
            <div className="min-w-0">
              <MoneyText value={summary.categoryTotals.investment} />
              <UsdEquivalentLine
                amount={summary.categoryTotals.investment.amount}
                quote={dollarQuote}
                provider={marketProvider}
                now={marketNow}
                enabled={usdDisplay}
              />
            </div>
          }
          unit="از ارزش کل"
          icon={Landmark}
        />
      </section>

      <section className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(18rem,1fr)]">
        <SectionCard
          title="روند ارزش دارایی‌ها"
          icon={ArrowUpRight}
          action={
            <Tabs
              value={period}
              onValueChange={(value) => setPeriod(value as AssetPeriod)}
            >
              <TabsList variant="pills" aria-label="بازهٔ روند دارایی‌ها">
                {periods.map((item) => (
                  <TabsTrigger key={item.value} value={item.value}>
                    {item.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          }
        >
          {history.length ? (
            <ChartContainer
              config={{
                assets: { label: "ارزش دارایی‌ها", color: "--chart-1" },
              }}
              label="روند ارزش دارایی‌ها به تومان"
              className="h-72 w-full min-w-0"
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={history}
                  margin={{ top: 8, right: 8, left: 8, bottom: 0 }}
                >
                  <CartesianGrid
                    stroke="var(--border)"
                    strokeDasharray="3 5"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="date"
                    tickFormatter={periodDate}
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
                      "ارزش دارایی‌ها",
                    ]}
                    labelFormatter={(label) => periodDate(String(label))}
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
                    dataKey="value.amount"
                    name="assets"
                    stroke="var(--color-assets)"
                    fill="var(--color-assets)"
                    fillOpacity={0.15}
                    strokeWidth={2.5}
                    activeDot={{ r: 4 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </ChartContainer>
          ) : (
            <EmptyState title="روندی برای این بازه نیست" />
          )}
        </SectionCard>

        <SectionCard title="ترکیب دارایی‌ها" icon={Coins}>
          {summary.total.amount > 0 ? (
            <>
              <ChartContainer
                config={Object.fromEntries(
                  distributionData.map((item) => [
                    item.category,
                    { label: item.label, color: groupColors[item.category] },
                  ]),
                )}
                label="ترکیب درصدی دارایی‌ها"
                className="h-52 w-full"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={distributionData.filter(
                        (item) => item.value.amount > 0,
                      )}
                      dataKey="value.amount"
                      nameKey="label"
                      innerRadius={56}
                      outerRadius={82}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {distributionData
                        .filter((item) => item.value.amount > 0)
                        .map((item) => (
                          <Cell
                            key={item.category}
                            fill={`var(${groupColors[item.category]})`}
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
                        "ارزش دارایی‌ها",
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </ChartContainer>
              <ul className="space-y-3">
                {distributionData.map((item) => (
                  <li
                    key={item.category}
                    className="flex min-w-0 items-center justify-between gap-3 text-sm"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor: `var(${groupColors[item.category]})`,
                        }}
                      />
                      <span className="break-words">{item.label}</span>
                    </span>
                    <span className="shrink-0 font-semibold">
                      {formatNumberFa(item.percentage)}٪
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-caption text-muted-foreground mt-3">
                درصدهای گرد‌شده در مجموع دقیقاً ۱۰۰٪ هستند.
              </p>
            </>
          ) : (
            <EmptyState title="دارایی‌ای برای ترکیب ندارید" />
          )}
        </SectionCard>
      </section>

      <section className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(18rem,1fr)]">
        <SectionCard title="دارایی‌های شما" icon={WalletCards}>
          {assets.length ? (
            <ul className="space-y-4">
              {assets.map((asset) => {
                const Icon = icons[asset.category];
                const growth = summary.growth.find(
                  (item) => item.asset.id === asset.id,
                );
                const width = Math.max(
                  3,
                  Math.round((asset.value.amount * 100) / maxValue),
                );
                return (
                  <li key={asset.id} className="min-w-0 space-y-2">
                    <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-xl">
                          <Icon className="size-5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="font-medium break-words">
                            {asset.name}
                          </p>
                          <p className="text-caption text-muted-foreground">
                            {categoryLabels[asset.category]}
                            {asset.quantityLabel
                              ? ` · ${asset.quantityLabel}`
                              : ""}
                          </p>
                        </div>
                      </div>
                      <div className="min-w-0 text-end">
                        <MoneyText
                          value={asset.value}
                          className="font-semibold"
                        />
                        <p
                          className={`text-caption mt-1 ${growth?.growth.amount === undefined ? "text-muted-foreground" : growth.growth.amount >= 0 ? "text-success" : "text-danger"}`}
                        >
                          رشد: {growthLabel(growth?.growthBasisPoints)}
                        </p>
                      </div>
                    </div>
                    <div className="bg-muted h-2 overflow-hidden rounded-full">
                      <div
                        className="bg-primary h-full rounded-full"
                        style={{ width: `${width}%` }}
                      />
                    </div>
                    <UsdEquivalentLine
                      amount={asset.value.amount}
                      quote={dollarQuote}
                      provider={marketProvider}
                      now={marketNow}
                      enabled={usdDisplay}
                    />
                    {asset.category !== "cash" && (
                      <AssetRowActions
                        asset={asset}
                        marketLinksAvailable={
                          marketLinksAvailable && !isMockData
                        }
                        marketQuotes={marketQuotes}
                        marketProvider={marketProvider}
                        marketNow={marketNow}
                        today={today}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState
              title="دارایی‌ای ثبت نشده است"
              action={
                <AssetCreateDialog
                  today={today}
                  isMockData={isMockData}
                  marketLinksAvailable={marketLinksAvailable}
                  marketQuotes={marketQuotes}
                  marketProvider={marketProvider}
                  marketNow={marketNow}
                  usdDisplay={usdDisplay}
                />
              }
            />
          )}
        </SectionCard>

        <div className="space-y-5">
          <SectionCard title="بهترین عملکرد" icon={ArrowUpRight}>
            {summary.bestPerformer ? (
              <div className="space-y-3">
                <Badge
                  variant={
                    summary.bestPerformer.growth.amount >= 0
                      ? "success"
                      : "danger"
                  }
                >
                  {growthLabel(summary.bestPerformer.growthBasisPoints)}
                </Badge>
                <p className="font-semibold break-words">
                  {summary.bestPerformer.asset.name}
                </p>
                <p className="text-caption text-muted-foreground">
                  بر پایهٔ بهای تمام‌شده و ارزش ثبت‌شده؛ بدون قیمت زنده.
                </p>
                <p>
                  <MoneyText
                    value={summary.bestPerformer.growth}
                    showPositiveSign
                    className={
                      summary.bestPerformer.growth.amount >= 0
                        ? "text-success"
                        : "text-danger"
                    }
                  />
                </p>
              </div>
            ) : (
              <EmptyState title="مبنای هزینهٔ قابل مقایسه نیست" />
            )}
          </SectionCard>
          <div className="surface-glow from-primary/15 to-card rounded-2xl border bg-gradient-to-br p-5">
            <h2 className="font-semibold">دارایی‌ها را آگاهانه دنبال کنید</h2>
            <p className="text-caption text-muted-foreground mt-2">
              قیمت زنده و توصیهٔ سرمایه‌گذاری ارائه نمی‌شود.
            </p>
          </div>
        </div>
      </section>
      <p className="text-caption text-muted-foreground">
        وجه نقد از موجودی حساب‌های تومانی محاسبه شده و به‌عنوان دارایی مستقل ثبت
        نمی‌شود.
      </p>
    </main>
  );
}
