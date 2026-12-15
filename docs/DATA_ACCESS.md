# Phase 8: ledger and report data access (historical baseline; current across Phases 8–10)

> **Current resolver state:** Normal authenticated requests use Supabase for accounts, categories, transactions, reports, installments, and goals. Debts, assets, and portfolio remain mock-backed. The full mock resolver applies only when `E2E_AUTH_BYPASS=true` and `VERCEL` is absent. Phase 8 descriptions below record the earlier snapshot and are superseded where later phase notes differ.

## Scope and repository selection

### Server Action module rule

A file with `'use server'` may export only async functions. Keep shared constants, objects, and types in a separate ordinary module; do not export values or types from Server Action modules. This prevents Next.js from rejecting the module at runtime.

`src/features/shared/data-repositories.ts` is the server-only resolver. In the original Phase 8 snapshot it exposed authenticated Supabase repositories for accounts, categories, transactions, reports, and installments; later phases added goals as documented below. Debts, assets, and portfolio remain mocked. The request-scoped Supabase client is created from the SSR cookie session and each repository validates `auth.getUser()` before a read or write. No service-role key or caller-provided `user_id` is used. The complete mock set is selected only when `E2E_AUTH_BYPASS=true` and `VERCEL` is absent.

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
- Historical Phase 8 dashboard snapshot: balance, current-period income/expense, monthly trend, expense breakdown, and recent transactions were ledger-backed; goal-savings stat/card and note were sample content. Phase 10-B supersedes the goal portions: goal summaries now use the authenticated goals RPC; the note card remains sample content. Trend and breakdown derive from up to 500 IRT transactions returned for the 12-month window; the existing RPC does not cap its result, so this caps domain aggregation and props, not database response size. Dashboard month totals come from `get_period_totals`; account balances come from `get_account_balances`.
- The UI supports exact safe-integer IRT input/display only for transaction create, transfer and opening balances. Database currencies remain grouped in account summaries, but non-IRT transactions are outside Phase 8-A ledger views and are not included in IRT totals. Large values outside JavaScript's safe integer range fail closed instead of losing precision.
- Search and pagination are over the rows returned by `get_transactions`; no full-text index or SQL-side filtering was added. Transfers and void rows remain visible in history; transfers and void rows are excluded from period income/expense totals. Transactions cannot be edited in place; the only row action is void.

## Phase 8-B: reports loader (`/reports`)

- `src/features/reports/loader.ts` is the server-side reports loader selected through the same resolver. It calls `get_period_totals(from,to)` and `get_account_balances()` once for each request, then requests `get_transactions` over non-overlapping Jalali-month date ranges. Responses are Zod-validated at the RPC boundary; money crosses and remains as signed/unsigned integer TEXT and becomes `bigint` only in pure ledger selectors.
- `?period=1m|3m|6m|12m` is Zod-validated; an invalid or repeated value safely falls back to `3m`. The periods mean the current Jalali month-to-date, current plus two months, current plus five months, or current plus eleven months. Range start is the first day of the oldest included Jalali month and range end is explicit `today`; RPC date bounds are inclusive. Each trend point exists even when its month has no transactions.
- IRT period totals use `get_period_totals`; trend, expense breakdown, and best month use the shared bigint ledger functions. Transfer and void rows do not affect these calculations. The app compares RPC totals with the same period selector when the transaction set is below the cap. Equal best-month net values choose the earlier month in chronological order. Expense shares use exact basis points summing to 10,000.
- The page is IRT-only. Non-IRT totals, transaction rows, or account balances trigger an explanatory note and are never combined with IRT. Account net balance sums only the IRT rows from `get_account_balances()`. Historical Phase 8 goal-card behavior was mock; Phase 10-B replaced it with live owner-scoped status data and no mock badge.
- Analysis transactions are capped at 5,000 IRT rows, fetched newest Jalali month first. The UI shows a notice when the cap is hit; the `get_period_totals` stat cards remain full database aggregates. **Scale limitation:** `get_transactions` has no limit/offset/cursor argument, so the database still returns every row in each requested month before the application applies its cap. A large individual month can therefore exceed the in-memory cap. A future additive SQL aggregate/pagination design should replace this approach; no schema, migration, or policy change was made in Phase 8-B.
- The live read-only catalog confirmed both RPCs accept inclusive `BETWEEN` bounds. A synthetic authenticated contract test inserted only fake rows inside `BEGIN` and finished with `ROLLBACK`; six assertions passed for start/end inclusivity, out-of-range exclusion, transfer exclusion, void-aware totals, and history row visibility. No owner identity or persistent test data was used. This verifies RPC behavior, not a signed-in browser session.

## Owner's manual app checklist

The following is not verified by the sandbox. After deploying with the canonical origin and an owner-controlled login:

1. Create a cash, wallet, and bank IRT account with zero and nonzero opening amounts. Confirm account balances and grouped summaries match.
2. Record one income and one expense; reload `/transactions`, `/accounts`, and `/dashboard`. Confirm idempotency-safe submission, category/account labels, period totals and Jalali dates.
3. Transfer between two IRT accounts, confirm both derived balances move and income/expense totals do not.
4. Filter by dates (both endpoints and one-sided), type, category, account and Persian text; reload/bookmark the URL and verify the 25-row pagination.
5. Void an active transaction and confirm its history remains, the status is visible, balances/totals update, and no edit/delete action exists.
6. Compare `/reports?period=1m` with the current Jalali month in `/transactions` and `/dashboard`: income, expense, profit/loss, savings rate, monthly trend and category shares should agree. Confirm the IRT account-balance sum matches `/accounts`; select `3m`, `6m`, and `12m`, reload/bookmark the URL, and verify every metric changes together. The dashboard note card remains labeled as sample; live goal cards carry no mock badge. Check negative amounts keep the sign before the digits.
7. Verify no non-IRT amount is included in an IRT total. Goals and installments use their owner-scoped RPCs; debts, assets, portfolio, notes and notifications remain mock-backed and labeled where applicable. Run the goal checklist in the Phase 10-B section below.

Successful live SQL contract tests do not substitute for this browser/deployment checklist.

## Phase 9-A/9-B installment access boundary

Phase 9-A added the installment tables, forced owner-only RLS, restricted grants, and RPCs. Phase 9-B now connects `/installments` to those RPCs for the signed-in SSR user. No schema, migration, policy, privilege, or dependency change was made in Phase 9-B.

### Observed RPC contract and data mapping

The live catalog and rollback-only executions on Dara confirmed these public signatures/results:

- `create_installment_plan(text,text,text,text,text,integer,integer,date,uuid,jsonb,text,date)` returns one table row with `plan_id`, nullable prepayment payment/transaction IDs, and `installment_ids uuid[]`.
- `pay_installment(uuid,text,uuid,date,text)` and `void_installment_payment(uuid,text)` return table rows containing `payment_id` and `transaction_id`; `cancel_installment_plan(uuid,text)`, `update_installment_plan_details(uuid,text,text,text)`, and `update_installment_plan_schedule(uuid,text,integer,integer,date,jsonb)` return a UUID scalar.
- `get_installment_plans(date)` returns rows with plan-level status `completed|overdue|in_progress|pending|cancelled`; totals are decimal TEXT. Nested `installments` JSON includes `installment_id`, `sequence_no`, `due_date`, text amounts, `partial`, and item status `paid|overdue|partial|upcoming`. Nested `payments` JSON includes payment/account/transaction IDs, kind/date/text amount, `active|void`, and void metadata.
- `get_installments_due(date,date,date)` returns unsettled rows with text money and status `overdue|partial|upcoming`; fully paid dues and cancelled plans are omitted. The supplied `p_today` is used for status comparisons.
- A zero-prepayment create returned null prepayment IDs. A nonzero prepayment created one expense transaction and one linked prepayment row. Partial payment read back as plan `in_progress`, due `partial`, `paid_minor="1000"`, `remaining_minor="3500"`; after paired void, the payment remained in history with `status="void"` and the due returned to `upcoming` with zero paid.
- A separate rollback probe successfully updated details and schedule before payments, fully paid both scheduled dues, and cancelled a second unpaid plan. Plan reads returned `completed` and `cancelled` respectively. The fake account began at `1000000`; after `8000` of paid expenses its derived balance was `992000`; `get_transactions` returned two active `4000` expense rows and `get_period_totals` returned income `0`, expense `8000`, net `-8000`. This showed the same ledger effects flow through balances, transaction history, and reports.

The data mapper translates plan canonical statuses into the existing view model while the selectors recompute statuses from explicit Tehran `today` and active payments. For details, `upcoming` maps to the legacy `pending` item type; a same-day due remains non-overdue because the SQL comparison is `due_date < p_today`. Voided rows stay in payment history but are excluded from paid totals. Voiding a prepayment also removes it from computed paid totals. Only IRT account metadata is offered in installment payment forms.

### Verification evidence and limits

The fresh catalog query returned all eight installment RPC signatures and the existing `get_transactions` signature. Live read RPCs, create with and without prepayment, partial/full payment, paired void, details/schedule update, cancellation, and ledger readbacks were tested using fake Auth UUIDs/accounts and claims inside `BEGIN` transactions ending in `ROLLBACK`. An initial probe omitted the synthetic `auth.users` row and was rejected by the database foreign key; it rolled back. The corrected probes inserted the fake auth/account fixtures inside the same rollback-only transaction before setting the authenticated role and all intended operations then passed. No owner identity or persistent fixture was used. Final read-only inventory must remain empty for these synthetic IDs and is recorded in `PROJECT_STATUS.md` after that check.

Zod validates all RPC payloads before mapping. Minor units remain decimal text at RPC inputs/outputs; the legacy IRT view adapter converts only values at or below `Number.MAX_SAFE_INTEGER` and fails closed above that bound rather than rounding/truncating. Central Persian error mapping covers known server codes. Server Actions validate untrusted inputs, independently rebuild schedules with bigint domain logic, authenticate via `auth.getUser()`, pass no user ID, and revalidate installments/accounts/transactions/reports/dashboard after ledger mutations.

CI browser tests use the test-only bypass and deterministic mocks; they do not verify real login, session ownership against live data, or the browser's Supabase session. The sandbox did not sign in to the real application. Owner browser verification is still required.

### Owner's manual Phase 9-B checklist (not sandbox-verified)

1. Sign in with the intended account, open `/installments`, and confirm only that account's real plans/accounts appear (no mock badge/data).
2. Create a plan with zero prepayment, then another with a nonzero prepayment. Confirm the preview's exact count/dates/amounts, account selection, account balance change only for the actual prepayment, and matching prepayment/transaction history.
3. Record a partial payment and then the remaining amount. Confirm the due and plan statuses update, no overpayment is accepted, and each payment links to exactly one expense transaction.
4. Void a payment and the prepayment in separate safe test cases with a reason. Confirm both linked transaction/payment statuses become void, history remains, balances/totals restore, and voided amounts no longer count as paid.
5. Cancel an unpaid plan; verify history remains, future payments are blocked, and it is omitted from upcoming/overdue due rows. Verify detail edits remain possible and schedule edits are locked after an active payment but can be retried once all relevant payments are voided.
6. Compare `/accounts`, `/transactions`, `/reports`, `/dashboard`, and `/installments` after each prepayment/payment/void: account balances, expense rows, period totals, plan totals, and status counts must reconcile.
7. Verify day-boundary behavior at Tehran midnight, including a due date equal to `today` (not overdue) and the following day; confirm the date/year changes at `Asia/Tehran` midnight rather than UTC/local browser midnight.
8. Check RTL and light/dark themes; at 375px verify no horizontal page overflow and that buttons/selectors meet the existing 40px touch-target baseline.

The test-auth bypass and this checklist are not evidence of a real owner browser login. No browser login claim is made.

## Phase 9-C hardening (2026-12-07)

No schema, migration, policy, grant, or dependency changes were made. `getTodayIso()` in `src/lib/format/today.ts` is the single Tehran business-date source; pages, date presets, and mutation defaults use it. `tests/unit/source-hardening.test.ts` guards both no-argument `new Date()` reads outside the helper and native `prompt`/`confirm`/`alert` calls. Persian RPC business messages live in `src/lib/ledger/error-messages.ts`; the contract test compares them with error declarations in the core ledger and installment RPC migrations.

`src/lib/idempotency/use-idempotency-key.ts` fingerprints request input and reuses a UUID while the same mutation is retried; changed input gets a new key, and successful operations reset it. The account transfer and transaction forms plus installment plan creation and payment use it. Installment void/cancel remain safe retries through the RPC's already-void/already-cancelled no-op contracts, which do not accept an idempotency key. Account creation has no database idempotency RPC contract and therefore does not pretend otherwise.

The UI replaces native reason prompts with design-system dialogs and links no-IRT-account users to `/accounts`; it blocks prepayment/payment actions requiring an IRT account while preserving zero-prepayment plan creation. Transaction void errors for installment-linked rows link to `/installments`.

### Rollback-only database probe

The Phase 9-C probe at `supabase/tests/14-installment-hardening-contract.sql` ran against Dara using a clearly synthetic Auth user/account, authenticated claims, and one explicit `BEGIN … ROLLBACK` transaction. It observed `P0001` with `ZERO_AMOUNT`, `OVERPAYMENT`, `PLAN_ALREADY_COMPLETED`, and `ALREADY_VOID`. A paid transaction used the seeded Persian installment expense category. After a 500-minor-unit payment, the balance/expense/net/active transaction count reconciled to `9999500 / 500 / -500 / 1`; after paired void, the starting balance `10000000` and zero expense/net totals were restored, with one retained void transaction and zero active transactions. (See the final Phase 9-C section in `PROJECT_STATUS.md` for exact results.)

The client-side schedule preview, no-account guidance, reason dialog failure feedback, idempotency retry semantics, and Tehran boundary behavior have unit coverage. CI run [49527868747](https://github.com/0xTahaX/Dara-/actions/runs/49527868747) passed `verify` and `e2e`; E2E includes Playwright and no-bypass auth/missing-configuration checks, but Playwright still uses the test-only auth bypass. This does not establish a live owner browser login or Supabase-backed browser flow. The manual authenticated-browser checklist above remains outstanding until run by an owner.

## Phase 10-A goals database contract (Phase 10-B consumer)

At the end of Phase 10-A, `/goals` was still mock-backed. Phase 10-B now consumes these existing RPCs through the signed-in SSR client: pass no user ID, validate every response, keep money values as decimal text until the bigint domain boundary, and never write goal tables directly.

| RPC                      | Parameters                                                                                                                                                                                | Return                                                                                                                                                                        |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `create_goal`            | `p_title text`, `p_target_amount_minor text`, `p_currency_code text`, `p_start_date date`, `p_due_date date DEFAULT NULL`, `p_priority text DEFAULT 'medium'`, `p_note text DEFAULT NULL` | `uuid` goal ID                                                                                                                                                                |
| `update_goal_details`    | `p_goal_id uuid`, `p_title text`, `p_note text`, `p_priority text`, `p_due_date date`, `p_target_amount_minor text DEFAULT NULL`                                                          | `uuid` goal ID; target stays unchanged when omitted, otherwise must remain a positive integer                                                                                 |
| `add_goal_contribution`  | `p_goal_id uuid`, `p_amount_minor text`, `p_currency_code text`, `p_contributed_on date`, `p_note text`, `p_idempotency_key text`                                                         | One row `{ contribution_id uuid, idempotent boolean }`; same key + identical canonical payload returns the original ID with `true`, mismatch returns `IDEMPOTENCY_KEY_REUSED` |
| `void_goal_contribution` | `p_contribution_id uuid`, `p_reason text DEFAULT NULL`                                                                                                                                    | `uuid` contribution ID; first void succeeds, second returns `ALREADY_VOID`                                                                                                    |
| `archive_goal`           | `p_goal_id uuid`, `p_reason text DEFAULT NULL`                                                                                                                                            | `uuid` goal ID; archived goal and its history remain visible in `get_goals`                                                                                                   |
| `get_goals`              | `p_today date DEFAULT CURRENT_DATE`, `p_month_start date DEFAULT NULL`, `p_month_end date DEFAULT NULL`                                                                                   | One row per owned goal, including archived rows; all money as integer TEXT and full contribution history JSON                                                                 |

`get_goals` fields are `goal_id`, `title`, `target_amount_minor`, `currency_code`, `start_date`, `due_date`, `priority`, `note`, `current_amount_minor`, `remaining_amount_minor`, `progress_bp`, `completed`, computed `status` (`in_progress|completed`), `archived`, `archived_at`, `archive_reason`, nullable `saved_this_month_minor`, `as_of_date`, `contributions`, `created_at`, `updated_at`. Each history item contains `contribution_id`, `amount_minor` (text), `currency_code`, `contributed_on`, `note`, `status` (`active|void`), `voided_at`, `void_reason`, and `created_at`. The monthly window is inclusive; callers supply Gregorian ISO dates for the applicable Jalali month. Supply the app's Tehran business date as `p_today`; a missing or reversed month window returns `INVALID_DATE_RANGE`.

Current owner decisions and rules: IRT only; contribution currency must equal goal currency; due date must be later than start; contribution date cannot precede start and cannot exceed PostgreSQL `CURRENT_DATE + 30 days`; contributions are standalone and do not create ledger transactions or change account balances; voids retain history; goals are archived and there is no delete RPC. Progress is `floor(current * 10000 / target)`, clamped to `0..10000`; remaining is never negative; completed iff current >= target. Estimated completion stays in TypeScript and is derived from returned contribution history/Jalali-month rates, never stored in SQL.

Stable business error codes currently raised by the goals boundary: `UNAUTHORIZED`, `INVALID_TITLE`, `INVALID_AMOUNT`, `ZERO_AMOUNT`, `UNKNOWN_CURRENCY`, `CURRENCY_UNSUPPORTED`, `CURRENCY_MISMATCH`, `INVALID_DATE`, `INVALID_DATE_RANGE`, `DUE_DATE_BEFORE_START`, `INVALID_PRIORITY`, `INVALID_NOTE`, `GOAL_NOT_FOUND`, `GOAL_ARCHIVED`, `GOAL_ALREADY_ARCHIVED`, `CONTRIBUTION_NOT_FOUND`, `CONTRIBUTION_BEFORE_START`, `FUTURE_CONTRIBUTION_DATE`, `INVALID_IDEMPOTENCY_KEY`, `IDEMPOTENCY_KEY_REUSED`, `INVALID_VOID_REASON`, `INVALID_ARCHIVE_REASON`, `ALREADY_VOID`, `FINANCIAL_DELETE_FORBIDDEN`, `IMMUTABLE_GOAL_FIELDS`, `IMMUTABLE_GOAL_CONTRIBUTION`, and `INVALID_STATUS_TRANSITION`. Errors use SQLSTATE `P0001`; branch on the stable message code and map it to Persian UI copy. Constraint/FK failures remain database errors and must not expose raw SQL to users.

### Phase 10-A live rollback and security evidence

Against project Dara, anonymous table/function denials passed 14/14; owner isolation/direct-write denial passed 13/13; DB constraint and RPC validation suite passed 27/27; contribution/read lifecycle and ledger non-effect suite passed 16/16. The awkward goal target `10000001` produced exactly `3333` bp at current `3333001`, and an over-target current was capped at `10000` bp with zero remaining. Void reduced computed current while preserving history; archive retained the goal and history; empty goal returned zero progress without division by zero. Account balance and ledger transaction count were unchanged by contribution/void/archive activity.

The final inventory found both new tables RLS enabled+forced with one owner-only SELECT policy each; authenticated had only the listed safe-column SELECT grants, no table DML or money/idempotency-key column grants; `anon` and `service_role` had no goal table/column/RPC privileges. Goal RPCs are `SECURITY DEFINER`, `search_path=''`, execute only for authenticated; trigger helpers are not executable by app roles. All new test fixtures, including fake Auth users, were absent after final inventory. No real owner browser login was performed.

## Phase 10-B: authenticated goal application integration

`/goals`, the dashboard goal-savings stat/featured-goal card, and the reports goal-status card now resolve from the signed-in user's `get_goals` RPC. No schema, migration, policy, grant, or dependency change was made. `getRepositories()` selects `SupabaseGoalsRepository` for normal requests and the in-memory goal repository only under the guarded CI auth bypass. Debts, assets, and portfolio remain mock-backed and retain their sample labels.

Every `get_goals` row and nested contribution is Zod-validated before the server adapter converts integer text to bigint `Money`, then to the existing safe-integer IRT view model. Values above the current view-model's exact safe-integer range fail closed; they are never rounded or truncated. The RPC's `progress_bp`, `current_amount_minor`, `remaining_amount_minor`, and `completed` fields are the source used consistently by the goal page, dashboard card, and reports card. A shared selector exposes the same display metrics in all three places. Weighted overall progress uses integer basis-point arithmetic and target amounts.

The server page takes one `getTodayIso()` Tehran date and passes it into the loader. `getGoalMonthWindow(today)` derives the inclusive current Jalali month-to-date Gregorian bounds from that value; these bounds and `p_today` go to `get_goals`, which supplies `saved_this_month_minor`. Contribution estimates remain in TypeScript, use the preceding six full Jalali months and active history only, and display `—` when no rate is available or the target is complete. Void history remains visible but does not affect saved totals. The dashboard's featured goal is selected deterministically: high, then medium, then low priority; nearest due date; Persian title. Reports show the two highest-progress non-archived goals, breaking ties by due date then title.

### Additional rollback-only check (Phase 10-B)

A targeted read-window check ran against the verified Dara project in a single `BEGIN … ROLLBACK` transaction, using only a synthetic Auth UUID and matching authenticated JWT claims. It created a synthetic goal, inserted two synthetic contributions dated on opposite sides of the supplied inclusive month window, then asserted `current_amount_minor="300"` and `saved_this_month_minor="200"` from `get_goals`. The connector returned successfully and the assertion block raised no exception. No owner identity or persistent fixture was used. The connector response did not expose the row/notice output, so this probe is recorded only as passing those two assertions; it is not evidence for additional mutation return values or error codes beyond the prior Phase 10-A evidence above.

The code path uses `getTodayIso()` in `Asia/Tehran` as the application business date; the database remains authoritative for its PostgreSQL `CURRENT_DATE + 30 days` contribution rule. App validation is a UX guard and may be stricter if those clocks disagree.

### Owner's manual Phase 10-B checklist (not sandbox-verified)

این سناریو را با حساب آزمایشی تحت کنترل خودتان و روی محیط موردنظر اجرا کنید:

1. وارد حساب شوید و در `/goals` یک هدف با مبلغ **۱۰٬۰۰۰٬۰۰۰ تومان** و تاریخ پایان چند ماه بعد بسازید. هدف باید در `/goals` ثبت شود و همان لحظه در `/dashboard` و `/reports` نمایش داده شود.
2. برای همان هدف **۲٬۵۰۰٬۰۰۰** پس‌انداز ثبت کنید: پیشرفت باید **۲۵٪**، مانده **۷٬۵۰۰٬۰۰۰ تومان** و مبلغ فعلی **۲٬۵۰۰٬۰۰۰ تومان** باشد.
3. **۲٬۵۰۰٬۰۰۰** دیگر اضافه کنید: پیشرفت **۵۰٪** و مبلغ فعلی **۵٬۰۰۰٬۰۰۰ تومان** شود.
4. مشارکت دوم را از جزئیات با دلیل اختیاری باطل کنید: مبلغ فعال به **۲٬۵۰۰٬۰۰۰**، پیشرفت به **۲۵٪** و مانده به **۷٬۵۰۰٬۰۰۰** برگردد؛ ردیف باطل‌شده در تاریخچه بماند.
5. **۹٬۰۰۰٬۰۰۰** دیگر اضافه کنید: مبلغ فعلی از هدف عبور می‌کند، اما پیشرفت باید **۱۰۰٪**، مانده **۰** و وضعیت «تکمیل‌شده» باشد.
6. موجودی‌های `/accounts` و فهرست `/transactions` را قبل و بعد مقایسه کنید؛ هیچ موجودی، تراکنش، جمع دفتر، گزارش درآمد/هزینه یا مانده حساب نباید به‌خاطر مشارکت‌ها تغییر کند. متن توضیحی صفحه/فرم باید روشن کند که پس‌انداز هدف از حساب کسر نمی‌شود.
7. همان هدف، مبلغ فعلی و درصد را در `/dashboard` و `/reports` بررسی کنید؛ مقادیر باید دقیقاً با `/goals` یکی باشند.
8. هدف را بایگانی کنید؛ از فهرست پیش‌فرض پنهان شود، با «نمایش بایگانی‌شده‌ها» و تاریخچه قابل مشاهده بماند و مشارکت/ویرایش جدید روی آن رد شود.
9. ظاهر RTL و هر دو تم را بررسی کنید؛ در عرض 375px افقی اسکرول نشود و هدف‌ها/دکمه‌ها قابل لمس باشند.

این checklist، داده واقعی owner، و ورود واقعی مرورگر در sandbox آزمایش نشده‌اند. CI E2E همچنان از auth bypass و داده‌های mock استفاده می‌کند.
