import { isIsoDate } from "@/lib/format/jalali-date";
import {
  add,
  err,
  mulDecimal,
  ok,
  percentBreakdown,
  ratioBp,
  sub,
} from "@/lib/money";
import type { Money, Result, RoundingMode } from "@/lib/money";
import type { PortfolioPeriod, TradeSide, TradeStatus } from "./types";

export const PORTFOLIO_QUANTITY_ROUNDING: RoundingMode = "half_even";
export type Trade = Readonly<{
  id: string;
  symbol: string;
  name: string;
  side: TradeSide;
  quantity: string;
  pricePerUnit: Money;
  fee: Money;
  date: string;
  status: TradeStatus;
  exitPricePerUnit?: Money;
  markPricePerUnit?: Money;
}>;
export type PortfolioPosition = Readonly<{
  symbol: string;
  name: string;
  openValue: Money;
  realizedProfitLoss: Money;
  sparkline: readonly Money[];
}>;
export type PortfolioSummary = Readonly<{
  portfolioValue: Money;
  openPositionsValue: Money;
  realizedProfitLoss: Money;
  realizedCostBasis: Money;
  returnBasisPoints: bigint | null;
  winningTrades: bigint;
  closedTrades: bigint;
  winRateBasisPoints: bigint | null;
  positions: readonly PortfolioPosition[];
  chart: readonly { date: string; value: Money }[];
  recentTrades: readonly Trade[];
}>;
export type PositionDistribution = Readonly<{
  symbol: string;
  name: string;
  value: Money;
  percentageBp: bigint;
}>;

function fail(code: string, field?: string) {
  return err({ code, ...(field ? { field } : {}) });
}
const zero = (currency: Money["currency"]): Money => ({ amount: 0n, currency });

export function tradeNotional(
  trade: Trade,
  rounding: RoundingMode = PORTFOLIO_QUANTITY_ROUNDING,
): Result<Money> {
  const quantity = trade.quantity.trim();
  if (!/^\d+(?:\.\d+)?$/.test(quantity))
    return fail("INVALID_QUANTITY", "quantity");
  if (BigInt(quantity.replace(".", "")) <= 0n)
    return fail("INVALID_QUANTITY", "quantity");
  if (trade.pricePerUnit.amount <= 0n)
    return fail("INVALID_PRICE", "pricePerUnit");
  return mulDecimal(trade.pricePerUnit, quantity, rounding);
}

export function tradeCurrentValue(
  trade: Trade,
  rounding: RoundingMode = PORTFOLIO_QUANTITY_ROUNDING,
): Result<Money> {
  if (trade.status !== "open" || !trade.markPricePerUnit)
    return tradeNotional(trade, rounding);
  if (trade.markPricePerUnit.currency !== trade.pricePerUnit.currency)
    return fail("CURRENCY_MISMATCH", "markPricePerUnit");
  return mulDecimal(trade.markPricePerUnit, trade.quantity, rounding);
}

export function tradeProfitLoss(
  trade: Trade,
  rounding: RoundingMode = PORTFOLIO_QUANTITY_ROUNDING,
): Result<Money> {
  if (trade.fee.amount < 0n) return fail("INVALID_FEE", "fee");
  if (trade.status !== "closed" || !trade.exitPricePerUnit)
    return ok(zero(trade.pricePerUnit.currency));
  if (
    trade.fee.currency !== trade.pricePerUnit.currency ||
    trade.exitPricePerUnit.currency !== trade.pricePerUnit.currency
  )
    return fail("CURRENCY_MISMATCH", "fee");
  const entry = tradeNotional(trade, rounding);
  const exit = mulDecimal(trade.exitPricePerUnit, trade.quantity, rounding);
  if (!entry.ok) return entry;
  if (!exit.ok) return exit;
  const gross =
    trade.side === "buy"
      ? sub(exit.value, entry.value)
      : sub(entry.value, exit.value);
  if (!gross.ok) return gross;
  return sub(gross.value, trade.fee);
}

function cutoffDate(
  today: string,
  period: PortfolioPeriod,
): Result<string | undefined> {
  if (!isIsoDate(today)) return fail("INVALID_DATE", "today");
  if (period === "all") return ok(undefined);
  const [yearText, monthText, dayText] = today.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const offset = period === "1m" ? 1 : period === "3m" ? 3 : 6;
  const index = year * 12 + month - 1 - offset;
  const targetYear = Math.floor(index / 12);
  const targetMonth = (index % 12) + 1;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  return ok(
    `${String(targetYear).padStart(4, "0")}-${String(targetMonth).padStart(2, "0")}-${String(Math.min(day, lastDay)).padStart(2, "0")}`,
  );
}

export function portfolioDistribution(
  summary: PortfolioSummary,
): Result<readonly PositionDistribution[]> {
  const positions = summary.positions.filter(
    (position) => position.openValue.amount > 0n,
  );
  if (!positions.length) return ok([]);
  const inputs = positions.map((position) => ({
    symbol: position.symbol,
    name: position.name,
    amount: position.openValue,
  }));
  const shares = percentBreakdown(inputs);
  if (!shares.ok) return shares;
  return ok(
    shares.value.map((item) => ({
      symbol: item.symbol,
      name: item.name,
      value: item.amount,
      percentageBp: item.percentageBp,
    })),
  );
}

// Aggregates trades using decimal quantities and the documented half-even rounding rule.
export function getPortfolioSummary(
  trades: readonly Trade[],
  period: PortfolioPeriod,
  today: string,
): Result<PortfolioSummary> {
  const cutoff = cutoffDate(today, period);
  if (!cutoff.ok) return cutoff;
  const tradeIds = new Set<string>();
  for (const trade of trades) {
    if (!trade.id.trim()) return fail("INVALID_TRADE_ID", "id");
    if (tradeIds.has(trade.id)) return fail("DUPLICATE_TRADE", "id");
    tradeIds.add(trade.id);
    if (!trade.symbol.trim()) return fail("INVALID_SYMBOL", "symbol");
    if (!isIsoDate(trade.date)) return fail("INVALID_DATE", "trade.date");
    if (trade.fee.amount < 0n) return fail("INVALID_FEE", "fee");
    if (
      trade.fee.currency !== trade.pricePerUnit.currency ||
      (trade.exitPricePerUnit &&
        trade.exitPricePerUnit.currency !== trade.pricePerUnit.currency) ||
      (trade.markPricePerUnit &&
        trade.markPricePerUnit.currency !== trade.pricePerUnit.currency)
    )
      return fail("CURRENCY_MISMATCH", "trade.currency");
    if (trade.status === "closed" && !trade.exitPricePerUnit)
      return fail("MISSING_EXIT_PRICE", "exitPricePerUnit");
  }
  const currency = trades[0]?.pricePerUnit.currency ?? "IRT";
  if (trades.some((trade) => trade.pricePerUnit.currency !== currency))
    return fail("CURRENCY_MISMATCH", "trades");
  const periodTrades = trades.filter(
    (trade) => !cutoff.value || trade.date >= cutoff.value,
  );
  const closed = periodTrades.filter((trade) => trade.status === "closed");
  const open = trades.filter((trade) => trade.status === "open");
  let realized = zero(currency);
  let basis = zero(currency);
  let wins = 0n;
  for (const trade of closed) {
    const pnl = tradeProfitLoss(trade);
    const notional = tradeNotional(trade);
    if (!pnl.ok) return pnl;
    if (!notional.ok) return notional;
    const withFees = add(notional.value, trade.fee);
    if (!withFees.ok) return withFees;
    const nextRealized = add(realized, pnl.value);
    const nextBasis = add(basis, withFees.value);
    if (!nextRealized.ok) return nextRealized;
    if (!nextBasis.ok) return nextBasis;
    realized = nextRealized.value;
    basis = nextBasis.value;
    if (pnl.value.amount > 0n) wins += 1n;
  }
  let openValue = zero(currency);
  for (const trade of open) {
    const notional = tradeCurrentValue(trade);
    if (!notional.ok) return notional;
    const next = add(openValue, notional.value);
    if (!next.ok) return next;
    openValue = next.value;
  }

  type MutablePosition = {
    symbol: string;
    name: string;
    openValue: Money;
    realizedProfitLoss: Money;
    sparkline: Money[];
  };
  const bySymbol = new Map<string, MutablePosition>();
  for (const trade of trades) {
    const position = bySymbol.get(trade.symbol) ?? {
      symbol: trade.symbol,
      name: trade.name,
      openValue: zero(currency),
      realizedProfitLoss: zero(currency),
      sparkline: [],
    };
    if (trade.status === "open") {
      const notional = tradeCurrentValue(trade);
      if (!notional.ok) return notional;
      const next = add(position.openValue, notional.value);
      if (!next.ok) return next;
      position.openValue = next.value;
    } else if (!cutoff.value || trade.date >= cutoff.value) {
      const pnl = tradeProfitLoss(trade);
      if (!pnl.ok) return pnl;
      const next = add(position.realizedProfitLoss, pnl.value);
      if (!next.ok) return next;
      position.realizedProfitLoss = next.value;
    }
    bySymbol.set(trade.symbol, position);
  }

  const sorted = [...periodTrades].sort(
    (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
  );
  const chartByDate = new Map<string, Money>();
  let running = zero(currency);
  for (const trade of sorted) {
    const change =
      trade.status === "closed" ? tradeProfitLoss(trade) : tradeNotional(trade);
    if (!change.ok) return change;
    const next = add(running, change.value);
    if (!next.ok) return next;
    running = next.value;
    chartByDate.set(trade.date, running);
    const position = bySymbol.get(trade.symbol);
    if (position) position.sparkline.push(running);
  }
  const positions: PortfolioPosition[] = [...bySymbol.values()].filter(
    (item) =>
      item.openValue.amount > 0n || item.realizedProfitLoss.amount !== 0n,
  );
  const totalValue = add(openValue, realized);
  if (!totalValue.ok) return totalValue;
  const returnBp =
    basis.amount === 0n ? ok<bigint | null>(null) : ratioBp(realized, basis);
  const winRate =
    closed.length === 0
      ? ok<bigint | null>(null)
      : ratioBp(
          { amount: wins, currency },
          { amount: BigInt(closed.length), currency },
        );
  if (!returnBp.ok) return returnBp;
  if (!winRate.ok) return winRate;
  return ok({
    portfolioValue: totalValue.value,
    openPositionsValue: openValue,
    realizedProfitLoss: realized,
    realizedCostBasis: basis,
    returnBasisPoints: returnBp.value,
    winningTrades: wins,
    closedTrades: BigInt(closed.length),
    winRateBasisPoints: winRate.value,
    positions,
    chart: [...chartByDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, value]) => ({ date, value })),
    recentTrades: [...periodTrades].sort(
      (a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id),
    ),
  });
}
