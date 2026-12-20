"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { toast } from "sonner";
import { createTransactionAction } from "@/app/actions/ledger";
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
import type { Account } from "@/features/accounts/types";
import type { Category } from "@/features/categories/types";
import { JalaliDatePicker, MoneyInput } from "@/components/dara";
import { isIsoDate } from "@/lib/format/jalali-date";
import { integerAmountSchema } from "@/lib/validation/amount";
import { useIdempotencyKey } from "@/lib/idempotency/use-idempotency-key";

const transactionFormSchema = z.object({
  description: z.string().trim().min(2, "شرح کوتاه‌تری وارد کنید."),
  type: z.enum(["income", "expense"]),
  amount: integerAmountSchema({
    requiredMessage: "مبلغ را وارد کنید.",
    positiveMessage: "مبلغ باید بیشتر از صفر باشد.",
  }),
  date: z.string().refine(isIsoDate, "تاریخ تراکنش را انتخاب کنید."),
  categoryId: z.string().min(1, "دسته‌بندی را انتخاب کنید."),
  accountId: z.string().min(1, "حساب را انتخاب کنید."),
});

type TransactionFormValues = z.infer<typeof transactionFormSchema>;

// Validates the form in the browser; the server action repeats every boundary check.
export function NewTransactionDialog({
  accounts,
  categories,
  isMockData = false,
  openOnMount = false,
}: {
  accounts: Account[];
  categories: Category[];
  isMockData?: boolean;
  openOnMount?: boolean;
}) {
  const [open, setOpen] = useState(openOnMount);

  function setDialogOpen(next: boolean) {
    setOpen(next);
    if (!next && openOnMount && typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("quick");
      window.history.replaceState(null, "", url);
    }
  }
  const requestKey = useIdempotencyKey();
  const form = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: {
      description: "",
      type: "expense",
      amount: undefined,
      date: "",
      categoryId: "",
      accountId: "",
    },
  });
  const type = useWatch({ control: form.control, name: "type" });
  const visibleCategories = categories.filter(
    (category) => category.type === type,
  );

  const onSubmit = form.handleSubmit(async (values) => {
    if (isMockData) {
      toast.info("دادهٔ نمایشی: تراکنش ذخیره نشد.");
      form.reset();
      return;
    }
    if (values.amount === undefined) return;
    const request = {
      ...values,
      amountMinor: String(BigInt(values.amount)),
      description: values.description || null,
    };
    try {
      const result = await createTransactionAction({
        ...request,
        idempotencyKey: requestKey.keyFor(request),
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      requestKey.reset();
      toast.success("تراکنش ثبت شد.");
      form.reset();
      setDialogOpen(false);
    } catch {
      toast.error("نتیجه تراکنش مشخص نشد؛ با همان اطلاعات دوباره تلاش کنید.");
    }
  });

  return (
    <Dialog open={open} onOpenChange={setDialogOpen}>
      <DialogTrigger asChild>
        <Button type="button">ثبت تراکنش جدید</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>ثبت تراکنش جدید</DialogTitle>
          <DialogDescription>
            {isMockData
              ? "فرم نمونه است؛ با ثبت، اطلاعات ذخیره نمی‌شود."
              : "تراکنش به‌صورت امن در دفتر مالی ثبت می‌شود."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="transaction-description">شرح</Label>
            <Input
              id="transaction-description"
              {...form.register("description")}
            />
            {form.formState.errors.description && (
              <p className="text-caption text-danger" role="alert">
                {form.formState.errors.description.message}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>نوع تراکنش</Label>
              <Controller
                control={form.control}
                name="type"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={(value) => {
                      field.onChange(value);
                      form.setValue("categoryId", "");
                    }}
                  >
                    <SelectTrigger aria-label="نوع تراکنش">
                      <SelectValue placeholder="انتخاب نوع" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="income">درآمد</SelectItem>
                      <SelectItem value="expense">هزینه</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="transaction-amount">مبلغ</Label>
              <Controller
                control={form.control}
                name="amount"
                render={({ field, fieldState, formState }) => (
                  <MoneyInput
                    id="transaction-amount"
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
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>دسته‌بندی</Label>
              <Controller
                control={form.control}
                name="categoryId"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label="دسته‌بندی">
                      <SelectValue placeholder="انتخاب دسته‌بندی" />
                    </SelectTrigger>
                    <SelectContent>
                      {visibleCategories.map((category) => (
                        <SelectItem key={category.id} value={category.id}>
                          {category.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {form.formState.errors.categoryId && (
                <p className="text-caption text-danger" role="alert">
                  {form.formState.errors.categoryId.message}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label>حساب</Label>
              <Controller
                control={form.control}
                name="accountId"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label="حساب">
                      <SelectValue placeholder="انتخاب حساب" />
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
              {form.formState.errors.accountId && (
                <p className="text-caption text-danger" role="alert">
                  {form.formState.errors.accountId.message}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="transaction-date">تاریخ تراکنش</Label>
            <Controller
              control={form.control}
              name="date"
              render={({ field, fieldState, formState }) => (
                <JalaliDatePicker
                  id="transaction-date"
                  value={field.value}
                  onChange={(value) => {
                    if (value) field.onChange(value);
                    field.onBlur();
                  }}
                  label="تاریخ تراکنش"
                  error={
                    fieldState.isTouched || formState.isSubmitted
                      ? fieldState.error?.message
                      : undefined
                  }
                />
              )}
            />
          </div>

          <DialogFooter>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              ثبت نمایشی
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
