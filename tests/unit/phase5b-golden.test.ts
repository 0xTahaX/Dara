import { describe, expect, it } from "vitest";
import { getTotalBalance } from "@/features/accounts/selectors";
import { MOCK_ACCOUNTS } from "@/features/accounts/mock-data";
import { MOCK_TRANSACTIONS } from "@/features/transactions/mock-data";
import {
  getEstimatedCompletionDate,
  getGoalCurrentAmount,
  getGoalProgressPercent,
  getGoalRemaining,
  getOverallGoalProgress,
  getTotalSavedThisMonth,
} from "@/features/goals/selectors";
import { MOCK_GOALS } from "@/features/goals/mock-data";
import {
  getInstallmentOverview,
  getInstallmentPaidAmount,
  getInstallmentRemaining,
  getInstallmentStatus,
  getOverdueInstallments,
  getPlanPaidTotal,
  getPlanRemaining,
  getPlanStatus,
  getUpcomingInstallments,
} from "@/features/installments/selectors";
import {
  MOCK_INSTALLMENTS,
  MOCK_INSTALLMENT_PAYMENTS,
  MOCK_INSTALLMENT_PLANS,
} from "@/features/installments/mock-data";
import { getDebtOverview } from "@/features/debts/selectors";
import { MOCK_DEBTS } from "@/features/debts/mock-data";
import { assetsRepository } from "@/features/assets/repository";
import {
  getAssetSummary,
  getAssetValueHistory,
} from "@/features/assets/selectors";
import { portfolioRepository } from "@/features/portfolio/repository";
import {
  getPortfolioDistribution,
  getPortfolioSummary,
  getTradeNotional,
  getTradeProfitLoss,
} from "@/features/portfolio/selectors";
import {
  getBestMonth,
  getSavingsRate,
  getSavingsRateBp,
} from "@/features/reports/selectors";
import { MOCK_CATEGORIES } from "@/features/categories/mock-data";
import { formatBasisPointsForDisplay } from "@/lib/money";
import {
  getExpenseBreakdownByCategory,
  getMonthlyTrend,
  getPeriodTotals,
  getRecentJalaliMonthKeys,
} from "@/features/transactions/selectors";

const TODAY = "2026-12-07";
const CURRENT_JALALI_MONTH = "1405-09";

function installmentLabel(status: string) {
  return status === "paid"
    ? "پرداخت‌شده"
    : status === "partial"
      ? "پرداخت بخشی"
      : status === "overdue"
        ? "معوق"
        : "در انتظار";
}

function planLabel(status: string) {
  return status === "completed"
    ? "پرداخت کامل"
    : status === "pending"
      ? "در انتظار پرداخت"
      : status === "overdue"
        ? "معوق"
        : status === "cancelled"
          ? "لغوشده"
          : "در حال پرداخت";
}

async function currentPhase5bOutputs() {
  const goals = MOCK_GOALS.map((goal) => ({
    id: goal.id,
    status: goal.status,
    current: getGoalCurrentAmount(goal),
    remaining: getGoalRemaining(goal),
    progress: getGoalProgressPercent(goal),
    displayedProgress: Math.round(getGoalProgressPercent(goal)),
    estimatedCompletion:
      getEstimatedCompletionDate(goal, `${TODAY}T12:00:00Z`)?.toISOString() ??
      null,
  }));
  const overallGoals = getOverallGoalProgress(MOCK_GOALS);
  const cappedGoalDonut = {
    saved: Math.min(overallGoals.saved.amount, overallGoals.target.amount),
    remaining: Math.max(
      0,
      overallGoals.target.amount -
        Math.min(overallGoals.saved.amount, overallGoals.target.amount),
    ),
    displayedPercent: Math.round(overallGoals.percentage),
  };

  const installmentOverview = getInstallmentOverview(
    MOCK_INSTALLMENT_PLANS,
    MOCK_INSTALLMENTS,
    MOCK_INSTALLMENT_PAYMENTS,
    TODAY,
  );
  const planOutputs = MOCK_INSTALLMENT_PLANS.map((plan) => {
    const status = getPlanStatus(
      plan,
      MOCK_INSTALLMENTS,
      MOCK_INSTALLMENT_PAYMENTS,
      TODAY,
    );
    return {
      id: plan.id,
      paid: getPlanPaidTotal(
        plan,
        MOCK_INSTALLMENTS,
        MOCK_INSTALLMENT_PAYMENTS,
      ),
      remaining: getPlanRemaining(
        plan,
        MOCK_INSTALLMENTS,
        MOCK_INSTALLMENT_PAYMENTS,
      ),
      status,
      badge: planLabel(status),
      paymentHistory: MOCK_INSTALLMENT_PAYMENTS.filter(
        (payment) => payment.planId === plan.id,
      )
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((payment) => ({
          id: payment.id,
          amount: payment.amount,
          date: payment.date,
        })),
    };
  });
  const installmentStatuses = MOCK_INSTALLMENTS.map((item) => {
    const status = getInstallmentStatus(item, MOCK_INSTALLMENT_PAYMENTS, TODAY);
    return {
      id: item.id,
      paid: getInstallmentPaidAmount(item, MOCK_INSTALLMENT_PAYMENTS),
      remaining: getInstallmentRemaining(item, MOCK_INSTALLMENT_PAYMENTS),
      status,
      badge: installmentLabel(status),
    };
  });
  const overdue = getOverdueInstallments(
    MOCK_INSTALLMENT_PLANS,
    MOCK_INSTALLMENTS,
    MOCK_INSTALLMENT_PAYMENTS,
    TODAY,
  );
  const upcoming = getUpcomingInstallments(
    MOCK_INSTALLMENT_PLANS,
    MOCK_INSTALLMENTS,
    MOCK_INSTALLMENT_PAYMENTS,
    TODAY,
  );

  const debts = getDebtOverview(MOCK_DEBTS, TODAY);
  const assets = await assetsRepository.list();
  const assetSummary = getAssetSummary(assets);
  const trades = await portfolioRepository.listTrades();
  const portfolio = getPortfolioSummary(trades, "all", TODAY);
  const portfolioDistribution = getPortfolioDistribution(portfolio);

  const reportPeriods = Object.fromEntries(
    ([1, 3, 6, 12] as const).map((count) => {
      const monthKeys = getRecentJalaliMonthKeys(CURRENT_JALALI_MONTH, count);
      const range = {
        startDate: `${monthKeys[0]}-01`,
        endDate: `${monthKeys.at(-1)}-31`,
      };
      const totals = getPeriodTotals(MOCK_TRANSACTIONS, range);
      const trend = getMonthlyTrend(MOCK_TRANSACTIONS, monthKeys);
      const breakdown = getExpenseBreakdownByCategory(
        MOCK_TRANSACTIONS,
        MOCK_CATEGORIES,
        range,
      );
      const bestMonth = getBestMonth(trend);
      const savingRate = getSavingsRate(totals.income, totals.net);
      return [
        `${count}m`,
        {
          totals,
          trend,
          bestMonth: bestMonth
            ? { ...bestMonth, net: bestMonth.income - bestMonth.expense }
            : null,
          savingsRate: savingRate,
          savingsRateBp: getSavingsRateBp(totals.income, totals.expense),
          displayedSavingsRate: Math.round(savingRate),
          expenseBreakdown: {
            total: breakdown.total,
            items: breakdown.items.map(({ category, amount, percentage }) => ({
              categoryId: category.id,
              amount,
              percentage,
              displayedPercent: percentage,
            })),
          },
        },
      ];
    }),
  );

  return {
    goals: {
      items: goals,
      overall: overallGoals,
      displayedOverallProgress: Math.round(overallGoals.percentage),
      donut: cappedGoalDonut,
      savedThisMonth: getTotalSavedThisMonth(MOCK_GOALS, CURRENT_JALALI_MONTH),
    },
    installments: {
      overview: {
        ...installmentOverview,
        displayedPaidPercent: Math.round(installmentOverview.paidPercent),
      },
      planStatuses: planOutputs,
      installments: installmentStatuses,
      overdueNote: `${overdue.length} قسط نمونه از موعد گذشته است.`,
      overdueIds: overdue.map(({ installment }) => installment.id),
      upcomingIds: upcoming.map(({ installment }) => installment.id),
      donutLegend: [
        { status: "in_progress", label: "در حال پرداخت" },
        { status: "overdue", label: "معوق" },
        { status: "pending", label: "در انتظار پرداخت" },
        { status: "completed", label: "پرداخت کامل" },
        { status: "cancelled", label: "لغوشده" },
      ].map(({ status, label }) => {
        const slice = installmentOverview.statusDistribution.find(
          (item) => item.status === status,
        )!;
        return {
          label,
          amount: Number(slice.count),
          percentageBasisPoints: slice.percentageBp,
          percentage: formatBasisPointsForDisplay(slice.percentageBp),
        };
      }),
    },
    debts: {
      items: debts.items.map(({ debt, paid, remaining, status }) => ({
        id: debt.id,
        direction: debt.direction,
        total: debt.totalAmount,
        paid,
        remaining,
        status,
      })),
      totalIOwe: debts.totalIOwe,
      totalOwedToMe: debts.totalOwedToMe,
      overdueCount: debts.overdueCount,
      dueInNext30Days: debts.dueInNext30Days,
    },
    assets: {
      total: assetSummary.total,
      categoryTotals: assetSummary.categoryTotals,
      categoryShares: assetSummary.categoryShares,
      distribution: assetSummary.distribution,
      growth: assetSummary.growth.map(
        ({ asset, growth, growthBasisPoints }) => ({
          id: asset.id,
          growth,
          growthBasisPoints: growthBasisPoints ?? null,
        }),
      ),
      bestPerformer: assetSummary.bestPerformer?.asset.id ?? null,
      history: {
        oneMonth: getAssetValueHistory(assets, "1m", TODAY),
        threeMonths: getAssetValueHistory(assets, "3m", TODAY),
        all: getAssetValueHistory(assets, "all", TODAY),
      },
    },
    portfolio: {
      totals: {
        portfolioValue: portfolio.portfolioValue,
        openPositionsValue: portfolio.openPositionsValue,
        realizedProfitLoss: portfolio.realizedProfitLoss,
        realizedCostBasis: portfolio.realizedCostBasis,
        returnBasisPoints: portfolio.returnBasisPoints,
        winningTrades: portfolio.winningTrades,
        closedTrades: portfolio.closedTrades,
        winRateBasisPoints: portfolio.winRateBasisPoints,
      },
      positions: portfolio.positions,
      distribution: portfolioDistribution,
      realizedTrades: trades
        .filter((trade) => trade.status === "closed")
        .map((trade) => ({
          id: trade.id,
          notional: getTradeNotional(trade),
          profitLoss: getTradeProfitLoss(trade),
        })),
      allPeriods: (["1m", "3m", "6m", "all"] as const).map((period) => {
        const summary = getPortfolioSummary(trades, period, TODAY);
        return {
          period,
          portfolioValue: summary.portfolioValue,
          realizedProfitLoss: summary.realizedProfitLoss,
          returnBasisPoints: summary.returnBasisPoints,
          winRateBasisPoints: summary.winRateBasisPoints,
          closedTrades: summary.closedTrades,
          recentTradeIds: summary.recentTrades.map((trade) => trade.id),
        };
      }),
    },
    reports: {
      netAccountBalance: getTotalBalance(MOCK_ACCOUNTS, MOCK_TRANSACTIONS),
      goalHighlights: [...goals]
        .sort((left, right) => right.progress - left.progress)
        .slice(0, 2)
        .map(({ id, current, progress }) => ({
          id,
          current,
          progress,
          displayedProgress: Math.round(progress),
        })),
      periods: reportPeriods,
    },
  };
}

describe("Phase 5-B characterization: remaining financial selector outputs", () => {
  it("locks current outputs for goals, installments, debts, assets, portfolio, reports and dashboard cards", async () => {
    expect(await currentPhase5bOutputs()).toMatchSnapshot();
  });
});
