import { describe, expect, it } from "vitest";
import { getDashboardPeriods } from "@/features/dashboard/period";
import { getReportPeriodBounds } from "@/features/reports/report-period";
import { getTodayIso } from "@/lib/format/today";
import { getInstallmentStatus } from "@/features/installments/selectors";

describe("Tehran business date propagation", () => {
  it("moves dashboard period totals at the Nowruz month and year boundary", () => {
    const before = getDashboardPeriods(
      getTodayIso(new Date("2027-03-20T20:29:00.000Z")),
    );
    const after = getDashboardPeriods(
      getTodayIso(new Date("2027-03-20T20:31:00.000Z")),
    );

    expect(before.currentMonth).toEqual({
      startDate: "1405-12-01",
      endDate: "1405-12-29",
    });
    expect(after.currentMonth).toEqual({
      startDate: "1406-01-01",
      endDate: "1406-01-01",
    });
    expect(before.trailingYear.endDate).toBe("1405-12-29");
    expect(after.trailingYear).toEqual({
      startDate: "1405-02-01",
      endDate: "1406-01-01",
    });
  });

  it("uses the Tehran date when a selector receives a Date instance", () => {
    const status = getInstallmentStatus(
      {
        id: "date-boundary-installment",
        planId: "date-boundary-plan",
        dueDate: "2027-03-20T12:00:00",
        amount: { amount: 1000, currency: "IRT" },
        paidAmount: { amount: 0, currency: "IRT" },
        status: "pending",
      },
      [],
      new Date("2027-03-20T20:31:00.000Z"),
    );
    expect(status).toBe("overdue");
  });

  it("moves report period bounds at the same Tehran month/year boundary", () => {
    const before = getReportPeriodBounds(
      "1m",
      getTodayIso(new Date("2027-03-20T20:29:00.000Z")),
    );
    const after = getReportPeriodBounds(
      "1m",
      getTodayIso(new Date("2027-03-20T20:31:00.000Z")),
    );

    expect(before).toMatchObject({ from: "2027-02-20", to: "2027-03-20" });
    expect(before.months[0]?.month).toBe("1405-12");
    expect(after).toMatchObject({ from: "2027-03-21", to: "2027-03-21" });
    expect(after.months[0]?.month).toBe("1406-01");
  });
});
