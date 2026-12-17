# Phase 15 market data contract (implemented; database wiring applied on development)

This document records owner-approved provider contracts and current development behavior. It does not claim a fresh provider fetch or a Production database connection.

## Provider ownership and symbols

| Provider | Owner-approved coverage                                     | Primary use                                     | Upstream interval / limit                                                                                             |
| -------- | ----------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| نرخ‌سنج  | `GET https://nerkh.jahankhahan.shop/data/live.json`         | IRT/Toman foreign exchange, gold, coins, silver | Source says the live file updates once per minute and asks clients to read any endpoint no more than once per minute. |
| Nobitex  | `GET https://apiv2.nobitex.ir/market/stats?dstCurrency=rls` | Crypto/RLS markets, including USDT/RLS          | Public endpoint; no API token. Documentation says at most 20 requests per minute.                                     |

The adapters are behind the `MarketDataProvider` contract in `src/lib/market-data/types.ts`. Requests use fixed server-side URLs only. There is no provider call from browser code and no provider API key.

Nerkhsanj symbols have the `nerkhsanj:` prefix; Nobitex markets use `nobitex:<market-key>`, for example `nobitex:usdt-rls`. Prefixes make source selection explicit. Nerkhsanj's `tether` and `bitcoin` fields are intentionally ignored. In particular, `nobitex:usdt-rls` is the sole USDT source; a Nobitex failure never silently switches USDT to Nerkhsanj.

Nerkhsanj supported IRT keys are explicitly allowlisted in the adapter: `dollar`, `euro`, `yuan`, `aed`, `lira`, `pound`, `cad`, `aud`, `chf`, `sar`, `qar`, `kwd`, `omr`, `iqd`, `afn`, `rub`, `inr`, `gold`, `gold24`, `coin`, `bahar`, `half`, `quarter`, `gram`, `mesghal`, and `silver`. Their documentation defines `gold` as one gram of 18-karat gold, `gold24` as one gram of 24-karat gold, `coin` as the Emami coin, `bahar` as Bahar Azadi, `half` and `quarter` as half/quarter coins, `gram` as the gram coin, `mesghal` as the gold mithqal, and `silver` as one gram of 999 silver. `usd.ounce` and `usd.silver-ounce` are deliberately omitted because they are USD-denominated and no verified conversion feed was provided.

Nobitex supports exactly the owner-selected `btc-rls`, `eth-rls`, and `usdt-rls` symbols in the application. The quote is extracted only from that market's `latest` field. The adapter does not replace a missing/invalid `latest` with `mark`, `bestBuy`, `bestSell`, `dayClose`, or another field. The supplied fixture confirms the `usdt-rls` response shape; BTC and ETH prices are not fabricated in tests and will be read only when those markets appear in the live provider response.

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

The owner confirmed that the supplied Nerkhsanj date/time is correct. The adapter preserves the provider's Persian-calendar timestamp verbatim for display and bases staleness on `fetchedAt`; it does not reinterpret the provider string as a host-local timestamp. A future source-time-based validator must convert the Jalali date/time explicitly and use `Asia/Tehran`, never assume the host timezone.

## HTTP/UI and database boundary

`GET /api/market/quotes` is a server route returning separate snapshots for نرخ‌سنج and Nobitex. Its browser-facing response is `no-store`; upstream requests are server-only and independently cached. The route does not read or write Supabase.

`/assets` includes an independent نرخ‌سنج reference board; `/portfolio` shows Nobitex BTC/RLS, ETH/RLS, and USDT/RLS markets. Per-record UI supports provider-qualified links, source/fetch time, and stale/error states. Asset values can be prefilled into an editable valuation form using exact quantity × quote math; saving still requires explicit confirmation and records provenance. Open-trade marks are saved only after explicit confirmation and alone affect open-position valuation. Missing/stale/error quotes cannot be saved as fresh and never fall back across providers.

The development database persists only allowlisted market symbols and user-confirmed IRT trade marks through the Phase 15 RPCs. Asset quote values are not stored as valuations. The migration is [`supabase/migrations/20261217150000_phase15_market_links.sql`](../supabase/migrations/20261217150000_phase15_market_links.sql), registered remotely as `20261217154626`; the exact contracts and rollback record are in [`docs/PHASE15_MARKET_LINKS.md`](PHASE15_MARKET_LINKS.md). Asset and trade link/mark flows reject USD and IRR, and exact BTC/ETH/USDT matching is checked both in the UI and server-side. No Production database change was made.

## Verification status

- **Provider docs / unit contract:** supplied by the owner; fixtures are recorded and exact unit conversion is covered by local unit tests.
- **Live provider request from this sandbox:** not performed. The endpoint success and latency reported earlier were the owner's Preview test, not a price-payload verification from this code.
- **Database / migration:** applied to Dara development; the rollback-only Phase 15 contract SQL passed 36/36 assertions. No Production database change was made.
- **Browser behavior:** not verified; no Chromium or real-app sign-in is available in this sandbox.
