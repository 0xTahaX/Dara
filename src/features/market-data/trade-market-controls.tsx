"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  savePortfolioMarkPriceAction,
  setPortfolioTradeMarketSymbolAction,
} from "@/app/actions/portfolio";
import { formatJalaliDate } from "@/lib/format/dates";
import { formatNumberFa } from "@/lib/format/numbers";
import {
  decimalToMinor,
  expectedTradeMarketSymbol,
  formatMarketFetchedAt,
  TRADE_MARKET_SYMBOLS,
  getMarketQuote,
  isIrtMarketCurrency,
} from "@/lib/market-data/market-link";
import type { Trade } from "@/features/portfolio/types";
import type {
  MarketQuote,
  ProviderMarketSnapshot,
} from "@/lib/market-data/types";

export function TradeMarketControls({
  trade,
  quotes,
  provider,
  linksAvailable,
  today,
  currencyCode: providedCurrencyCode,
}: {
  trade: Trade;
  quotes: MarketQuote[];
  provider: ProviderMarketSnapshot | undefined;
  linksAvailable: boolean;
  today: string;
  currencyCode?: string;
}) {
  const router = useRouter();
  const currencyCode = providedCurrencyCode ?? trade.pricePerUnit.currency;
  const expectedSymbol = expectedTradeMarketSymbol(trade.symbol);
  const currencyEligible = isIrtMarketCurrency(currencyCode);
  const symbolEligible = currencyEligible && expectedSymbol !== null;
  const [selection, setSelection] = useState(
    trade.marketSymbol && trade.marketSymbol === expectedSymbol
      ? trade.marketSymbol
      : "",
  );
  const [price, setPrice] = useState("");
  const [showMark, setShowMark] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();
  const quote =
    symbolEligible && selection === expectedSymbol
      ? getMarketQuote(quotes, selection)
      : undefined;
  const fresh = Boolean(quote && !quote.stale && provider?.status === "ok");

  function setSymbol(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await setPortfolioTradeMarketSymbolAction({
        tradeId: trade.id,
        currencyCode,
        marketSymbol: selection || null,
      });
      setError(!result.ok);
      setMessage(
        result.ok
          ? "نماد بازار ذخیره شد؛ قیمت قبلی در صورت تغییر نماد پاک شد."
          : result.message,
      );
      if (result.ok) router.refresh();
    });
  }

  function startMark() {
    if (!quote || !fresh) return;
    setPrice(decimalToMinor(quote.price) ?? "");
    setShowMark(true);
  }

  function saveMark(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!quote || !fresh || !price) return;
    startTransition(async () => {
      const result = await savePortfolioMarkPriceAction({
        tradeId: trade.id,
        currencyCode,
        markPriceMinor: price,
        markPriceOn: today,
        source: "Nobitex",
        fetchedAt: quote.fetchedAt,
      });
      setError(!result.ok);
      setMessage(
        result.ok ? "قیمت نشان‌گذاری با تأیید شما ثبت شد." : result.message,
      );
      if (result.ok) {
        setShowMark(false);
        router.refresh();
      }
    });
  }

  return (
    <div className="bg-muted/40 mt-3 space-y-3 rounded-xl border p-3">
      <form
        className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
        onSubmit={setSymbol}
      >
        <div className="space-y-1.5">
          <Label htmlFor={`trade-market-${trade.id}`}>بازار مرجع Nobitex</Label>
          <select
            id={`trade-market-${trade.id}`}
            value={selection}
            onChange={(event) => setSelection(event.target.value)}
            disabled={!linksAvailable || !symbolEligible || pending}
            className="border-input bg-background h-10 w-full rounded-md border px-3 text-sm"
          >
            <option value="">بدون اتصال به بازار</option>
            {TRADE_MARKET_SYMBOLS.filter(
              ([symbol]) => symbol === expectedSymbol,
            ).map(([symbol, label]) => (
              <option key={symbol} value={symbol}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <Button
          type="submit"
          variant="outline"
          disabled={
            !linksAvailable ||
            !symbolEligible ||
            pending ||
            selection === (trade.marketSymbol ?? "")
          }
        >
          ذخیرهٔ نماد
        </Button>
      </form>
      {!currencyEligible && (
        <p role="alert" className="text-caption text-warning">
          اتصال بازار و ثبت mark فقط برای معاملات با واحد پول IRT مجاز است.
        </p>
      )}
      {currencyEligible && !expectedSymbol && (
        <p role="alert" className="text-caption text-warning">
          برای این نماد معامله بازار Nobitex متناظر پشتیبانی نمی‌شود.
        </p>
      )}
      {!linksAvailable && (
        <p className="text-caption text-muted-foreground">
          اتصال نمادها و نشان‌گذاری پس از اعمال migration تأییدشده فعال می‌شود؛
          تغییری ذخیره نمی‌شود.
        </p>
      )}
      {selection && linksAvailable && (
        <>
          {quote ? (
            <p className="text-sm">
              نرخ مرجع:{" "}
              <bdi dir="ltr" className="font-semibold">
                {quote.price} تومان
              </bdi>{" "}
              · {quote.source} · زمان دریافت قیمت:{" "}
              {formatMarketFetchedAt(quote.fetchedAt)} تهران
              {(quote.stale || provider?.status !== "ok") && (
                <span className="text-warning">
                  {" "}
                  · قدیمی؛ نشان‌گذاری از این نرخ غیرفعال است.
                </span>
              )}
            </p>
          ) : (
            <p className="text-caption text-muted-foreground">
              {provider?.error
                ? `به‌روزرسانی ناموفق (${provider.error})؛ منبع جایگزین نمی‌شود.`
                : "قیمت این بازار در پاسخ موجود نیست."}
            </p>
          )}
          {trade.markPricePerUnit && (
            <p className="text-caption text-muted-foreground">
              قیمت نشان‌گذاری ذخیره‌شده:{" "}
              {formatNumberFa(trade.markPricePerUnit.amount)} تومان برای هر واحد
              {trade.markPriceOn
                ? ` · ${formatJalaliDate(trade.markPriceOn, "short")}`
                : ""}
              {trade.markPriceSource
                ? ` · منبع: ${trade.markPriceSource}`
                : " · قیمت دستی"}
            </p>
          )}
          {trade.status === "open" && fresh && !showMark && (
            <Button type="button" variant="secondary" onClick={startMark}>
              به‌روزرسانی قیمت بازار
            </Button>
          )}
          {showMark && (
            <form
              className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
              onSubmit={saveMark}
            >
              <div className="space-y-1.5">
                <Label htmlFor={`trade-mark-${trade.id}`}>
                  قیمت هر واحد به تومان · قابل ویرایش
                </Label>
                <Input
                  id={`trade-mark-${trade.id}`}
                  inputMode="numeric"
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                  pattern="[1-9][0-9]*"
                  required
                />
                <p className="text-caption text-muted-foreground">
                  نرخ مرجع به نزدیک‌ترین تومان، با گردکردن نیم‌به‌زوج نمایش داده
                  شده است؛ ثبت فقط پس از تأیید شما انجام می‌شود.
                </p>
              </div>
              <div className="flex gap-2">
                <Button type="submit" disabled={pending || !price}>
                  تأیید و ثبت
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setShowMark(false)}
                >
                  انصراف
                </Button>
              </div>
            </form>
          )}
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
