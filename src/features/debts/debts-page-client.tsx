"use client";

import { useMemo, useState } from "react";
import {
  CalendarClock,
  HandCoins,
  Landmark,
  ReceiptText,
  WalletCards,
} from "lucide-react";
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
import { DebtCreateDialog, DebtPaymentDialog } from "./debt-dialogs";
import { getDebtOverview } from "./selectors";
import type { Debt, DebtStatus } from "./types";

type DebtTab = "i_owe" | "owed_to_me" | "all";
const statusCopy: Record<
  DebtStatus,
  { label: string; variant: "success" | "warning" | "danger" | "info" }
> = {
  active: { label: "فعال", variant: "info" },
  overdue: { label: "معوق", variant: "danger" },
  paid: { label: "پرداخت‌شده", variant: "success" },
};

// Shows the selected debt direction and expands each sample payment history.
export function DebtsPageClient({
  debts,
  today,
}: {
  debts: Debt[];
  today: string;
}) {
  const [tab, setTab] = useState<DebtTab>("all");
  const overview = useMemo(() => getDebtOverview(debts, today), [debts, today]);
  const visible = overview.items.filter(
    (item) => tab === "all" || item.debt.direction === tab,
  );

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="بدهی‌ها"
        subtitle="پیگیری نمونهٔ بدهی‌ها و طلب‌ها"
        icon={HandCoins}
        action={<DebtCreateDialog />}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Badge variant="info">داده نمایشی</Badge>
        <p className="text-caption text-muted-foreground">
          پرداخت‌های این صفحه موجودی هیچ حسابی را تغییر نمی‌دهند.
        </p>
      </div>

      <section className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="بدهی من"
          value={<MoneyText value={overview.totalIOwe} />}
          unit="ماندهٔ پرداخت‌نشده"
          icon={WalletCards}
          className="surface-glow"
        />
        <StatCard
          title="طلب من"
          value={<MoneyText value={overview.totalOwedToMe} />}
          unit="ماندهٔ دریافت‌نشده"
          icon={HandCoins}
        />
        <StatCard
          title="بدهی‌های معوق"
          value={formatNumberFa(overview.overdueCount)}
          unit="سررسید گذشته و مانده بیشتر از صفر"
          icon={CalendarClock}
        />
        <StatCard
          title="سررسید ۳۰ روز آینده"
          value={formatNumberFa(overview.dueInNext30Days)}
          unit="شامل سررسید امروز؛ بدون موارد تسویه‌شده"
          icon={ReceiptText}
        />
      </section>

      <SectionCard
        title="فهرست بدهی‌ها و طلب‌ها"
        icon={Landmark}
        action={
          <Tabs value={tab} onValueChange={(value) => setTab(value as DebtTab)}>
            <TabsList aria-label="فیلتر بدهی‌ها">
              <TabsTrigger value="i_owe">بدهی‌های من</TabsTrigger>
              <TabsTrigger value="owed_to_me">طلب‌های من</TabsTrigger>
              <TabsTrigger value="all">همه</TabsTrigger>
            </TabsList>
          </Tabs>
        }
      >
        {visible.length ? (
          <ul className="space-y-4">
            {visible.map((item) => {
              const { debt, paid, remaining, status } = item;
              const copy = statusCopy[status];
              return (
                <li
                  key={debt.id}
                  className="border-border bg-background/40 min-w-0 rounded-xl border p-4"
                >
                  <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold break-words">
                          {debt.counterparty}
                        </h3>
                        <Badge variant={copy.variant}>{copy.label}</Badge>
                        <Badge variant="neutral">
                          {debt.direction === "i_owe" ? "بدهی من" : "طلب من"}
                        </Badge>
                      </div>
                      {debt.note && (
                        <p className="text-caption text-muted-foreground mt-1 break-words">
                          {debt.note}
                        </p>
                      )}
                    </div>
                    <DebtPaymentDialog
                      debt={debt}
                      payments={debt.payments}
                      remaining={remaining.amount}
                    />
                  </div>
                  <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <div>
                      <p className="text-caption text-muted-foreground">
                        مبلغ کل
                      </p>
                      <MoneyText
                        value={debt.totalAmount}
                        className="mt-1 font-medium"
                      />
                    </div>
                    <div>
                      <p className="text-caption text-muted-foreground">
                        پرداخت‌شده
                      </p>
                      <MoneyText value={paid} className="mt-1 font-medium" />
                    </div>
                    <div>
                      <p className="text-caption text-muted-foreground">
                        مانده
                      </p>
                      <MoneyText
                        value={remaining}
                        className="mt-1 font-semibold"
                      />
                    </div>
                    <div>
                      <p className="text-caption text-muted-foreground">
                        سررسید شمسی
                      </p>
                      <p className="mt-1 font-medium">
                        {formatJalaliDate(debt.dueDate, "long")}
                      </p>
                    </div>
                  </div>
                  <details className="border-border mt-4 border-t pt-3">
                    <summary className="text-primary flex cursor-pointer list-none items-center gap-2 text-sm font-medium">
                      <ReceiptText className="size-4" aria-hidden="true" />
                      تاریخچهٔ پرداخت ({formatNumberFa(debt.payments.length)})
                    </summary>
                    {debt.payments.length ? (
                      <ul className="mt-3 space-y-2">
                        {debt.payments.map((payment) => (
                          <li
                            key={payment.id}
                            className="flex flex-wrap justify-between gap-2 text-sm"
                          >
                            <span>
                              {formatJalaliDate(payment.date, "long")}
                            </span>
                            <MoneyText value={payment.amount} />
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <EmptyState
                        title="پرداختی ثبت نشده است"
                        className="mt-3"
                      />
                    )}
                  </details>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            title="موردی در این بخش نیست"
            description="با افزودن بدهی یا طلب نمونه، فهرست اینجا نمایش داده می‌شود."
          />
        )}
      </SectionCard>
      <p className="text-caption text-muted-foreground">
        مدل بدهی ساده و نمایشی است؛ منطق آن در انتظار تأیید مالک محصول قرار دارد
        و هیچ پرداختی روی حساب‌ها اثر نمی‌گذارد.
      </p>
    </main>
  );
}
