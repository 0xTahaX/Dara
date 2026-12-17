# Phase 15 market data contract (implementation in progress)

This document records only the provider contracts supplied by the owner and the non-database adapter currently implemented. It does not claim a fresh production fetch or a database connection.

## Provider ownership and symbols

| Provider | Owner-approved coverage                                     | Primary use                                     | Upstream interval / limit                                                                                             |
| -------- | ----------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| نرخ‌سنج  | `GET https://nerkh.jahankhahan.shop/data/live.json`         | IRT/Toman foreign exchange, gold, coins, silver | Source says the live file updates once per minute and asks clients to read any endpoint no more than once per minute. |
| Nobitex  | `GET https://apiv2.nobitex.ir/market/stats?dstCurrency=rls` | Crypto/RLS markets, including USDT/RLS          | Public endpoint; no API token. Documentation says at most 20 requests per minute.                                     |

The adapters are behind the `MarketDataProvider` contract in `src/lib/market-data/types.ts`. Requests use fixed server-side URLs only. There is no provider call from browser code and no provider API key.

Nerkhsanj symbols have the `nerkhsanj:` prefix; Nobitex markets use `nobitex:<market-key>`, for example `nobitex:usdt-rls`. Prefixes make source selection explicit. Nerkhsanj's `tether` and `bitcoin` fields are intentionally ignored. In particular, `nobitex:usdt-rls` is the sole USDT source; a Nobitex failure never silently switches USDT to Nerkhsanj.

Nerkhsanj supported IRT keys are explicitly allowlisted in the adapter: `dollar`, `euro`, `yuan`, `aed`, `lira`, `pound`, `cad`, `aud`, `chf`, `sar`, `qar`, `kwd`, `omr`, `iqd`, `afn`, `rub`, `inr`, `gold`, `gold24`, `coin`, `bahar`, `half`, `quarter`, `gram`, `mesghal`, and `silver`. Their documentation defines `gold` as one gram of 18-karat gold, `gold24` as one gram of 24-karat gold, `coin` as the Emami coin, `bahar` as Bahar Azadi, `half` and `quarter` as half/quarter coins, `gram` as the gram coin, `mesghal` as the gold mithqal, and `silver` as one gram of 999 silver. `usd.ounce` and `usd.silver-ounce` are deliberately omitted because they are USD-denominated and no verified conversion feed was provided.

Nobitex markets are accepted only when the returned market key matches `<lowercase-asset>-rls`; the quote is extracted only from that same market's `latest` field. The adapter does not replace a missing/invalid `latest` with `mark`, `bestBuy`, `bestSell`, `dayClose`, or another field. The supplied `usdt-rls` market is the confirmed symbol. The supported market list beyond that sample is learned from the provider's `dstCurrency=rls` response; verify which specific crypto symbols Dara should expose in the symbol picker before connecting persisted assets/trades.

## Unit verification

- نرخ‌سنج documentation states that all `rates.*` values are in **Toman**. Dara's existing `IRT` registry is also Toman with zero decimal places. These prices therefore map to `currency: IRT` unchanged. Example: `rates.dollar = 287580` → `287580 IRT` (تومان). Decimal text such as `rates.iqd = 185.2` is preserved as decimal text and is never rounded through a JavaScript float.
- Nobitex's `dstCurrency=rls` means the destination is **Rial (RLS)**. Dara's IRT is Toman, with 10 Rials per Toman. The exact integer conversion is decimal-point shifting, not floating-point division: `latest = "2945110" RLS` → `"294511"` IRT/Toman. This matches the supplied Nerkhsanj USDT price of `294545` Toman within the observed market difference; the two sources are not substituted for one another.
- The Nobitex example also has `mark = "2945480"`; the adapter intentionally uses documented `latest = "2945110"`, never `mark` as a fallback.
- A zero, negative, malformed, absent, or non-finite upstream price is omitted. If no valid quote remains for that provider, the provider result is an error and is not cached as valid.

The owner's recorded provider JSON is preserved in `tests/fixtures/market-data/`. Unit tests consume those fixtures; they do not make live network requests.

## Time, cache, staleness, and errors

Every provider request has a five-second abort timeout. The providers are cached independently for 60 seconds through Next's server data cache and the in-process service guard. Nerkhsanj's maximum request rate is one per minute; Nobitex documents 20 per minute. Per-provider failures do not block or replace the other provider's quotes.

`fetchedAt` means **when Dara received the upstream response**. It is not represented as an exchange event/trade timestamp unless the provider supplies one. Nerkhsanj `date` and `time` are kept verbatim as `sourceUpdatedAt`; an empty time is explicitly flagged stale because its documentation says that indicates an out-of-hours closing rate. The Nerkhsanj freshness threshold is 120 seconds (two documented one-minute update intervals). Nobitex freshness is 60 seconds since fetch, because the supplied `market/stats` response and documentation expose no per-market last-trade timestamp; the API's `latest` age cannot be independently proven from those fields. This limitation means Nobitex data is described as “time fetched”, not as a verified trade-time quote.

At the threshold or after a failed refresh, a retained last-good quote is returned only with `stale: true`, its original `fetchedAt`, and a stable provider error code when applicable. It is never refreshed to a new timestamp merely because it was read from cache. Without a last-good quote, the API returns the provider error and an empty quote list. Stable error codes are `TIMEOUT`, `RATE_LIMITED`, `UPSTREAM_UNAVAILABLE`, and `INVALID_PROVIDER_PAYLOAD`.

**Timestamp clarification required before calling Nerkhsanj data fresh:** the supplied fixture says `1405/09/26 15:31` (Tehran time), which corresponds to 2026-12-17, while the task environment date is 2026-12-07. The adapter preserves that source timestamp for display and currently bases its freshness age on `fetchedAt`; it does not infer or convert the Persian-calendar timestamp to UTC. Please confirm whether that timestamp is the intended provider example/date. A future implementation of source-time-based validation must convert Jalali date/time explicitly and reject future/over-age timestamps rather than assume the host timezone.

## HTTP/UI and database boundary

`GET /api/market/quotes` is a server route returning separate snapshots for نرخ‌سنج and Nobitex. Its browser-facing response is `no-store`; upstream requests are server-only and independently cached. The route does not read or write Supabase.

No market symbol is persisted in `assets` or `portfolio_trades` yet. The next database-dependent part is intentionally blocked pending the owner's approval of the proposed additive migration and RPC edits. Until then the existing assets and portfolio screens remain unchanged; none of their sample values are presented as live prices. Once approved and implemented, the UI may display only provider-qualified symbols, include source and fetch time, and require explicit user confirmation before writing a market-prefilled valuation/mark price.

## Verification status

- **Provider docs / unit contract:** supplied by the owner; fixtures are recorded and exact unit conversion is covered by local unit tests.
- **Live provider request from this sandbox:** not performed. The endpoint success and latency reported earlier were the owner's Preview test, not a price-payload verification from this code.
- **Database / migration:** no DDL, SQL, or RPC change has been run.
- **Browser behavior:** not verified; no Chromium or real-app sign-in is available in this sandbox.
