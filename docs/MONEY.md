# Money and Ledger Core

## Non-negotiable rules

- Store monetary amounts as `bigint` counts of the currency's smallest registered unit. Do not use JavaScript floating point for financial calculations.
- Every `Money` value carries its `CurrencyCode`. Never add, subtract, compare, or total different currencies without an explicit validated exchange rate.
- Use pure domain functions and immutable inputs. Expected failures return `Result<T>` (`{ ok: true, value } | { ok: false, error: { code, ...details } }`); UI layers map machine codes to user-facing copy.
- Internal ledger dates are Gregorian ISO date-only strings (`YYYY-MM-DD`). Date/time values such as quote timestamps require an explicit timezone. Supply `today`/`now`; do not hide the current clock inside domain logic.
- Legacy number-based IRT fixtures may enter the core only through `fromInteger`. It throws when the source number is not a safe integer. Convert back only at a presentation boundary using `toNumberForDisplay`, which returns `DISPLAY_PRECISION_LOSS` when the displayed currency precision cannot round-trip.

## Money type and currency registry

`src/lib/money/types.ts` defines:

```ts
type Money = Readonly<{ amount: bigint; currency: CurrencyCode }>;
```

`amount` is a minor-unit integer, not a decimal major-unit quantity. For example, USD `12.34` is `{ amount: 1234n, currency: "USD" }`; IRT uses whole Toman. The registry is `src/lib/money/currencies.ts`:

| Code | Decimal places | Unit       |
| ---- | -------------: | ---------- |
| IRT  |              0 | Toman      |
| USD  |              2 | US dollar  |
| EUR  |              2 | Euro       |
| AED  |              2 | UAE dirham |
| USDT |              6 | Tether USD |
| BTC  |              8 | Bitcoin    |
| ETH  |             18 | Ether      |

`money(amount, currency)` and `parseMoney` return a `Result`, including `UNKNOWN_CURRENCY` for unsupported codes. `fromInteger(number, currency)` is the explicit adapter for the current safe-integer mock data. `zero(currency)` constructs a zero value for a compile-time `CurrencyCode`.

## Operations and rounding

Use the exported operations from `src/lib/money`: `add`, `sub`, `negate`, `abs`, `compare`, `equals`, predicates, `min`, `max`, and `sum`. Operations that can compare or combine two values return `CURRENCY_MISMATCH` instead of converting implicitly. `sum([], currency)` is zero in the requested currency.

`allocate(money, ratios)` uses non-negative integer `bigint` weights and largest remainder. The parts sum exactly to the input. Remainders are ordered descending; exact ties go to the earlier input index. `split(money, parts)` delegates to equal allocation.

`ratioBp(part, total)` returns floor basis points (`part / total * 10,000`); a zero denominator returns `null`. `percentBreakdown` uses largest remainder so non-empty, positive-total groups sum to exactly `10,000n` basis points. Input order resolves ties. Empty input returns an empty list; a non-empty all-zero breakdown returns `ZERO_TOTAL` because a percentage of zero is undefined. Negative category amounts return `NEGATIVE_AMOUNT_IN_BREAKDOWN`.

`mulDecimal(money, decimalString, rounding)` accepts a plain signed decimal string (no exponent notation) and returns a minor-unit result. The explicit rounding modes are:

- `floor`: toward negative infinity.
- `ceil`: toward positive infinity.
- `half_up`: nearest; exact ties away from zero.
- `half_even`: nearest; exact ties to an even integer magnitude.

No money calculation uses `number`, `parseFloat`, `toFixed`, or `Math.*`. `src/lib/money/display.ts` is the sole exception for checked conversion to presentation numbers. A small display-only compatibility adapter there preserves the existing number-returning selector contract; its values must not be used for further finance logic.

## Parsing, formatting, and serialization

- `parseMoney("12345.67", "USD")` strictly parses decimal text without floating point and rejects invalid syntax or excess currency precision.
- `toDecimalString(money)` returns an ungrouped decimal string at the currency's registered precision.
- `serializeMoney(money)` emits `{ amount: string, currency }`; `deserializeMoney(unknown)` validates and returns a `Result`.
- BigInt is not JSON-safe. Transport the minor-unit amount as decimal `TEXT`, never a JSON number. The Dara ledger stores supported-currency minor units as exact PostgreSQL `numeric`, constrains them to integral values with a `< 10^38` bound, and validates text inputs in SQL RPCs before casting. `numeric` is intentional even where `bigint` might fit current fixtures: the approved cross-currency contract shares one bound and does not risk JavaScript numeric decoding. Do not return raw numeric values through the API; RPC read results serialize them as text.
- Existing `formatNumberFa`, `formatToman`, and the new `formatMoney` accept the core `Money` type without converting amounts through floating point. `formatToman` accepts only IRT.

## Exchange rates

`ExchangeRate.rate` is an exact positive rational `{ numerator: bigint, denominator: bigint }`, interpreted as major quote units per major base unit. A rate also contains `base`, `quote`, `source`, and timezone-qualified ISO `fetchedAt`. `validateExchangeRate` checks the pair, positivity, source and timestamp. `convert` requires the money currency to equal `base`, applies the currency decimal scales and an explicit rounding mode, and returns both `{ money, rateUsed }`. `invertRate` reverses the pair and rational. `isRateFresh(rate, now, maxAgeMs)` uses the supplied clock.

`convertTotalsToBase` is an explicit helper: it accepts the target base, the caller-provided rates and rounding mode; it returns `MISSING_EXCHANGE_RATES` with all unresolved pairs. Only direct and inverse pairs are supported (no implicit triangulation). Totals elsewhere remain grouped per currency.

## Ledger

`src/lib/ledger/` keeps storage-shaped domain records independent of React, repositories, and UI. Accounts have an ID, currency, and opening `Money`; transactions have IDs/status/date/type/amount and account or transfer references. `accountBalance` applies only active movements belonging to an account. Transfers affect both account balances, but not income/expense totals. Voiding preserves the row and excludes it from calculations; amendments are represented as void-plus-new-active-row. `periodTotals` checks duplicate IDs, uses inclusive ISO bounds, ignores void rows and transfers, and returns income/expense/net arrays per currency. `expenseBreakdown` returns per-currency category totals with exact basis-point shares. `monthlySeries` groups the requested ISO range using the existing Jalali month helper. `validateTransfer` rejects cross-currency transfers and, unless `allowNegativeBalance` is explicitly set, overdrafts.

Important machine-readable errors include `CURRENCY_MISMATCH`, `RATE_CURRENCY_MISMATCH`, `CROSS_CURRENCY_TRANSFER_UNSUPPORTED`, `INSUFFICIENT_FUNDS`, `DUPLICATE_TRANSACTION_ID`, `ALREADY_VOID`, `INVALID_DATE_RANGE`, and `MISSING_EXCHANGE_RATES`. Field validation errors include a `field` property. Callers should branch on `error.code`; do not display the machine code directly to users.

## Phase 5-B domain integrations

`src/features/{installments,goals,debts,assets,portfolio}/domain.ts` owns the feature-specific financial rules using immutable `Money`/`bigint` inputs and machine-coded `Result` errors. Their selectors adapt existing IRT fixtures through `src/features/shared/domain-money-adapter.ts`; these adapters check legacy-safe integer conversion and deliberately reject non-IRT values where the existing view model cannot represent them. Domain APIs remain multi-currency and grouped by currency.

- Installment schedules allocate the post-prepayment principal with largest remainder, clamp dates at Jalali month ends, and create a ledger expense only for an actual prepayment/payment. Payment IDs are idempotent, completed payments cannot be repeated, cancellation preserves history, and schedule edits are locked after prepayment or installment payment. Statuses are `paid`, `partial`, `overdue`, and `upcoming` for installments, and `completed`, `overdue`, `in_progress`, `pending`, or `cancelled` for plans. A partially paid installment past due is `overdue` with `partial: true` retained in status info.
- Goal contributions are unique, positive, same-currency ISO-date entries. Progress is capped at 10,000 basis points; overall progress is weighted by target amounts per currency. Monthly contributions use Jalali month ranges. Completion estimates average the supplied number of full preceding Jalali months and return `null` if there is no usable contribution rate or no remaining target.
- Debt domain selectors use explicit ISO `today`; since Phase 11-B, `/debts` reads and mutates the signed-in user's records through the authenticated Phase 11-A RPCs. Debt payments require an IRT account and atomically create one matching ledger transaction.
- Assets and portfolio values, cost basis, trade notional, fees, realized P&L, positions, and return/win rates run through bigint domain calculations. Legacy trade quantities are represented as thousandths; domain quantities are decimal strings and are multiplied using decimal-safe integer operations with the explicit `half_even` minor-unit rounding mode (`PORTFOLIO_QUANTITY_ROUNDING`). Asset and portfolio distributions use largest remainder and return basis points totaling exactly 10,000 when the total is positive. Cash assets still come from the account-ledger selector. Historical sample prices remain illustrative. Phase 15 adds separate live reference-price boards; asset quotes are not persisted, and confirmed portfolio marks affect only open-position valuation (not cash or the ledger). Only IRT assets/trades can be linked or marked.
- Report savings rate is an integer `savingsRateBp` from the ledger and is `null` when income is zero. The report UI renders null as `—`; deterministic best-month ties select the first month in the supplied trend (normally chronological). Expense legends, asset shares, and portfolio distributions use exact basis points; decimal strings/numbers are presentation adapters only and must never be reused in calculations.

The current IRT-only UI adapters do not provide currency conversion or aggregate mixed-currency values. Debt data is now owner-scoped and persistent through the existing RPC boundary; the guarded CI auth bypass still uses mocks. Assets and portfolio remain mock-backed. The applied debt rules are authoritative in the Phase 11-A section below.

## Phase 9-A/9-B persisted installment ledger

The Phase 9-A database contract is now connected to `/installments` through the server-only repository and authenticated Server Actions. Plans, scheduled dues, and payment history use IRT integer minor units, PostgreSQL `numeric` bounded below `10^38`, and decimal text across every RPC boundary, including nested read JSON. The app validates all responses with Zod and uses the signed-in SSR session; no client-supplied user ID, service-role key, direct table DML, or new schema/policy path is used.

Plan/item status is derived from active payments plus explicit `p_today`; only `cancelled_at` is stored for lifecycle. `getTodayIso()` supplies an injected-clock-friendly ISO date in `Asia/Tehran` to server selectors. Due rows do not change account cash or create ledger entries. Actual prepayments/installment payments require an IRT account and sufficient balance, then atomically create one expense transaction linked to one payment. Idempotent retries return existing linked IDs. Voiding uses the dedicated payment RPC to void both rows; generic transaction void is rejected for installment-linked transactions. Selectors retain void rows for history but exclude them from paid totals, including voided prepayments.

An active payment locks schedule changes; title/store/note edits remain permitted. Voiding all active payments unlocks the schedule. Cancellation preserves records and blocks later payments; no hard-delete operation is available. Composite owner/currency FKs, forced owner-only RLS, selected non-money authenticated column reads, RPC-only writes, and no `anon`/`service_role` privileges form the database boundary. The existing number-based IRT UI adapter converts only checked safe integers and fails closed above that range; it does not round or truncate. SQL rollback probes confirm linked transaction, account-balance, and report-period effects. No real owner browser login was performed in this sandbox; see `docs/DATA_ACCESS.md` for verified RPC results and the Persian manual checklist.

## Phase 11-A debt database contract

At the end of Phase 11-A the applied debts schema existed without an app consumer; Phase 11-B now connects `/debts` as described below. Debts use IRT integer minor units. Directions are `i_owe` and `owed_to_me`; counterparty is free text. A debt has positive principal, optional due date/reminder days (0–365), informational rate basis points and note, and archive metadata. `interest`, `fee`, and `adjustment` charges are manually recorded positive entries; no automatic accrual occurs and charges do not touch accounts or the ledger. Remaining is principal plus active charges minus active payments.

Each successful payment requires the owner's same-currency IRT account, is positive/idempotent/non-overpaying, and atomically creates one linked transaction with NULL category: `expense` for `i_owe`, `income` for `owed_to_me`. I-owe expenses use the normal overdraft check; owed-to-me income does not. Debt creation has no ledger effect. Payments therefore appear in ordinary income/expense reports until an exclusion feature is decided. Paired reversal is only through `void_debt_payment`; generic `void_transaction` rejects linked debt and installment payments. Reversing owed-to-me income follows the core balance guard and can fail with `INSUFFICIENT_FUNDS`. Charge void is rejected if it would make remaining negative. Principal/direction edits are blocked while active payment/charge activity exists; descriptive details remain editable. Archive keeps history and blocks new charges/payments.

`get_debts(p_today DEFAULT CURRENT_DATE)` computes `paid` at zero remaining, `overdue` only when remaining is positive and due date is strictly before `p_today`, otherwise `active`, and returns the archived flag. It serializes every amount as decimal text, including nested charge/payment histories. No reminder scheduling is present. All debt tables use forced owner-only RLS, safe-column SELECT grants, and RPC-only writes; all public RPCs derive the actor from `auth.uid()`, use `SECURITY DEFINER` with empty search path, and are executable by `authenticated` only. See `supabase/README.md` for signatures, stable errors, applied migration map, tests, and observed limitations.

## Phase 11-B authenticated debt application

`/debts` now resolves through the server-only repository selector: normal requests use the signed-in SSR user's existing eight RPCs; only the CI auth bypass uses the mock debt repository. Server Actions validate every input and authenticate without accepting a caller owner ID. Payment idempotency keys are stable across an uncertain retry, rotate on changed input, and reset only on success or dialog reopen. `/debts`, `/accounts`, `/transactions`, `/reports`, and `/dashboard` are revalidated after mutations. The generic transaction-void action directs linked debt payments to `/debts`.

RPC amount values remain decimal text until validated and mapped with `BigInt`; the existing number-based IRT UI adapter rejects principal/charge/payment/aggregate values above the exact safe-integer range. `get_debts` status is checked against the single Tehran `getTodayIso()` supplied as `p_today`. A fresh live probe used synthetic identities only in `BEGIN … ROLLBACK` and reconciled debt summary/history with the transaction, account balance, and report period. It did not test a real app browser sign-in. See `docs/DATA_ACCESS.md` for exact observed contracts, probes, deviations, and the unverified owner checklist.

## How to add a currency

1. Add its code, decimal count, display name, and symbol to `CURRENCY_REGISTRY`.
2. Add parse/format examples and boundary tests for its minor-unit scale.
3. Confirm that exchange conversion applies both base and quote decimal scales correctly.
4. Document its minor unit and compatible PostgreSQL `numeric` precision before persisting it.
5. Do not add a currency by changing the shared legacy IRT type; migrate that domain explicitly.

## How to add a money calculation

1. Define its input/output domain types using `Money` and explicit currency/date/rate parameters.
2. Implement it in `src/lib/money` or `src/lib/ledger` using `bigint`; return a `Result` for expected business failures.
3. Keep the function pure and do not mutate inputs or access the clock, storage, network, or UI.
4. Add explicit boundary tests plus `fast-check` properties where algebraic invariants apply.
5. Adapt to legacy number-based UI types only at a checked boundary; never feed a display number back into a calculation.
6. Run lint, typecheck, all unit tests, and production build; verify existing golden selector snapshots remain unchanged.

## Phase 10-A database goal rules

The owner has explicitly chosen standalone goal contributions for now: a contribution does not create a ledger transaction and does not change any account balance. Goal savings can therefore differ from cash available in Dara's accounts by design; no hidden account movement or expense is inferred. This rule applies to the current database contract and can change only with a later owner-approved workflow.

The applied goals schema currently accepts IRT only. It retains the same `currency_code` field and supported-currency validation family as core tables, with an additional IRT-only constraint. Every target/contribution amount is a positive integral minor-unit `numeric` below `10^38`; all RPC money is decimal text. A contribution's currency must match its goal through both RPC validation and a composite `(user_id,goal_id,currency_code)` foreign key.

The database does not store progress, remaining amount, completion, or aggregate totals. `get_goals(p_today,...)` computes current from active contributions, remaining as `max(target-current,0)`, progress as `floor(current * 10000 / target)` clamped to `0..10000`, and completed when current is at least target. An empty goal safely reports zero progress and full remaining. The supplied `p_today` is echoed as `as_of_date`; status remains the domain's computed `in_progress|completed` and is not persisted.

Contribution history is append-preserving: clients cannot insert/update/delete table rows directly; `add_goal_contribution` uses a per-user unique idempotency key and rejects a reused key with a different payload; `void_goal_contribution` is the only supported status transition and keeps the reason/timestamp/history. A contribution date must be on/after `start_date` and no later than PostgreSQL `CURRENT_DATE + 30` days. `archive_goal` preserves a goal and its contribution history; no `delete_goal` RPC is provided. Target edits are allowed only as positive integer values; existing progress is recomputed against the new target.

Estimated completion is deliberately not stored or calculated in SQL. Phase 10-B derives the display estimate from contribution dates and the TypeScript Jalali-month domain. `get_goals` returns all active and void contributions (with amounts as text), plus optional `saved_this_month_minor` when an inclusive Gregorian date window is supplied by the caller.

## Phase 10-B application integration

The authenticated goals repository validates the complete `get_goals` payload before mapping the SQL decimal strings to bigint Money. The UI adapter requires safe integer IRT amounts because its existing display components consume numbers; it rejects out-of-range values instead of rounding. `current_amount_minor`, `remaining_amount_minor`, `progress_bp`, and `completed` come from the RPC and remain authoritative in `/goals`, dashboard goal summaries, and the reports status card. Cross-page display metrics use one shared selector; overall progress is weighted by target using integer basis points.

The server loader takes one Tehran `getTodayIso()` and derives this-month bounds with the Jalali calendar helper before calling `get_goals`. Estimates are TypeScript-only: active contributions in the preceding six full Jalali months determine an integer monthly rate; voided history is retained for details but excluded from that rate and all totals. With no usable rate or a completed target, no date is estimated. A displayed date is explicitly marked «تخمین».

Goal contributions remain separate from the ledger: they do not create transactions, change account balances, or enter income/expense totals. This standalone behavior was checked in the rollback-only Phase 10-B contract probe recorded in `docs/DATA_ACCESS.md`; no persistent fixture or owner data was written. The goal feature adds no schema, migration, policy, grant, or dependency changes.

## Phase 12-A asset money rules

Asset cost basis and every manual valuation are nonnegative integer IRT minor-unit amounts represented as exact unconstrained PostgreSQL `numeric` with a fractional/integer and `< 10^38` bound. Zero is valid for both and remains editable. SQL RPC inputs and outputs use decimal text; the database never routes these values through JavaScript `number`. The RPC-only `get_assets` read serializes cost/value amounts, quantity, and internal creation-order values as text, preserving values beyond JavaScript's safe integer and PostgreSQL bigint ranges.

Asset valuation is manual, not market-derived. A first valuation is committed atomically with the asset; repeated per-user idempotency keys return the same asset/valuation or reject conflicting payloads. Latest active value is selected by `valued_on`, then identity-backed creation order. Void retains valuation history and falls back to the next latest active snapshot; the last active valuation cannot be voided. Archiving preserves the asset/history and blocks edits and new valuations. Standalone asset create/edit/value/void/archive never changes account balances, writes ledger transactions, or affects reports. Quantity and unit are informational; growth, share allocations, totals, and distribution percentages belong to TypeScript only.

Only `IRT` is accepted for Phase 12-A assets and valuations, with an explicit currency field/check and a composite same-owner/same-currency valuation FK. Cash is derived from account balances and is not an asset category. Valuation dates accept at most one day ahead of the `Asia/Tehran` business date to tolerate a client date near the UTC/Tehran boundary. `opened_on` means the acquisition/opening date and is limited to today or earlier on the Tehran calendar; timestamps themselves remain UTC instants. `/assets` remains mock-backed until Phase 12-B.
