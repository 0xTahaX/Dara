"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import {
  addAssetValuationAction,
  archiveAssetAction,
  updateAssetDetailsAction,
} from "@/app/actions/assets";
import { JalaliDatePicker, MoneyInput } from "@/components/dara";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { useIdempotencyKey } from "@/lib/idempotency/use-idempotency-key";
import type {
  MarketQuote,
  ProviderMarketSnapshot,
} from "@/lib/market-data/types";
import {
  formatMarketFetchedAt,
  getMarketQuote,
  multiplyDecimalToMinor,
} from "@/lib/market-data/market-link";
import { formatNumberFa } from "@/lib/format/numbers";
import { isFreshNerkhsanjQuote } from "./usd-equivalent";
import { AssetMarketControls } from "@/features/market-data/asset-market-controls";
import type { Asset, AssetCategory } from "./types";

const categoryOptions: Array<{
  value: Exclude<AssetCategory, "cash">;
  label: string;
}> = [
  { value: "crypto", label: "رمزارز" },
  { value: "investment", label: "سرمایه‌گذاری" },
  { value: "gold_fx", label: "ارز، طلا و سکه" },
  { value: "other", label: "سایر دارایی‌ها" },
];

type OpenDialog = "valuation" | "edit" | "market" | "archive" | null;

export function AssetRowActions({
  asset,
  marketLinksAvailable,
  marketQuotes,
  marketProvider,
  marketNow,
  today,
}: {
  asset: Asset;
  marketLinksAvailable: boolean;
  marketQuotes: MarketQuote[];
  marketProvider?: ProviderMarketSnapshot;
  marketNow: string;
  today: string;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [marketValuationFirst, setMarketValuationFirst] = useState(false);
  const [pending, startTransition] = useTransition();
  const [amount, setAmount] = useState<bigint | number | undefined>();
  const [date, setDate] = useState(today);
  const [valuationNote, setValuationNote] = useState("");
  const [name, setName] = useState(asset.name);
  const [category, setCategory] = useState<Exclude<AssetCategory, "cash">>(
    asset.category === "cash" ? "other" : asset.category,
  );
  const [quantity, setQuantity] = useState(asset.quantityDecimal ?? "");
  const [unit, setUnit] = useState(asset.unit ?? "");
  const [costBasis, setCostBasis] = useState<bigint | number>(
    BigInt(asset.costBasis.amount),
  );
  const [note, setNote] = useState(asset.note ?? "");
  const idempotency = useIdempotencyKey();
  const marketQuote = getMarketQuote(marketQuotes, asset.marketSymbol);
  const marketQuoteFresh = Boolean(
    marketQuote &&
    isFreshNerkhsanjQuote(marketQuote, marketProvider, marketNow),
  );
  const marketValueAvailable = Boolean(
    marketQuoteFresh &&
    asset.quantityDecimal &&
    multiplyDecimalToMinor(marketQuote?.price ?? "", asset.quantityDecimal),
  );

  function open(kind: Exclude<OpenDialog, null>) {
    if (kind === "market") setMarketValuationFirst(false);
    if (kind === "edit") {
      setName(asset.name);
      setCategory(asset.category === "cash" ? "other" : asset.category);
      setQuantity(asset.quantityDecimal ?? "");
      setUnit(asset.unit ?? "");
      setCostBasis(BigInt(asset.costBasis.amount));
      setNote(asset.note ?? "");
    }
    if (kind === "valuation") {
      setAmount(undefined);
      setDate(today);
      setValuationNote("");
      idempotency.reset();
    }
    setDialog(kind);
  }

  function close() {
    setDialog(null);
    setMarketValuationFirst(false);
  }

  function submitValuation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (amount === undefined || BigInt(amount) <= 0n) return;
    const payload = {
      assetId: asset.id,
      currencyCode: "IRT",
      amountMinor: String(amount),
      valuedOn: date,
      note: valuationNote,
    };
    startTransition(async () => {
      const result = await addAssetValuationAction({
        ...payload,
        idempotencyKey: idempotency.keyFor(payload),
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      idempotency.reset();
      toast.success("ارزش جدید ثبت شد؛ موجودی حساب‌ها تغییری نکرد.");
      close();
      router.refresh();
    });
  }

  function submitEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload = {
      assetId: asset.id,
      name: name.trim(),
      category,
      quantity: quantity.trim() || undefined,
      unit: unit.trim() || undefined,
      costBasisMinor: String(costBasis),
      openedOn: asset.openedOn ?? null,
      note: note.trim() || null,
    };
    startTransition(async () => {
      const result = await updateAssetDetailsAction(payload);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success("مشخصات دارایی به‌روز شد.");
      close();
      router.refresh();
    });
  }

  function confirmArchive() {
    startTransition(async () => {
      const result = await archiveAssetAction({
        assetId: asset.id,
        reason: "بایگانی از منوی دارایی‌ها",
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success("دارایی بایگانی شد؛ سابقهٔ آن حفظ شده است.");
      close();
      router.refresh();
    });
  }

  return (
    <>
      {asset.marketSymbol && (
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <p className="text-caption text-muted-foreground min-w-0">
            نرخ بازار:{" "}
            {marketQuote ? (
              <bdi dir="ltr" className="font-semibold">
                {formatNumberFa(marketQuote.price)} تومان
              </bdi>
            ) : (
              "در دسترس نیست"
            )}
            {marketQuote && (
              <> · {formatMarketFetchedAt(marketQuote.fetchedAt)}</>
            )}
            {marketQuote && !marketQuoteFresh && " · نرخ تازه نیست"}
          </p>
          {marketValueAvailable && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10"
              onClick={() => {
                setMarketValuationFirst(true);
                setDialog("market");
              }}
            >
              ثبت ارزش از قیمت بازار
            </Button>
          )}
        </div>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`عملیات دارایی ${asset.name}`}
            className="size-10 shrink-0"
          >
            <MoreHorizontal className="size-5" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-52">
          <DropdownMenuItem
            className="min-h-10"
            onSelect={() => open("valuation")}
          >
            ثبت ارزش جدید
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-10" onSelect={() => open("edit")}>
            ویرایش مشخصات
          </DropdownMenuItem>
          <DropdownMenuItem
            className="min-h-10"
            onSelect={() => open("market")}
          >
            اتصال یا تغییر نرخ
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-danger min-h-10"
            onSelect={() => open("archive")}
          >
            بایگانی دارایی
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog
        open={dialog === "valuation"}
        onOpenChange={(next) => !next && close()}
      >
        <DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>ثبت ارزش جدید</DialogTitle>
            <DialogDescription>
              {asset.name} · ارزش تومانی ثبت می‌شود و موجودی حساب‌ها را تغییر
              نمی‌دهد.
            </DialogDescription>
          </DialogHeader>
          <form
            id={`valuation-${asset.id}`}
            onSubmit={submitValuation}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label htmlFor={`valuation-amount-${asset.id}`}>
                ارزش فعلی (تومان)
              </Label>
              <MoneyInput
                id={`valuation-amount-${asset.id}`}
                value={amount}
                onChange={(value) => setAmount(value ?? undefined)}
                placeholder="مبلغ را وارد کنید"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`valuation-date-${asset.id}`}>
                تاریخ ارزش‌گذاری
              </Label>
              <JalaliDatePicker
                id={`valuation-date-${asset.id}`}
                value={date}
                onChange={(value) => setDate(value ?? "")}
                label="تاریخ ارزش‌گذاری"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`valuation-note-${asset.id}`}>
                یادداشت (اختیاری)
              </Label>
              <Textarea
                id={`valuation-note-${asset.id}`}
                maxLength={2000}
                value={valuationNote}
                onChange={(event) => setValuationNote(event.target.value)}
              />
            </div>
          </form>
          <DialogFooter>
            <Button
              type="submit"
              form={`valuation-${asset.id}`}
              disabled={pending || amount === undefined || BigInt(amount) <= 0n}
            >
              ثبت ارزش
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialog === "edit"}
        onOpenChange={(next) => !next && close()}
      >
        <DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>ویرایش دارایی</DialogTitle>
            <DialogDescription>
              ارزش‌های ثبت‌شده و سابقهٔ دارایی حفظ می‌شوند.
            </DialogDescription>
          </DialogHeader>
          <form
            id={`edit-asset-${asset.id}`}
            onSubmit={submitEdit}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label htmlFor={`edit-name-${asset.id}`}>نام</Label>
              <Input
                id={`edit-name-${asset.id}`}
                value={name}
                maxLength={120}
                onChange={(event) => setName(event.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`edit-category-${asset.id}`}>دسته‌بندی</Label>
              <Select
                value={category}
                onValueChange={(value) => setCategory(value as typeof category)}
              >
                <SelectTrigger
                  id={`edit-category-${asset.id}`}
                  aria-label="دسته‌بندی دارایی"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {categoryOptions.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor={`edit-quantity-${asset.id}`}>مقدار</Label>
                <Input
                  id={`edit-quantity-${asset.id}`}
                  inputMode="decimal"
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`edit-unit-${asset.id}`}>واحد</Label>
                <Input
                  id={`edit-unit-${asset.id}`}
                  value={unit}
                  maxLength={40}
                  onChange={(event) => setUnit(event.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor={`edit-cost-${asset.id}`}>مبلغ خرید</Label>
              <MoneyInput
                id={`edit-cost-${asset.id}`}
                value={costBasis}
                onChange={(value) => setCostBasis(value ?? 0)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`edit-note-${asset.id}`}>یادداشت</Label>
              <Textarea
                id={`edit-note-${asset.id}`}
                maxLength={2000}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </div>
          </form>
          <DialogFooter>
            <Button
              type="submit"
              form={`edit-asset-${asset.id}`}
              disabled={pending}
            >
              ذخیرهٔ تغییرات
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialog === "market"}
        onOpenChange={(next) => !next && close()}
      >
        <DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>اتصال یا تغییر نرخ مرجع</DialogTitle>
            <DialogDescription>
              {asset.name} · ارزش ثبت‌شده فقط با تأیید جداگانه تغییر می‌کند.
            </DialogDescription>
          </DialogHeader>
          <AssetMarketControls
            assetId={asset.id}
            currencyCode={asset.value.currency}
            marketSymbol={asset.marketSymbol}
            quantity={asset.quantityDecimal}
            unit={asset.unit}
            quotes={marketQuotes}
            provider={marketProvider}
            linksAvailable={marketLinksAvailable}
            today={today}
            now={marketNow}
            autoOpenValuation={marketValuationFirst}
          />
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialog === "archive"}
        onOpenChange={(next) => !next && close()}
      >
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>بایگانی دارایی</DialogTitle>
            <DialogDescription>
              «{asset.name}» از فهرست فعال خارج می‌شود؛ ارزش‌ها و سوابق حذف
              نمی‌شوند و موجودی حساب‌ها تغییر نمی‌کند.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              انصراف
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={pending}
              onClick={confirmArchive}
            >
              تأیید بایگانی
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
