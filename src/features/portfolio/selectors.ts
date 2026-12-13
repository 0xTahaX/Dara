import type { Money } from "@/features/shared/types";
import type {
  PortfolioPeriod,
  PortfolioPosition,
  PortfolioSummary,
  Trade,
} from "./types";

const zeroMoney = (): Money => ({ amount: 0, currency: "IRT" });

function checkedAmount(value: Money) {
  if (
    value.currency !== "IRT" ||
    !Number.isSafeInteger(value.amount) ||
    value.amount < 0
  ) {
    throw new RangeError(
      "Trade money must be a non-negative integer IRT amount.",
    );
  }
}

function addInteger(left: number, right: number) {
  const result = left + right;
  if (!Number.isSafeInteger(result))
    throw new RangeError("Portfolio total exceeds the safe integer range.");
  return result;
}

// Multiplies a scaled integer quantity by an integer unit price and rounds once.
export function getTradeNotional(trade: Trade) {
  if (!Number.isSafeInteger(trade.quantity) || trade.quantity < 0) {
    throw new RangeError(
      "Trade quantity must be a non-negative integer in milliunits.",
    );
  }
  checkedAmount(trade.pricePerUnit);
  const scaled = BigInt(trade.quantity) * BigInt(trade.pricePerUnit.amount);
  const amount = Number((scaled + 500n) / 1_000n);
  if (!Number.isSafeInteger(amount))
    throw new RangeError("Trade notional exceeds the safe integer range.");
  return { amount, currency: "IRT" as const };
}

// Calculates closed-trade P&L after subtracting the recorded total fee.
export function getTradeProfitLoss(trade: Trade): Money {
  checkedAmount(trade.fee);
  if (trade.status !== "closed" || !trade.exitPricePerUnit) {
    return { amount: 0, currency: "IRT" };
  }
  checkedAmount(trade.exitPricePerUnit);
  const entry = getTradeNotional(trade).amount;
  const exit = Number(
    (BigInt(trade.quantity) * BigInt(trade.exitPricePerUnit.amount) + 500n) /
      1_000n,
  );
  const difference = trade.side === "buy" ? exit - entry : entry - exit;
  const amount = addInteger(difference, -trade.fee.amount);
  return { amount, currency: "IRT" };
}

function getCutoff(today: string, period: PortfolioPeriod) {
  if (period === "all") return undefined;
  const [year, month, day] = today.split("-").map(Number);
  if (!year || !month || !day || month > 12 || day > 31) {
    throw new RangeError("Portfolio reference date must be YYYY-MM-DD.");
  }
  const months = period === "1m" ? 1 : period === "3m" ? 3 : 6;
  const monthIndex = year * 12 + month - 1 - months;
  const startYear = Math.floor(monthIndex / 12);
  const startMonth = (monthIndex % 12) + 1;
  const endOfMonth = new Date(Date.UTC(startYear, startMonth, 0)).getUTCDate();
  return `${startYear}-${String(startMonth).padStart(2, "0")}-${String(Math.min(day, endOfMonth)).padStart(2, "0")}`;
}

// Builds period totals, open exposure, win rate, and a sample equity curve.
export function getPortfolioDistribution(summary: PortfolioSummary) {
  const positions = summary.positions.filter(
    (position) => position.openValue.amount > 0,
  );
  const total = positions.reduce(
    (sum, position) => addInteger(sum, position.openValue.amount),
    0,
  );
  const shares = positions.map((position) => {
    const numerator = BigInt(position.openValue.amount) * 100n;
    const denominator = BigInt(total || 1);
    return {
      position,
      percentage: Number(numerator / denominator),
      remainder: numerator % denominator,
    };
  });
  const remaining =
    total > 0
      ? 100 - shares.reduce((sum, item) => sum + item.percentage, 0)
      : 0;
  shares.sort((left, right) =>
    left.remainder === right.remainder
      ? 0
      : left.remainder > right.remainder
        ? -1
        : 1,
  );
  for (let index = 0; index < remaining; index += 1) {
    const item = shares[index];
    if (item) item.percentage += 1;
  }
  return shares.map(({ position, percentage }) => ({
    symbol: position.symbol,
    name: position.name,
    value: position.openValue,
    percentage,
  }));
}

export function getPortfolioSummary(
  trades: readonly Trade[],
  period: PortfolioPeriod,
  today: string,
): PortfolioSummary {
  const cutoff = getCutoff(today, period);
  const periodTrades = trades.filter(
    (trade) => !cutoff || trade.date >= cutoff,
  );
  const closed = periodTrades.filter((trade) => trade.status === "closed");
  const open = trades.filter((trade) => trade.status === "open");
  let realized = 0;
  let basis = 0;
  let wins = 0;

  for (const trade of closed) {
    if (!trade.exitPricePerUnit)
      throw new Error("Closed trades need an exit price.");
    const pnl = getTradeProfitLoss(trade).amount;
    realized = addInteger(realized, pnl);
    basis = addInteger(
      basis,
      addInteger(getTradeNotional(trade).amount, trade.fee.amount),
    );
    if (pnl > 0) wins += 1;
  }

  let openValue = 0;
  for (const trade of open)
    openValue = addInteger(openValue, getTradeNotional(trade).amount);

  const bySymbol = new Map<string, PortfolioPosition>();
  for (const trade of trades) {
    const position = bySymbol.get(trade.symbol) ?? {
      symbol: trade.symbol,
      name: trade.name,
      openValue: zeroMoney(),
      realizedProfitLoss: zeroMoney(),
      sparkline: [],
    };
    if (trade.status === "open") {
      position.openValue.amount = addInteger(
        position.openValue.amount,
        getTradeNotional(trade).amount,
      );
    } else if (!cutoff || trade.date >= cutoff) {
      position.realizedProfitLoss.amount = addInteger(
        position.realizedProfitLoss.amount,
        getTradeProfitLoss(trade).amount,
      );
    }
    bySymbol.set(trade.symbol, position);
  }

  const sortedPeriodTrades = [...periodTrades].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  const chartValues = new Map<string, number>();
  let running = 0;
  for (const trade of sortedPeriodTrades) {
    running = addInteger(
      running,
      trade.status === "closed"
        ? getTradeProfitLoss(trade).amount
        : getTradeNotional(trade).amount,
    );
    chartValues.set(trade.date, running);
    const position = bySymbol.get(trade.symbol);
    if (position) position.sparkline.push(running);
  }
  const positions = [...bySymbol.values()].filter(
    (position) =>
      position.openValue.amount > 0 || position.realizedProfitLoss.amount !== 0,
  );
  const realizedCostBasis = { amount: basis, currency: "IRT" as const };
  const realizedProfitLoss = { amount: realized, currency: "IRT" as const };

  return {
    portfolioValue: {
      amount: addInteger(openValue, realized),
      currency: "IRT",
    },
    openPositionsValue: { amount: openValue, currency: "IRT" },
    realizedProfitLoss,
    realizedCostBasis,
    returnBasisPoints:
      basis === 0 ? null : Number((BigInt(realized) * 10_000n) / BigInt(basis)),
    winningTrades: wins,
    closedTrades: closed.length,
    winRateBasisPoints:
      closed.length === 0
        ? null
        : Number((BigInt(wins) * 10_000n) / BigInt(closed.length)),
    positions,
    chart: [...chartValues.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([date, value]) => ({ date, value })),
    recentTrades: [...periodTrades].sort((a, b) =>
      b.date.localeCompare(a.date),
    ),
  };
}
