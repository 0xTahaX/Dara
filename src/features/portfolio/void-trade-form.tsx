"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { voidPortfolioTradeAction } from "@/app/actions/portfolio";
import type { Trade } from "./types";

export function VoidTradeForm({
  trade,
  onResult,
}: {
  trade: Trade;
  onResult: (result: { ok: boolean; message?: string }) => void;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="mt-4 flex flex-wrap items-end gap-3 border-t pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        startTransition(async () =>
          onResult(
            await voidPortfolioTradeAction({
              tradeId: trade.id,
              reason: String(form.get("reason") || ""),
            }),
          ),
        );
      }}
    >
      <div className="space-y-2">
        <Label htmlFor={`void-reason-${trade.id}`}>دلیل ابطال</Label>
        <Input
          id={`void-reason-${trade.id}`}
          name="reason"
          maxLength={500}
          required
        />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input name="confirmVoid" type="checkbox" value="yes" required />
        می‌دانم سابقه حفظ می‌شود و معامله از فهرست فعال کنار می‌رود.
      </label>
      <Button type="submit" variant="danger" disabled={pending}>
        {pending ? "در حال ابطال…" : "ابطال معامله"}
      </Button>
    </form>
  );
}
