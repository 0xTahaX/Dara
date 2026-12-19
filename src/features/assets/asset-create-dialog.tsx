"use client";

import { useEffect, useId, useMemo, useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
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
import { JalaliDatePicker, MoneyInput } from "@/components/dara";
import {
  createAssetAction,
  setAssetMarketSymbolAction,
} from "@/app/actions/assets";
import { useIdempotencyKey } from "@/lib/idempotency/use-idempotency-key";
import { isIsoDate } from "@/lib/format/jalali-date";
import { getCurrentIsoTimestamp } from "@/lib/format/today";
import { formatNumberFa } from "@/lib/format/numbers";
import {
  formatMarketFetchedAt,
  getMarketQuote,
} from "@/lib/market-data/market-link";
import { isFreshNerkhsanjQuote, USD_IRT_SYMBOL } from "./usd-equivalent";
import { UsdEquivalentLine } from "./usd-equivalent-display";
import { calculateAssetValueFromQuote } from "./asset-pricing";
import {
  MANUAL_ASSET_OPTION_ID,
  PROVIDER_ASSET_OPTIONS,
  searchAssetOptions,
} from "./asset-picker";
import type { ProviderAssetOption } from "./asset-picker";
import type { AssetCategory } from "./types";
import type {
  MarketQuote,
  ProviderMarketSnapshot,
} from "@/lib/market-data/types";

const categories: Array<{
  value: Exclude<AssetCategory, "cash">;
  label: string;
}> = [
  { value: "crypto", label: "رمزارز" },
  { value: "investment", label: "سرمایه‌گذاری" },
  { value: "gold_fx", label: "ارز، طلا و سکه" },
  { value: "other", label: "سایر دارایی‌ها" },
];

function safeInteger(value: number | bigint | undefined) {
  if (typeof value === "bigint") return value;
  return value !== undefined && Number.isSafeInteger(value)
    ? BigInt(value)
    : null;
}

function isSafePositiveAmount(value: number | bigint | undefined) {
  const amount = safeInteger(value);
  return amount !== null && amount > 0n;
}

function isSafeNonnegativeAmount(value: number | bigint | undefined) {
  const amount = safeInteger(value);
  return amount === null ? value === undefined : amount >= 0n;
}

const assetSchema = z.object({
  name: z.string().trim().min(1, "نام دارایی را وارد کنید.").max(120),
  category: z.enum(["crypto", "investment", "gold_fx", "other"]),
  amount: z
    .union([z.number(), z.bigint()])
    .refine(isSafePositiveAmount, "ارزش باید مثبت و در محدودهٔ مجاز باشد.")
    .optional(),
  costBasis: z
    .union([z.number(), z.bigint()])
    .optional()
    .refine(isSafeNonnegativeAmount, "مبلغ خرید از محدودهٔ مجاز بیشتر است.")
    .optional(),
  quantity: z
    .string()
    .trim()
    .max(50)
    .refine(
      (value) =>
        value === "" ||
        (/^(0|[1-9]\d*)(?:\.\d{1,18})?$/.test(value) &&
          BigInt(value.replace(".", "")) > 0n),
      "مقدار باید مثبت و با حداکثر ۱۸ رقم اعشار باشد.",
    ),
  unit: z.string().trim().max(40),
  note: z.string().max(2000),
  date: z.string().refine(isIsoDate, "تاریخ را انتخاب کنید."),
});
type AssetFormValues = z.infer<typeof assetSchema>;

function normalizeQuantity(value: unknown) {
  if (typeof value !== "string") return value;
  const digits = "۰۱۲۳۴۵۶۷۸۹";
  return value
    .replace(/[۰-۹٠-٩]/g, (digit) => {
      const code = digit.charCodeAt(0);
      return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
    })
    .replace(/[٫،]/g, ".")
    .replace(/[٬,\s]/g, "")
    .replace(/[۰-۹]/g, (digit) => String(digits.indexOf(digit)));
}

function optionTitle(option: ProviderAssetOption) {
  return option.live
    ? option.name
    : `${option.name} · ${option.id.split("-").at(-1)?.toUpperCase()}`;
}

export function AssetCreateDialog({
  today,
  isMockData,
  marketLinksAvailable = false,
  marketQuotes = [],
  marketProvider,
  marketNow = getCurrentIsoTimestamp(),
  usdDisplay = true,
}: {
  today: string;
  isMockData: boolean;
  marketLinksAvailable?: boolean;
  marketQuotes?: MarketQuote[];
  marketProvider?: ProviderMarketSnapshot;
  marketNow?: string;
  usdDisplay?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [selectedId, setSelectedId] = useState("");
  const [comboboxOpen, setComboboxOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const id = useId().replaceAll(":", "");
  const idempotency = useIdempotencyKey();
  const form = useForm<AssetFormValues>({
    resolver: zodResolver(assetSchema),
    defaultValues: {
      name: "",
      category: "investment",
      amount: undefined,
      costBasis: undefined,
      quantity: "",
      unit: "",
      note: "",
      date: today,
    },
  });

  const selectedOption = PROVIDER_ASSET_OPTIONS.find(
    (item) => item.id === selectedId,
  );
  const filteredOptions = useMemo(() => searchAssetOptions(query), [query]);
  const groupedOptions = useMemo(() => {
    const groups = ["ارز", "طلا و سکه", "نقره", "رمزارز"] as const;
    return groups
      .map((group) => ({
        group,
        options: filteredOptions.filter((item) => item.group === group),
      }))
      .filter((item) => item.options.length > 0);
  }, [filteredOptions]);
  const flatOptions = groupedOptions.flatMap((group) => group.options);
  const quantity = useWatch({ control: form.control, name: "quantity" });
  const amount = useWatch({ control: form.control, name: "amount" });
  const selectedQuote = selectedOption?.live
    ? getMarketQuote(marketQuotes, selectedOption.symbol)
    : undefined;
  const selectedQuoteFresh = isFreshNerkhsanjQuote(
    selectedQuote,
    marketProvider,
    marketNow,
  );
  const dollarQuote = getMarketQuote(marketQuotes, USD_IRT_SYMBOL);
  const amountBigint = amount === undefined ? undefined : BigInt(amount);

  useEffect(() => {
    if (
      !selectedOption?.live ||
      !selectedQuoteFresh ||
      !selectedQuote ||
      !quantity
    )
      return;
    const calculated = calculateAssetValueFromQuote(
      selectedQuote.price,
      quantity,
    );
    if (!calculated?.ok) return;
    if (calculated.value.amount > BigInt(Number.MAX_SAFE_INTEGER)) {
      form.setError("amount", {
        type: "validate",
        message:
          "ارزش از محدودهٔ دقیق ورود این نسخه بیشتر است؛ ارزش را دستی وارد کنید.",
      });
      return;
    }
    form.clearErrors("amount");
    form.setValue("amount", Number(calculated.value.amount), {
      shouldDirty: true,
      shouldValidate: true,
    });
  }, [form, quantity, selectedOption, selectedQuote, selectedQuoteFresh]);

  function resetForm() {
    form.reset({
      name: "",
      category: "investment",
      amount: undefined,
      costBasis: undefined,
      quantity: "",
      unit: "",
      note: "",
      date: today,
    });
    setSelectedId("");
    setQuery("");
    setComboboxOpen(false);
    idempotency.reset();
  }

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) resetForm();
  }

  function chooseOption(optionId: string) {
    setSelectedId(optionId);
    setQuery("");
    setComboboxOpen(false);
    form.clearErrors();
    if (optionId === MANUAL_ASSET_OPTION_ID) {
      form.setValue("name", "");
      form.setValue("category", "other");
      form.setValue("unit", "");
      form.setValue("quantity", "");
      form.setValue("amount", undefined);
      return;
    }
    const option = PROVIDER_ASSET_OPTIONS.find((item) => item.id === optionId);
    if (!option) return;
    form.setValue("name", option.name);
    form.setValue("category", option.category);
    form.setValue("unit", option.unit);
    form.setValue("quantity", "");
    form.setValue("amount", undefined);
  }

  function handleComboboxKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, flatOptions.length));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      chooseOption(flatOptions[activeIndex]?.id ?? MANUAL_ASSET_OPTION_ID);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setComboboxOpen(false);
    }
  }

  const submit = form.handleSubmit((values) => {
    if (selectedOption?.live && !values.quantity) {
      form.setError("quantity", {
        type: "validate",
        message: "برای دارایی نرخ‌دار، مقدار را وارد کنید.",
      });
      return;
    }
    const payload = {
      name: values.name.trim(),
      category: values.category,
      amountMinor: String(values.amount),
      costBasisMinor: String(values.costBasis ?? 0),
      quantity: values.quantity || undefined,
      unit: selectedOption ? selectedOption.unit : values.unit || undefined,
      note: values.note.trim() || undefined,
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
      idempotency.reset();
      if (selectedOption?.live && marketLinksAvailable && !isMockData) {
        try {
          const linked = await setAssetMarketSymbolAction({
            assetId: result.id,
            currencyCode: "IRT",
            marketSymbol: selectedOption.symbol,
          });
          if (!linked.ok) {
            toast.warning(
              "دارایی ثبت شد، اما اتصال نرخ ذخیره نشد؛ بعداً از منوی دارایی می‌توانید نرخ را وصل کنید.",
            );
          } else {
            toast.success("دارایی و اتصال نرخ ثبت شدند.");
          }
        } catch {
          toast.warning(
            "دارایی ثبت شد، اما اتصال نرخ به‌دلیل خطای ارتباط ذخیره نشد؛ بعداً از منوی دارایی می‌توانید نرخ را وصل کنید.",
          );
        }
      } else if (selectedOption && !selectedOption.live) {
        toast.success("دارایی ثبت شد؛ اتصال نرخ رمزارز هنوز فعال نیست.");
      } else if (selectedOption?.live && !marketLinksAvailable) {
        toast.warning(
          "دارایی ثبت شد، اما اتصال نرخ ذخیره نشد؛ بعداً از منوی دارایی می‌توانید نرخ را وصل کنید.",
        );
      } else {
        toast.success("دارایی ثبت شد.");
      }
      resetForm();
      setOpen(false);
    });
  });

  const errors = form.formState.errors;
  const selectedLabel = selectedOption
    ? optionTitle(selectedOption)
    : selectedId === MANUAL_ASSET_OPTION_ID
      ? "دارایی دستی (بدون نرخ)"
      : "انتخاب دارایی از فهرست نرخ‌ها";

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetTrigger asChild>
        <Button>
          <Plus className="me-2 size-4" aria-hidden="true" />
          افزودن دارایی جدید
        </Button>
      </SheetTrigger>
      <SheetContent
        side="bottom"
        aria-labelledby="asset-create-title"
        className="bg-popover top-auto max-h-[92dvh] w-full overflow-hidden rounded-t-3xl rounded-b-none border-x-0 border-t border-b-0 p-0 sm:start-1/2 sm:end-auto sm:top-1/2 sm:bottom-auto sm:w-[min(42rem,calc(100vw-2rem))] sm:translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border"
      >
        <div className="border-border shrink-0 border-b px-5 py-4 pe-12">
          <SheetTitle id="asset-create-title" className="text-start">
            افزودن دارایی جدید
          </SheetTitle>
          <p className="text-caption text-muted-foreground mt-1">
            {isMockData
              ? "دادهٔ نمایشی؛ ثبت واقعی در محیط آزمایشی انجام نمی‌شود."
              : "ارزش به تومان ثبت می‌شود و فقط پس از تأیید شما ذخیره خواهد شد."}
          </p>
          {isMockData && <Badge className="mt-2">دادهٔ نمایشی</Badge>}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <form id="asset-create-form" onSubmit={submit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor={`asset-picker-${id}`}>
                نوع دارایی / نماد نرخ
              </Label>
              <div className="relative">
                <Button
                  id={`asset-picker-${id}`}
                  type="button"
                  variant="outline"
                  role="combobox"
                  aria-label="انتخاب دارایی از فهرست نرخ‌ها"
                  aria-expanded={comboboxOpen}
                  aria-controls={`asset-picker-list-${id}`}
                  className="h-11 w-full justify-between text-start"
                  onClick={() => setComboboxOpen((value) => !value)}
                >
                  <span className="min-w-0 truncate">{selectedLabel}</span>
                  <span aria-hidden="true">⌄</span>
                </Button>
                {comboboxOpen && (
                  <div
                    id={`asset-picker-list-${id}`}
                    className="border-border bg-popover absolute inset-x-0 top-[calc(100%+0.35rem)] z-50 rounded-xl border p-2 shadow-2xl"
                  >
                    <Input
                      autoFocus
                      role="searchbox"
                      aria-label="جستجوی دارایی با نام فارسی یا نماد انگلیسی"
                      placeholder="مثلاً دلار، USD، طلا یا gold"
                      value={query}
                      onChange={(event) => {
                        setQuery(event.target.value);
                        setActiveIndex(0);
                      }}
                      onKeyDown={handleComboboxKeyDown}
                    />
                    <div
                      className="mt-2 max-h-56 overflow-y-auto"
                      role="listbox"
                      aria-label="دارایی‌های قابل انتخاب"
                    >
                      {groupedOptions.map(({ group, options }) => (
                        <div key={group}>
                          <p className="text-caption text-muted-foreground px-3 pt-2 pb-1 font-semibold">
                            {group}
                          </p>
                          {options.map((option) => {
                            const optionIndex = flatOptions.findIndex(
                              (item) => item.id === option.id,
                            );
                            const isActive = activeIndex === optionIndex;
                            return (
                              <button
                                id={`asset-option-${id}-${optionIndex}`}
                                key={option.id}
                                type="button"
                                role="option"
                                aria-selected={selectedId === option.id}
                                className={`flex min-h-10 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-start text-sm ${isActive ? "bg-accent text-accent-foreground" : "hover:bg-muted"}`}
                                onMouseEnter={() => setActiveIndex(optionIndex)}
                                onClick={() => chooseOption(option.id)}
                              >
                                <span className="min-w-0 truncate">
                                  {optionTitle(option)}
                                </span>
                                <span
                                  className="text-muted-foreground shrink-0 text-xs"
                                  dir="ltr"
                                >
                                  {option.live
                                    ? option.symbol.split(":").at(-1)
                                    : `${option.symbol.split(":").at(-1)} · دستی`}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ))}
                      {flatOptions.length === 0 && (
                        <p className="text-caption text-muted-foreground px-3 py-3">
                          موردی با این جستجو پیدا نشد.
                        </p>
                      )}
                      <button
                        type="button"
                        role="option"
                        aria-selected={selectedId === MANUAL_ASSET_OPTION_ID}
                        className={`mt-1 flex min-h-10 w-full items-center rounded-lg px-3 py-2 text-start text-sm ${activeIndex === flatOptions.length ? "bg-accent text-accent-foreground" : "hover:bg-muted"}`}
                        onMouseEnter={() => setActiveIndex(flatOptions.length)}
                        onClick={() => chooseOption(MANUAL_ASSET_OPTION_ID)}
                      >
                        دارایی دستی (بدون نرخ)
                      </button>
                    </div>
                  </div>
                )}
              </div>
              {selectedOption?.live && !marketLinksAvailable && (
                <p role="status" className="text-caption text-warning">
                  نماد نرخ تا زمان آماده‌بودن اتصال پایگاه داده، پس از ثبت
                  دارایی ذخیره نمی‌شود.
                </p>
              )}
              {selectedOption && !selectedOption.live && (
                <p role="status" className="text-caption text-warning">
                  نرخ زندهٔ رمزارز هنوز به دارایی‌ها متصل نیست؛ این مورد فعلاً
                  دستی ثبت می‌شود.
                </p>
              )}
            </div>

            {(selectedId === MANUAL_ASSET_OPTION_ID || !selectedId) && (
              <div className="space-y-2">
                <Label htmlFor="asset-name">نام دارایی</Label>
                <Input
                  id="asset-name"
                  maxLength={120}
                  {...form.register("name")}
                />
                {errors.name && (
                  <p role="alert" className="text-danger text-caption">
                    {errors.name.message}
                  </p>
                )}
              </div>
            )}

            {(selectedId === MANUAL_ASSET_OPTION_ID || !selectedId) && (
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
                        className="min-h-10"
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
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="asset-quantity">
                  مقدار{selectedOption?.live ? " (اجباری)" : " (اختیاری)"}
                </Label>
                <Input
                  id="asset-quantity"
                  inputMode="decimal"
                  placeholder="مثلاً 2.5"
                  aria-invalid={Boolean(errors.quantity) || undefined}
                  {...form.register("quantity", {
                    setValueAs: normalizeQuantity,
                  })}
                />
                {errors.quantity && (
                  <p role="alert" className="text-danger text-caption">
                    {errors.quantity.message}
                  </p>
                )}
              </div>
              {selectedOption && selectedId !== MANUAL_ASSET_OPTION_ID ? (
                <div className="bg-muted/50 flex min-h-10 items-center rounded-md px-3 text-sm">
                  واحد: {selectedOption.unit}
                </div>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="asset-unit">واحد</Label>
                  <Input
                    id="asset-unit"
                    maxLength={40}
                    placeholder="مثلاً عدد، گرم یا سهم"
                    {...form.register("unit")}
                  />
                  {errors.unit && (
                    <p role="alert" className="text-danger text-caption">
                      {errors.unit.message}
                    </p>
                  )}
                </div>
              )}
            </div>

            {selectedOption?.live && (
              <div className="text-caption text-muted-foreground bg-muted/50 rounded-lg p-3">
                {selectedQuoteFresh && selectedQuote ? (
                  <>
                    قیمت مرجع:{" "}
                    <bdi dir="ltr">
                      {formatNumberFa(selectedQuote.price)} تومان
                    </bdi>{" "}
                    · دریافت {formatMarketFetchedAt(selectedQuote.fetchedAt)}.
                    ارزش پیشنهادی با مقدار واردشده محاسبه می‌شود و نیاز به تأیید
                    دارد.
                  </>
                ) : marketProvider?.error ? (
                  <>
                    نرخ تازه در دسترس نیست ({marketProvider.error})؛ ارزش را
                    دستی وارد کنید.
                  </>
                ) : (
                  <>
                    برای این نماد نرخ تازه‌ای دریافت نشده است؛ ارزش را دستی وارد
                    کنید.
                  </>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="asset-amount">ارزش فعلی (تومان)</Label>
              <Controller
                control={form.control}
                name="amount"
                render={({ field, fieldState }) => (
                  <MoneyInput
                    id="asset-amount"
                    value={field.value}
                    onChange={(value) => field.onChange(value ?? undefined)}
                    onBlur={field.onBlur}
                    placeholder="مبلغ را وارد کنید"
                    error={fieldState.error?.message}
                  />
                )}
              />
              <UsdEquivalentLine
                amount={amountBigint}
                quote={dollarQuote}
                provider={marketProvider}
                now={marketNow}
                enabled={usdDisplay}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="asset-cost-basis">مبلغ خرید (اختیاری)</Label>
              <Controller
                control={form.control}
                name="costBasis"
                render={({ field, fieldState }) => (
                  <MoneyInput
                    id="asset-cost-basis"
                    value={field.value}
                    onChange={(value) => field.onChange(value ?? undefined)}
                    onBlur={field.onBlur}
                    placeholder="برای محاسبهٔ سود و زیان"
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
            <div className="space-y-2">
              <Label htmlFor="asset-note">یادداشت (اختیاری)</Label>
              <Textarea
                id="asset-note"
                maxLength={2000}
                {...form.register("note")}
              />
            </div>
          </form>
        </div>
        <div className="border-border bg-popover sticky bottom-0 z-10 shrink-0 border-t px-5 py-3">
          <Button
            form="asset-create-form"
            type="submit"
            disabled={pending || isMockData}
            className="min-h-11 w-full sm:w-auto"
          >
            {pending ? "در حال ثبت…" : "ثبت دارایی"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
