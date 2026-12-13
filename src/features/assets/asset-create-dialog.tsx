"use client";

import { useState } from "react";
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
import { isIsoDate } from "@/lib/format/jalali-date";
import type { AssetCategory } from "./types";

const assetSchema = z.object({
  name: z.string().trim().min(1, "نام دارایی را وارد کنید."),
  category: z.enum(["cash", "crypto", "investment", "gold_fx", "other"]),
  amount: z
    .number()
    .int()
    .refine(Number.isSafeInteger, "مبلغ از محدودهٔ مجاز بیشتر است.")
    .positive("مبلغ باید بیشتر از صفر باشد."),
  date: z.string().refine(isIsoDate, "تاریخ را انتخاب کنید."),
});
export type AssetFormValues = z.infer<typeof assetSchema>;

const categories: Array<{ value: AssetCategory; label: string }> = [
  { value: "cash", label: "وجه نقد و حساب‌ها" },
  { value: "crypto", label: "رمزارز" },
  { value: "investment", label: "سرمایه‌گذاری" },
  { value: "gold_fx", label: "طلا و ارز" },
  { value: "other", label: "سایر دارایی‌ها" },
];

// Collects a valid sample asset without persisting it.
export function AssetCreateDialog({
  onPreview,
}: {
  onPreview?: (values: AssetFormValues) => void;
}) {
  const [open, setOpen] = useState(false);
  const form = useForm<AssetFormValues>({
    resolver: zodResolver(assetSchema),
    defaultValues: {
      name: "",
      category: "investment",
      amount: undefined,
      date: "",
    },
  });
  const submit = form.handleSubmit((values) => {
    onPreview?.(values);
    toast.info("نمایشی: ذخیره نشد", {
      description: "دارایی در این نسخه ذخیره نمی‌شود.",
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
          افزودن دارایی جدید
        </Button>
      </DialogTrigger>
      <DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between gap-3">
            <DialogTitle>افزودن دارایی جدید</DialogTitle>
            <Badge>داده نمایشی</Badge>
          </div>
          <DialogDescription>
            این فرم فقط برای پیش‌نمایش است و اطلاعاتی ذخیره نمی‌کند.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="asset-name">نام دارایی</Label>
            <Input id="asset-name" {...form.register("name")} />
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
            <Label htmlFor="asset-amount">ارزش نمونه (تومان)</Label>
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
            <Label htmlFor="asset-date">تاریخ ثبت</Label>
            <Controller
              control={form.control}
              name="date"
              render={({ field, fieldState }) => (
                <JalaliDatePicker
                  id="asset-date"
                  value={field.value}
                  onChange={(value) => field.onChange(value ?? "")}
                  label="تاریخ ثبت"
                  error={fieldState.error?.message}
                />
              )}
            />
          </div>
          <DialogFooter>
            <Button type="submit">ثبت نمایشی</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
