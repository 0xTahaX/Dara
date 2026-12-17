// SAMPLE ONLY: values and history are invented; no market feed is connected.
import type { Asset, AssetHistoryPoint } from "./types";

const money = (amount: number) => ({ amount, currency: "IRT" as const });
const historyDates = [
  "2025-12-07",
  "2026-02-07",
  "2026-04-07",
  "2026-06-07",
  "2026-08-07",
  "2026-10-07",
  "2026-11-07",
  "2026-12-07",
];

function history(values: number[]): AssetHistoryPoint[] {
  return historyDates.map((date, index) => ({
    date,
    value: money(values[index] ?? values.at(-1) ?? 0),
  }));
}

export const MOCK_NON_CASH_ASSETS: Asset[] = [
  {
    id: "asset-btc-sample",
    name: "بیت‌کوین نمونه",
    category: "crypto",
    quantityLabel: "۰٫۰۰۵ بیت‌کوین",
    value: money(16_840_000),
    costBasis: money(15_200_000),
    history: history([
      12_900_000, 13_400_000, 14_100_000, 13_850_000, 15_100_000, 15_900_000,
      16_200_000, 16_840_000,
    ]),
  },
  {
    id: "asset-fund-sample",
    name: "صندوق رشد نمونه",
    category: "investment",
    quantityLabel: "۱۸۰ واحد",
    value: money(24_650_000),
    costBasis: money(22_900_000),
    history: history([
      19_300_000, 20_100_000, 20_850_000, 21_200_000, 22_100_000, 23_250_000,
      23_900_000, 24_650_000,
    ]),
  },
  {
    id: "asset-gold-sample",
    name: "طلای پس‌اندازی نمونه",
    category: "gold_fx",
    quantityLabel: "۰٫۴ گرم",
    value: money(9_380_000),
    costBasis: money(8_760_000),
    history: history([
      7_100_000, 7_340_000, 7_720_000, 8_050_000, 8_450_000, 8_820_000,
      9_060_000, 9_380_000,
    ]),
  },
  {
    id: "asset-startup-sample",
    name: "سرمایه‌گذاری خصوصی نمونه",
    category: "investment",
    quantityLabel: "۱ سهم نمونه",
    value: money(11_420_000),
    costBasis: money(12_000_000),
    history: history([
      12_000_000, 11_900_000, 11_750_000, 11_600_000, 11_530_000, 11_480_000,
      11_450_000, 11_420_000,
    ]),
  },
  {
    id: "asset-collectible-sample",
    name: "یادگاری ارزشمند نمونه",
    category: "other",
    value: money(4_760_000),
    costBasis: money(4_250_000),
    history: history([
      4_100_000, 4_200_000, 4_310_000, 4_390_000, 4_480_000, 4_590_000,
      4_680_000, 4_760_000,
    ]),
  },
];

// Derives a sample cash history from the live mock account-ledger total.
export function makeCashAsset(amount: number): Asset {
  const percentSteps = [72, 76, 79, 83, 86, 91, 96, 100];
  return {
    id: "asset-cash-accounts",
    name: "موجودی همهٔ حساب‌ها",
    category: "cash",
    value: money(amount),
    costBasis: money(amount),
    history: history(
      percentSteps.map((percent) =>
        Number((BigInt(amount) * BigInt(percent)) / 100n),
      ),
    ),
  };
}
