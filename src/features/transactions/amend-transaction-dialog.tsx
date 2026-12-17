"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { amendTransactionAction } from "@/app/actions/ledger";
import { JalaliDatePicker, MoneyInput } from "@/components/dara";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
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
import type {
  Transaction,
  TransactionType,
} from "@/features/transactions/types";
import { isIsoDate } from "@/lib/format/jalali-date";
import { useIdempotencyKey } from "@/lib/idempotency/use-idempotency-key";
import { integerAmountSchema } from "@/lib/validation/amount";

const formSchema = z
  .object({
    type: z.enum(["income", "expense", "transfer"]),
    description: z
      .string()
      .trim()
      .min(2, "شرح دست‌کم باید ۲ نویسه باشد.")
      .max(1000),
    amount: integerAmountSchema({
      requiredMessage: "مبلغ را وارد کنید.",
      positiveMessage: "مبلغ باید بیشتر از صفر باشد.",
    }),
    date: z.string().refine(isIsoDate, "تاریخ تراکنش را انتخاب کنید."),
    categoryId: z.string(),
    accountId: z.string(),
    fromAccountId: z.string(),
    toAccountId: z.string(),
    voidReason: z.string().trim().min(1).max(500),
  })
  .superRefine((value, context) => {
    const valid =
      value.type === "transfer"
        ? Boolean(value.fromAccountId && value.toAccountId) &&
          value.fromAccountId !== value.toAccountId &&
          !value.accountId &&
          value.categoryId === "none"
        : Boolean(value.accountId) &&
          !value.fromAccountId &&
          !value.toAccountId &&
          (value.categoryId === "none" || Boolean(value.categoryId));
    if (!valid)
      context.addIssue({
        code: "custom",
        path: ["type"],
        message: "حساب‌ها و دسته‌بندی را دوباره بررسی کنید.",
      });
  });

type FormValues = z.infer<typeof formSchema>;

export function AmendTransactionDialog({
  transaction,
  accounts,
  categories,
  open,
  onOpenChange,
}: {
  transaction: Transaction;
  accounts: Account[];
  categories: Category[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const requestKey = useIdempotencyKey();
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      type: transaction.type,
      description: transaction.description,
      amount: transaction.amount.amount,
      date: transaction.date.slice(0, 10),
      categoryId:
        transaction.type === "transfer"
          ? "none"
          : (transaction.categoryId ?? "none"),
      accountId: transaction.type === "transfer" ? "" : transaction.accountId,
      fromAccountId:
        transaction.type === "transfer" ? transaction.fromAccountId : "",
      toAccountId:
        transaction.type === "transfer" ? transaction.toAccountId : "",
      voidReason: "اصلاح اطلاعات تراکنش",
    },
  });
  const type = useWatch({ control: form.control, name: "type" });
  const visibleCategories = categories.filter(
    (category) => category.type === type,
  );

  const onSubmit = form.handleSubmit(async (values) => {
    if (values.amount === undefined) return;
    const request = {
      transactionId: transaction.id,
      type: values.type as TransactionType,
      date: values.date,
      amountMinor: String(BigInt(values.amount)),
      accountId: values.type === "transfer" ? null : values.accountId,
      categoryId:
        values.type === "transfer" || values.categoryId === "none"
          ? null
          : values.categoryId,
      fromAccountId: values.type === "transfer" ? values.fromAccountId : null,
      toAccountId: values.type === "transfer" ? values.toAccountId : null,
      description: values.description || null,
      voidReason: values.voidReason,
    };
    try {
      const result = await amendTransactionAction({
        ...request,
        idempotencyKey: requestKey.keyFor(request),
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      requestKey.reset();
      toast.success("تراکنش اصلاح و سابقهٔ قبلی نگه‌داری شد.");
      onOpenChange(false);
      router.refresh();
    } catch {
      toast.error("نتیجهٔ اصلاح مشخص نشد؛ با همان اطلاعات دوباره تلاش کنید.");
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>ویرایش تراکنش</DialogTitle>
          <DialogDescription>
            تراکنش قبلی به‌صورت برگشت‌ناپذیر باطل و نسخهٔ تازه در یک عملیات ثبت
            می‌شود؛ سابقهٔ مالی حذف نخواهد شد.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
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
                      form.setValue("categoryId", "none");
                      form.setValue("accountId", "");
                      form.setValue("fromAccountId", "");
                      form.setValue("toAccountId", "");
                    }}
                  >
                    <SelectTrigger aria-label="نوع تراکنش">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="income">درآمد</SelectItem>
                      <SelectItem value="expense">هزینه</SelectItem>
                      <SelectItem value="transfer">انتقال</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="amend-amount">مبلغ</Label>
              <Controller
                control={form.control}
                name="amount"
                render={({ field, fieldState, formState }) => (
                  <MoneyInput
                    id="amend-amount"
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

          <div className="space-y-2">
            <Label htmlFor="amend-description">شرح</Label>
            <Input
              id="amend-description"
              maxLength={1000}
              {...form.register("description")}
            />
          </div>

          {type === "transfer" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {(["fromAccountId", "toAccountId"] as const).map(
                (fieldName, index) => (
                  <div key={fieldName} className="space-y-2">
                    <Label>{index === 0 ? "حساب مبدأ" : "حساب مقصد"}</Label>
                    <Controller
                      control={form.control}
                      name={fieldName}
                      render={({ field }) => (
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger
                            aria-label={index === 0 ? "حساب مبدأ" : "حساب مقصد"}
                          >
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
                  </div>
                ),
              )}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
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
              </div>
              <div className="space-y-2">
                <Label>دسته‌بندی</Label>
                <Controller
                  control={form.control}
                  name="categoryId"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger aria-label="دسته‌بندی">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">بدون دسته‌بندی</SelectItem>
                        {visibleCategories.map((category) => (
                          <SelectItem key={category.id} value={category.id}>
                            {category.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="amend-date">تاریخ تراکنش</Label>
            <Controller
              control={form.control}
              name="date"
              render={({ field, fieldState, formState }) => (
                <JalaliDatePicker
                  id="amend-date"
                  value={field.value}
                  onChange={(value) => value && field.onChange(value)}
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

          <div className="space-y-2">
            <Label htmlFor="amend-reason">دلیل اصلاح سابقه</Label>
            <Input
              id="amend-reason"
              maxLength={500}
              {...form.register("voidReason")}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              انصراف
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "در حال ثبت…" : "ثبت اصلاح"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
