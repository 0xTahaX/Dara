"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  addAssetValuationAction,
  setAssetMarketSymbolAction,
} from "@/app/actions/assets";
import { useIdempotencyKey } from "@/lib/idempotency/use-idempotency-key";
import {
  ASSET_MARKET_SYMBOLS,
  TRADE_MARKET_SYMBOLS,
  formatMarketFetchedAt,
  getMarketQuote,
  isIrtMarketCurrency,
  multiplyDecimalToMinor,
} from "@/lib/market-data/market-link";
import type {
  MarketQuote,
  ProviderMarketSnapshot,
} from "@/lib/market-data/types";
import { isFreshNerkhsanjQuote } from "@/features/assets/usd-equivalent";

export function AssetMarketControls({
  assetId,
  currencyCode,
  marketSymbol,
  quantity,
  unit,
  quotes,
  provider,
  linksAvailable,
  today,
  now,
  autoOpenValuation = false,
}: {
  assetId: string;
  currencyCode: string;
  marketSymbol?: string | null;
  quantity?: string;
  unit?: string;
  quotes: MarketQuote[];
  provider: ProviderMarketSnapshot | undefined;
  linksAvailable: boolean;
  today: string;
  now?: string;
  autoOpenValuation?: boolean;
}) {
  const router = useRouter();
  const [selection, setSelection] = useState(marketSymbol ?? "");
  const [showValuation, setShowValuation] = useState(autoOpenValuation);
  const [amount, setAmount] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();
  const idempotency = useIdempotencyKey();
  const currencyEligible = isIrtMarketCurrency(currencyCode);
  const quote = currencyEligible
    ? getMarketQuote(quotes, selection)
    : undefined;
  const valuationMinor =
    quote && quantity ? multiplyDecimalToMinor(quote.price, quantity) : null;
  const quoteIsFresh = isFreshNerkhsanjQuote(
    quote,
    provider,
    now ?? quote?.fetchedAt ?? "",
  );
  const note = quote
    ? `منبع: ${quote.source}؛ نماد: ${quote.symbol}؛ زمان دریافت: ${formatMarketFetchedAt(quote.fetchedAt)} به وقت تهران.`
    : "";

  const computedValue = useMemo(() => {
    if (!quote || !quantity) return "";
    return multiplyDecimalToMinor(quote.price, quantity) ?? "";
  }, [quote, quantity]);

  const amountValue = amount ?? (autoOpenValuation ? computedValue : "");

  function submitSymbol(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    startTransition(async () => {
      const result = await setAssetMarketSymbolAction({
        assetId,
        currencyCode,
        marketSymbol: selection || null,
      });
      setError(!result.ok);
      setMessage(result.ok ? "نماد بازار ذخیره شد." : result.message);
      if (result.ok) router.refresh();
    });
  }

  function openValuation() {
    setAmount(computedValue);
    setShowValuation(true);
  }

  function submitValuation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!quote || !quoteIsFresh || !amountValue || !note) return;
    const payload = {
      assetId,
      currencyCode,
      amountMinor: amountValue,
      valuedOn: today,
      note,
    };
    startTransition(async () => {
      const result = await addAssetValuationAction({
        ...payload,
        idempotencyKey: idempotency.keyFor(payload),
      });
      setError(!result.ok);
      setMessage(
        result.ok
          ? "ارزش با تأیید شما ثبت شد؛ مقدار قبلی دست‌نخورده ماند."
          : result.message,
      );
      if (result.ok) {
        idempotency.reset();
        setShowValuation(false);
        router.refresh();
      }
    });
  }

  return (
    <div className="bg-muted/40 space-y-3 rounded-xl border p-3">
      <form
        className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
        onSubmit={submitSymbol}
      >
        <div className="space-y-1.5">
          <Label htmlFor={`asset-market-${assetId}`}>نماد نرخ مرجع</Label>
          <select
            id={`asset-market-${assetId}`}
            value={selection}
            onChange={(event) => setSelection(event.target.value)}
            disabled={!linksAvailable || !currencyEligible || pending}
            className="border-input bg-background h-10 w-full rounded-md border px-3 text-sm"
          >
            <option value="">بدون اتصال به نرخ</option>
            {ASSET_MARKET_SYMBOLS.map(([symbol, label]) => (
              <option key={symbol} value={symbol}>
                {label}
              </option>
            ))}
            <optgroup label="رمزارز · نوبیتکس">
              {TRADE_MARKET_SYMBOLS.map(([symbol, label]) => (
                <option key={symbol} value={symbol}>
                  {label}
                </option>
              ))}
            </optgroup>
          </select>
        </div>
        <Button
          type="submit"
          variant="outline"
          disabled={
            !linksAvailable ||
            !currencyEligible ||
            pending ||
            selection === (marketSymbol ?? "")
          }
        >
          ذخیرهٔ نماد
        </Button>
      </form>
      {!currencyEligible && (
        <p role="alert" className="text-caption text-warning">
          اتصال بازار فقط برای دارایی‌های با واحد پول IRT فعال است.
        </p>
      )}
      {!linksAvailable && (
        <p className="text-caption text-muted-foreground">
          اتصال نمادها پس از اعمال migration تأییدشده فعال می‌شود؛ در حال حاضر
          هیچ تغییری ذخیره نمی‌شود.
        </p>
      )}
      {selection && linksAvailable && (
        <>
          {quote ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <p>
                نرخ مرجع:{" "}
                <bdi dir="ltr" className="font-semibold">
                  {quote.price} تومان
                </bdi>
                <span className="text-muted-foreground">
                  {" "}
                  · {quote.source} · زمان اعلام:{" "}
                  {quote.sourceUpdatedAt ??
                    formatMarketFetchedAt(quote.fetchedAt)}
                </span>
                <span className="text-muted-foreground">
                  {" "}
                  · زمان دریافت: {formatMarketFetchedAt(quote.fetchedAt)} تهران
                </span>
              </p>
              {(quote.stale || provider?.status !== "ok") && (
                <span className="text-warning">
                  نرخ تازه نیست؛ ثبت با نرخ بازار غیرفعال است.
                </span>
              )}
            </div>
          ) : (
            <p
              role={provider?.status === "error" ? "alert" : undefined}
              className="text-caption text-muted-foreground"
            >
              {provider?.error
                ? `دریافت نرخ ناموفق است (${provider.error})؛ منبع جایگزین نمی‌شود.`
                : "برای این نماد قیمت معتبر در پاسخ منبع نیست."}
            </p>
          )}
          <p className="text-caption text-muted-foreground">
            مقدار دارایی:{" "}
            {quantity ? `${quantity}${unit ? ` ${unit}` : ""}` : "ثبت نشده"}.
            نرخ مرجع، ارزش ثبت‌شده را خودکار تغییر نمی‌دهد.
          </p>
          {valuationMinor && quoteIsFresh ? (
            <div className="space-y-2">
              {!showValuation ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={openValuation}
                >
                  ثبت ارزش از قیمت بازار
                </Button>
              ) : (
                <form
                  className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
                  onSubmit={submitValuation}
                >
                  <div className="space-y-1.5">
                    <Label htmlFor={`asset-market-value-${assetId}`}>
                      ارزش کل با نرخ مرجع (تومان) · قابل ویرایش
                    </Label>
                    <Input
                      id={`asset-market-value-${assetId}`}
                      inputMode="numeric"
                      value={amountValue}
                      onChange={(event) => setAmount(event.target.value)}
                      pattern="[1-9][0-9]*"
                      required
                    />
                    <p className="text-caption text-muted-foreground">
                      محاسبهٔ اولیه با ضرب دقیق مقدار × نرخ و گردکردن نیم‌به‌زوج
                      انجام می‌شود.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button type="submit" disabled={pending || !amountValue}>
                      تأیید و ثبت
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setShowValuation(false)}
                    >
                      انصراف
                    </Button>
                  </div>
                </form>
              )}
            </div>
          ) : selection && !quantity ? (
            <p className="text-caption text-warning">
              برای محاسبهٔ ارزش کل، ابتدا مقدار دارایی را ثبت کنید.
            </p>
          ) : null}
        </>
      )}
      {message && (
        <p
          role={error ? "alert" : "status"}
          className={error ? "text-danger text-sm" : "text-success text-sm"}
        >
          {message}
        </p>
      )}
    </div>
  );
}
