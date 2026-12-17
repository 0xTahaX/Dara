"use client";

import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Plus } from "lucide-react";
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
import { JalaliDatePicker, MoneyInput } from "@/components/dara";
import { createAssetAction } from "@/app/actions/assets";
import { useIdempotencyKey } from "@/lib/idempotency/use-idempotency-key";
import { isIsoDate } from "@/lib/format/jalali-date";
import type { AssetCategory } from "./types";

const assetSchema = z.object({
  name: z.string().trim().min(1, "نام دارایی را وارد کنید.").max(120),
  category: z.enum(["crypto", "investment", "gold_fx", "other"]),
  amount: z
    .number()
    .int()
    .refine(Number.isSafeInteger, "مبلغ از محدودهٔ مجاز بیشتر است.")
    .positive("ارزش باید بیشتر از صفر باشد."),
  costBasis: z
    .number()
    .int()
    .refine(Number.isSafeInteger, "مبلغ از محدودهٔ مجاز بیشتر است.")
    .min(0, "بهای تمام‌شده نمی‌تواند منفی باشد."),
  quantity: z
    .string()
    .trim()
    .max(50)
    .refine(
      (value) => value === "" || /^(0|[1-9]\d*)(?:\.\d{1,18})?$/.test(value),
      "مقدار را با حداکثر ۱۸ رقم اعشار وارد کنید.",
    ),
  unit: z.string().trim().max(40),
  date: z.string().refine(isIsoDate, "تاریخ را انتخاب کنید."),
});
export type AssetFormValues = z.infer<typeof assetSchema>;

const categories: Array<{
  value: Exclude<AssetCategory, "cash">;
  label: string;
}> = [
  { value: "crypto", label: "رمزارز" },
  { value: "investment", label: "سرمایه‌گذاری" },
  { value: "gold_fx", label: "طلا و ارز" },
  { value: "other", label: "سایر دارایی‌ها" },
];

export function AssetCreateDialog({
  today,
  isMockData,
}: {
  today: string;
  isMockData: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const idempotency = useIdempotencyKey();
  const form = useForm<AssetFormValues>({
    resolver: zodResolver(assetSchema),
    defaultValues: {
      name: "",
      category: "investment",
      amount: undefined,
      costBasis: 0,
      quantity: "",
      unit: "",
      date: today,
    },
  });
  const submit = form.handleSubmit((values) => {
    const payload = {
      name: values.name.trim(),
      category: values.category,
      amountMinor: String(values.amount),
      costBasisMinor: String(values.costBasis),
      quantity: values.quantity || undefined,
      unit: values.unit || undefined,
      valuedOn: values.date,
    };
    startTransition(async () => {
      const result = await createAssetAction({
        ...payload,
        idempotencyKey: idempotency.keyFor(payload),
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success("دارایی ثبت شد.");
      idempotency.reset();
      form.reset({
        name: "",
        category: "investment",
        amount: undefined,
        costBasis: 0,
        quantity: "",
        unit: "",
        date: today,
      });
      setOpen(false);
    });
  });
  const errors = form.formState.errors;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="me-2 size-4" />
          افزودن دارایی جدید
        </Button>
      </DialogTrigger>
      <DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between gap-3">
            <DialogTitle>افزودن دارایی جدید</DialogTitle>
            {isMockData && <Badge>دادهٔ نمایشی</Badge>}
          </div>
          <DialogDescription>
            {isMockData
              ? "در حالت نمایشی، ثبت واقعی دارایی در دسترس نیست."
              : "ثبت دارایی غیرنقدی و نخستین ارزش‌گذاری آن."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="asset-name">نام دارایی</Label>
            <Input id="asset-name" maxLength={120} {...form.register("name")} />
            {errors.name && (
              <p role="alert" className="text-danger text-caption">
                {errors.name.message}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="asset-category">دسته‌بندی دارایی</Label>
            <Controller
              control={form.control}
              name="category"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger
                    id="asset-category"
                    aria-label="دسته‌بندی دارایی"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((item) => (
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
            <Label htmlFor="asset-amount">ارزش فعلی (تومان)</Label>
            <Controller
              control={form.control}
              name="amount"
              render={({ field, fieldState }) => (
                <MoneyInput
                  id="asset-amount"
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
            <Label htmlFor="asset-cost-basis">بهای تمام‌شده (تومان)</Label>
            <Controller
              control={form.control}
              name="costBasis"
              render={({ field, fieldState }) => (
                <MoneyInput
                  id="asset-cost-basis"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  placeholder="در صورت نامشخص بودن، صفر بگذارید"
                  error={fieldState.error?.message}
                />
              )}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="asset-date">تاریخ ارزش‌گذاری</Label>
            <Controller
              control={form.control}
              name="date"
              render={({ field, fieldState }) => (
                <JalaliDatePicker
                  id="asset-date"
                  value={field.value}
                  onChange={(value) => field.onChange(value ?? "")}
                  label="تاریخ ارزش‌گذاری"
                  error={fieldState.error?.message}
                />
              )}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="asset-quantity">
                مقدار (برای محاسبهٔ ارزش بازار)
              </Label>
              <Input
                id="asset-quantity"
                inputMode="decimal"
                placeholder="مثلاً 2.5"
                {...form.register("quantity")}
              />
              {errors.quantity && (
                <p role="alert" className="text-danger text-caption">
                  {errors.quantity.message}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="asset-unit">واحد</Label>
              <Input
                id="asset-unit"
                maxLength={40}
                placeholder="مثلاً گرم یا عدد"
                {...form.register("unit")}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={pending || isMockData}>
              {pending ? "در حال ثبت…" : "ثبت دارایی"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
