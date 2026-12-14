# Phase 8: ledger and report data access

## Scope and repository selection

### Server Action module rule

A file with `'use server'` may export only async functions. Keep shared constants, objects, and types in a separate ordinary module; do not export values or types from Server Action modules. This prevents Next.js from rejecting the module at runtime.

`src/features/shared/data-repositories.ts` is the server-only resolver. In normal requests it exposes authenticated Supabase repositories for accounts, categories, transactions, and reports, plus the existing mock repositories for debts, goals, installments, assets, and portfolio. The request-scoped Supabase client is created from the SSR cookie session and each repository validates `auth.getUser()` before a read or write. No service-role key or caller-provided `user_id` is used. The complete mock set is selected only when `E2E_AUTH_BYPASS=true` and `VERCEL` is absent.

Server Components load data and pass serializable props to Client Components. Database money is parsed from decimal TEXT and retained as integer text in reports; report amounts are not converted to floating point. Legacy number-based ledger views still use the checked safe-integer adapter and fail closed rather than rounding or truncating. The app writes only IRT. Account summaries group balances by currency and never sum different currencies. Transaction, dashboard, and report ledger views intentionally select IRT rows only; no FX conversion or mixed-currency chart is performed.

## Applied RPC contract

Live catalog inspection of Dara (`ubukhwyfqomoniicmrht`) and the Phase 6-B migration files confirm these signatures. Authenticated column grants intentionally exclude `accounts.opening_balance_minor`; the app reads account metadata only and gets all current amounts from `get_account_balances()`. Do not add the opening-balance column to the direct table query or broaden the grants merely to satisfy the UI:

| RPC                    | Inputs                                                                                          | Result                                                                                |
| ---------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `create_account`       | name, type, currency, opening minor-unit TEXT, institution                                      | `uuid`                                                                                |
| `create_category`      | name, category type, icon key, color token                                                      | `uuid`                                                                                |
| `create_transaction`   | income/expense, date, amount TEXT, currency, account/category IDs, description, idempotency key | `uuid`                                                                                |
| `create_transfer`      | source/destination account IDs, amount TEXT, currency, date, idempotency key, description       | `uuid`                                                                                |
| `void_transaction`     | transaction ID, required void reason                                                            | `uuid`                                                                                |
| `get_account_balances` | none                                                                                            | `(account_id uuid, currency_code text, balance_minor text)` rows                      |
| `get_transactions`     | optional `p_from_date`, `p_to_date`                                                             | transaction rows with amount TEXT, relationships, status/void metadata and timestamps |
| `get_period_totals`    | required from/to dates                                                                          | per-currency income, expense and net TEXT rows                                        |

The live functions are SECURITY DEFINER with the fixed empty search path and authenticated grants recorded by the core migrations. Reads/writes flow through the signed-in SSR client and these RPCs; there is no browser database client used by the ledger UI.

### Contract verification

A fresh rollback-only contract run on the live project used a synthetic Auth user and authenticated JWT claims, never the owner account. It passed six assertions: idempotent transaction retry, source/destination balances, transfer-excluded period totals, transaction result row shape, and void exclusion from expense totals. The transaction ended with `ROLLBACK`; no test data was retained. This verifies the database RPC contract, not a live browser login, email flow, or Vercel deployment. The user cannot sign in to the production project from this sandbox, so those flows remain owner verification.

### Differences from the design proposal and limitations

- The Phase 6-A proposal describes proposed contracts, not the applied RPC API. In particular, `get_transactions` supports only an optional paired date range and returns all matching rows; it has no type/category/account/search/limit/offset parameters. `void_transaction` requires a reason even though the UI presents the reason as optional; the Server Action supplies a stable default reason when omitted. No schema or migration changes were made for Phase 8-A.
- Transaction list type/category/account/search filters run on the server after the supported date RPC returns rows; search includes description, related account names, and category name. Pagination is 25 rows per server-rendered page and the URL query is parsed through a strict allow-list. Because the applied RPC has no page arguments, the server currently receives all date-matching rows before filtering and slicing. This is a per-user memory/latency cap gap; add an approved paginated RPC in a future migration rather than claiming database-side pagination.
- Dashboard balance, current-period income/expense, monthly trend, expense breakdown, and recent transactions are ledger-backed. Trend and breakdown derive from up to 500 IRT transactions returned for the 12-month window; the existing RPC does not cap its result, so this caps domain aggregation and props, not database response size. Dashboard month totals come from `get_period_totals`; account balances come from `get_account_balances`. The goal-savings stat, goal card, and note card remain fixed sample content, each marked with a visible `نمونه` badge.
- The UI supports exact safe-integer IRT input/display only for transaction create, transfer and opening balances. Database currencies remain grouped in account summaries, but non-IRT transactions are outside Phase 8-A ledger views and are not included in IRT totals. Large values outside JavaScript's safe integer range fail closed instead of losing precision.
- Search and pagination are over the rows returned by `get_transactions`; no full-text index or SQL-side filtering was added. Transfers and void rows remain visible in history; transfers and void rows are excluded from period income/expense totals. Transactions cannot be edited in place; the only row action is void.

## Phase 8-B: reports loader (`/reports`)

- `src/features/reports/loader.ts` is the server-side reports loader selected through the same resolver. It calls `get_period_totals(from,to)` and `get_account_balances()` once for each request, then requests `get_transactions` over non-overlapping Jalali-month date ranges. Responses are Zod-validated at the RPC boundary; money crosses and remains as signed/unsigned integer TEXT and becomes `bigint` only in pure ledger selectors.
- `?period=1m|3m|6m|12m` is Zod-validated; an invalid or repeated value safely falls back to `3m`. The periods mean the current Jalali month-to-date, current plus two months, current plus five months, or current plus eleven months. Range start is the first day of the oldest included Jalali month and range end is explicit `today`; RPC date bounds are inclusive. Each trend point exists even when its month has no transactions.
- IRT period totals use `get_period_totals`; trend, expense breakdown, and best month use the shared bigint ledger functions. Transfer and void rows do not affect these calculations. The app compares RPC totals with the same period selector when the transaction set is below the cap. Equal best-month net values choose the earlier month in chronological order. Expense shares use exact basis points summing to 10,000.
- The page is IRT-only. Non-IRT totals, transaction rows, or account balances trigger an explanatory note and are never combined with IRT. Account net balance sums only the IRT rows from `get_account_balances()`. The goal-status card is still mock and carries its own `نمونه` badge.
- Analysis transactions are capped at 5,000 IRT rows, fetched newest Jalali month first. The UI shows a notice when the cap is hit; the `get_period_totals` stat cards remain full database aggregates. **Scale limitation:** `get_transactions` has no limit/offset/cursor argument, so the database still returns every row in each requested month before the application applies its cap. A large individual month can therefore exceed the in-memory cap. A future additive SQL aggregate/pagination design should replace this approach; no schema, migration, or policy change was made in Phase 8-B.
- The live read-only catalog confirmed both RPCs accept inclusive `BETWEEN` bounds. A synthetic authenticated contract test inserted only fake rows inside `BEGIN` and finished with `ROLLBACK`; six assertions passed for start/end inclusivity, out-of-range exclusion, transfer exclusion, void-aware totals, and history row visibility. No owner identity or persistent test data was used. This verifies RPC behavior, not a signed-in browser session.

## Owner's manual app checklist

The following is not verified by the sandbox. After deploying with the canonical origin and an owner-controlled login:

1. Create a cash, wallet, and bank IRT account with zero and nonzero opening amounts. Confirm account balances and grouped summaries match.
2. Record one income and one expense; reload `/transactions`, `/accounts`, and `/dashboard`. Confirm idempotency-safe submission, category/account labels, period totals and Jalali dates.
3. Transfer between two IRT accounts, confirm both derived balances move and income/expense totals do not.
4. Filter by dates (both endpoints and one-sided), type, category, account and Persian text; reload/bookmark the URL and verify the 25-row pagination.
5. Void an active transaction and confirm its history remains, the status is visible, balances/totals update, and no edit/delete action exists.
6. Compare `/reports?period=1m` with the current Jalali month in `/transactions` and `/dashboard`: income, expense, profit/loss, savings rate, monthly trend and category shares should agree. Confirm the IRT account-balance sum matches `/accounts`; select `3m`, `6m`, and `12m`, reload/bookmark the URL, and verify every metric changes together. Check the sample badge is limited to the goals card and that negative amounts keep the sign before the digits.
7. Verify no non-IRT amount is included in an IRT total. Goals, installments, debts, assets, portfolio, notes and notifications remain mock-backed and individually labeled where applicable; `/reports` itself is real except for the goals card.

Successful live SQL contract tests do not substitute for this browser/deployment checklist.

## Phase 9-A installment database boundary

The connected database has installment storage and RPCs, but the application has **not** been integrated. `/installments`, its forms and its repository are still mock-backed and preview-only. No page, server action, repository, UI, or browser contract was changed as part of Phase 9-A. Do not describe the feature as live in the app.

The approved future Phase 9-B boundary (catalog-verified on Dara) consists of authenticated RPCs only:

- `create_installment_plan(text,text,text,text,text,integer,integer,date,uuid,jsonb,text,date)` → plan UUID, optional prepayment payment/transaction UUIDs, installment UUID array.
- `pay_installment(uuid,text,uuid,date,text)` → payment and linked transaction UUIDs.
- `void_installment_payment(uuid,text)` → payment/transaction UUIDs, atomically voided together.
- `cancel_installment_plan(uuid,text)` → UUID; cancellation retains history and prevents future payments.
- `update_installment_plan_details(uuid,text,text,text)` → UUID; only title/store/note.
- `update_installment_plan_schedule(uuid,text,integer,integer,date,jsonb)` → UUID; rejects active-payment history with `SCHEDULE_LOCKED_AFTER_PAYMENT` and allows schedule editing after all installment payments have been voided.
- `get_installment_plans(date)` → derived status, monetary totals as text, and nested schedule/payment summaries.
- `get_installments_due(date,date,date)` → unresolved due rows for a date range, statuses derived from explicit `p_today`, monetary values as text.

These RPCs derive ownership from `auth.uid()` and expose no `user_id` parameter. Direct browser writes are prohibited. There is no hard-delete route. Authenticated has only selected non-money column SELECT grants on the three tables and execute on the public RPCs; amount fields and idempotency keys are not directly readable. `anon` and `service_role` have no installment table or RPC privileges. Each table uses forced RLS with owner-only SELECT. SECURITY DEFINER is required here because mutation RPCs perform atomic DML with direct table writes revoked, while read RPCs must read exact numeric columns intentionally withheld from direct SELECT and serialize them as text. Each public definer RPC checks `auth.uid()`/owner scope, pins an empty `search_path`, and has a restricted execute grant; private validator/trigger helpers are not executable by application roles.

Payment rules: only actual nonzero prepayments and installment payments create expense ledger rows, one transaction paired with one payment, atomically. Unpaid plans and dues have no ledger effect. Account is required; currency is IRT and must match; insufficient balance yields `INSUFFICIENT_FUNDS`. The default expense category with `default_key='installment'` is used when present. Idempotency replays return existing identifiers and changed payloads fail. Generic `void_transaction` is blocked for linked installment transactions; use the dedicated paired void RPC.

Canonical plan/item status is derived, never persisted, from active payment rows and explicit `p_today`; `cancelled_at` is the only stored lifecycle marker. Schedule edits lock after the first active payment; descriptive fields remain editable. Cancellation retains the schedule and payment history. The database operations were rollback-tested with synthetic Auth identities only and each test script ends in `ROLLBACK`; no integration has exercised these RPCs from an authenticated browser session.

### Phase 9-B integration requirements

Map RPC errors to domain/user copy and preserve every amount as decimal text across the Supabase boundary (convert only through checked bigint/Money adapters). Keep user IDs out of RPC arguments, derive them from server-validated Auth, and add repository tests for ownership, idempotency, and rollback. Do not add direct table mutation, hidden privileged access, or an alternate delete path. The app must continue to show a preview-only confirmation until that separately scoped phase is approved.
