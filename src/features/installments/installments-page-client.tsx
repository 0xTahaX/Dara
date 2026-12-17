"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { z } from "zod";
import type { Account } from "@/features/accounts/types";
import { buildSchedule } from "@/features/installments/domain";
import {
  createInstallmentPlanAction,
  payInstallmentAction,
  voidInstallmentPaymentAction,
  cancelInstallmentPlanAction,
  updateInstallmentDetailsAction,
  updateInstallmentScheduleAction,
} from "@/app/actions/installments";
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
import { Textarea } from "@/components/ui/textarea";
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
import { useIdempotencyKey } from "@/lib/idempotency/use-idempotency-key";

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
      .positive("تعداد اقساط باید بیشتر از صفر باشد.")
      .max(600, "تعداد اقساط بیش از حد مجاز است."),
    intervalMonths: z.coerce
      .number()
      .int("فاصله باید ماه کامل باشد.")
      .positive("فاصله باید بیشتر از صفر باشد.")
      .max(120, "فاصلهٔ اقساط بیش از حد مجاز است."),
    startDate: z.string().refine(isIsoDate, "سررسید قسط نخست را انتخاب کنید."),
    prepaymentAccountId: z.string().uuid().nullable(),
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
  )
  .superRefine((values, context) => {
    if (
      values.prepayment !== undefined &&
      toIntegerBigInt(values.prepayment) > 0n &&
      !values.prepaymentAccountId
    ) {
      context.addIssue({
        code: "custom",
        path: ["prepaymentAccountId"],
        message: "برای پیش‌پرداخت حساب انتخاب کنید.",
      });
    }
  });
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

function AddPlanDialog({
  accounts,
  today,
  disabled,
}: {
  accounts: Account[];
  today: string;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const requestKey = useIdempotencyKey();
  const form = useForm<AddPlanInput, unknown, AddPlanValues>({
    resolver: zodResolver(addPlanSchema),
    defaultValues: {
      title: "",
      store: "",
      totalAmount: undefined,
      prepayment: 0,
      installmentCount: 1,
      intervalMonths: 1,
      startDate: today,
      prepaymentAccountId: null,
    },
  });
  const watched = useWatch({ control: form.control });
  const hasIrtAccounts = accounts.some((account) => account.currency === "IRT");
  const needsPrepaymentAccount =
    toIntegerBigInt(watched.prepayment ?? 0) > 0n && !hasIrtAccounts;
  const preview = useMemo(() => {
    if (
      watched.totalAmount === undefined ||
      watched.prepayment === undefined ||
      !watched.startDate ||
      !watched.installmentCount ||
      !watched.intervalMonths
    )
      return [];
    const result = buildSchedule({
      total: { amount: toIntegerBigInt(watched.totalAmount), currency: "IRT" },
      prepayment: {
        amount: toIntegerBigInt(watched.prepayment),
        currency: "IRT",
      },
      count: Number(watched.installmentCount),
      intervalMonths: Number(watched.intervalMonths),
      firstDueDate: watched.startDate,
    });
    return result.ok ? result.value : [];
  }, [watched]);
  const submit = form.handleSubmit(async (values) => {
    if (values.totalAmount === undefined || values.prepayment === undefined)
      return;
    if (disabled) {
      toast.error("در حالت نمایشی امکان ذخیره وجود ندارد.");
      return;
    }
    const request = {
      title: values.title,
      store: values.store,
      note: null,
      totalMinor: toIntegerBigInt(values.totalAmount).toString(),
      prepaymentMinor: toIntegerBigInt(values.prepayment).toString(),
      installmentCount: values.installmentCount,
      intervalMonths: values.intervalMonths,
      firstDueDate: values.startDate,
      prepaymentAccountId:
        toIntegerBigInt(values.prepayment) > 0n
          ? values.prepaymentAccountId
          : null,
      prepaymentPaidOn: today,
    };
    try {
      const result = await createInstallmentPlanAction({
        ...request,
        idempotencyKey: requestKey.keyFor(request),
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      requestKey.reset();
      toast.success("طرح اقساط ثبت شد.");
      form.reset();
      setOpen(false);
    } catch {
      toast.error("ثبت طرح تأیید نشد؛ با همان اطلاعات دوباره تلاش کنید.");
    }
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button disabled={disabled} className="min-h-10">
          <Plus className="me-2 size-4" />
          افزودن خرید قسطی
        </Button>
      </DialogTrigger>
      <DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>افزودن خرید قسطی</DialogTitle>
          <DialogDescription>
            پیش‌نمایش برنامه پیش از ثبت نهایی نمایش داده می‌شود.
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
                render={({ field, fieldState }) => (
                  <MoneyInput
                    id="plan-total"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    helperAmount
                    error={fieldState.error?.message}
                  />
                )}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="plan-prepayment">پیش‌پرداخت</Label>
              <Controller
                control={form.control}
                name="prepayment"
                render={({ field, fieldState }) => (
                  <MoneyInput
                    id="plan-prepayment"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    max={watched.totalAmount}
                    helperAmount
                    error={fieldState.error?.message}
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
              <Label htmlFor="plan-interval">فاصلهٔ ماهانه</Label>
              <Input
                id="plan-interval"
                type="number"
                min="1"
                step="1"
                {...form.register("intervalMonths", { valueAsNumber: true })}
              />
              {form.formState.errors.intervalMonths && (
                <p role="alert" className="text-danger text-caption">
                  {form.formState.errors.intervalMonths.message}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="plan-start">سررسید نخستین قسط</Label>
              <Controller
                control={form.control}
                name="startDate"
                render={({ field, fieldState }) => (
                  <JalaliDatePicker
                    id="plan-start"
                    value={field.value}
                    onChange={(value) => {
                      if (value) field.onChange(value);
                    }}
                    label="تاریخ شروع طرح اقساط"
                    error={fieldState.error?.message}
                  />
                )}
              />
            </div>
            {toIntegerBigInt(watched.prepayment ?? 0) > 0n && (
              <div className="space-y-2">
                <Label>حساب پرداخت پیش‌پرداخت</Label>
                <Controller
                  control={form.control}
                  name="prepaymentAccountId"
                  render={({ field }) => (
                    <Select
                      value={field.value ?? undefined}
                      onValueChange={field.onChange}
                    >
                      <SelectTrigger aria-label="حساب پرداخت پیش‌پرداخت">
                        <SelectValue placeholder="انتخاب حساب تومانی" />
                      </SelectTrigger>
                      <SelectContent>
                        {accounts.map((account) => (
                          <SelectItem key={account.id} value={account.id}>
                            {account.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {form.formState.errors.prepaymentAccountId && (
                  <p role="alert" className="text-danger text-caption">
                    {form.formState.errors.prepaymentAccountId.message}
                  </p>
                )}
              </div>
            )}
          </div>
          {!hasIrtAccounts && (
            <p className="text-caption text-warning" role="status">
              حساب تومانی ندارید. برای پرداخت پیش‌پرداخت یا اقساط، ابتدا یک{" "}
              <Link
                className="text-primary underline underline-offset-4"
                href="/accounts"
              >
                حساب تومانی بسازید
              </Link>
              . ساخت طرح بدون پیش‌پرداخت همچنان ممکن است.
            </p>
          )}
          {preview.length > 0 && (
            <div className="border-border bg-muted/40 rounded-xl border p-3">
              <p className="text-sm font-semibold">
                پیش‌نمایش {formatNumberFa(preview.length)} قسط
              </p>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                {preview.map((item, index) => (
                  <li
                    key={item.id}
                    className="text-caption flex items-center justify-between gap-2"
                  >
                    <span>
                      {formatNumberFa(index + 1)} ·{" "}
                      {formatJalaliDate(item.dueDate, "short")}
                    </span>
                    <span className="font-medium">
                      {formatNumberFa(item.amount)} تومان
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <DialogFooter>
            <Button
              type="submit"
              disabled={
                form.formState.isSubmitting ||
                disabled ||
                needsPrepaymentAccount
              }
              className="min-h-10"
            >
              {form.formState.isSubmitting ? "در حال ثبت…" : "ثبت طرح اقساط"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditPlanDialog({
  plan,
  payments,
  disabled,
}: {
  plan: InstallmentPlan;
  payments: InstallmentPayment[];
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const detailsSchema = z.object({
    title: z.string().trim().min(1, "عنوان خرید را وارد کنید.").max(120),
    store: z.string().trim().min(1, "نام فروشگاه را وارد کنید.").max(120),
    note: z.string().trim().max(2000),
  });
  const detailsForm = useForm<
    z.input<typeof detailsSchema>,
    unknown,
    z.output<typeof detailsSchema>
  >({
    resolver: zodResolver(detailsSchema),
    defaultValues: {
      title: plan.title,
      store: plan.store,
      note: plan.note ?? "",
    },
  });
  const scheduleSchema = z.object({
    totalAmount: integerAmountSchema({
      requiredMessage: "مبلغ کل را وارد کنید.",
      positiveMessage: "مبلغ کل باید بیشتر از صفر باشد.",
    }),
    installmentCount: z.coerce.number().int().positive(),
    intervalMonths: z.coerce.number().int().positive(),
    firstDueDate: z.string().refine(isIsoDate, "سررسید را انتخاب کنید."),
  });
  const scheduleForm = useForm<
    z.input<typeof scheduleSchema>,
    unknown,
    z.output<typeof scheduleSchema>
  >({
    resolver: zodResolver(scheduleSchema),
    defaultValues: {
      totalAmount: plan.totalAmount.amount,
      installmentCount: plan.installmentCount,
      intervalMonths: plan.intervalMonths ?? 1,
      firstDueDate: plan.startDate.slice(0, 10),
    },
  });
  const hasActivePayments = payments.some(
    (payment) => payment.status === "active",
  );
  const scheduleDisabled =
    disabled || hasActivePayments || plan.status !== "active";
  const saveDetails = detailsForm.handleSubmit(async (values) => {
    const result = await updateInstallmentDetailsAction({
      planId: plan.id,
      title: values.title,
      store: values.store,
      note: values.note || null,
    });
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success("اطلاعات طرح ویرایش شد.");
  });
  const saveSchedule = scheduleForm.handleSubmit(async (values) => {
    if (values.totalAmount === undefined) return;
    const result = await updateInstallmentScheduleAction({
      planId: plan.id,
      totalMinor: toIntegerBigInt(values.totalAmount).toString(),
      installmentCount: values.installmentCount,
      intervalMonths: values.intervalMonths,
      firstDueDate: values.firstDueDate,
    });
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success("برنامهٔ اقساط به‌روزرسانی شد.");
    setOpen(false);
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" disabled={disabled} className="min-h-10">
          ویرایش طرح
        </Button>
      </DialogTrigger>
      <DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>ویرایش طرح اقساط</DialogTitle>
          <DialogDescription>
            اطلاعات توضیحی جدا از برنامهٔ مالی ذخیره می‌شود.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={saveDetails} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor={`edit-title-${plan.id}`}>عنوان</Label>
              <Input
                id={`edit-title-${plan.id}`}
                {...detailsForm.register("title")}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`edit-store-${plan.id}`}>فروشگاه</Label>
              <Input
                id={`edit-store-${plan.id}`}
                {...detailsForm.register("store")}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor={`edit-note-${plan.id}`}>یادداشت (اختیاری)</Label>
            <Input
              id={`edit-note-${plan.id}`}
              {...detailsForm.register("note")}
            />
          </div>
          <Button
            type="submit"
            disabled={detailsForm.formState.isSubmitting || disabled}
            className="min-h-10"
          >
            ذخیره اطلاعات
          </Button>
        </form>
        <div className="border-border border-t pt-4">
          <h3 className="text-sm font-semibold">ویرایش برنامهٔ اقساط</h3>
          {scheduleDisabled && (
            <p className="text-caption text-muted-foreground mt-1">
              پس از ثبت پرداخت فعال، برنامه قفل است. پرداخت‌های باطل‌شده در این
              محدودیت محاسبه نمی‌شوند.
            </p>
          )}
          <form onSubmit={saveSchedule} className="mt-3 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor={`edit-total-${plan.id}`}>مبلغ کل</Label>
                <Controller
                  control={scheduleForm.control}
                  name="totalAmount"
                  render={({ field, fieldState }) => (
                    <MoneyInput
                      id={`edit-total-${plan.id}`}
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      helperAmount
                      error={fieldState.error?.message}
                      disabled={scheduleDisabled}
                    />
                  )}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`edit-count-${plan.id}`}>تعداد اقساط</Label>
                <Input
                  id={`edit-count-${plan.id}`}
                  type="number"
                  min="1"
                  step="1"
                  disabled={scheduleDisabled}
                  {...scheduleForm.register("installmentCount", {
                    valueAsNumber: true,
                  })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`edit-interval-${plan.id}`}>فاصلهٔ ماهانه</Label>
                <Input
                  id={`edit-interval-${plan.id}`}
                  type="number"
                  min="1"
                  step="1"
                  disabled={scheduleDisabled}
                  {...scheduleForm.register("intervalMonths", {
                    valueAsNumber: true,
                  })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`edit-first-due-${plan.id}`}>
                  سررسید نخستین قسط
                </Label>
                <Controller
                  control={scheduleForm.control}
                  name="firstDueDate"
                  render={({ field, fieldState }) => (
                    <JalaliDatePicker
                      id={`edit-first-due-${plan.id}`}
                      value={field.value}
                      onChange={(value) => {
                        if (value) field.onChange(value);
                      }}
                      label="سررسید نخستین قسط"
                      error={fieldState.error?.message}
                      disabled={scheduleDisabled}
                    />
                  )}
                />
              </div>
            </div>
            <Button
              type="submit"
              disabled={scheduleDisabled || scheduleForm.formState.isSubmitting}
              className="min-h-10"
            >
              ذخیره برنامه
            </Button>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Renders schedule and payment records without mutating the shared ledger.
export function InstallmentsPageClient({
  plans,
  installments,
  payments,
  accounts = [],
  today,
  isMockData = false,
  loadError,
}: {
  plans: InstallmentPlan[];
  installments: Installment[];
  payments: InstallmentPayment[];
  accounts?: Account[];
  today: string;
  isMockData?: boolean;
  loadError?: string;
}) {
  const paymentRequestKey = useIdempotencyKey();
  const irtAccounts = accounts.filter((account) => account.currency === "IRT");
  const [reasonDialog, setReasonDialog] = useState<{
    kind: "void" | "cancel";
    id: string;
    title: string;
  } | null>(null);
  const [reasonText, setReasonText] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [reasonPending, setReasonPending] = useState(false);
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
          accountId: z.string().uuid("حساب پرداخت را انتخاب کنید."),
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
      accountId: irtAccounts[0]?.id ?? "",
      amount: undefined,
      paymentDate: today,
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
  const openReasonDialog = (target: NonNullable<typeof reasonDialog>) => {
    setReasonText("");
    setReasonError(null);
    setReasonDialog(target);
  };
  const closeReasonDialog = (open: boolean) => {
    if (open || reasonPending) return;
    setReasonDialog(null);
    setReasonText("");
    setReasonError(null);
  };
  const submitReasonMutation = async () => {
    if (!reasonDialog || isMockData) return;
    setReasonPending(true);
    setReasonError(null);
    try {
      const result =
        reasonDialog.kind === "void"
          ? await voidInstallmentPaymentAction({
              paymentId: reasonDialog.id,
              reason: reasonText,
            })
          : await cancelInstallmentPlanAction({
              planId: reasonDialog.id,
              reason: reasonText,
            });
      if (!result.ok) {
        setReasonError(result.message);
        return;
      }
      toast.success(
        reasonDialog.kind === "void"
          ? "پرداخت باطل شد و دفتر مالی به‌روز شد."
          : "طرح لغو شد.",
      );
      setReasonDialog(null);
      setReasonText("");
    } catch {
      setReasonError("نتیجه تأیید نشد؛ با همین دلیل دوباره تلاش کنید.");
    } finally {
      setReasonPending(false);
    }
  };
  const handleVoidPayment = (paymentId: string, title: string) => {
    if (isMockData) return;
    openReasonDialog({ kind: "void", id: paymentId, title });
  };
  const handleCancelPlan = (planId: string, title: string) => {
    if (isMockData) return;
    openReasonDialog({ kind: "cancel", id: planId, title });
  };
  const submitQuickPay = quickPayForm.handleSubmit(async (values) => {
    if (isMockData || loadError) {
      toast.error("در حالت نمایشی یا خطای اتصال، پرداخت ثبت نمی‌شود.");
      return;
    }
    if (values.amount === undefined) return;
    const request = {
      installmentId: values.installmentId,
      accountId: values.accountId,
      amountMinor: toIntegerBigInt(values.amount).toString(),
      paidOn: values.paymentDate,
    };
    try {
      const result = await payInstallmentAction({
        ...request,
        idempotencyKey: paymentRequestKey.keyFor(request),
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      paymentRequestKey.reset();
      toast.success("پرداخت قسط ثبت شد.");
      quickPayForm.reset({
        installmentId: "",
        accountId: irtAccounts[0]?.id ?? "",
        amount: undefined,
        paymentDate: today,
      });
    } catch {
      toast.error("نتیجه پرداخت مشخص نشد؛ با همین اطلاعات دوباره تلاش کنید.");
    }
  });

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="اقساط خرید"
        subtitle="طرح‌ها، سررسیدها و پرداخت‌های متصل به دفتر مالی"
        icon={CalendarDays}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={isMockData ? "warning" : "success"}>
              {isMockData ? "پیش‌نمایش CI" : "دادهٔ حساب"}
            </Badge>
            <AddPlanDialog
              accounts={accounts}
              today={today}
              disabled={isMockData || Boolean(loadError)}
            />
          </div>
        }
      />
      {loadError && (
        <p
          role="alert"
          className="border-danger/30 bg-danger/5 text-danger rounded-xl border p-4 text-sm"
        >
          {loadError}
        </p>
      )}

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
              description={
                loadError
                  ? "اطلاعات اقساط بارگذاری نشد؛ اتصال را بررسی و صفحه را دوباره بارگذاری کنید."
                  : isMockData
                    ? "این پیش‌نمایش فقط در CI فعال است."
                    : "پس از ثبت طرح، اطلاعات واقعی اینجا نمایش داده می‌شود."
              }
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
                      <div
                        role="region"
                        aria-label="جدول اقساط طرح"
                        tabIndex={0}
                        className="focus-visible:ring-ring overflow-x-auto focus-visible:ring-2 focus-visible:outline-none"
                      >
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
                                <span className="flex items-center gap-2">
                                  <MoneyText value={payment.amount} />
                                  {payment.status === "void" && (
                                    <Badge variant="neutral">باطل‌شده</Badge>
                                  )}
                                  {payment.status !== "void" &&
                                    payment.status !== undefined && (
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        disabled={isMockData}
                                        className="min-h-10"
                                        onClick={() =>
                                          handleVoidPayment(
                                            payment.id,
                                            plan.title,
                                          )
                                        }
                                      >
                                        ابطال
                                      </Button>
                                    )}
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-caption text-muted-foreground mt-2">
                            پرداختی ثبت نشده.
                          </p>
                        )}
                      </div>
                      <div className="border-border flex flex-wrap gap-2 border-t pt-3">
                        <EditPlanDialog
                          plan={plan}
                          payments={planPayments}
                          disabled={isMockData || Boolean(loadError)}
                        />
                        {plan.status === "active" && (
                          <Button
                            type="button"
                            variant="outline"
                            disabled={isMockData || Boolean(loadError)}
                            className="min-h-10"
                            onClick={() =>
                              handleCancelPlan(plan.id, plan.title)
                            }
                          >
                            لغو طرح
                          </Button>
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
              {formatNumberFa(overdue.length)} قسط از موعد گذشته است.
            </p>
          )}
        </SectionCard>
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <SectionCard title="پرداخت سریع قسط" icon={CreditCard}>
          <p className="text-caption text-muted-foreground mb-4">
            پرداخت از حساب انتخابی ثبت می‌شود و هم‌زمان دفتر تراکنش و موجودی را
            به‌روز می‌کند.
          </p>
          {!irtAccounts.length && (
            <p role="status" className="text-caption text-warning mb-4">
              حساب تومانی ندارید. برای پرداخت قسط، ابتدا یک{" "}
              <Link
                className="text-primary underline underline-offset-4"
                href="/accounts"
              >
                حساب تومانی بسازید
              </Link>
              .
            </p>
          )}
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
                  <SelectTrigger aria-label="انتخاب قسط برای پرداخت">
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
                <Label>برداشت از حساب</Label>
                <Controller
                  control={quickPayForm.control}
                  name="accountId"
                  render={({ field }) => (
                    <Select
                      value={field.value || undefined}
                      onValueChange={field.onChange}
                    >
                      <SelectTrigger aria-label="حساب برداشت برای پرداخت قسط">
                        <SelectValue placeholder="انتخاب حساب تومانی" />
                      </SelectTrigger>
                      <SelectContent>
                        {accounts.map((account) => (
                          <SelectItem key={account.id} value={account.id}>
                            {account.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {quickPayForm.formState.errors.accountId && (
                  <p role="alert" className="text-danger text-caption">
                    {quickPayForm.formState.errors.accountId.message}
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
                      label="تاریخ پرداخت"
                      error={
                        fieldState.isTouched || formState.isSubmitted
                          ? fieldState.error?.message
                          : undefined
                      }
                    />
                  )}
                />
              </div>
              <Button
                type="submit"
                disabled={
                  isMockData ||
                  Boolean(loadError) ||
                  !irtAccounts.length ||
                  quickPayForm.formState.isSubmitting
                }
                className="min-h-10"
              >
                <CreditCard className="me-2 size-4" />
                {quickPayForm.formState.isSubmitting
                  ? "در حال ثبت…"
                  : "ثبت پرداخت"}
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
              description="در ۳۰ روز آینده قسطی سررسید نمی‌شود."
            />
          )}
        </SectionCard>
      </section>
      <Dialog open={reasonDialog !== null} onOpenChange={closeReasonDialog}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>
              {reasonDialog?.kind === "void"
                ? "ابطال پرداخت قسط"
                : "لغو طرح اقساط"}
            </DialogTitle>
            <DialogDescription>
              {reasonDialog?.kind === "void"
                ? `پرداخت مربوط به «${reasonDialog.title}» و تراکنش مرتبط با آن باطل می‌شوند.`
                : `طرح «${reasonDialog?.title ?? ""}» لغو می‌شود و پرداخت‌های بعدی متوقف خواهند شد.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="installment-mutation-reason">دلیل (اختیاری)</Label>
            <Textarea
              id="installment-mutation-reason"
              value={reasonText}
              onChange={(event) => setReasonText(event.target.value)}
              disabled={reasonPending}
              maxLength={500}
              placeholder="اگر مایلید، توضیح کوتاهی بنویسید."
            />
          </div>
          {reasonError && (
            <p role="alert" className="text-danger text-caption">
              {reasonError}
            </p>
          )}
          {reasonPending && (
            <p role="status" className="text-caption text-muted-foreground">
              در حال ثبت…
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={reasonPending}
              onClick={() => closeReasonDialog(false)}
            >
              انصراف
            </Button>
            <Button
              type="button"
              disabled={reasonPending || isMockData}
              onClick={submitReasonMutation}
            >
              {reasonPending ? "در حال ثبت…" : "تأیید"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
