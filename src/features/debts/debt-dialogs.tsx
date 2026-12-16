"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import { Textarea } from "@/components/ui/textarea";
import { JalaliDatePicker, MoneyInput } from "@/components/dara";
import type { Account } from "@/features/accounts/types";
import type { Debt, DebtChargeType } from "./types";
import { isIsoDate } from "@/lib/format/jalali-date";
import { integerAmountSchema } from "@/lib/validation/amount";
import { useIdempotencyKey } from "@/lib/idempotency/use-idempotency-key";
import {
  addDebtChargeAction,
  addDebtPaymentAction,
  createDebtAction,
  updateDebtAction,
} from "@/app/actions/debts";

const detailsSchema = z.object({
  direction: z.enum(["i_owe", "owed_to_me"]),
  counterparty: z.string().trim().min(1, "نام طرف حساب را وارد کنید.").max(200),
  principal: integerAmountSchema({
    requiredMessage: "مبلغ اصل بدهی را وارد کنید.",
    positiveMessage: "مبلغ باید بیشتر از صفر باشد.",
  }),
  dueDate: z
    .string()
    .optional()
    .refine((value) => !value || isIsoDate(value), "تاریخ سررسید معتبر نیست."),
  reminderDays: z.number().int().min(0).max(365).optional(),
  rateBasisPoints: z.number().int().min(0).max(1_000_000).optional(),
  note: z.string().max(2000),
});
type DetailsForm = z.input<typeof detailsSchema>;

export function DebtDetailsDialog({
  debt,
  today,
  open,
  onOpenChange,
}: {
  debt?: Debt;
  today: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const initialValues: DetailsForm = {
    direction: debt?.direction ?? "i_owe",
    counterparty: debt?.counterparty ?? "",
    principal: debt?.totalAmount.amount,
    dueDate: debt ? (debt.dueDate ?? "") : today,
    reminderDays: debt?.reminderDays ?? undefined,
    rateBasisPoints: debt?.rateBasisPoints ?? undefined,
    note: debt?.note ?? "",
  };
  const form = useForm<DetailsForm>({
    resolver: zodResolver(detailsSchema),
    defaultValues: initialValues,
  });
  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setError("");
      form.reset(initialValues);
    }
    onOpenChange(nextOpen);
  }

  async function submit(values: DetailsForm) {
    setError("");
    const input = {
      direction: values.direction,
      counterparty: values.counterparty.trim(),
      principalMinor: BigInt(values.principal as number | bigint).toString(),
      dueDate: values.dueDate || null,
      reminderDays: values.reminderDays ?? null,
      note: values.note.trim() || null,
      rateBasisPoints: values.rateBasisPoints ?? null,
    };
    const result = debt
      ? await updateDebtAction({ debtId: debt.id, ...input })
      : await createDebtAction(input);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.refresh();
    handleOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {debt ? "ویرایش بدهی یا طلب" : "ثبت بدهی یا طلب"}
          </DialogTitle>
          <DialogDescription>
            مبالغ به تومان و تاریخ‌ها بر پایهٔ تقویم شمسی وارد می‌شوند.
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={form.handleSubmit(submit)}>
          <div className="space-y-2">
            <Label htmlFor="debt-direction">نوع</Label>
            <Controller
              control={form.control}
              name="direction"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger
                    id="debt-direction"
                    aria-label="نوع بدهی یا طلب"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="i_owe">بدهی من</SelectItem>
                    <SelectItem value="owed_to_me">طلب من</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="debt-counterparty">طرف حساب</Label>
            <Input
              id="debt-counterparty"
              maxLength={200}
              {...form.register("counterparty")}
            />
            {form.formState.errors.counterparty && (
              <p role="alert" className="text-danger text-caption">
                {form.formState.errors.counterparty.message}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="debt-principal">مبلغ اصل بدهی (تومان)</Label>
            <Controller
              control={form.control}
              name="principal"
              render={({ field, fieldState }) => (
                <MoneyInput
                  id="debt-principal"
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
            <Label>تاریخ سررسید (اختیاری)</Label>
            <Controller
              control={form.control}
              name="dueDate"
              render={({ field, fieldState }) => (
                <JalaliDatePicker
                  id="debt-due-date"
                  value={field.value}
                  onChange={(value) => field.onChange(value ?? "")}
                  label="تاریخ سررسید"
                  error={fieldState.error?.message}
                />
              )}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="debt-reminder">یادآوری (روز قبل، اختیاری)</Label>
              <Input
                id="debt-reminder"
                type="number"
                min="0"
                max="365"
                step="1"
                {...form.register("reminderDays", {
                  setValueAs: (value) =>
                    value === "" ? undefined : Number(value),
                })}
              />
              {form.formState.errors.reminderDays && (
                <p role="alert" className="text-danger text-caption">
                  عدد بین صفر تا ۳۶۵ وارد کنید.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="debt-rate">
                نرخ اطلاع‌رسانی (واحد پایه، اختیاری)
              </Label>
              <Input
                id="debt-rate"
                type="number"
                min="0"
                max="1000000"
                step="1"
                {...form.register("rateBasisPoints", {
                  setValueAs: (value) =>
                    value === "" ? undefined : Number(value),
                })}
              />
              {form.formState.errors.rateBasisPoints && (
                <p role="alert" className="text-danger text-caption">
                  نرخ واردشده معتبر نیست.
                </p>
              )}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="debt-note">یادداشت (اختیاری)</Label>
            <Textarea
              id="debt-note"
              maxLength={2000}
              {...form.register("note")}
            />
          </div>
          {debt &&
            (debt.payments.some((payment) => payment.status === "active") ||
              debt.charges?.some((charge) => charge.status === "active")) && (
              <p className="text-caption text-muted-foreground">
                پس از ثبت فعالیت، نوع و مبلغ اصل بدهی قابل تغییر نیست؛ توضیحات و
                سررسید را می‌توانید اصلاح کنید.
              </p>
            )}
          {error && (
            <p role="alert" className="text-danger text-caption">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              type="submit"
              className="min-h-10"
              disabled={form.formState.isSubmitting}
            >
              {form.formState.isSubmitting
                ? "در حال ذخیره…"
                : debt
                  ? "ذخیره تغییرات"
                  : "ثبت بدهی"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const paymentSchema = z.object({
  amount: integerAmountSchema({
    requiredMessage: "مبلغ پرداخت را وارد کنید.",
    positiveMessage: "مبلغ باید بیشتر از صفر باشد.",
  }),
  date: z.string().refine(isIsoDate, "تاریخ پرداخت را انتخاب کنید."),
  accountId: z.string().uuid("حساب تومانی را انتخاب کنید."),
});
type PaymentForm = z.input<typeof paymentSchema>;

export function DebtPaymentDialog({
  debt,
  accounts,
  remaining,
  today,
}: {
  debt: Debt;
  accounts: Account[];
  remaining: number;
  today: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const keys = useIdempotencyKey();
  const form = useForm<PaymentForm>({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      amount: undefined,
      date: today,
      accountId: accounts[0]?.id ?? "",
    },
  });
  const available = accounts.filter((account) => account.currency === "IRT");

  function setDialogOpen(next: boolean) {
    setOpen(next);
    if (!next) {
      keys.reset();
      form.reset({
        amount: undefined,
        date: today,
        accountId: available[0]?.id ?? "",
      });
      setError("");
    }
  }

  async function submit(values: PaymentForm) {
    if (values.amount === undefined) return;
    if (BigInt(values.amount) > BigInt(remaining)) {
      setError("مبلغ پرداخت نمی‌تواند از ماندهٔ بدهی بیشتر باشد.");
      return;
    }
    setError("");
    const payload = {
      debtId: debt.id,
      amountMinor: BigInt(values.amount as number | bigint).toString(),
      accountId: values.accountId,
      paidOn: values.date,
    };
    const result = await addDebtPaymentAction({
      ...payload,
      idempotencyKey: keys.keyFor(payload),
    });
    if (!result.ok) {
      setError(result.message);
      return;
    }
    keys.reset();
    router.refresh();
    setDialogOpen(false);
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="min-h-10"
        disabled={remaining === 0 || !available.length}
        onClick={() => setOpen(true)}
      >
        <ReceiptText className="me-2 size-4" />
        {debt.direction === "i_owe" ? "ثبت پرداخت" : "ثبت دریافت"}
      </Button>
      <Dialog open={open} onOpenChange={setDialogOpen}>
        <DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {debt.direction === "i_owe" ? "ثبت پرداخت برای" : "ثبت دریافت از"}{" "}
              {debt.counterparty}
            </DialogTitle>
            <DialogDescription>
              ماندهٔ قابل پرداخت:{" "}
              <bdi dir="rtl">{remaining.toLocaleString("fa-IR")} تومان</bdi>.
              پرداخت به‌صورت تراکنش دفتر ثبت می‌شود.
            </DialogDescription>
          </DialogHeader>
          {!available.length ? (
            <p className="text-caption">
              برای پرداخت بدهی، ابتدا یک حساب تومانی در{" "}
              <a className="text-primary underline" href="/accounts">
                صفحهٔ حساب‌ها
              </a>{" "}
              بسازید.
            </p>
          ) : (
            <form className="space-y-4" onSubmit={form.handleSubmit(submit)}>
              <div className="space-y-2">
                <Label htmlFor={`debt-pay-amount-${debt.id}`}>
                  مبلغ پرداخت (تومان)
                </Label>
                <Controller
                  control={form.control}
                  name="amount"
                  render={({ field, fieldState }) => (
                    <MoneyInput
                      id={`debt-pay-amount-${debt.id}`}
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      max={remaining}
                      helperAmount
                      error={fieldState.error?.message}
                    />
                  )}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`debt-pay-account-${debt.id}`}>
                  حساب پرداخت
                </Label>
                <Controller
                  control={form.control}
                  name="accountId"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        id={`debt-pay-account-${debt.id}`}
                        aria-label="حساب پرداخت"
                      >
                        <SelectValue placeholder="حساب را انتخاب کنید" />
                      </SelectTrigger>
                      <SelectContent>
                        {available.map((account) => (
                          <SelectItem key={account.id} value={account.id}>
                            {account.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
              <div className="space-y-2">
                <Label>تاریخ پرداخت</Label>
                <Controller
                  control={form.control}
                  name="date"
                  render={({ field, fieldState }) => (
                    <JalaliDatePicker
                      id={`debt-pay-date-${debt.id}`}
                      value={field.value}
                      onChange={(value) => field.onChange(value ?? "")}
                      label="تاریخ پرداخت بدهی"
                      error={fieldState.error?.message}
                    />
                  )}
                />
              </div>
              {error && (
                <p role="alert" className="text-danger text-caption">
                  {error}
                </p>
              )}
              <DialogFooter>
                <Button
                  type="submit"
                  className="min-h-10"
                  disabled={form.formState.isSubmitting}
                >
                  {form.formState.isSubmitting
                    ? "در حال ثبت…"
                    : debt.direction === "i_owe"
                      ? "ثبت پرداخت"
                      : "ثبت دریافت"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

const chargeSchema = z.object({
  type: z.enum(["interest", "fee", "adjustment"]),
  amount: integerAmountSchema({
    requiredMessage: "مبلغ را وارد کنید.",
    positiveMessage: "مبلغ باید بیشتر از صفر باشد.",
  }),
  date: z.string().refine(isIsoDate, "تاریخ را انتخاب کنید."),
  note: z.string().max(2000),
});
type ChargeForm = z.input<typeof chargeSchema>;
export function DebtChargeDialog({
  debt,
  today,
}: {
  debt: Debt;
  today: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const form = useForm<ChargeForm>({
    resolver: zodResolver(chargeSchema),
    defaultValues: {
      type: "interest",
      amount: undefined,
      date: today,
      note: "",
    },
  });
  async function submit(values: ChargeForm) {
    if (values.amount === undefined) return;
    const result = await addDebtChargeAction({
      debtId: debt.id,
      chargeType: values.type,
      amountMinor: BigInt(values.amount as number | bigint).toString(),
      chargedOn: values.date,
      note: values.note.trim() || null,
    });
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.refresh();
    setOpen(false);
    form.reset({ type: "interest", amount: undefined, date: today, note: "" });
  }
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className="min-h-10"
        onClick={() => setOpen(true)}
      >
        <Plus className="me-1 size-4" />
        ثبت افزایش
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>ثبت افزایش بدهی</DialogTitle>
            <DialogDescription>
              این ثبت دستی فقط ماندهٔ بدهی را تغییر می‌دهد و تراکنش حساب نیست.
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={form.handleSubmit(submit)}>
            <div className="space-y-2">
              <Label htmlFor={`charge-type-${debt.id}`}>نوع</Label>
              <Controller
                control={form.control}
                name="type"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id={`charge-type-${debt.id}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="interest">
                        بهرهٔ ثبت‌شدهٔ دستی
                      </SelectItem>
                      <SelectItem value="fee">کارمزد</SelectItem>
                      <SelectItem value="adjustment">تعدیل</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <div className="space-y-2">
              <Label>مبلغ (تومان)</Label>
              <Controller
                control={form.control}
                name="amount"
                render={({ field, fieldState }) => (
                  <MoneyInput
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
              <Label>تاریخ</Label>
              <Controller
                control={form.control}
                name="date"
                render={({ field, fieldState }) => (
                  <JalaliDatePicker
                    value={field.value}
                    onChange={(value) => field.onChange(value ?? "")}
                    label="تاریخ افزایش بدهی"
                    error={fieldState.error?.message}
                  />
                )}
              />
            </div>
            <div className="space-y-2">
              <Label>یادداشت (اختیاری)</Label>
              <Textarea maxLength={2000} {...form.register("note")} />
            </div>
            {error && (
              <p role="alert" className="text-danger text-caption">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button
                type="submit"
                className="min-h-10"
                disabled={form.formState.isSubmitting}
              >
                ثبت افزایش
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function DebtReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  onConfirm: (
    reason: string | null,
  ) => Promise<{ ok: boolean; message?: string }>;
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function confirmOperation() {
    setPending(true);
    setError("");
    const result = await onConfirm(reason.trim() || null);
    setPending(false);
    if (!result.ok) {
      setError(result.message ?? "عملیات انجام نشد.");
      return;
    }
    router.refresh();
    setReason("");
    onOpenChange(false);
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="debt-reason">دلیل (اختیاری)</Label>
          <Textarea
            id="debt-reason"
            value={reason}
            maxLength={500}
            onChange={(event) => setReason(event.target.value)}
          />
          {error && (
            <p role="alert" className="text-danger text-caption">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button
            className="min-h-10"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            انصراف
          </Button>
          <Button
            className="min-h-10"
            disabled={pending}
            onClick={confirmOperation}
          >
            {pending ? "در حال انجام…" : "تأیید"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export const debtChargeTypeLabels: Record<DebtChargeType, string> = {
  interest: "بهرهٔ دستی",
  fee: "کارمزد",
  adjustment: "تعدیل",
};
