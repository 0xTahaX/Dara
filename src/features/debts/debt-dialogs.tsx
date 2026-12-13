"use client";

import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Plus, ReceiptText } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { JalaliDatePicker, MoneyInput } from "@/components/dara";
import { isIsoDate } from "@/lib/format/jalali-date";
import { validateDebtPayment } from "./selectors";
import type { Debt, DebtDirection, DebtPayment } from "./types";

const amountSchema = z
  .number()
  .int()
  .refine(Number.isSafeInteger, "مبلغ از محدودهٔ مجاز بیشتر است.")
  .positive("مبلغ باید بیشتر از صفر باشد.");
const newDebtSchema = z.object({
  direction: z.enum(["i_owe", "owed_to_me"]),
  counterparty: z.string().trim().min(1, "نام طرف حساب را وارد کنید."),
  totalAmount: amountSchema,
  dueDate: z.string().refine(isIsoDate, "تاریخ سررسید را انتخاب کنید."),
  note: z.string().trim().max(240, "یادداشت باید کوتاه‌تر باشد."),
});
export type DebtFormValues = z.infer<typeof newDebtSchema>;

const directionOptions: Array<{ value: DebtDirection; label: string }> = [
  { value: "i_owe", label: "بدهی من" },
  { value: "owed_to_me", label: "طلب من" },
];

// Collects a validated sample debt without changing mock records.
export function DebtCreateDialog({
  onPreview,
}: {
  onPreview?: (values: DebtFormValues) => void;
}) {
  const [open, setOpen] = useState(false);
  const form = useForm<DebtFormValues>({
    resolver: zodResolver(newDebtSchema),
    defaultValues: {
      direction: "i_owe",
      counterparty: "",
      totalAmount: undefined,
      dueDate: "",
      note: "",
    },
  });
  const submit = form.handleSubmit((values) => {
    onPreview?.(values);
    toast.info("نمایشی: ذخیره نشد", {
      description: "این بدهی یا طلب در نسخهٔ نمونه ذخیره نمی‌شود.",
    });
    form.reset();
    setOpen(false);
  });
  const errors = form.formState.errors;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="me-2 size-4" />
          افزودن بدهی/طلب
        </Button>
      </DialogTrigger>
      <DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between gap-3">
            <DialogTitle>افزودن بدهی/طلب</DialogTitle>
            <Badge variant="info">داده نمایشی</Badge>
          </div>
          <DialogDescription>
            مدل سادهٔ نمایشی؛ ثبت اطلاعات روی حساب‌ها اثری ندارد.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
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
                    {directionOptions.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="debt-counterparty">طرف حساب</Label>
            <Input id="debt-counterparty" {...form.register("counterparty")} />
            {errors.counterparty && (
              <p role="alert" className="text-danger text-caption">
                {errors.counterparty.message}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="debt-total">مبلغ کل (تومان)</Label>
            <Controller
              control={form.control}
              name="totalAmount"
              render={({ field, fieldState }) => (
                <MoneyInput
                  id="debt-total"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  placeholder="مبلغ را وارد کنید"
                  error={fieldState.error?.message}
                />
              )}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="debt-due-date">تاریخ سررسید</Label>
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
          <div className="space-y-2">
            <Label htmlFor="debt-note">یادداشت (اختیاری)</Label>
            <Textarea id="debt-note" {...form.register("note")} />
          </div>
          <DialogFooter>
            <Button type="submit">ثبت نمایشی</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const paymentBaseSchema = z.object({
  amount: z
    .number()
    .int()
    .refine(Number.isSafeInteger, "مبلغ از محدودهٔ مجاز بیشتر است.")
    .positive("مبلغ پرداخت باید بیشتر از صفر باشد."),
  date: z.string().refine(isIsoDate, "تاریخ پرداخت را انتخاب کنید."),
});
export type DebtPaymentFormValues = z.infer<typeof paymentBaseSchema>;

// Shows the remaining cap and rejects zero, overpay, or settled-debt payments.
export function DebtPaymentDialog({
  debt,
  payments,
  remaining,
  onPreview,
}: {
  debt: Debt;
  payments: DebtPayment[];
  remaining: number;
  onPreview?: (values: DebtPaymentFormValues) => void;
}) {
  const [open, setOpen] = useState(false);
  const schema = paymentBaseSchema.superRefine((values, context) => {
    const message = validateDebtPayment(debt, payments, values.amount);
    if (message)
      context.addIssue({ code: "custom", path: ["amount"], message });
  });
  const form = useForm<DebtPaymentFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { amount: undefined, date: "" },
  });
  const submit = form.handleSubmit((values) => {
    onPreview?.(values);
    toast.info("نمایشی: ذخیره نشد", {
      description: "پرداخت در تاریخچهٔ نمونه ثبت نمی‌شود.",
    });
    form.reset();
    setOpen(false);
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={remaining === 0}
        >
          <ReceiptText className="me-2 size-4" />
          ثبت پرداخت
        </Button>
      </DialogTrigger>
      <DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between gap-3">
            <DialogTitle>ثبت پرداخت برای {debt.counterparty}</DialogTitle>
            <Badge variant="info">داده نمایشی</Badge>
          </div>
          <DialogDescription>
            ماندهٔ قابل پرداخت:{" "}
            <bdi dir="rtl">{remaining.toLocaleString("fa-IR")} تومان</bdi>
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor={`payment-amount-${debt.id}`}>
              مبلغ پرداخت (تومان)
            </Label>
            <Controller
              control={form.control}
              name="amount"
              render={({ field, fieldState }) => (
                <MoneyInput
                  id={`payment-amount-${debt.id}`}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  placeholder="مبلغ را وارد کنید"
                  max={remaining}
                  error={fieldState.error?.message}
                />
              )}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`payment-date-${debt.id}`}>تاریخ پرداخت</Label>
            <Controller
              control={form.control}
              name="date"
              render={({ field, fieldState }) => (
                <JalaliDatePicker
                  id={`payment-date-${debt.id}`}
                  value={field.value}
                  onChange={(value) => field.onChange(value ?? "")}
                  label="تاریخ پرداخت"
                  error={fieldState.error?.message}
                />
              )}
            />
          </div>
          <DialogFooter>
            <Button type="submit">ثبت پرداخت نمایشی</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
