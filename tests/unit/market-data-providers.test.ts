import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  NerkhsanjProvider,
  NobitexProvider,
  NERKHSANJ_LIVE_URL,
  NOBITEX_MARKET_STATS_URL,
  type FetchLike,
  positiveDecimal,
  rialsToTomans,
} from "@/lib/market-data/providers";
import { MarketProviderError } from "@/lib/market-data/types";

const fixture = (name: string) =>
  JSON.parse(
    readFileSync(
      fileURLToPath(
        new URL(`../fixtures/market-data/${name}`, import.meta.url),
      ),
      "utf8",
    ),
  ) as unknown;

const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const fixedNow = () => new Date("2026-12-17T12:01:00.000Z");

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("recorded provider contracts and exact unit normalization", () => {
  it("accepts Nerkhsanj toman rates and omits its crypto keys by source policy", async () => {
    const fetcher = vi
      .fn<FetchLike>()
      .mockResolvedValue(response(fixture("nerkhsanj-live.json")));
    const provider = new NerkhsanjProvider({ fetcher, now: fixedNow });
    const quotes = await provider.fetchQuotes();

    expect(fetcher).toHaveBeenCalledWith(
      NERKHSANJ_LIVE_URL,
      expect.objectContaining({
        method: "GET",
        signal: expect.any(AbortSignal),
      }),
    );
    expect(quotes).toContainEqual(
      expect.objectContaining({
        symbol: "nerkhsanj:dollar",
        price: "287580",
        currency: "IRT",
        source: "نرخ‌سنج",
        sourceUpdatedAt: "1405/09/26 15:31 Asia/Tehran",
      }),
    );
    expect(quotes).toContainEqual(
      expect.objectContaining({ symbol: "nerkhsanj:gold", price: "25140100" }),
    );
    expect(quotes).toContainEqual(
      expect.objectContaining({ symbol: "nerkhsanj:iqd", price: "185.2" }),
    );
    expect(quotes.some((quote) => /tether|bitcoin/.test(quote.symbol))).toBe(
      false,
    );
    expect(
      quotes.every((quote) => quote.fetchedAt === fixedNow().toISOString()),
    ).toBe(true);
  });

  it("marks a Nerkhsanj close-of-market snapshot stale when the source omits its time", async () => {
    const data = fixture("nerkhsanj-live.json") as Record<string, unknown>;
    const fetcher = vi
      .fn<FetchLike>()
      .mockResolvedValue(response({ ...data, time: "" }));
    const quotes = await new NerkhsanjProvider({
      fetcher,
      now: fixedNow,
    }).fetchQuotes();
    expect(quotes.length).toBeGreaterThan(0);
    expect(quotes.every((quote) => quote.stale)).toBe(true);
    expect(quotes[0]?.sourceUpdatedAt).toContain("no time published");
  });

  it("uses Nobitex latest in RLS and divides by ten exactly to app IRT/toman", async () => {
    const fetcher = vi
      .fn<FetchLike>()
      .mockResolvedValue(response(fixture("nobitex-usdt-rls.json")));
    const provider = new NobitexProvider({ fetcher, now: fixedNow });
    const quotes = await provider.fetchQuotes();

    expect(fetcher).toHaveBeenCalledWith(
      NOBITEX_MARKET_STATS_URL,
      expect.objectContaining({
        method: "GET",
        signal: expect.any(AbortSignal),
      }),
    );
    expect(quotes).toEqual([
      expect.objectContaining({
        symbol: "nobitex:usdt-rls",
        price: "294511",
        currency: "IRT",
        source: "Nobitex",
      }),
    ]);
    expect(quotes[0]?.price).not.toBe("294548"); // Never substitute `mark`.
    expect(rialsToTomans("2945110")).toBe("294511");
    expect(rialsToTomans("185.2")).toBe("18.52");
    expect(rialsToTomans("10")).toBe("1");
  });

  it("never treats zero, negative, missing, or malformed prices as quotes", async () => {
    expect(positiveDecimal(0)).toBeNull();
    expect(positiveDecimal(-1)).toBeNull();
    expect(positiveDecimal("0")).toBeNull();
    expect(positiveDecimal("-2.5")).toBeNull();
    expect(positiveDecimal("NaN")).toBeNull();
    expect(positiveDecimal(Number.MAX_SAFE_INTEGER + 1)).toBeNull();
    expect(positiveDecimal(undefined)).toBeNull();

    const nerkh = fixture("nerkhsanj-live.json") as {
      date: string;
      time: string;
      rates: Record<string, unknown>;
    };
    const invalidNerkh = {
      ...nerkh,
      rates: { dollar: 0, euro: -1, yuan: "not-a-price" },
    };
    await expect(
      new NerkhsanjProvider({
        fetcher: vi.fn<FetchLike>().mockResolvedValue(response(invalidNerkh)),
        now: fixedNow,
      }).fetchQuotes(),
    ).rejects.toMatchObject({ code: "INVALID_PROVIDER_PAYLOAD" });

    const nobitex = fixture("nobitex-usdt-rls.json") as {
      status: string;
      stats: Record<string, Record<string, unknown>>;
    };
    const invalidNobitex = {
      ...nobitex,
      stats: { "usdt-rls": { ...nobitex.stats["usdt-rls"], latest: "0" } },
    };
    await expect(
      new NobitexProvider({
        fetcher: vi.fn<FetchLike>().mockResolvedValue(response(invalidNobitex)),
        now: fixedNow,
      }).fetchQuotes(),
    ).rejects.toMatchObject({ code: "INVALID_PROVIDER_PAYLOAD" });
  });

  it("maps provider rate limits and malformed JSON to stable errors", async () => {
    const limited = vi
      .fn<FetchLike>()
      .mockResolvedValue(new Response("", { status: 429 }));
    await expect(
      new NobitexProvider({ fetcher: limited }).fetchQuotes(),
    ).rejects.toMatchObject({ code: "RATE_LIMITED" });

    const malformed = vi
      .fn<FetchLike>()
      .mockResolvedValue(new Response("not-json", { status: 200 }));
    await expect(
      new NerkhsanjProvider({ fetcher: malformed }).fetchQuotes(),
    ).rejects.toMatchObject({ code: "INVALID_PROVIDER_PAYLOAD" });
  });

  it("applies a request timeout, including slow response headers", async () => {
    vi.useFakeTimers();
    const fetcher: FetchLike = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener(
          "abort",
          () => reject(new Error("aborted")),
          {
            once: true,
          },
        );
      });
    const pending = new NerkhsanjProvider({
      fetcher,
      timeoutMs: 50,
    }).fetchQuotes();
    const rejected = expect(pending).rejects.toMatchObject<
      Partial<MarketProviderError>
    >({
      code: "TIMEOUT",
    });
    await vi.advanceTimersByTimeAsync(50);
    await rejected;
  });
});
