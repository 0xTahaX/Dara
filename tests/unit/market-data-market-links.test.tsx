// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AssetMarketControls } from "@/features/market-data/asset-market-controls";
import { TradeMarketControls } from "@/features/market-data/trade-market-controls";
import {
  decimalToMinor,
  multiplyDecimalToMinor,
} from "@/lib/market-data/market-link";
import type {
  MarketQuote,
  ProviderMarketSnapshot,
} from "@/lib/market-data/types";
import type { Trade } from "@/features/portfolio/types";

const { addValuation, saveMark, setAssetSymbol, setTradeSymbol } = vi.hoisted(
  () => ({
    addValuation: vi.fn(async () => ({ ok: true, id: "valuation-id" })),
    saveMark: vi.fn(async () => ({ ok: true, id: "trade-id" })),
    setAssetSymbol: vi.fn(async () => ({ ok: true, id: "asset-id" })),
    setTradeSymbol: vi.fn(async () => ({ ok: true, id: "trade-id" })),
  }),
);

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/actions/assets", () => ({
  addAssetValuationAction: addValuation,
  setAssetMarketSymbolAction: setAssetSymbol,
}));
vi.mock("@/app/actions/portfolio", () => ({
  savePortfolioMarkPriceAction: saveMark,
  setPortfolioTradeMarketSymbolAction: setTradeSymbol,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const quote: MarketQuote = {
  symbol: "nerkhsanj:dollar",
  price: "287580",
  currency: "IRT",
  source: "نرخ‌سنج",
  fetchedAt: "2026-12-17T12:00:00.000Z",
  sourceUpdatedAt: "1405/09/26 15:30 Asia/Tehran",
  stale: false,
};
const goodProvider: ProviderMarketSnapshot = {
  provider: "نرخ‌سنج",
  status: "ok",
  quotes: [quote],
};

function makeTrade(overrides: Partial<Trade> = {}): Trade {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    symbol: "BTC",
    name: "بیت‌کوین",
    side: "buy",
    quantity: 1500,
    pricePerUnit: { amount: 100000, currency: "IRT" },
    fee: { amount: 0, currency: "IRT" },
    date: "2026-12-01",
    status: "open",
    marketSymbol: "nobitex:btc-rls",
    ...overrides,
  };
}

describe("market-link math and confirmed-save UI", () => {
  it("multiplies exact decimals and rounds half-even once to IRT integer", () => {
    expect(multiplyDecimalToMinor("287580", "1.5")).toBe("431370");
    expect(decimalToMinor("2.5")).toBe("2");
    expect(decimalToMinor("3.5")).toBe("4");
    expect(multiplyDecimalToMinor("not-a-price", "1")).toBeNull();
    expect(multiplyDecimalToMinor("1", "0")).toBeNull();
  });

  it.each([
    ["BTC/RLS · بیت‌کوین", "nobitex:btc-rls"],
    ["ETH/RLS · اتریوم", "nobitex:eth-rls"],
    ["USDT/RLS · تتر", "nobitex:usdt-rls"],
  ])("offers the live %s link for assets", (label, symbol) => {
    render(
      <AssetMarketControls
        assetId="00000000-0000-4000-8000-000000000002"
        currencyCode="IRT"
        quotes={[]}
        provider={goodProvider}
        linksAvailable
        today="2026-12-17"
      />,
    );
    expect(screen.getByRole("option", { name: label })).toHaveAttribute(
      "value",
      symbol,
    );
  });

  it("pre-fills an editable asset valuation but saves only after explicit confirmation", async () => {
    render(
      <AssetMarketControls
        assetId="00000000-0000-4000-8000-000000000002"
        currencyCode="IRT"
        marketSymbol={quote.symbol}
        quantity="1.5"
        unit="عدد"
        quotes={[quote]}
        provider={goodProvider}
        linksAvailable
        today="2026-12-17"
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "ثبت ارزش از قیمت بازار" }),
    );
    const amount = screen.getByLabelText(/ارزش کل با نرخ مرجع/);
    expect(amount).toHaveValue("431370");
    expect(addValuation).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "تأیید و ثبت" }));
    await waitFor(() =>
      expect(addValuation).toHaveBeenCalledWith(
        expect.objectContaining({
          assetId: "00000000-0000-4000-8000-000000000002",
          currencyCode: "IRT",
          amountMinor: "431370",
          valuedOn: "2026-12-17",
          note: expect.stringContaining("نرخ‌سنج"),
        }),
      ),
    );
  });

  it("does not offer market-price save from a stale snapshot", () => {
    const staleQuote = { ...quote, stale: true };
    render(
      <AssetMarketControls
        assetId="00000000-0000-4000-8000-000000000002"
        currencyCode="IRT"
        marketSymbol={quote.symbol}
        quantity="1.5"
        quotes={[staleQuote]}
        provider={{ ...goodProvider, status: "stale", quotes: [staleQuote] }}
        linksAvailable
        today="2026-12-17"
      />,
    );
    expect(
      screen.queryByRole("button", { name: "ثبت ارزش از قیمت بازار" }),
    ).toBeNull();
    expect(screen.getByText(/نرخ تازه نیست/)).toBeTruthy();
  });

  it.each(["USD", "IRR"])(
    "disables asset market linkage for %s assets",
    (currencyCode) => {
      render(
        <AssetMarketControls
          assetId="00000000-0000-4000-8000-000000000002"
          currencyCode={currencyCode}
          marketSymbol={quote.symbol}
          quantity="1.5"
          quotes={[quote]}
          provider={goodProvider}
          linksAvailable
          today="2026-12-17"
        />,
      );
      expect(screen.getByLabelText("نماد نرخ مرجع")).toBeDisabled();
      expect(screen.getByRole("button", { name: "ذخیرهٔ نماد" })).toBeDisabled();
      expect(
        screen.queryByRole("button", { name: "ثبت ارزش از قیمت بازار" }),
      ).toBeNull();
      expect(screen.getByRole("alert").textContent).toContain("IRT");
    },
  );

  it.each(["USD", "IRR"])(
    "disables trade market marks for %s trades",
    (currencyCode) => {
      render(
        <TradeMarketControls
          trade={makeTrade()}
          currencyCode={currencyCode}
          quotes={[quote]}
          provider={goodProvider}
          linksAvailable
          today="2026-12-17"
        />,
      );
      expect(screen.getByLabelText("بازار مرجع Nobitex")).toBeDisabled();
      expect(screen.getByRole("button", { name: "ذخیرهٔ نماد" })).toBeDisabled();
      expect(
        screen.queryByRole("button", { name: "به‌روزرسانی قیمت بازار" }),
      ).toBeNull();
      expect(screen.getByRole("alert").textContent).toContain("IRT");
    },
  );

  it.each([
    ["BTC", "nobitex:btc-rls"],
    ["ETH", "nobitex:eth-rls"],
    ["USDT", "nobitex:usdt-rls"],
  ])(
    "offers only the matching Nobitex market for %s",
    (symbol, marketSymbol) => {
      render(
        <TradeMarketControls
          trade={makeTrade({ symbol, marketSymbol: null })}
          quotes={[]}
          provider={goodProvider}
          linksAvailable
          today="2026-12-17"
        />,
      );
      expect(
        screen.getByRole("option", { name: "بدون اتصال به بازار" }),
      ).toBeTruthy();
      expect(
        screen.getByRole("option", { name: /BTC|ETH|USDT/ }),
      ).toHaveAttribute("value", marketSymbol);
      expect(screen.getAllByRole("option")).toHaveLength(2);
    },
  );

  it("pre-fills and confirms a Nobitex mark without treating fetched time as trade time", async () => {
    const nobitexQuote: MarketQuote = {
      ...quote,
      symbol: "nobitex:btc-rls",
      price: "294511",
      source: "Nobitex",
      sourceUpdatedAt:
        "زمان دریافت پاسخ Nobitex؛ پاسخ market/stats زمان معامله را نمی‌دهد",
    };
    const provider: ProviderMarketSnapshot = {
      provider: "Nobitex",
      status: "ok",
      quotes: [nobitexQuote],
    };
    render(
      <TradeMarketControls
        trade={makeTrade()}
        quotes={[nobitexQuote]}
        provider={provider}
        linksAvailable
        today="2026-12-17"
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "به‌روزرسانی قیمت بازار" }),
    );
    expect(screen.getByLabelText(/قیمت هر واحد به تومان/)).toHaveValue(
      "294511",
    );
    expect(saveMark).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "تأیید و ثبت" }));
    await waitFor(() =>
      expect(saveMark).toHaveBeenCalledWith(
        expect.objectContaining({
          tradeId: "00000000-0000-4000-8000-000000000001",
          currencyCode: "IRT",
          markPriceMinor: "294511",
          markPriceOn: "2026-12-17",
          source: "Nobitex",
          fetchedAt: nobitexQuote.fetchedAt,
        }),
      ),
    );
  });
});
