"use client";

import { useMemo, useState } from "react";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import {
  CalendarDays,
  ChevronDown,
  CircleDollarSign,
  Coins,
  CreditCard,
  Plus,
  Smartphone,
  WashingMachine,
} from "lucide-react";
import {
  Cell,
  ChartContainer,
  ChartTooltip,
  Pie,
  PieChart,
  ResponsiveContainer,
} from "@/components/ui/chart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  EmptyState,
  JalaliDatePicker,
  MoneyInput,
  PageHeader,
  SectionCard,
  StatCard,
} from "@/components/dara";
import type {
  Installment,
  InstallmentPayment,
  InstallmentPlan,
} from "@/features/installments/types";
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
  validateInstallmentPayment,
} from "@/features/installments/selectors";
import { MoneyText } from "@/features/shared/money-text";
import { formatJalaliDate } from "@/lib/format/dates";
import { isIsoDate } from "@/lib/format/jalali-date";
import { formatNumberFa } from "@/lib/format/numbers";
import { integerAmountSchema, toIntegerBigInt } from "@/lib/validation/amount";

const addPlanSchema = z
  .object({
    title: z.string().trim().min(1, "عنوان خرید را وارد کنید."),
    store: z.string().trim().min(1, "نام فروشگاه را وارد کنید."),
    totalAmount: integerAmountSchema({
      requiredMessage: "مبلغ کل را وارد کنید.",
      positiveMessage: "مبلغ کل باید بیشتر از صفر باشد.",
    }),
    prepayment: integerAmountSchema({
      allowZero: true,
      requiredMessage: "مبلغ پیش‌پرداخت را وارد کنید.",
      positiveMessage: "پیش‌پرداخت نمی‌تواند منفی باشد.",
    }),
    installmentCount: z.coerce
      .number()
      .int("تعداد اقساط باید عدد صحیح باشد.")
      .positive("تعداد اقساط باید بیشتر از صفر باشد."),
    startDate: z.string().refine(isIsoDate, "تاریخ شروع را انتخاب کنید."),
  })
  .refine(
    (values) =>
      values.totalAmount !== undefined &&
      values.prepayment !== undefined &&
      toIntegerBigInt(values.prepayment) < toIntegerBigInt(values.totalAmount),
    {
      path: ["prepayment"],
      message: "پیش‌پرداخت باید از مبلغ کل کمتر باشد.",
    },
  );
type AddPlanInput = z.input<typeof addPlanSchema>;
type AddPlanValues = z.output<typeof addPlanSchema>;

const iconByPlan = (plan: InstallmentPlan) =>
  plan.id.includes("phone")
    ? Smartphone
    : plan.id.includes("washer")
      ? WashingMachine
      : plan.id.includes("laptop")
        ? CreditCard
        : Coins;
const statusTitle = (status: string) =>
  status === "completed"
    ? "پرداخت کامل"
    : status === "pending"
      ? "در انتظار پرداخت"
      : status === "overdue"
        ? "معوق"
        : status === "cancelled"
          ? "لغوشده"
          : "در حال پرداخت";
const statusVariant = (status: string) =>
  status === "completed"
    ? ("success" as const)
    : status === "pending" || status === "overdue"
      ? ("warning" as const)
      : status === "cancelled"
        ? ("neutral" as const)
        : ("info" as const);
const itemStatusTitle = (status: string) =>
  status === "paid"
    ? "پرداخت‌شده"
    : status === "partial"
      ? "پرداخت بخشی"
      : status === "overdue"
        ? "معوق"
        : status === "due"
          ? "سررسید امروز"
          : "در انتظار";
const itemStatusVariant = (status: string) =>
  status === "paid"
    ? ("success" as const)
    : status === "overdue"
      ? ("danger" as const)
      : status === "partial"
        ? ("warning" as const)
        : ("neutral" as const);

function AddPlanDialog() {
  const [open, setOpen] = useState(false);
  const form = useForm<AddPlanInput, unknown, AddPlanValues>({
    resolver: zodResolver(addPlanSchema),
    defaultValues: {
      title: "",
      store: "",
      totalAmount: undefined,
      prepayment: 0,
      installmentCount: undefined,
      startDate: "",
    },
  });
  const submit = form.handleSubmit(() => {
    toast.info("نمایشی: خرید قسطی ذخیره نشد");
    form.reset();
    setOpen(false);
  });
  const watchedTotalAmount = useWatch({
    control: form.control,
    name: "totalAmount",
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="me-2 size-4" />
          افزودن خرید قسطی
        </Button>
      </DialogTrigger>
      <DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>افزودن خرید قسطی</DialogTitle>
          <DialogDescription>
            اطلاعات فقط برای پیش‌نمایش اعتبارسنجی می‌شوند و ذخیره نمی‌شوند.
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="plan-title">عنوان خرید</Label>
              <Input id="plan-title" {...form.register("title")} />
              {form.formState.errors.title && (
                <p role="alert" className="text-danger text-caption">
                  {form.formState.errors.title.message}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="plan-store">فروشگاه</Label>
              <Input id="plan-store" {...form.register("store")} />
              {form.formState.errors.store && (
                <p role="alert" className="text-danger text-caption">
                  {form.formState.errors.store.message}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="plan-total">مبلغ کل</Label>
              <Controller
                control={form.control}
                name="totalAmount"
                render={({ field, fieldState, formState }) => (
                  <MoneyInput
                    id="plan-total"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    helperAmount
                    error={
                      fieldState.isTouched || formState.isSubmitted
                        ? fieldState.error?.message
                        : undefined
                    }
                  />
                )}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="plan-prepayment">پیش‌پرداخت</Label>
              <Controller
                control={form.control}
                name="prepayment"
                render={({ field, fieldState, formState }) => (
                  <MoneyInput
                    id="plan-prepayment"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    max={watchedTotalAmount}
                    helperAmount
                    error={
                      fieldState.isTouched || formState.isSubmitted
                        ? fieldState.error?.message
                        : undefined
                    }
                  />
                )}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="plan-count">تعداد اقساط</Label>
              <Input
                id="plan-count"
                type="number"
                min="1"
                step="1"
                {...form.register("installmentCount", { valueAsNumber: true })}
              />
              {form.formState.errors.installmentCount && (
                <p role="alert" className="text-danger text-caption">
                  {form.formState.errors.installmentCount.message}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="plan-start">تاریخ شروع</Label>
              <Controller
                control={form.control}
                name="startDate"
                render={({ field, fieldState, formState }) => (
                  <JalaliDatePicker
                    id="plan-start"
                    value={field.value}
                    onChange={(value) => {
                      if (value) field.onChange(value);
                      field.onBlur();
                    }}
                    label="تاریخ شروع طرح اقساط"
                    error={
                      fieldState.isTouched || formState.isSubmitted
                        ? fieldState.error?.message
                        : undefined
                    }
                  />
                )}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit">ثبت نمایشی</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Renders schedule and payment records without mutating the shared ledger.
export function InstallmentsPageClient({
  plans,
  installments,
  payments,
  today,
}: {
  plans: InstallmentPlan[];
  installments: Installment[];
  payments: InstallmentPayment[];
  today: string;
}) {
  const overview = useMemo(
    () => getInstallmentOverview(plans, installments, payments, today),
    [plans, installments, payments, today],
  );
  const upcoming = useMemo(
    () => getUpcomingInstallments(plans, installments, payments, today),
    [plans, installments, payments, today],
  );
  const overdue = useMemo(
    () => getOverdueInstallments(plans, installments, payments, today),
    [plans, installments, payments, today],
  );
  const quickPaySchema = useMemo(
    () =>
      z
        .object({
          installmentId: z.string().min(1, "قسط را انتخاب کنید."),
          amount: z
            .union([z.number().int(), z.bigint()])
            .optional()
            .refine(
              (amount) => amount !== undefined,
              "مبلغ پرداخت را وارد کنید.",
            )
            .refine(
              (amount) =>
                amount !== undefined &&
                (typeof amount === "bigint"
                  ? amount <= BigInt(Number.MAX_SAFE_INTEGER)
                  : Number.isSafeInteger(amount)),
              "مبلغ از محدودهٔ امن این نسخه بیشتر است.",
            )
            .refine(
              (amount) =>
                amount !== undefined &&
                (typeof amount === "bigint" ? amount > 0n : amount > 0),
              "مبلغ پرداخت باید بیشتر از صفر باشد.",
            ),
          paymentDate: z
            .string()
            .refine(isIsoDate, "تاریخ پرداخت را انتخاب کنید."),
        })
        .superRefine((values, context) => {
          const item = installments.find(
            (candidate) => candidate.id === values.installmentId,
          );
          if (!item) {
            context.addIssue({
              code: "custom",
              path: ["installmentId"],
              message: "قسط انتخاب‌شده پیدا نشد.",
            });
            return;
          }
          if (values.amount === undefined) return;
          const amount = Number(values.amount);
          const message = validateInstallmentPayment(item, payments, {
            paymentId: `quick-${item.id}-${amount}`,
            amount: { amount, currency: item.amount.currency },
          });
          if (message)
            context.addIssue({ code: "custom", path: ["amount"], message });
        }),
    [installments, payments],
  );
  type QuickPayInput = z.input<typeof quickPaySchema>;
  type QuickPayValues = z.output<typeof quickPaySchema>;
  const quickPayForm = useForm<QuickPayInput, unknown, QuickPayValues>({
    resolver: zodResolver(quickPaySchema),
    defaultValues: {
      installmentId: "",
      amount: undefined,
      paymentDate: today.slice(0, 10),
    },
  });
  const selectedInstallmentId = useWatch({
    control: quickPayForm.control,
    name: "installmentId",
  });
  const selectedInstallment = installments.find(
    (item) => item.id === selectedInstallmentId,
  );
  const quickPayOptions = installments.filter(
    (item) => getInstallmentRemaining(item, payments).amount > 0,
  );
  const donutData = [
    {
      label: "در حال پرداخت",
      amount: overview.counts.in_progress,
      color: "var(--chart-1)",
    },
    {
      label: "معوق",
      amount: overview.counts.overdue,
      color: "var(--chart-2)",
    },
    {
      label: "در انتظار پرداخت",
      amount: overview.counts.pending,
      color: "var(--chart-4)",
    },
    {
      label: "پرداخت کامل",
      amount: overview.counts.completed,
      color: "var(--muted-foreground)",
    },
    {
      label: "لغوشده",
      amount: overview.counts.cancelled,
      color: "var(--chart-6)",
    },
  ];
  const submitQuickPay = quickPayForm.handleSubmit(() => {
    toast.info("نمایشی: پرداخت ثبت نشد", {
      description: "این نسخه هیچ پرداختی را ذخیره نمی‌کند.",
    });
    quickPayForm.reset();
  });

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="اقساط خرید"
        subtitle="مدیریت نمایشی طرح‌ها، سررسیدها و پرداخت‌ها"
        icon={CalendarDays}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="info">داده نمایشی</Badge>
            <AddPlanDialog />
          </div>
        }
      />

      <section
        aria-label="خلاصه اقساط"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          title="تعداد کل طرح‌ها"
          value={formatNumberFa(overview.totalPlans)}
          unit="طرح"
          icon={CreditCard}
          className="surface-glow"
        />
        <StatCard
          title="ماندهٔ اقساط فعال"
          value={<MoneyText value={overview.activeInstallmentsAmount} />}
          icon={Coins}
        />
        <StatCard
          title="سررسید ۳۰ روز آینده"
          value={<MoneyText value={overview.upcomingAmount} />}
          icon={CalendarDays}
        />
        <StatCard
          title="مبلغ پرداخت‌شده"
          value={<MoneyText value={overview.paidAmount} />}
          unit={`${formatNumberFa(Math.round(overview.paidPercent))}٪ از مبلغ کل طرح‌ها`}
          icon={CircleDollarSign}
        />
      </section>

      <section className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(20rem,0.8fr)]">
        <SectionCard title="طرح‌های اقساطی" icon={CreditCard}>
          {!plans.length ? (
            <EmptyState
              title="طرحی ثبت نشده"
              description="طرح‌های نمونه پس از افزوده‌شدن اینجا نمایش داده می‌شوند."
            />
          ) : (
            <div className="space-y-3">
              {plans.map((plan) => {
                const Icon = iconByPlan(plan);
                const paid = getPlanPaidTotal(plan, installments, payments);
                const remaining = getPlanRemaining(
                  plan,
                  installments,
                  payments,
                );
                const status = getPlanStatus(
                  plan,
                  installments,
                  payments,
                  today,
                );
                const planPayments = payments
                  .filter((payment) => payment.planId === plan.id)
                  .sort((a, b) => b.date.localeCompare(a.date));
                return (
                  <details
                    key={plan.id}
                    className="border-border bg-background rounded-xl border p-3 sm:p-4"
                  >
                    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3">
                      <span className="bg-primary/10 text-primary grid size-12 shrink-0 place-items-center rounded-xl">
                        <Icon className="size-6" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">
                          {plan.title}
                        </span>
                        <span className="text-caption text-muted-foreground">
                          {plan.store}
                        </span>
                      </span>
                      <Badge variant={statusVariant(status)}>
                        {statusTitle(status)}
                      </Badge>
                      <ChevronDown
                        className="text-muted-foreground size-4"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="mt-4 space-y-4">
                      <div className="grid gap-3 sm:grid-cols-3">
                        <div>
                          <p className="text-caption text-muted-foreground">
                            مبلغ کل
                          </p>
                          <p className="mt-1 font-semibold">
                            <MoneyText value={plan.totalAmount} />
                          </p>
                        </div>
                        <div>
                          <p className="text-caption text-muted-foreground">
                            پرداخت‌شده
                          </p>
                          <p className="mt-1 font-semibold">
                            <MoneyText value={paid} />
                          </p>
                        </div>
                        <div>
                          <p className="text-caption text-muted-foreground">
                            مانده
                          </p>
                          <p className="mt-1 font-semibold">
                            <MoneyText value={remaining} />
                          </p>
                        </div>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[36rem] text-sm">
                          <thead>
                            <tr className="text-muted-foreground border-b text-start">
                              <th className="py-2 pe-3 font-medium">سررسید</th>
                              <th className="py-2 pe-3 font-medium">
                                مبلغ قسط
                              </th>
                              <th className="py-2 pe-3 font-medium">
                                پرداخت‌شده
                              </th>
                              <th className="py-2 pe-3 font-medium">مانده</th>
                              <th className="py-2 font-medium">وضعیت</th>
                            </tr>
                          </thead>
                          <tbody>
                            {installments
                              .filter((item) => item.planId === plan.id)
                              .map((item) => {
                                const statusItem = getInstallmentStatus(
                                  item,
                                  payments,
                                  today,
                                );
                                return (
                                  <tr
                                    key={item.id}
                                    className="border-b last:border-0"
                                  >
                                    <td className="py-2 pe-3 whitespace-nowrap">
                                      {formatJalaliDate(item.dueDate, "short")}
                                    </td>
                                    <td className="py-2 pe-3">
                                      <MoneyText value={item.amount} />
                                    </td>
                                    <td className="py-2 pe-3">
                                      <MoneyText
                                        value={getInstallmentPaidAmount(
                                          item,
                                          payments,
                                        )}
                                      />
                                    </td>
                                    <td className="py-2 pe-3">
                                      <MoneyText
                                        value={getInstallmentRemaining(
                                          item,
                                          payments,
                                        )}
                                      />
                                    </td>
                                    <td className="py-2">
                                      <Badge
                                        variant={itemStatusVariant(statusItem)}
                                      >
                                        {itemStatusTitle(statusItem)}
                                      </Badge>
                                    </td>
                                  </tr>
                                );
                              })}
                          </tbody>
                        </table>
                      </div>
                      <div className="border-border border-t pt-3">
                        <h3 className="text-caption font-semibold">
                          سابقهٔ پرداخت‌ها (شامل پیش‌پرداخت)
                        </h3>
                        {planPayments.length ? (
                          <ul className="mt-2 space-y-2">
                            {planPayments.map((payment) => (
                              <li
                                key={payment.id}
                                className="text-caption flex flex-wrap items-center justify-between gap-2"
                              >
                                <span className="text-muted-foreground">
                                  {payment.kind === "prepayment"
                                    ? "پیش‌پرداخت"
                                    : "پرداخت قسط"}{" "}
                                  · {formatJalaliDate(payment.date, "short")}
                                </span>
                                <MoneyText value={payment.amount} />
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-caption text-muted-foreground mt-2">
                            پرداختی ثبت نشده.
                          </p>
                        )}
                      </div>
                    </div>
                  </details>
                );
              })}
            </div>
          )}
        </SectionCard>

        <SectionCard title="خلاصه وضعیت طرح‌ها" icon={CircleDollarSign}>
          {plans.length ? (
            <div className="grid grid-cols-[minmax(8rem,1fr)_minmax(0,1fr)] items-center gap-3">
              <ChartContainer
                config={{
                  "در حال پرداخت": {
                    label: "در حال پرداخت",
                    color: "--chart-1",
                  },
                  معوق: { label: "معوق", color: "--chart-2" },
                  "در انتظار پرداخت": {
                    label: "در انتظار پرداخت",
                    color: "--chart-4",
                  },
                  "پرداخت کامل": { label: "پرداخت کامل", color: "--chart-6" },
                  لغوشده: { label: "لغوشده", color: "--chart-3" },
                }}
                label="نمودار وضعیت طرح‌های اقساطی"
                className="h-48 w-full"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="amount"
                      nameKey="label"
                      innerRadius={46}
                      outerRadius={72}
                      stroke="none"
                    >
                      {donutData.map((item) => (
                        <Cell key={item.label} fill={item.color} />
                      ))}
                    </Pie>
                    <ChartTooltip
                      formatter={(value) => [
                        formatNumberFa(Number(value ?? 0)),
                        "طرح",
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </ChartContainer>
              <ul className="text-caption space-y-3">
                {donutData.map((item) => (
                  <li
                    key={item.label}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                        aria-hidden="true"
                      />
                      {item.label}
                    </span>
                    <span className="shrink-0">
                      {formatNumberFa(item.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <EmptyState title="اطلاعاتی برای نمودار نیست" />
          )}
          {overdue.length > 0 && (
            <p className="text-caption text-warning mt-3">
              {formatNumberFa(overdue.length)} قسط نمونه از موعد گذشته است.
            </p>
          )}
        </SectionCard>
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <SectionCard title="پرداخت سریع قسط" icon={CreditCard}>
          <p className="text-caption text-muted-foreground mb-4">
            فرم فقط برای پیش‌نمایش است؛ ثبت پرداخت، موجودی یا دفتر تراکنش را
            تغییر نمی‌دهد.
          </p>
          {!quickPayOptions.length ? (
            <EmptyState title="قسطی برای پرداخت نیست" />
          ) : (
            <form className="space-y-4" onSubmit={submitQuickPay}>
              <div className="space-y-2">
                <Label>انتخاب قسط</Label>
                <Select
                  value={selectedInstallmentId}
                  onValueChange={(value) =>
                    quickPayForm.setValue("installmentId", value, {
                      shouldValidate: true,
                      shouldTouch: true,
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="انتخاب قسط" />
                  </SelectTrigger>
                  <SelectContent>
                    {quickPayOptions.map((item) => {
                      const plan = plans.find(
                        (candidate) => candidate.id === item.planId,
                      );
                      return (
                        <SelectItem key={item.id} value={item.id}>
                          {plan?.title} ·{" "}
                          {formatJalaliDate(item.dueDate, "short")} · مانده{" "}
                          {formatNumberFa(
                            getInstallmentRemaining(item, payments).amount,
                          )}{" "}
                          تومان
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
                {quickPayForm.formState.errors.installmentId && (
                  <p role="alert" className="text-danger text-caption">
                    {quickPayForm.formState.errors.installmentId.message}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="quick-pay-amount">مبلغ پرداخت (تومان)</Label>
                <Controller
                  control={quickPayForm.control}
                  name="amount"
                  render={({ field, fieldState, formState }) => (
                    <MoneyInput
                      id="quick-pay-amount"
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      max={
                        selectedInstallment
                          ? getInstallmentRemaining(
                              selectedInstallment,
                              payments,
                            ).amount
                          : undefined
                      }
                      helperAmount
                      error={
                        fieldState.isTouched || formState.isSubmitted
                          ? fieldState.error?.message
                          : undefined
                      }
                    />
                  )}
                />
                {selectedInstallmentId && (
                  <p className="text-caption text-muted-foreground">
                    ماندهٔ قسط:{" "}
                    <MoneyText
                      value={getInstallmentRemaining(
                        installments.find(
                          (item) => item.id === selectedInstallmentId,
                        )!,
                        payments,
                      )}
                    />
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="quick-pay-date">تاریخ پرداخت</Label>
                <Controller
                  control={quickPayForm.control}
                  name="paymentDate"
                  render={({ field, fieldState, formState }) => (
                    <JalaliDatePicker
                      id="quick-pay-date"
                      value={field.value}
                      onChange={(value) => {
                        if (value) field.onChange(value);
                        field.onBlur();
                      }}
                      label="تاریخ نمایشی پرداخت"
                      error={
                        fieldState.isTouched || formState.isSubmitted
                          ? fieldState.error?.message
                          : undefined
                      }
                    />
                  )}
                />
              </div>
              <Button type="submit">
                <CreditCard className="me-2 size-4" />
                نمایش پرداخت
              </Button>
            </form>
          )}
        </SectionCard>

        <SectionCard title="تقویم اقساط ۳۰ روز آینده" icon={CalendarDays}>
          {upcoming.length ? (
            <ul className="divide-border divide-y">
              {upcoming.map(({ plan, installment, remaining }) => (
                <li
                  key={installment.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{plan.title}</p>
                    <p className="text-caption text-muted-foreground mt-1">
                      سررسید {formatJalaliDate(installment.dueDate, "medium")}
                    </p>
                  </div>
                  <MoneyText value={remaining} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="سررسید نزدیکی ندارید"
              description="در ۳۰ روز آینده قسط نمایشی‌ای سررسید نمی‌شود."
            />
          )}
        </SectionCard>
      </section>
    </main>
  );
}
