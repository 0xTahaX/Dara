"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { closePortfolioTradeAction } from "@/app/actions/portfolio";
import type { Trade } from "./types";

export function CloseTradeForm({
  trade,
  onResult,
}: {
  trade: Trade;
  onResult: (result: { ok: boolean; message?: string }) => void;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="mt-5 flex flex-wrap items-end gap-3 border-t pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        startTransition(async () =>
          onResult(
            await closePortfolioTradeAction({
              tradeId: trade.id,
              exitPriceMinor: String(form.get("exitPriceMinor")),
            }),
          ),
        );
      }}
    >
      <div className="space-y-2">
        <Label htmlFor={`exit-price-${trade.id}`}>قیمت خروج (تومان)</Label>
        <Input
          id={`exit-price-${trade.id}`}
          name="exitPriceMinor"
          type="number"
          min="1"
          step="1"
          required
        />
      </div>
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? "در حال بستن…" : "بستن معامله"}
      </Button>
    </form>
  );
}
