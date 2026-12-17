// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MarketQuoteBoard } from "@/features/market-data/market-quote-board";
import type { MarketDataSnapshot } from "@/lib/market-data/types";

const fetchedAt = "2026-12-17T12:01:00.000Z";

afterEach(() => cleanup());

function snapshot(overrides?: Partial<MarketDataSnapshot>): MarketDataSnapshot {
  return {
    fetchedAt,
    providers: [
      {
        provider: "نرخ‌سنج",
        status: "ok",
        quotes: [
          {
            symbol: "nerkhsanj:dollar",
            price: "287580",
            currency: "IRT",
            source: "نرخ‌سنج",
            fetchedAt,
            sourceUpdatedAt: "1405/09/26 15:31 Asia/Tehran",
            stale: false,
          },
        ],
      },
      {
        provider: "Nobitex",
        status: "ok",
        quotes: [
          {
            symbol: "nobitex:usdt-rls",
            price: "294511",
            currency: "IRT",
            source: "Nobitex",
            fetchedAt,
            sourceUpdatedAt: "زمان دریافت پاسخ Nobitex",
            stale: false,
          },
        ],
      },
    ],
    ...overrides,
  };
}

describe("market reference price board", () => {
  it("shows Nerkhsanj toman reference rates with source and published time", () => {
    render(<MarketQuoteBoard snapshot={snapshot()} kind="assets" />);

    expect(screen.getByText("نرخ مرجع ارز، طلا و سکه")).toBeTruthy();
    expect(screen.getByText("دلار آمریکا")).toBeTruthy();
    expect(screen.getByText(/۲۸۷٬۵۸۰ تومان/)).toBeTruthy();
    expect(screen.getByText(/نرخ‌سنج/)).toBeTruthy();
    expect(screen.getByText(/1405\/09\/26 15:31 Asia\/Tehran/)).toBeTruthy();
    expect(
      screen.getByText(
        /این ارقام خودکار در ارزش دارایی یا معامله ثبت نمی‌شوند/,
      ),
    ).toBeTruthy();
  });

  it("labels Nobitex time as receipt time and never fills missing BTC/ETH from another source", () => {
    render(<MarketQuoteBoard snapshot={snapshot()} kind="crypto" />);

    expect(screen.getByText("قیمت مرجع رمزارزها")).toBeTruthy();
    expect(screen.getByText("تتر · USDT/RLS")).toBeTruthy();
    expect(screen.getByText(/۲۹۴٬۵۱۱ تومان/)).toBeTruthy();
    expect(screen.getAllByText(/زمان دریافت قیمت/).length).toBeGreaterThan(0);
    expect(screen.getByText("بیت‌کوین · BTC/RLS")).toBeTruthy();
    expect(screen.getByText("اتریوم · ETH/RLS")).toBeTruthy();
    expect(screen.getAllByText(/منبع دیگری جایگزین نمی‌شود/).length).toBe(2);
    expect(screen.queryByText(/۱۳٬۴۷۸٬۶۴۷٬۳۰۰ تومان/)).toBeNull();
  });

  it("clearly tags stale quotes and errors instead of presenting them as live", () => {
    const data = snapshot();
    data.providers[1] = {
      ...data.providers[1]!,
      status: "stale",
      error: "TIMEOUT",
      quotes: data.providers[1]!.quotes.map((quote) => ({
        ...quote,
        stale: true,
      })),
    };
    render(<MarketQuoteBoard snapshot={data} kind="crypto" />);

    expect(screen.getByText("قدیمی / پایانی")).toBeTruthy();
    expect(screen.getByText(/به‌روزرسانی ناموفق/)).toBeTruthy();
    expect(screen.getByText("تازه نیست")).toBeTruthy();
    expect(screen.getAllByText(/زمان دریافت قیمت/).length).toBeGreaterThan(0);
  });
});
