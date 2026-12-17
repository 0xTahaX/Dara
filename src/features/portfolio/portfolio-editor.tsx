"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SectionCard } from "@/components/dara";
import { formatJalaliDate } from "@/lib/format/dates";
import type { Trade } from "./types";
import { CloseTradeForm } from "./close-trade-form";
import { VoidTradeForm } from "./void-trade-form";
import { TradeMarketControls } from "@/features/market-data/trade-market-controls";
import type {
  MarketQuote,
  ProviderMarketSnapshot,
} from "@/lib/market-data/types";
import {
  createPortfolioTradeAction,
  savePortfolioJournalAction,
} from "@/app/actions/portfolio";

function quantityToMilliunits(value: string) {
  if (!/^(0|[1-9][0-9]*)(\.[0-9]{1,3})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  return (BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, "0"))).toString();
}
function ActionMessage({
  children,
  error,
}: {
  children: string;
  error?: boolean;
}) {
  return (
    <p
      role={error ? "alert" : "status"}
      className={error ? "text-danger text-sm" : "text-success text-sm"}
    >
      {children}
    </p>
  );
}

export function PortfolioEditor({
  trades,
  today,
  isMockData,
  marketLinksAvailable,
  marketQuotes,
  marketProvider,
}: {
  trades: Trade[];
  today: string;
  isMockData: boolean;
  marketLinksAvailable: boolean;
  marketQuotes: MarketQuote[];
  marketProvider?: ProviderMarketSnapshot;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const createFormRef = useRef<HTMLFormElement>(null);
  const createAttemptRef = useRef<{ key: string; fingerprint: string } | null>(
    null,
  );
  function setResult(result: { ok: boolean; message?: string }) {
    setError(!result.ok);
    setMessage(
      result.ok ? "با موفقیت ذخیره شد." : result.message || "عملیات انجام نشد.",
    );
    if (result.ok) router.refresh();
  }
  return (
    <div className="space-y-5">
      <SectionCard title="ثبت معامله">
        <p className="text-muted-foreground mb-4 text-sm">
          مبالغ به تومان و مقدار تا سه رقم اعشار ثبت می‌شود.
        </p>
        {isMockData ? (
          <p className="text-muted-foreground text-sm">
            حالت آزمون: داده‌های نمونه فقط‌خواندنی هستند.
          </p>
        ) : (
          <form
            ref={createFormRef}
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const quantity = quantityToMilliunits(
                String(form.get("quantity") || ""),
              );
              if (!quantity) {
                setError(true);
                setMessage("مقدار نامعتبر است؛ حداکثر سه رقم اعشار وارد کنید.");
                return;
              }
              setMessage("");
              const fields = {
                symbol: String(form.get("symbol")),
                name: String(form.get("name")),
                side: String(form.get("side")) as "buy" | "sell",
                quantityMilliunits: quantity,
                priceMinor: String(form.get("price")),
                feeMinor: String(form.get("fee") || "0"),
                date: String(form.get("date")),
              };
              const fingerprint = JSON.stringify(fields);
              if (createAttemptRef.current?.fingerprint !== fingerprint) {
                createAttemptRef.current = {
                  fingerprint,
                  key: crypto.randomUUID(),
                };
              }
              const input = {
                ...fields,
                idempotencyKey: createAttemptRef.current.key,
              };
              startTransition(async () => {
                const result = await createPortfolioTradeAction(input);
                setResult(result);
                if (result.ok) {
                  createAttemptRef.current = null;
                  createFormRef.current?.reset();
                }
              });
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="portfolio-symbol">نماد</Label>
              <Input
                id="portfolio-symbol"
                name="symbol"
                required
                maxLength={20}
                placeholder="مثلاً BTC"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="portfolio-name">نام دارایی</Label>
              <Input id="portfolio-name" name="name" required maxLength={120} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="portfolio-side">نوع</Label>
              <select
                id="portfolio-side"
                name="side"
                className="border-input bg-background h-10 w-full rounded-md border px-3"
                defaultValue="buy"
              >
                <option value="buy">خرید</option>
                <option value="sell">فروش</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="portfolio-quantity">مقدار</Label>
              <Input
                id="portfolio-quantity"
                name="quantity"
                type="number"
                min="0.001"
                step="0.001"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="portfolio-price">قیمت هر واحد (تومان)</Label>
              <Input
                id="portfolio-price"
                name="price"
                type="number"
                min="1"
                step="1"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="portfolio-fee">کارمزد (تومان)</Label>
              <Input
                id="portfolio-fee"
                name="fee"
                type="number"
                min="0"
                step="1"
                defaultValue="0"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="portfolio-date">تاریخ معامله</Label>
              <Input
                id="portfolio-date"
                name="date"
                type="date"
                defaultValue={today}
                required
              />
            </div>
            <div className="flex items-end">
              <Button type="submit" disabled={pending}>
                {pending ? "در حال ذخیره…" : "ثبت معامله"}
              </Button>
            </div>
            {message && (
              <div className="sm:col-span-2 lg:col-span-4">
                <ActionMessage error={error}>{message}</ActionMessage>
              </div>
            )}
          </form>
        )}
      </SectionCard>
      <SectionCard title="ژورنال معاملاتی">
        <p className="text-muted-foreground mb-4 text-sm">
          برای هر معامله یک یادداشت ساختاریافته نگهداری می‌شود.
        </p>
        {trades.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            برای ثبت ژورنال ابتدا معامله‌ای ثبت کنید.
          </p>
        ) : (
          <ul className="divide-border divide-y">
            {trades.map((trade) => (
              <li key={trade.id} className="py-3 first:pt-0 last:pb-0">
                <details>
                  <summary className="cursor-pointer font-medium">
                    {trade.name}{" "}
                    <span dir="ltr" className="text-muted-foreground">
                      {trade.symbol}
                    </span>{" "}
                    · {formatJalaliDate(trade.date, "short")}{" "}
                    {trade.journal ? "— دارای یادداشت" : "— بدون یادداشت"}
                  </summary>
                  {isMockData ? (
                    <p className="text-muted-foreground mt-3 text-sm">
                      دادهٔ نمونه فقط‌خواندنی است.
                    </p>
                  ) : (
                    <>
                      <JournalForm
                        trade={trade}
                        today={today}
                        onResult={(result) => setResult(result)}
                      />
                      {trade.status === "open" && !isMockData && (
                        <TradeMarketControls
                          trade={trade}
                          quotes={marketQuotes}
                          provider={marketProvider}
                          linksAvailable={marketLinksAvailable}
                          today={today}
                        />
                      )}
                      {trade.status === "open" && (
                        <CloseTradeForm trade={trade} onResult={setResult} />
                      )}
                      <VoidTradeForm trade={trade} onResult={setResult} />
                    </>
                  )}
                </details>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}

function JournalForm({
  trade,
  today,
  onResult,
}: {
  trade: Trade;
  today: string;
  onResult: (result: { ok: boolean; message?: string }) => void;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="mt-4 grid gap-4 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const input = {
          tradeId: trade.id,
          date: String(form.get("date")),
          strategy: String(form.get("strategy") || ""),
          mentalState: String(form.get("mentalState") || ""),
          thesis: String(form.get("thesis") || ""),
          notes: String(form.get("notes") || ""),
        };
        startTransition(async () =>
          onResult(await savePortfolioJournalAction(input)),
        );
      }}
    >
      <div className="space-y-2">
        <Label htmlFor={`journal-date-${trade.id}`}>تاریخ یادداشت</Label>
        <Input
          id={`journal-date-${trade.id}`}
          name="date"
          type="date"
          defaultValue={trade.journal?.entry_date || today}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`journal-strategy-${trade.id}`}>استراتژی</Label>
        <Input
          id={`journal-strategy-${trade.id}`}
          name="strategy"
          maxLength={120}
          defaultValue={trade.journal?.strategy || ""}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`journal-state-${trade.id}`}>وضعیت ذهنی</Label>
        <Input
          id={`journal-state-${trade.id}`}
          name="mentalState"
          maxLength={120}
          defaultValue={trade.journal?.mental_state || ""}
        />
      </div>
      <div className="space-y-2 sm:col-span-2">
        <Label htmlFor={`journal-thesis-${trade.id}`}>فرضیهٔ معامله</Label>
        <Textarea
          id={`journal-thesis-${trade.id}`}
          name="thesis"
          maxLength={2000}
          defaultValue={trade.journal?.thesis || ""}
        />
      </div>
      <div className="space-y-2 sm:col-span-2">
        <Label htmlFor={`journal-notes-${trade.id}`}>
          یادداشت و نتیجه‌گیری
        </Label>
        <Textarea
          id={`journal-notes-${trade.id}`}
          name="notes"
          maxLength={4000}
          defaultValue={trade.journal?.notes || ""}
        />
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending
            ? "در حال ذخیره…"
            : trade.journal
              ? "به‌روزرسانی ژورنال"
              : "ذخیره ژورنال"}
        </Button>
      </div>
    </form>
  );
}
