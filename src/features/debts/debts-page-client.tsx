"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  HandCoins,
  Landmark,
  ReceiptText,
  WalletCards,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import type { Account } from "@/features/accounts/types";
import {
  archiveDebtAction,
  voidDebtChargeAction,
  voidDebtPaymentAction,
} from "@/app/actions/debts";
import {
  DebtChargeDialog,
  DebtDetailsDialog,
  DebtPaymentDialog,
  DebtReasonDialog,
  debtChargeTypeLabels,
} from "./debt-dialogs";
import { getDebtOverview } from "./selectors";
import type { Debt, DebtChargeType, DebtStatus } from "./types";

type DebtTab = "i_owe" | "owed_to_me" | "all";
type ReasonTarget = {
  kind: "payment" | "charge" | "archive";
  id: string;
  debt: Debt;
} | null;
const statusCopy: Record<
  DebtStatus,
  { label: string; variant: "success" | "warning" | "danger" | "info" }
> = {
  active: { label: "فعال", variant: "info" },
  overdue: { label: "معوق", variant: "danger" },
  paid: { label: "تسویه‌شده", variant: "success" },
};

function DebtCard({
  debt,
  summary,
  accounts,
  today,
  onEdit,
  onReason,
}: {
  debt: Debt;
  summary: ReturnType<typeof getDebtOverview>["items"][number];
  accounts: Account[];
  today: string;
  onEdit: () => void;
  onReason: (target: Exclude<ReasonTarget, null>) => void;
}) {
  const archived = Boolean(debt.archivedAt);
  const status = statusCopy[summary.status];
  return (
    <li className="border-border bg-background/40 min-w-0 rounded-xl border p-4 sm:p-5">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold break-words">{debt.counterparty}</h3>
            <Badge variant={status.variant}>{status.label}</Badge>
            <Badge variant="neutral">
              {debt.direction === "i_owe" ? "بدهی من" : "طلب من"}
            </Badge>
            {archived && <Badge variant="neutral">بایگانی‌شده</Badge>}
          </div>
          {debt.note && (
            <p className="text-caption text-muted-foreground break-words">
              {debt.note}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {!archived &&
            summary.remaining.amount > 0 &&
            (accounts.length > 0 ? (
              <DebtPaymentDialog
                debt={debt}
                accounts={accounts}
                remaining={summary.remaining.amount}
                today={today}
              />
            ) : (
              <p className="text-caption basis-full">
                برای ثبت پرداخت یا دریافت، ابتدا یک{" "}
                <Link className="text-primary underline" href="/accounts">
                  حساب تومانی
                </Link>{" "}
                بسازید.
              </p>
            ))}
          {!archived && <DebtChargeDialog debt={debt} today={today} />}
          {!archived && (
            <>
              <Button
                size="sm"
                variant="outline"
                className="min-h-10"
                onClick={onEdit}
              >
                ویرایش
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="min-h-10"
                onClick={() => onReason({ kind: "archive", id: debt.id, debt })}
              >
                بایگانی
              </Button>
            </>
          )}
        </div>
      </div>
      <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div>
          <p className="text-caption text-muted-foreground">اصل بدهی</p>
          <MoneyText value={debt.totalAmount} className="mt-1 font-medium" />
        </div>
        <div>
          <p className="text-caption text-muted-foreground">پرداخت فعال</p>
          <MoneyText value={summary.paid} className="mt-1 font-medium" />
        </div>
        <div>
          <p className="text-caption text-muted-foreground">
            مانده با افزایش‌های فعال
          </p>
          <MoneyText value={summary.remaining} className="mt-1 font-semibold" />
        </div>
        <div>
          <p className="text-caption text-muted-foreground">سررسید شمسی</p>
          <p className="mt-1 font-medium">
            {debt.dueDate
              ? formatJalaliDate(debt.dueDate, "long")
              : "بدون سررسید"}
          </p>
        </div>
      </div>
      <details className="border-border mt-4 border-t pt-3">
        <summary className="text-primary min-h-10 cursor-pointer list-none content-center text-sm font-medium">
          تاریخچهٔ بدهی · {formatNumberFa(debt.payments.length)} پرداخت ·{" "}
          {formatNumberFa((debt.charges ?? []).length)} افزایش
        </summary>
        <div className="mt-3 space-y-4">
          {(debt.charges?.length ?? 0) > 0 && (
            <section aria-label="تاریخچه افزایش بدهی">
              <h4 className="text-caption font-semibold">افزایش‌ها</h4>
              <ul className="mt-2 space-y-2">
                {debt.charges?.map((charge) => (
                  <li
                    key={charge.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
                  >
                    <div className="min-w-0">
                      <span>
                        {debtChargeTypeLabels[charge.type as DebtChargeType]} ·{" "}
                        {formatJalaliDate(charge.date, "medium")}
                      </span>
                      {charge.note && (
                        <p className="text-caption text-muted-foreground break-words">
                          {charge.note}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <MoneyText value={charge.amount} />
                      {charge.status === "void" ? (
                        <Badge variant="danger">باطل</Badge>
                      ) : (
                        <>
                          {!archived && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="min-h-10"
                              onClick={() =>
                                onReason({
                                  kind: "charge",
                                  id: charge.id,
                                  debt,
                                })
                              }
                            >
                              ابطال
                            </Button>
                          )}
                          <Badge variant="info">فعال</Badge>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section aria-label="تاریخچه پرداخت">
            <h4 className="text-caption font-semibold">پرداخت‌ها</h4>
            {debt.payments.length ? (
              <ul className="mt-2 space-y-2">
                {debt.payments.map((payment) => (
                  <li
                    key={payment.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
                  >
                    <span>{formatJalaliDate(payment.date, "medium")}</span>
                    <div className="flex items-center gap-2">
                      <MoneyText value={payment.amount} />
                      {payment.status === "void" ? (
                        <Badge variant="danger">باطل</Badge>
                      ) : (
                        <>
                          {!archived && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="min-h-10"
                              onClick={() =>
                                onReason({
                                  kind: "payment",
                                  id: payment.id,
                                  debt,
                                })
                              }
                            >
                              ابطال پرداخت
                            </Button>
                          )}
                          <Badge variant="success">فعال</Badge>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="پرداختی ثبت نشده است" />
            )}
          </section>
        </div>
      </details>
    </li>
  );
}

export function DebtsPageClient({
  debts,
  accounts,
  today,
}: {
  debts: Debt[];
  accounts: Account[];
  today: string;
  isMockData?: boolean;
}) {
  const [tab, setTab] = useState<DebtTab>("all");
  const [showArchived, setShowArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Debt | null>(null);
  const [reasonTarget, setReasonTarget] = useState<ReasonTarget>(null);
  const activeDebts = useMemo(
    () => debts.filter((debt) => !debt.archivedAt),
    [debts],
  );
  const overview = useMemo(
    () => getDebtOverview(activeDebts, today),
    [activeDebts, today],
  );
  const allSummaries = useMemo(
    () => getDebtOverview(debts, today).items,
    [debts, today],
  );
  const visible = allSummaries.filter(({ debt }) => {
    if (Boolean(debt.archivedAt) !== showArchived) return false;
    return tab === "all" || debt.direction === tab;
  });
  const summaryById = new Map(allSummaries.map((item) => [item.debt.id, item]));
  const reasonDescription =
    reasonTarget?.kind === "payment"
      ? "تراکنش مرتبط و پرداخت بدهی با هم باطل می‌شوند؛ سابقه باقی می‌ماند."
      : reasonTarget?.kind === "charge"
        ? "افزایش در تاریخچه باقی می‌ماند. ابطال در صورت ایجاد ماندهٔ منفی رد می‌شود."
        : "بدهی و تاریخچه حفظ می‌شوند؛ ثبت افزایش یا پرداخت جدید متوقف خواهد شد.";
  async function confirmReason(reason: string | null) {
    if (!reasonTarget)
      return { ok: false, message: "عملیات انتخاب‌شده موجود نیست." };
    if (reasonTarget.kind === "payment")
      return voidDebtPaymentAction({ paymentId: reasonTarget.id, reason });
    if (reasonTarget.kind === "charge")
      return voidDebtChargeAction({ chargeId: reasonTarget.id, reason });
    return archiveDebtAction({ debtId: reasonTarget.id, reason });
  }

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="بدهی‌ها"
        subtitle="مدیریت بدهی‌ها و مطالبات؛ پرداخت‌ها در دفتر مالی ثبت می‌شوند"
        icon={HandCoins}
        action={
          <Button className="min-h-10" onClick={() => setCreating(true)}>
            افزودن بدهی/طلب
          </Button>
        }
      />
      <section
        aria-label="خلاصه بدهی‌ها"
        className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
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
          unit="شامل امروز؛ بدون موارد تسویه‌شده"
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
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-caption text-muted-foreground">
            پرداخت «بدهی من» به‌عنوان هزینه و دریافت «طلب من» به‌عنوان درآمد،
            همراه با تراکنش مرتبط ثبت می‌شود.
          </p>
          <Button
            variant="outline"
            className="min-h-10"
            onClick={() => setShowArchived((value) => !value)}
          >
            {showArchived ? "نمایش فعال‌ها" : "نمایش بایگانی‌شده‌ها"} (
            {formatNumberFa(
              debts.filter((debt) => Boolean(debt.archivedAt)).length,
            )}
            )
          </Button>
        </div>
        {visible.length ? (
          <ul className="space-y-4">
            {visible.map(({ debt }) => (
              <DebtCard
                key={debt.id}
                debt={debt}
                summary={summaryById.get(debt.id)!}
                accounts={accounts}
                today={today}
                onEdit={() => setEditing(debt)}
                onReason={setReasonTarget}
              />
            ))}
          </ul>
        ) : (
          <EmptyState
            title={
              showArchived ? "بایگانی خالی است" : "بدهی یا طلبی ثبت نشده است"
            }
            description="برای پیگیری مانده و پرداخت‌ها، بدهی یا طلب خود را ثبت کنید."
          />
        )}
      </SectionCard>
      <p className="text-caption text-muted-foreground">
        افزایش‌های دستی فقط ماندهٔ بدهی را تغییر می‌دهند؛ پرداخت‌ها و دریافت‌ها
        در دفتر تراکنش ثبت می‌شوند و با ابطال، هر دو سابقه با هم اصلاح می‌شوند.
      </p>
      <DebtDetailsDialog
        key={editing?.id ?? "new-debt"}
        debt={editing ?? undefined}
        today={today}
        open={creating || Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) {
            setCreating(false);
            setEditing(null);
          }
        }}
      />
      {reasonTarget && (
        <DebtReasonDialog
          open
          onOpenChange={(open) => !open && setReasonTarget(null)}
          title={
            reasonTarget.kind === "payment"
              ? "ابطال پرداخت بدهی"
              : reasonTarget.kind === "charge"
                ? "ابطال افزایش بدهی"
                : "بایگانی بدهی"
          }
          description={reasonDescription}
          onConfirm={confirmReason}
        />
      )}
    </main>
  );
}
