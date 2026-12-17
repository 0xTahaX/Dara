# Dara Database Design Proposal (Phase 6-A)

**Status:** Phase 6-A proposal and historical SQL, followed by the applied Phase 6-B core. Proposal sections are design history and may contain superseded recommendations; the applied schema and verification in [Phase 6-B applied status](#phase-6-b-applied-status) and `supabase/README.md` are authoritative. Owner-approved choices below supersede conflicting proposal text. This design deliberately does not implement budgets or infer later-phase debt, notification, or admin behavior.

## 1. Overview and design principles

Dara is a modular monolith. Supabase Postgres is the durable source of truth; Next.js server actions/route handlers call repository services and narrowly scoped Postgres RPCs. The browser never receives a service-role key. Domain calculations remain pure TypeScript (`src/lib/money`, `src/lib/ledger`, and feature domains); SQL repeats every invariant needed to protect persisted data.

Principles and reasons:

1. **Normalized, relational records.** Each financial object and its history has a table and foreign keys; JSON is not a substitute for accounts, transactions, payments, or other entities. This enables constraints, RLS, joins, and reviewable history.
2. **Money is an exact integer in the currency's minor unit.** Store it as exact Postgres `numeric` with an integer/range check, not `real`, `double precision`, or a scale-limited `numeric(p,0)` that rounds a fractional input before a CHECK can reject it. Serialize every minor-unit amount as decimal text to JavaScript and map it to `Money { amount: BigInt(text), currency }` only in a checked server adapter.
3. **Every user row has `user_id`.** A user-scoped composite foreign key repeats `user_id` when referencing another user-owned row. This makes cross-owner references invalid even if a future code path misses an ownership check.
4. **Financial history is append-oriented.** No direct DELETE grant for financial tables. Transactions are voided, not erased; corrections use void-plus-replacement. Payments and snapshots are immutable. Parents referenced by financial history use `ON DELETE RESTRICT`.
5. **Atomic writes use small RPCs.** A transfer, void/amend, plan creation, or payment is one database transaction. Unique idempotency keys make client retries safe.
6. **RLS is defense in depth, not a UI filter.** Every user table enables and forces RLS, with an owner predicate using `(select auth.uid())`. The owner is also checked in every privileged RPC.
7. **No speculative product behavior.** Budgets are excluded. Debt semantics, notification behavior, journal fields, category defaults, user deletion/retention, and several ledger link decisions remain explicit owner questions.

## 2. Entity relationship diagram

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : has
  AUTH_USERS ||--o{ ACCOUNTS : owns
  AUTH_USERS ||--o{ CATEGORIES : owns
  AUTH_USERS ||--o{ TRANSACTIONS : owns
  ACCOUNTS ||--o{ TRANSACTIONS : account_or_transfer_leg
  CATEGORIES ||--o{ TRANSACTIONS : classifies
  AUTH_USERS ||--o{ GOALS : owns
  GOALS ||--o{ GOAL_CONTRIBUTIONS : receives
  AUTH_USERS ||--o{ INSTALLMENT_PLANS : owns
  INSTALLMENT_PLANS ||--o{ INSTALLMENTS : schedules
  INSTALLMENT_PLANS ||--o{ INSTALLMENT_PAYMENTS : records
  INSTALLMENTS o|--o{ INSTALLMENT_PAYMENTS : paid_by
  TRANSACTIONS ||--o| INSTALLMENT_PAYMENTS : exactly_one_expense_link
  AUTH_USERS ||--o{ ASSETS : owns
  ASSETS ||--o{ ASSET_VALUATIONS : snapshots
  AUTH_USERS ||--o{ DEBTS : owns
  DEBTS ||--o{ DEBT_PAYMENTS : records
  AUTH_USERS ||--o{ PORTFOLIO_TRADES : owns
  AUTH_USERS ||--o{ TRADING_JOURNAL_ENTRIES : owns
  PORTFOLIO_TRADES o|--o{ TRADING_JOURNAL_ENTRIES : may_reference
  AUTH_USERS ||--o{ NOTES : owns
  NOTES ||--o{ NOTE_LINKS : targets
  AUTH_USERS ||--o{ NOTIFICATIONS : receives
  EXCHANGE_RATE_SNAPSHOTS }o--|| CURRENCY_CODES : base_and_quote
  MARKET_PRICE_SNAPSHOTS }o--|| CURRENCY_CODES : quote_currency
```

`CURRENCY_CODES` in the diagram is the fixed application registry, **not a proposed table**: `currency_code` is checked against the current registry (`IRT`, `USD`, `EUR`, `AED`, `USDT`, `BTC`, `ETH`). Adding a currency requires a reviewed migration and synchronized TypeScript registry/tests. Snapshot tables are global, not user-owned.

## 3. Money storage

### Recommendation: unconstrained exact `numeric` plus explicit integer/range CHECK

Use Postgres `numeric` (without a `(precision, scale)` typmod) for all minor-unit amounts, with this invariant on every amount column:

```sql
CHECK (
  amount_minor = trunc(amount_minor)
  AND amount_minor > -1e38::numeric
  AND amount_minor <  1e38::numeric
)
```

Add a stricter sign check where appropriate (`amount_minor > 0` for a transaction or payment; signed values may be needed for an opening balance). A bare `numeric` preserves a submitted fractional value until the CHECK runs; `numeric(38,0)` can round at assignment and therefore is not sufficient by itself to prove the input was integral. The range bound still limits stored values to fewer than 38 decimal digits. Do not use `bigint` for every currency: its signed maximum is about 9.22e18 minor units, only about 9.22 ETH at 18 decimals. `numeric(38,0)` has the needed magnitude but the no-typmod form plus CHECK is safer for rejecting fractional input. `numeric` is exact, not floating point.

A monetary value is a pair: `(amount_minor numeric, currency_code text)`. **Currency strategy recommendation:** use `text` plus a CHECK against the application currency registry, not a lookup table. The current list is small and changes only with reviewed code/migrations; a lookup table would add RLS/grant/seed coordination without current user-managed currencies. The CHECK list must match `src/lib/money/currencies.ts`; adding a currency is an explicit coordinated migration. No implicit conversion or mixed-currency totals are allowed. Exchange rates are exact positive integer numerator/denominator pairs, not decimal floats.

**Transport rule:** never let a JS `number` carry a database amount. The server repository calls an RPC/read function that returns minor units as decimal `text`; input accepts decimal `text` and SQL validates it before casting to `numeric`. The adapter checks integer syntax/range and constructs `BigInt(text)` plus the typed currency code. Do not rely on a generated Supabase `number` type for `numeric`, and do not round-trip raw `numeric` JSON through `JSON.parse` if the value may exceed the safe integer range. The checked view/RPC boundary is part of Phase 6-B design review.

## 4. Ledger design

### Transfers: compare models and recommendation

| Model                                                                 | Advantages                                                                                                                                                        | Costs / risks                                                                                                                                 |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| One transaction row with `from_account_id` and `to_account_id`        | Matches the current discriminated union; one ID, one date and amount; a CHECK makes it impossible to count as income/expense; atomic transfer is straightforward. | Balance logic must apply the row as a debit to one account and credit to the other; cross-currency conversion is not represented by this row. |
| Two linked ledger-leg rows (debit and credit) under a transfer header | Each account has a conventional signed movement; easier to reconcile per-account postings and later add explicit FX legs.                                         | More tables/rows and stronger atomic grouping constraints; reports must exclude both legs; more opportunities to orphan or mismatch legs.     |

**Recommend the single-row transfer** for Phase 6-B because it matches the current `Transaction` union and same-currency ledger rules. It is excluded from income and expense totals. `from_account_id` and `to_account_id` are distinct, required only for `type='transfer'`, and both composite-FK to accounts using `(user_id, account_id, currency_code)`, enforcing same owner and same currency. Cross-currency exchange is a separate future operation with explicit rate provenance, not an overloaded transfer.

### Transaction rules

- `income` / `expense`: `account_id` and `category_id` required; `from_account_id` and `to_account_id` null. Composite FK `(user_id, category_id, type)` ties category type to transaction type.
- `transfer`: `account_id` and `category_id` null; `from_account_id` and `to_account_id` required and distinct; both must be the same currency as the row.
- `amount_minor > 0`; `currency_code` is explicit; transaction date is a Gregorian `date` (no hidden timezone).
- `status` is `active` or `void`. `active` requires null `voided_at`/`void_reason`; `void` requires non-null `voided_at` and non-empty reason. Voided rows remain queryable but are excluded from balances/reports.
- The only correction is atomic void-plus-new-active-row. A trigger/RPC rejects edits to amount, currency, date, type, or account/category references after creation; a voided row cannot be reactivated. No financial hard-delete path is granted.
- `idempotency_key` is nullable for legacy/manual rows, but required for retriable RPC operations; a partial unique index on `(user_id, idempotency_key)` makes a retry return the original result or a deterministic conflict.
- Balances are derived from opening balance plus active ledger movements. Do not add a cached balance in Phase 6-B. If later required for scale, treat it as a rebuildable projection updated only in the same transaction as the ledger write, with reconciliation/rebuild tests; never treat cache as authority.

### Same-owner references

Every owner table has `UNIQUE (user_id, id)` (or the corresponding unique triple). Child references use composite keys such as:

```sql
FOREIGN KEY (user_id, account_id, currency_code)
  REFERENCES public.accounts (user_id, id, currency_code) ON DELETE RESTRICT
```

A user A transaction cannot point to user B's account because the pair `(A, B_account_id, currency)` does not exist. RLS is still required; the composite FK is not a replacement for it.

## 5. Table catalog

All timestamps below are `timestamptz NOT NULL DEFAULT now()` unless stated otherwise. `updated_at` is set by a database trigger, never trusted from client input. Applied core tables carry `user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`; owner parents expose composite unique keys for same-owner references. Transaction-to-account/category FKs use deferred `NO ACTION`: individual parents cannot be removed while referenced, while deleting an Auth user cascades all of that user's data. Every core table has RLS enabled and forced with `(select auth.uid())` owner policies. `anon`, `PUBLIC`, and `service_role` have no app-table or RPC grants; authenticated has explicit safe column grants and narrowly scoped RPC execution. `supabase/migrations/` is authoritative; the historical SQL draft below is superseded.

For **every** table with money, do not expose a raw `numeric` as a JavaScript number. Read RPC outputs cast money columns to text. Global rate/price data is read-only to `authenticated`; `service_role` alone writes it.

### Identity and core ledger

#### `profiles` — one private profile per Auth user

- **Applied columns:** `id uuid PK DEFAULT gen_random_uuid()`; `user_id uuid UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`; `display_name`, `avatar_url`, `locale DEFAULT 'fa-IR'`, `timezone DEFAULT 'Asia/Tehran'`, `base_currency_code DEFAULT 'IRT'`; `created_at`, `updated_at`.
- **Rules/FKs:** currency CHECK against the app registry; bounded display/avatar lengths; no email/password duplicate (Auth owns credentials). Deleting an Auth user cascades all that user's rows.
- **Indexes:** UUID PK and unique `user_id`.
- **Timestamps:** both; profile updates touch `updated_at`.
- **Access:** owner-only RLS; authenticated can read the profile and update only the five preference/display fields. No client insert/delete, role/admin column, or `service_role` app grants.

#### `accounts` — account metadata and opening balance

- **Columns:** `id uuid PK DEFAULT gen_random_uuid()`; `user_id uuid`; `name text NOT NULL`; `account_type text NOT NULL`; `institution text NULL`; `opening_balance_minor numeric NOT NULL`; `currency_code text NOT NULL`; `created_at`, `updated_at`.
- **Rules/FKs:** account type CHECK `cash|wallet|bank`; non-blank name; integer/range CHECK for opening amount and `opening_balance_minor >= 0`; currency CHECK; `UNIQUE(user_id,id)` and `(user_id,id,currency_code)`; user reference cascades only when the Auth user is deleted.
- **Indexes:** `(user_id,name)`; `(user_id,currency_code)`.
- **Access:** owner-only RLS; authenticated reads safe metadata, can update only name/type/institution, and can delete an account only when no transaction references it. Creation and starting balance use `create_account`; balances are derived and returned as text.

#### `categories` — user-scoped income/expense labels

- **Columns:** `id uuid PK`; `user_id uuid`; `name text NOT NULL`; `category_type text NOT NULL`; `icon_key text NOT NULL`; `color_token text NOT NULL`; `created_at`, `updated_at`.
- **Rules/FKs:** type CHECK `income|expense`; non-blank name; icon/color allow-lists; unique `(user_id,id,category_type)` and `(user_id,default_key)`; user reference cascades on whole-user deletion. Transactions use a deferrable composite FK so a referenced category cannot be deleted or change type.
- **Indexes:** `(user_id,category_type,name)`; unique composite keys for owner/type checks and per-user default idempotency.
- **Access:** user-owned categories are provisioned as a private copy of the nine Persian mock categories. Authenticated can read, update name/icon/color, and delete only when unreferenced; creation uses `create_category`.

#### `transactions` — canonical income, expense, and transfer ledger

- **Columns:** `id uuid PK`; `user_id uuid`; `type text NOT NULL`; `status text NOT NULL DEFAULT 'active'`; `transaction_date date NOT NULL`; `amount_minor numeric NOT NULL`; `currency_code text NOT NULL`; `description text NULL`; `account_id uuid NULL`; `category_id uuid NULL`; `from_account_id uuid NULL`; `to_account_id uuid NULL`; `idempotency_key text NULL`; `voided_at timestamptz NULL`; `void_reason text NULL`; `created_at`, `updated_at`.
- **Rules/FKs:** type/status CHECK; positive integer amount; currency CHECK; income/expense may have no category; transfers require no category and distinct endpoints; same-owner/same-currency composite account FKs; typed category FK when present; void-field consistency CHECK; partial unique `(user_id,idempotency_key)` when key non-null. Auth-user deletion cascades history; transaction rows themselves cannot be deleted.
- **Indexes:** `(user_id,transaction_date DESC,id DESC)`; account/category/date indexes; idempotency unique index.
- **Access:** owner-only RLS. Authenticated has column-limited reads; exact amounts travel as TEXT through RPCs. Create, transfer, void, amend only through RPC; no direct write/delete.

### Goals

#### `goals` — one target per user

- **Columns:** `id uuid PK`; `user_id`; `title text NOT NULL`; `target_minor numeric NOT NULL`; `currency_code text NOT NULL`; `start_date date NOT NULL`; `due_date date NOT NULL`; `priority text NOT NULL`; optional presentation `icon_key text`, `gradient_token text`; `created_at`, `updated_at`.
- **Rules/FKs:** target positive integer; currency CHECK; `due_date > start_date` (the current UI requires an end date at least one day later); priority CHECK `high|medium|low`; `UNIQUE(user_id,id)`; owner FK RESTRICT. Do not persist a stale computed progress percentage/status; derive from contributions. Decide whether icon/gradient are product data or UI-only.
- **Indexes:** `(user_id,due_date)` and `(user_id,created_at DESC)`.
- **Access:** owner-only RLS; authenticated reads and mutations via goal RPCs; no anon; no delete while contributions exist.

#### `goal_contributions` — immutable dated entries contributing to a goal

- **Columns:** `id uuid PK`; `user_id`; `goal_id uuid NOT NULL`; `contribution_date date NOT NULL`; `amount_minor numeric NOT NULL`; `currency_code text NOT NULL`; `idempotency_key text NOT NULL`; `created_at` (no `updated_at`, append-only).
- **Rules/FKs:** positive integer; same currency as goal (RPC/trigger validation); unique `(user_id,goal_id,id)`; unique `(user_id,idempotency_key)`; goal FK `ON DELETE RESTRICT`; duplicate requests are idempotent.
- **Indexes:** `(user_id,goal_id,contribution_date)`; unique idempotency.
- **Access:** owner RLS; authenticated read via text-safe RPC and insert via `add_goal_contribution`; no update/delete grants.

### Installments

#### `installment_plans` — purchase plan and schedule policy

- **Columns:** `id uuid PK`; `user_id`; `title text NOT NULL`; `store text NOT NULL`; `note text NULL`; `total_minor numeric NOT NULL`; `currency_code text NOT NULL`; `first_due_date date NOT NULL`; `installment_count integer NOT NULL`; `interval_months integer NOT NULL`; `cancelled_at timestamptz NULL`; `created_at`, `updated_at`.
- **Rules/FKs:** positive integer total; positive count/interval; valid currency; nonblank title/store; owner RESTRICT. Do not store derived `active/overdue/completed` as an authoritative status; derive from payment rows and due dates. Cancellation is a timestamp; it does not delete history.
- **Indexes:** `(user_id,first_due_date)`; `(user_id,cancelled_at)` partial for active plans.
- **Access:** owner RLS; plan creation/edit/cancel via RPC; no delete. Schedule fields become immutable once any prepayment/installment payment exists.

#### `installments` — generated due schedule rows

- **Columns:** `id uuid PK`; `user_id`; `plan_id uuid NOT NULL`; `sequence_no integer NOT NULL`; `due_date date NOT NULL`; `amount_minor numeric NOT NULL`; `currency_code text NOT NULL`; `created_at`, `updated_at`.
- **Rules/FKs:** amount positive integer; sequence positive; unique `(user_id,plan_id,sequence_no)`; composite plan FK RESTRICT; currency equals plan via composite FK or trigger. Rows are created with largest remainder and Jalali month-end clamping in the plan RPC. Amount/date/sequence edits are blocked after payment exists.
- **Indexes:** `(user_id,plan_id,sequence_no)` unique; `(user_id,due_date)` for due lists.
- **Access:** owner RLS; read via text-safe RPC; only plan RPC can insert/update pre-payment schedule; no delete once referenced.

#### `installment_payments` — prepayment and actual installment payments

- **Columns:** `id uuid PK`; `user_id`; `plan_id uuid NOT NULL`; `installment_id uuid NULL`; `kind text NOT NULL`; `payment_date date NOT NULL`; `amount_minor numeric NOT NULL`; `currency_code text NOT NULL`; `account_id uuid NOT NULL`; `transaction_id uuid NOT NULL UNIQUE`; `idempotency_key text NOT NULL`; `created_at` (append-only).
- **Rules/FKs:** kind CHECK `prepayment|installment`; prepayment requires null installment, installment kind requires non-null installment; positive integer; same owner/currency for plan/installment/account; unique `(user_id,idempotency_key)`; `transaction_id` FK to transaction `(user_id,id)` with `ON DELETE RESTRICT`; account/plan/installment references RESTRICT. A deferred constraint trigger and RPC validate the linked transaction is an expense with the same amount, currency, account, owner, and date.
- **Indexes:** `(user_id,plan_id,payment_date)`; `(user_id,installment_id,payment_date)`; unique transaction and idempotency keys.
- **Access:** owner RLS, reads via text-safe RPC, writes only through `pay_installment`/`create_installment_plan` RPC. No direct update/delete.

**Exactly-one-expense guarantee:** `transaction_id NOT NULL UNIQUE` means one payment references exactly one transaction and no transaction is linked to two payments. The only insert path is an atomic RPC that creates the expense transaction and payment row together; a deferred trigger checks type/amount/currency/account/owner/date at commit. Either both rows commit or neither does. Unique idempotency keys prevent a retry creating a second pair. Prepayment is one `kind='prepayment'` payment row linked to one expense transaction; do not also store a duplicate prepayment transaction ID/amount on the plan. Cancellation sets `cancelled_at` and retains payments. Schedule edit RPC locks the plan row, checks there are no payment rows, then changes rows; payment RPC takes the same lock, avoiding a concurrent edit/payment race.

### Debts, assets, portfolio

#### `debts` — applied principal and lifecycle record (Phase 11-A)

- **Columns:** `id`, `user_id`, `direction` (`i_owe|owed_to_me`), free-text `counterparty`, positive integer `principal_amount_minor`, IRT `currency_code`, nullable `due_date`, nullable `reminder_days` (0–365), note, informational `rate_basis_points`, archive timestamp/reason, and timestamps.
- **Rules/FKs:** principal is an integer below `10^38`; same-owner `(user_id,id)` and `(user_id,id,currency_code)` keys support child FKs. Status is computed by `get_debts(p_today)`; no canonical status is stored. Active charges and payments gate principal/direction edits with `DEBT_LOCKED_AFTER_ACTIVITY`. Archive preserves history and blocks future charges/payments.
- **Indexes/access:** user/due and user/direction/due indexes; forced RLS; owner-only policy. Authenticated receives safe non-money columns only; all writes are through narrowly granted RPCs. There is no delete path.

#### `debt_charges` — manually recorded positive liability additions

- **Columns:** owner/debt IDs, `charge_type` (`interest|fee|adjustment`), positive integer `amount_minor`, date, optional note, active/void state and void metadata.
- **Rules/FKs:** composite `(user_id,debt_id)` FK; amount range/integer and void-shape checks. Charges do not accrue automatically and do not create ledger entries. `void_debt_charge` rejects `CHARGE_VOID_WOULD_OVERPAY` if removing the charge would make remaining negative; void history is retained.
- **Indexes/access:** owner/debt/date index; forced owner RLS, safe-column SELECT only, RPC writes only.

#### `debt_payments` — account-linked, idempotent actual debt payments

- **Columns:** owner/debt IDs, date, positive integer amount, IRT currency, required account and unique linked transaction IDs, per-user idempotency key, active/void state and void metadata.
- **Rules/FKs:** composite owner/currency foreign keys to debt/account and same-owner transaction FK; unique transaction and per-user idempotency constraints. `add_debt_payment` locks the debt and account, checks remaining and IRT currency, then atomically creates one `expense` transaction for `i_owe` or `income` for `owed_to_me`, always with NULL category. Only expense payments run overdraft validation. Debt creation has no ledger effect. `void_debt_payment` atomically voids both linked rows; generic transaction void rejects linked debt and installment payments. Income reversal uses the core negative-balance guard.
- **Indexes/access:** `(user_id,debt_id,paid_on,id)`; forced owner RLS, safe-column SELECT only, no direct DML, and RPC-only writes. Every public debt RPC derives owner from `auth.uid()`, has an empty search path, and is `authenticated`-only.

Debt payments affect the ordinary income/expense reports until an exclusion feature is explicitly decided. Reminder days are stored only; no reminder behavior is implied. At the end of Phase 11-A, `/debts` was not yet connected; Phase 11-B now consumes these existing RPCs without changing the database contract.

#### `assets` and `asset_valuations` — applied Phase 12-A manual asset database

The following applied contract replaces the earlier proposal in this document; exact remote migration versions and RPC signatures are in `supabase/README.md`.

- `assets`: owner UUID, name, category exactly `crypto|investment|gold_fx|other`, optional exact decimal quantity/unit (informational only), IRT currency, nonnegative integral `cost_basis_amount_minor` (zero is allowed), optional `opened_on` and note, archive metadata, and timestamps. Cash is never an asset category: cash is derived from ledger account balances. The existing mock TypeScript `AssetCategory` still includes `cash`; Phase 12-B must reconcile that app type before RPC integration.
- `asset_valuations`: owner/asset IDs, IRT currency, nonnegative integral `value_amount_minor`, date, optional note, active/void state and audit metadata, per-user idempotency key, monotonic creation-order tie breaker, and timestamp. Composite `(user_id,asset_id,currency_code)` enforces owner and currency identity.
- Money uses unconstrained exact `numeric` with integer and `< 10^38` checks; RPCs accept/return decimal text. Quantity has explicit precision/range checks and never drives account/ledger changes. Initial asset and first valuation are inserted in one RPC transaction.
- Latest active valuation is ordered by `valued_on DESC, creation_order DESC`. Valuation history is voided, never deleted; the last active valuation cannot be voided. Assets are archived, never deleted; archived rows cannot be edited or valued. Per-user idempotency protects create and add-valuation retries.
- Valuation date allows through one day after the `Asia/Tehran` current business date. `opened_on` means acquisition/opening date and cannot be in the future by Tehran calendar date; this avoids UTC/Tehran boundary surprises. Database timestamps remain UTC instants.
- Both tables have forced owner RLS and safe-column SELECT only. Authenticated direct reads of cost/value amounts, idempotency keys, and creation-order internals are revoked; every write and monetary read uses a narrowly granted `SECURITY DEFINER`, `search_path=''` RPC that checks `auth.uid()`. A shared `set_updated_at()` trigger maintains asset timestamps.
- `get_assets` returns cost/value minor units and quantity as decimal text, complete retained valuation history, and the latest active valuation. Growth, shares, totals, and distribution percentages are not stored or computed in SQL; TypeScript owns those derived calculations. No asset operation creates ledger entries or affects account balances.

#### `portfolio_trades` and `trading_journal_entries` — Phase 13-A applied contract

The Phase 13-A contract is live on Dara and Phase 13-B now connects authenticated `/portfolio` reads and writes through the Supabase RPC repository. The schema records standalone user-entered trades only and has no ledger or live-market effects. The existing sample-data path remains only for the guarded CI auth bypass.

- `portfolio_trades`: owner UUID, uppercase symbol (1–20 ASCII letters/digits/dot/underscore/hyphen), display name, `buy|sell` side, positive quantity as exact numeric text with a maximum of **three fractional decimal places** (user decision: preserve the existing thousandths UI model), integer IRT unit price and nonnegative integer IRT fee, trade date, `open|closed` state, optional exit price, idempotency key, retained void timestamp/reason, and timestamps. Currency is explicitly IRT-only until reviewed FX support exists.
- Open trades require no exit price; closed trades require a positive integer exit price. `close_portfolio_trade` is one-way and same-price retries are idempotent. Voiding preserves the row and reason; void is distinct from closed. Trade creation/closure/voiding never writes a ledger transaction or changes account balances. P&L, open positions, distribution and performance remain TypeScript selector outputs.
- `trading_journal_entries`: one optional journal row per trade (user decision), with a required same-owner trade reference, entry date, optional strategy, mental state, thesis and notes. The unique `(user_id,trade_id)` constraint and save RPC implement upsert semantics; journal content requires at least one nonblank field. Journal content limits: strategy/mental state 120 characters, thesis 2,000, notes 4,000.
- Both tables have forced owner RLS, one owner SELECT policy, safe-column SELECT grants, and no authenticated direct DML. Quantity, price, fee, exit price and idempotency key are not directly readable; all financial reads/writes use authenticated-only `SECURITY DEFINER` RPCs with `search_path=''`, deriving ownership exclusively from `auth.uid()`. Trade rows cannot be deleted; only open→closed or active→void state transitions are allowed. Journal rows can be updated through their save RPC but not directly deleted.
- RPC amounts and quantities cross as decimal text; only exact PostgreSQL `numeric` and the shared bigint money domain are used. No floats, currency conversion, fills, market prices, reminders, free-form unattached journal entries, or brokerage integration are implied in this phase.

| RPC                                                                                     | Contract                                                                                  |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `create_portfolio_trade(text,text,text,text,text,text,text,date,text,text,text) → uuid` | Create open or historical closed IRT trade; per-user idempotency key protects retry       |
| `close_portfolio_trade(uuid,text) → uuid`                                               | Close an open trade once with an exit price; same-price retry returns the same ID         |
| `void_portfolio_trade(uuid,text) → uuid`                                                | Retain the trade and reason; void rows are hidden by default                              |
| `save_trading_journal_entry(uuid,date,text,text,text,text) → uuid`                      | Upsert the one journal entry for a same-owner nonvoided trade                             |
| `get_portfolio_trades(boolean DEFAULT false)`                                           | Owner-scoped text-safe trade rows and optional nested journal; can include voided history |

### Notes and notifications — Phase 14 applied contract

The owner decisions are resolved and the schema is applied on Dara. A note may have **zero or one optional typed target**. Notifications are **in-app only**. Each debt/installment due date can create one notification keyed by source ID and due date; no daily repeat is created. Debt lead time uses that debt’s `reminder_days`; installment lead time is user-configurable (0–30 days, default 3).

- `notes` stores title (1–120 characters), content (1–10,000), one typed nullable target among transaction/account/goal/installment/debt/asset/portfolio trade, pin state, soft-archive timestamp, per-user idempotency key and timestamps. Composite owner FKs guard every target; the CHECK constraint permits at most one target. Archived notes are immutable and notes cannot be physically deleted.
- `notifications` stores only `debt_due` and `installment_due`, exact source FK, due date, immutable event key/title/body, and final read/dismiss timestamps. Unique `(user_id,event_key)` prevents repeat generation. Dismissed notifications leave the inbox; reads/dismissals are one-way.
- `user_notification_preferences` stores the installment reminder lead time; the RPC default is 3 days. Due synchronization is invoked from the authenticated application layout on app requests using the Tehran business date. This is in-app catch-up-on-visit behavior, not a push channel or an independently scheduled background job.
- All three tables have forced owner RLS and no direct anon/authenticated table grants. Read/write operations use authenticated-only `SECURITY DEFINER` RPCs with an empty search path and `auth.uid()` ownership. The RPCs cover create/update/archive note, read/search notes, preferences, due sync, inbox/count and read/dismiss.
- The migration history on Dara records `phase14a_notes_notifications_tables` → `20261216181110`, `phase14a_notes_notifications_rls_guards` → `20261216181121`, `phase14a_notes_notifications_write_rpcs` → `20261216181241`, and `phase14a_notes_notifications_read_rpcs` → `20261216181251`. Repository migration filenames are `20261218140000`–`20261218140300`.
- Rollback-only SQL verification passed 23/23 anonymous denial checks and a 22/22 contract probe, including idempotency, optional single target, cross-owner isolation, reminder lead window, no repeats, unread/read/dismiss states and no direct table grants. Synthetic auth users and test rows were rolled back. Catalog checks confirmed forced RLS, no direct table SELECT/DML for anon/authenticated, and authenticated-only execution of all 11 public RPCs with `SECURITY DEFINER` and `search_path=''`.

### Global market/rate tables

#### `exchange_rate_snapshots` — exact sourced exchange-rate observations

- **Columns:** `id uuid PK`; `base_currency_code text NOT NULL`; `quote_currency_code text NOT NULL`; `rate_numerator numeric NOT NULL`; `rate_denominator numeric NOT NULL`; `source text NOT NULL`; `fetched_at timestamptz NOT NULL`; `stale_after timestamptz NOT NULL`; `created_at`.
- **Rules/FKs:** base != quote; both currency checks; numerator/denominator positive integers within range; `stale_after > fetched_at`; rate means major quote units per major base unit. Immutable. `stale_after` is an explicit freshness deadline, not evidence of an actually current rate.
- **Indexes:** `(base_currency_code,quote_currency_code,fetched_at DESC)`; unique provider/source observation key if provider supplies one.
- **Access:** RLS enabled; `authenticated` read-only policy `USING (true)`; explicit SELECT grant only; writes only to server `service_role`, no anon.

#### `market_price_snapshots` — sourced market observations

- **Columns:** `id uuid PK`; `instrument_symbol text NOT NULL`; `instrument_kind text NOT NULL`; `quote_currency_code text NOT NULL`; `price_numerator numeric NOT NULL`; `price_denominator numeric NOT NULL`; `source text NOT NULL`; `fetched_at timestamptz NOT NULL`; `stale_after timestamptz NOT NULL`; `created_at`.
- **Rules/FKs:** symbol/kind nonblank; currency CHECK; positive rational price and integer/range checks; stale deadline after fetch time; no invented values; immutable. Provider identity and instrument taxonomy need owner/product review.
- **Indexes:** `(instrument_symbol,quote_currency_code,fetched_at DESC)`; `(source,fetched_at DESC)`.
- **Access:** global RLS `SELECT` for authenticated only; explicit authenticated SELECT and server `service_role` write grants; no anon. No client writes.

## 6. Historical core SQL proposal (superseded)

This Phase 6-A SQL draft was not applied verbatim; do not paste or apply it. The authoritative implementation is the ordered additive migrations in `supabase/migrations/`, with actual state documented in §15. The SQL is retained as design history.

```sql
BEGIN;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

CREATE TABLE public.profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NULL CHECK (display_name IS NULL OR length(display_name) <= 120),
  avatar_url text NULL,
  locale text NOT NULL DEFAULT 'fa-IR',
  timezone text NOT NULL DEFAULT 'Asia/Tehran',
  base_currency_code text NOT NULL DEFAULT 'IRT'
    CHECK (base_currency_code IN ('IRT','USD','EUR','AED','USDT','BTC','ETH')),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE TABLE public.accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (length(pg_catalog.btrim(name)) BETWEEN 1 AND 120),
  account_type text NOT NULL CHECK (account_type IN ('cash','wallet','bank')),
  institution text NULL,
  opening_balance_minor numeric NOT NULL,
  currency_code text NOT NULL
    CHECK (currency_code IN ('IRT','USD','EUR','AED','USDT','BTC','ETH')),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT accounts_opening_integer_range CHECK (
    opening_balance_minor = pg_catalog.trunc(opening_balance_minor)
    AND opening_balance_minor > -1e38::numeric
    AND opening_balance_minor < 1e38::numeric
  ),
  CONSTRAINT accounts_owner_id_currency_uq UNIQUE (user_id,id,currency_code)
);
CREATE INDEX accounts_user_name_idx ON public.accounts(user_id,name);
CREATE INDEX accounts_user_currency_idx ON public.accounts(user_id,currency_code);

CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (length(pg_catalog.btrim(name)) BETWEEN 1 AND 80),
  category_type text NOT NULL CHECK (category_type IN ('income','expense')),
  icon_key text NOT NULL CHECK (icon_key IN
    ('briefcase','sparkles','coins','shopping-bag','home','car','heart','coffee','credit-card')),
  color_token text NOT NULL CHECK (color_token IN
    ('--chart-1','--chart-2','--chart-3','--chart-4','--chart-5','--chart-6')),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT categories_owner_id_type_uq UNIQUE (user_id,id,category_type)
);
CREATE INDEX categories_user_type_name_idx
  ON public.categories(user_id,category_type,name);

CREATE TABLE public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  type text NOT NULL CHECK (type IN ('income','expense','transfer')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','void')),
  transaction_date date NOT NULL,
  amount_minor numeric NOT NULL,
  currency_code text NOT NULL
    CHECK (currency_code IN ('IRT','USD','EUR','AED','USDT','BTC','ETH')),
  description text NULL,
  account_id uuid NULL,
  category_id uuid NULL,
  from_account_id uuid NULL,
  to_account_id uuid NULL,
  idempotency_key text NULL,
  voided_at timestamptz NULL,
  void_reason text NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT transactions_amount_integer_range CHECK (
    amount_minor = pg_catalog.trunc(amount_minor)
    AND amount_minor > 0
    AND amount_minor < 1e38::numeric
  ),
  CONSTRAINT transactions_type_shape CHECK (
    (type IN ('income','expense') AND account_id IS NOT NULL
      AND category_id IS NOT NULL AND from_account_id IS NULL AND to_account_id IS NULL)
    OR
    (type = 'transfer' AND account_id IS NULL AND category_id IS NULL
      AND from_account_id IS NOT NULL AND to_account_id IS NOT NULL
      AND from_account_id <> to_account_id)
  ),
  CONSTRAINT transactions_void_shape CHECK (
    (status = 'active' AND voided_at IS NULL AND void_reason IS NULL)
    OR
    (status = 'void' AND voided_at IS NOT NULL
      AND void_reason IS NOT NULL AND length(pg_catalog.btrim(void_reason)) > 0)
  ),
  CONSTRAINT transactions_owner_id_uq UNIQUE (user_id,id),
  CONSTRAINT transactions_account_fk FOREIGN KEY (user_id,account_id,currency_code)
    REFERENCES public.accounts(user_id,id,currency_code) ON DELETE RESTRICT,
  CONSTRAINT transactions_from_account_fk FOREIGN KEY (user_id,from_account_id,currency_code)
    REFERENCES public.accounts(user_id,id,currency_code) ON DELETE RESTRICT,
  CONSTRAINT transactions_to_account_fk FOREIGN KEY (user_id,to_account_id,currency_code)
    REFERENCES public.accounts(user_id,id,currency_code) ON DELETE RESTRICT,
  CONSTRAINT transactions_category_type_fk FOREIGN KEY (user_id,category_id,type)
    REFERENCES public.categories(user_id,id,category_type) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX transactions_user_idempotency_uq
  ON public.transactions(user_id,idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX transactions_user_date_idx
  ON public.transactions(user_id,transaction_date DESC,id DESC);
CREATE INDEX transactions_user_account_date_idx
  ON public.transactions(user_id,account_id,transaction_date DESC);
CREATE INDEX transactions_user_category_date_idx
  ON public.transactions(user_id,category_id,transaction_date DESC);
CREATE INDEX transactions_active_user_date_idx
  ON public.transactions(user_id,transaction_date DESC) WHERE status = 'active';

CREATE TRIGGER profiles_touch_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER accounts_touch_updated_at BEFORE UPDATE ON public.accounts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER categories_touch_updated_at BEFORE UPDATE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER transactions_touch_updated_at BEFORE UPDATE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Financial corrections are void-plus-new; never delete a ledger row.
CREATE OR REPLACE FUNCTION public.guard_transaction_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'FINANCIAL_DELETE_FORBIDDEN';
  END IF;
  IF OLD.status = 'void' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'ALREADY_VOID';
  END IF;
  IF ROW(NEW.id,NEW.user_id,NEW.type,NEW.transaction_date,NEW.amount_minor,
         NEW.currency_code,NEW.description,NEW.account_id,NEW.category_id,
         NEW.from_account_id,NEW.to_account_id,NEW.idempotency_key,NEW.created_at)
     IS DISTINCT FROM
     ROW(OLD.id,OLD.user_id,OLD.type,OLD.transaction_date,OLD.amount_minor,
         OLD.currency_code,OLD.description,OLD.account_id,OLD.category_id,
         OLD.from_account_id,OLD.to_account_id,OLD.idempotency_key,OLD.created_at) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'AMEND_WITH_VOID_AND_NEW';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NOT (OLD.status = 'active' AND NEW.status = 'void') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_STATUS_TRANSITION';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER transactions_guard_update BEFORE UPDATE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.guard_transaction_mutation();
CREATE TRIGGER transactions_no_delete BEFORE DELETE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.guard_transaction_mutation();
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_transaction_mutation() FROM PUBLIC, anon, authenticated;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts FORCE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories FORCE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions FORCE ROW LEVEL SECURITY;

CREATE POLICY profiles_owner_policy ON public.profiles FOR ALL TO authenticated
  USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY accounts_owner_policy ON public.accounts FOR ALL TO authenticated
  USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY categories_owner_policy ON public.categories FOR ALL TO authenticated
  USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY transactions_owner_policy ON public.transactions FOR ALL TO authenticated
  USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));

GRANT USAGE ON SCHEMA public TO authenticated, service_role;
REVOKE ALL ON TABLE public.profiles,public.accounts,public.categories,public.transactions
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT SELECT (id,user_id,name,account_type,institution,currency_code,created_at,updated_at)
  ON TABLE public.accounts TO authenticated;
GRANT SELECT ON TABLE public.categories TO authenticated;
GRANT SELECT (id,user_id,type,status,transaction_date,currency_code,description,
              account_id,category_id,from_account_id,to_account_id,created_at,updated_at)
  ON TABLE public.transactions TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.profiles,public.accounts,public.categories,public.transactions
  TO service_role;

COMMIT;
```

The `FOR ALL` policies express the owner boundary, but do not grant client write privileges; authenticated table DML remains revoked. Later RPC migrations grant only function execution. `service_role` bypasses RLS by design and is never used in client code. The transaction guard trigger shown is a proposal and must be tested with the final `void_transaction` RPC before deployment.

## 7. RLS, grants, and application security

### Policy pattern

For every user table, enable and force RLS. Owner policy pattern:

```sql
USING (user_id = (select auth.uid()))
WITH CHECK (user_id = (select auth.uid()))
```

`(select auth.uid())` lets Postgres evaluate the stable claim once per statement. Child rows carry a denormalized `user_id`; composite FKs bind that owner to the parent. Add an owner index for RLS/filter patterns. A `user_id` supplied by a client is never trusted: the RPC derives it from `auth.uid()`, refuses null auth, and does not accept a caller-selected owner ID.

For global snapshots, use a SELECT policy for `authenticated` with `USING (true)` and no `anon` grant. `service_role` is a server secret with bypass privileges; never put it in browser code, Vercel client env, logs, or generated client bundles. Future admin access uses a separate audited server-only function/role and an explicit authorization check; do not add an `is_admin OR user_id=auth.uid()` escape hatch to user RLS.

### GRANT plan

Because auto-grant is OFF, every table gets explicit grants. Revoke defaults from `PUBLIC` and `anon`. Authenticated receives only explicit safe `SELECT` columns on user tables; amount columns are returned by RPC as text. Writes go through approved RPCs; authenticated receives only `EXECUTE` on those functions. No direct `DELETE` grants. `service_role` receives only the explicit server-side table/function privileges required. For public global snapshots: `authenticated SELECT`; `service_role` write; `anon` none. RLS and grants are both required; a policy does not create a SQL privilege.

### Mass-assignment / dangerous mistakes

Clients may not set `user_id`, IDs chosen by the database, transaction status, `voided_at`, `void_reason`, payment/transaction association, `created_at`, `updated_at`, cancellation transitions, notification ownership, or role/admin fields. The API accepts only user-editable business inputs; SQL fills ownership, status defaults, timestamps, and link IDs.

Avoid:

- Granting all tables to `anon` or enabling public read/write policies.
- Trusting client-side filtering, user_id parameters, UUID opacity, or Zod/TypeScript as authorization.
- Omitting RLS from a child/global table because it “has no UI”.
- Using a non-composite FK that permits a user A row to reference user B's object.
- Returning raw high-precision `numeric` into JavaScript `number`.
- Treating transfers as expense/income, planned installments as actual transactions, or void rows as deleted.
- Updating financial rows in place, deleting history, or making cached balances authoritative.
- Calling a service-role client in client components or using it as a substitute for owner checks.
- Using `SECURITY DEFINER` without fixed safe `search_path`, explicit `auth.uid()` ownership checks, narrow function grants, and adversarial RLS tests.
- Accepting a caller-provided status or linked `transaction_id` for a payment.

## 8. Atomic operations and error mapping

Every write function has no `user_id` argument; it uses `auth.uid()`, validates again in SQL, and returns IDs plus money as strings. The default for simple read functions is `SECURITY INVOKER`. The proposed multi-row write RPCs are `SECURITY DEFINER` only because authenticated has no direct financial-table DML; they must be owned by the migration owner, use `SET search_path = ''`, fully qualify objects, reject null `auth.uid()`, verify each row's owner, and expose only explicit arguments/results. Revoke execute from `PUBLIC`/`anon`; grant only `authenticated`. RLS remains enabled/forced and composite FKs stay active. This narrow definer boundary is a risk to review before Phase 6-B; alternatively an invoker design needs carefully scoped column grants and cannot be allowed to bypass atomic invariants.

| Proposed RPC                          | Inputs → output                                                                                                                        | SQL checks to repeat                                                                                                                                                                                                                             |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `create_account`                      | name, type, currency, opening minor-unit text, institution → account ID and amounts as text                                            | Auth user; nonblank name/type/currency; integer/range parse; safe defaults; never accept `user_id` or timestamps.                                                                                                                                |
| `create_transaction`                  | type income/expense, date, amount text, currency, account/category IDs, description, idempotency key → transaction ID                  | Positive integer; same-owner composite FKs; category type matches; valid ISO/date; key reuse returns existing row only for same canonical payload, otherwise conflict.                                                                           |
| `create_transfer`                     | from/to account IDs, amount text, currency/date, idempotency key, optional explicit overdraft flag if product permits → transaction ID | Distinct active accounts, same owner/currency, positive integer, no category, transfer excluded from reports; default insufficient-funds rejection if retaining current ledger rule; idempotent retry.                                           |
| `void_transaction`                    | transaction ID, reason → voided transaction ID/time                                                                                    | Own active row only; nonblank reason; set `voided_at`, `void_reason`, status; no hard delete; reject repeated void with `ALREADY_VOID`.                                                                                                          |
| `amend_transaction`                   | old ID, replacement fields, reason/key → old void ID + new active ID                                                                   | Lock old row; void-plus-new in one transaction; validate new row; prior void never reactivated; idempotency.                                                                                                                                     |
| `create_installment_plan`             | plan fields, prepayment amount/account, schedule inputs/key → plan, installment IDs, optional prepayment payment/expense IDs           | Positive total; prepayment `0 <= prepayment < total`; count/interval positive; same currency; allocate remaining principal by largest remainder; clamp Jalali month-end; one prepayment expense/payment pair only when nonzero; atomic rollback. |
| `pay_installment`                     | plan/installment/account IDs, amount text, date, idempotency key → payment ID + expense transaction ID                                 | Lock plan and installment; reject cancelled/completed/missing rows; positive, same-currency amount <= remaining; exact owner; insert one expense and one payment; unique FK/idempotency; trigger checks equality; rollback both on any error.    |
| `cancel_installment_plan`             | plan ID, cancellation date → cancelled timestamp                                                                                       | Lock plan; reject already cancelled/completed; set cancellation; preserve schedule and payment history; later payments rejected.                                                                                                                 |
| `edit_installment_schedule`           | plan ID + revised schedule → updated installment IDs                                                                                   | Lock same plan row as pay RPC; reject if any payment/prepayment exists; validate & replace schedule atomically.                                                                                                                                  |
| `add_goal_contribution`               | goal ID, amount text, currency, date, idempotency key → contribution ID                                                                | Positive, same currency, valid date, unique retry; contributions retained; no ledger transaction under proposed default.                                                                                                                         |
| `add_debt_payment`                    | debt ID, amount text, currency, date, idempotency key → payment ID                                                                     | Positive, same currency, lock debt, duplicate/overpayment checks only if those provisional semantics are approved; no ledger transaction under proposed default.                                                                                 |
| `record_asset_value` / `record_trade` | asset/trade values and date/source → record IDs                                                                                        | Validate exact money/quantity syntax, currency, owner, dates, source; never accept floating-point money.                                                                                                                                         |

Map SQL failures into the existing domain-style `{ code, field?, details? }` envelope. Examples: `23505` → `DUPLICATE_PAYMENT` or `IDEMPOTENCY_KEY_REUSED`; `23503` → `ACCOUNT_NOT_FOUND`/`CROSS_USER_REFERENCE`; checks → `INVALID_AMOUNT`, `CURRENCY_MISMATCH`, `OVERPAYMENT`, `ALREADY_VOID`, `PLAN_CANCELLED`, `SCHEDULE_LOCKED_AFTER_PAYMENT`, `INSUFFICIENT_FUNDS`. Do not expose raw SQL text to users. For expected business errors, raise a stable custom SQLSTATE and put the machine code/field in structured `DETAIL`; map it in the server repository.

## 9. OWNER DECISION — ledger treatment for contributions/payments

**Goal decision (approved for Phase 10-A):** goal contributions are standalone records. They do not create ledger transactions and do not change account balances. The mismatch with account cash is deliberate under the current owner rule, not an accounting defect to silently “fix.” Any future linked cash-movement workflow needs a new owner decision and an explicit atomic design. Debt-payment treatment remains provisional and is not approved by the goals decision.

Installment payments are different: product explicitly requires each real payment/prepayment to be one expense transaction, enforced as described above.

## 10. Migration plan and owner application

No migration files are created in Phase 6-A. The following filenames are proposals, not executed SQL:

**Phase 6-B core, in order**

1. `supabase/migrations/20261207000100_extensions_and_helpers.sql` — preflight required extensions and shared timestamp/validation helpers. `gen_random_uuid()` is built into supported Postgres versions; do not install extensions unnecessarily.
2. `supabase/migrations/20261207000200_profiles.sql`
3. `supabase/migrations/20261207000300_accounts.sql`
4. `supabase/migrations/20261207000400_categories.sql`
5. `supabase/migrations/20261207000500_transactions.sql`
6. `supabase/migrations/20261207000600_core_rls_grants_indexes.sql`
7. `supabase/migrations/20261207000700_core_rpc.sql`

**Later approved domain increments**

- `20261207000800_goals.sql`
- `20261207000900_installments.sql`
- `20261207001000_debts.sql`
- `20261207001100_assets.sql`
- `20261207001200_portfolio_trades_and_journal.sql`
- `20261207001300_notes_and_notifications.sql`
- `20261207001400_market_and_exchange_snapshots.sql`

Keep each migration additive, reviewed, and small; if owner decisions change, revise before writing SQL. Budget tables are intentionally absent. Supabase Auth/profile provisioning and auth user deletion policy need coordination with Phase 7.

**Owner applies manually:** first use a non-production Supabase project. In SQL Editor, paste each approved migration in order, one transaction per migration, inspect the output, and keep the SQL under version control for reproducibility. Do not paste these proposal snippets into production as-is. Alternative after actual migrations are authored/reviewed: `supabase link --project-ref <project-ref>`, inspect `supabase migration list`, then `supabase db push` against the intended project. Owner controls the project reference and credentials; never put secrets in chat or Git.

**Verify each migration:** check expected table/columns and constraints in Table Editor or `information_schema`; inspect `pg_constraint` for composite FKs/CHECK/UNIQUE; inspect `pg_indexes`; confirm `relrowsecurity` and `relforcerowsecurity` in `pg_class`; inspect `pg_policies`; verify `anon` has no table/function privileges and `authenticated` has only planned grants using `has_table_privilege`/`has_function_privilege`; call RPC with test users; verify amounts return as text and round-trip above `Number.MAX_SAFE_INTEGER`; verify no row changes after failed atomic RPC. Save query results/screens for the owner. No real database verification is claimed here.

## 11. Database-layer testing plan

Use a disposable local Supabase stack/staging project with two Auth users A/B and one `anon` context. Tests are SQL scripts owned/reviewed by the project owner; run before production and in CI later. The following are templates: substitute real test UUIDs and RPC signatures after implementation.

```sql
-- Owner runs this only in disposable staging after migrations and test users exist.
BEGIN;
SELECT set_config('request.jwt.claim.sub', '<USER_A_UUID>', true);
SET LOCAL ROLE authenticated;
-- A must not see B's account, even when it knows the UUID.
SELECT count(*) AS must_be_zero
FROM public.accounts
WHERE id = '<USER_B_ACCOUNT_UUID>'::uuid;
-- Expected: 0. Also try an A RPC that references B's account; it must return
-- CROSS_USER_REFERENCE/ACCOUNT_NOT_FOUND and create no transaction.
ROLLBACK;
```

Separate tests (run independently because permission errors abort a transaction):

1. `SET LOCAL ROLE anon; SELECT ... FROM public.accounts;` must fail permission/RLS and return no user data through the Data API.
2. Auth A reads/inserts/updates own permitted profile/account/category data; A cannot update owner/status/timestamp columns or delete financial rows.
3. Auth A attempts transfer/payment with B's account/goal/plan ID; composite FK/RPC rejects it, and transaction counts before/after match.
4. Duplicate idempotency request returns the same IDs; same key with a different payload fails with no extra rows.
5. Concurrent `pay_installment` attempts cannot overpay; exactly one payment and one expense transaction exist. A forced failure after the first insert rolls back both.
6. Void keeps the transaction row; balances/reports exclude it. Amend leaves old void + one new active row.
7. Transfer changes both account balances but not income/expense totals. Cross-currency transfer and same-account transfer fail.
8. RLS tests cover every child/global table, not just `accounts`; authenticated can read global market snapshots, cannot write; anon cannot read them.

CI follow-up: install/use Supabase CLI in a dedicated job/container only after Phase 6-B approval, `supabase start`, `supabase db reset`, create isolated Auth fixtures, execute SQL assertions (pgTAP if approved/available or plain SQL assertion blocks), and fail on privilege/policy drift. Never point CI tests at production.

**Generated TypeScript:** after migrations land, generate from local schema (`supabase gen types typescript --local`) into a checked generated file. Add a typed adapter that consumes text-returning RPCs and parses money text to `BigInt`; do not cast generated numeric `number` fields into Money or edit generated types by hand. Regenerate and review types after every migration.

**Seed data:** development/test only, using invented fixture data and isolated test users. A future `supabase/seed.sql` must be explicitly limited to local development and must not be included in production migration/application workflows. Never seed personal or real financial data.

## 12. Mapping from current mock types

| Current type / source                                                                         | Proposed table(s) and mapping                                                                                                         | Non-1:1 changes / domain work                                                                                                                                                                                                                                                                                                                                                                                               |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Account` — `src/features/accounts/types.ts`                                                  | `accounts`: `id`, `name`, `type→account_type`, `institution`, `openingBalance.amount→opening_balance_minor`, currency→`currency_code` | IDs become UUIDs; Money amount crosses as decimal text; add ownership/timestamps; no cached `balance` column (selector derives it).                                                                                                                                                                                                                                                                                         |
| `Category` — `src/features/categories/types.ts`                                               | `categories`: `id`, `name`, `type→category_type`, `icon→icon_key`, `colorToken→color_token`                                           | User ownership must be added; decide whether defaults are copied per user or globally shared.                                                                                                                                                                                                                                                                                                                               |
| `Transaction` union — `src/features/transactions/types.ts`                                    | `transactions`: type/status/date/amount/description and either `account_id+category_id` or `from_account_id+to_account_id`            | IDs become UUIDs; use date-only; add idempotency and void metadata. `status` changes only through RPC; transfers have no category and never count as income/expense.                                                                                                                                                                                                                                                        |
| `Goal` / `GoalContribution` — `src/features/goals/types.ts`                                   | `goals` + `goal_contributions`                                                                                                        | Progress/remaining/status are derived; icon/gradient may be UI-only; contributions have a stable idempotency key and a single currency.                                                                                                                                                                                                                                                                                     |
| `InstallmentPlan`, `Installment`, `InstallmentPayment` — `src/features/installments/types.ts` | `installment_plans`, `installments`, `installment_payments`, plus `transactions`                                                      | Plan schedule becomes persisted child rows; `installmentCount` is count of schedule rows; paid amount/status are derived from payment rows and today. `prepaymentTransactionId` and plan prepayment amount are derived from one `kind='prepayment'` payment row; do not duplicate. Payment ID links to a unique expense transaction. Legacy `active/waiting` status maps to derived canonical statuses plus `cancelled_at`. |
| `Debt`, `DebtPayment` — `src/features/debts/types.ts`                                         | `debts` + `debt_payments`                                                                                                             | Phase 11-A/B applied: debt payment RPCs link to ledger transactions; see the applied contract and known limits above.                                                                                                                                                                                                                                                                                                       |
| `Asset`, `AssetHistoryPoint` — `src/features/assets/types.ts`                                 | `assets` + `asset_valuations`                                                                                                         | Phase 12-A/B applied: the authenticated app uses text-safe RPCs; noncash categories are `crypto`, `investment`, `gold_fx`, and `other`, while cash is derived from account balances. Market quotes remain out of scope.                                                                                                                                                                                                     |
| `Trade` / `PortfolioSummary` — `src/features/portfolio/types.ts`                              | `portfolio_trades` + `trading_journal_entries`; summaries remain selector outputs                                                     | Phase 13-A applied and Phase 13-B integrated: the authenticated RPC repository maps decimal quantities to the owner-approved thousandths model and validates integer IRT money; create, close, void and one-entry-per-trade journal upsert actions are connected. P&L, positions and distributions stay derived; live pricing is out of scope.                                                                              |
| Notes, links, notifications, trading journal, market/rate data                                | No current persisted feature types; proposed tables in §§5                                                                            | These are product scope/storage proposals only. Field semantics, workflow, provider, retention, and access still require review.                                                                                                                                                                                                                                                                                            |

## 13. Risks, trade-offs, and owner questions

1. **Money API precision:** `numeric` is safe in Postgres but may be decoded as JS number. Phase 6-B must establish text-only RPC/view serialization and tests before any real money data is exposed.
2. **Definer RPC security:** privileged functions can bypass RLS. Missing `auth.uid()`, unsafe `search_path`, overly broad execute grants, or user-controlled ownership would be severe. Security review and A/B/anon tests are release blockers.
3. **Debt model:** product explicitly says debt behavior needs definition. Direction, overpayment, interest, partial settlement, due-soon windows, ledger movement, and cross-currency behavior must be decided before migration.
4. **Contribution/payment reconciliation — OWNER DECISION:** recommendation is standalone goals/debt records; trade-off is they do not change account balance. Decide whether a goal contribution/debt payment represents a real account movement and if so exactly which transaction type/account.
5. **Installment semantics:** payment-to-expense is clear; account selection/funds policy, schedule changes, cancellation edge cases, and whether completed plans remain editable need final review. Concurrency locks and uniqueness need database integration tests.
6. **Deletion/retention:** RESTRICT preserves financial history but may block Supabase Auth user deletion. Define export, anonymization, retention, and account closure before onboarding real users.
7. **Category ownership/defaults:** current mock categories are shared fixtures; per-user categories with copied defaults are recommended, but global read-only seed categories are an alternative. Confirm localization and rename/delete behavior.
8. **Currency registry and numeric bounds:** adding a code requires synchronized SQL CHECKs, scale, adapters, and tests. Confirm acceptable max amount/quantity bounds per product and whether precision above 18 quantity decimals is needed.
9. **Asset/market data:** Phase 15 is applied on Dara development. Provider quotes are fetched server-side and are not stored as asset valuations. Asset/trade provider links and confirmed trade marks are stored through owner-scoped RPCs; only IRT links/marks are allowed, and BTC/ETH/USDT map exactly to Nobitex RLS markets. Do not show stale sample rows as live.
10. **Notes/notifications:** Phase 14 decisions are resolved: one optional typed target per note; in-app notifications only; one lead-time reminder per due date without daily repeats; debt lead time from `reminder_days`; installment lead time configurable with a three-day default. Sync runs on authenticated app requests; there is no push delivery or independent background scheduler.
11. **Phase status:** Phases 12-A/B assets, 13-A/B portfolio/journal, and Phase 14 notes/notifications are implemented; Phase 14 database checks passed. Owner-browser verification remains pending for the latest app integrations. Market data (15) and FINAL HARDENING (16) remain future work.

## 14. Owner decisions required before Phase 6-B

1. Approve `numeric` integer minor units with `<10^38` range, inline currency CHECK list, and text-only amount transport (recommended); trade-off is explicit registry migrations and RPC/view adapters.
2. Confirm user-owned categories initialized from per-user defaults (recommended) versus global read-only categories; trade-off is duplicated defaults versus shared-category management.
3. Approve standalone goal contributions and debt payments with no ledger effect in Phase 6-B (recommended because the product does not specify movements); trade-off is no account reconciliation until later.
4. Define debt semantics before any debt tables/RPCs are implemented; keep them deferred if undefined.
5. Confirm negative opening balances/overdraft rules and whether transfers must reject overdrafts (current ledger rule defaults to reject); trade-off is preventing negative balances versus supporting credit/overdraft accounts.
6. Confirm whether cash is derived only from accounts (recommended) or may also be stored as an asset; trade-off is avoiding double-counting versus manual cash valuations.
7. Confirm profile fields, account/user deletion/anonymization policy, and who may access admin data; never weaken per-user RLS to implement admin access.
8. Confirm quantity decimal scale and market price/provider freshness rules before portfolio/market migrations; those domains should remain later-phase work until defined.
9. Confirm notification and trading-journal behavior/fields; no delivery triggers or mental-state taxonomy is assumed here.

## 15. Phase 6-B applied status

The earlier proposal and SQL draft are historical. The applied Phase 6-B core is documented in detail in [`supabase/README.md`](../supabase/README.md); this section records the execution status and owner decisions for the design history.

**Target check:** before DDL, the connected project was verified as **Dara**, ref `ubukhwyfqomoniicmrht`, region `eu-central-1`. No other project was touched. Ten additive migration names appear in the remote migration ledger. Supabase assigned recorded timestamps different from the original human-readable labels for the first nine; repository filenames now match the recorded timestamp prefixes, while their remote names retain the original labels. The tenth migration is `20261213201252_optional_transaction_categories.sql`, recorded as version `20261213201252`, name `20261207001000_optional_transaction_categories`.

**Scope and final owner decisions:** only `profiles`, `accounts`, `categories`, `transactions`, helpers/RPCs, RLS, grants, and rollback tests were implemented. No later-phase tables or app-code changes were made. Money is exact integer minor-unit `numeric` with `<10^38` bounds and text transport; currency codes are `IRT`, `USD`, `EUR`, `AED`, `USDT`, `BTC`, `ETH`. Opening balances are nonnegative; balances derive from active ledger rows; expense/transfer overdrafts reject; categories are per-user copies of the reviewed defaults; income/expense category is optional; transfers are uncategorized and have distinct same-currency endpoints; transaction history is voided, not directly deleted. Auth-user deletion cascades the user's profile and core rows, but no user-facing transaction deletion path exists.

**Observed final inventory:** `accounts` 0 rows, RLS enabled+forced, 4 policies; `categories` 0, enabled+forced, 4; `profiles` 0, enabled+forced, 4; `transactions` 0, enabled+forced, 3. Transactions have no DELETE policy. Read-only privilege checks found no `anon` app access and no `service_role` public-schema usage, app-table SELECT, or listed helper/RPC execute privileges. Authenticated has explicit limited access. The Auth provisioning trigger and function configuration were inspected; listed ledger functions use empty `search_path`, with authenticated execution on the eight public RPCs but not the private balance helper. Project health reported listed services `ACTIVE_HEALTHY`. Final read-only row counts were zero in all four tables and fixture users.

**Rollback test evidence:** all test scripts in `supabase/tests/` use synthetic fixtures, the supported `request.jwt.claims` mechanism, and end in `ROLLBACK`. Individually observed: anon permissions 12/12; owner isolation 14/14; composite owner FKs 2/2; provisioning 4/4; constraints 11/11; expanded ledger RPC logic 23/23; mass assignment 11/11; money precision 2/2; delete/history rules 4/4; Auth-user cascade 1/1; optional categories 2/2. The earlier nine-group run was reported as 80 checks before the additional assertions. The full eleven-file suite has not been rerun as one final pass; no new single-run aggregate is claimed.

**Deviations from the proposal:** (1) Auth-user deletion cascades all core data instead of restricting it, an explicit owner decision verified with a rollback cascade assertion; this is not direct client history deletion. (2) The applied profile columns and category default key reflect implemented migration structure, not every proposed sketch detail. (3) Income/expense categories are nullable, finalized in migration 10. (4) `service_role` is explicitly denied application-object access rather than retained as a server grant path. (5) migration service timestamps differ from initial labels for the first nine migrations; only repository filename prefixes were aligned, and the mapping is listed in `supabase/README.md`.

Local `lint`, `typecheck`, unit tests (28 files / 146 tests), production build, markdown formatting, and `git diff --check` passed. CI run [49158759901](https://github.com/0xTahaX/Dara-/actions/runs/49158759901) passed both `verify` and `e2e`. PR [#14](https://github.com/0xTahaX/Dara-/pull/14) is open from the current branch. Still pending: a fresh complete eleven-file SQL suite run as one pass; per-file results are listed above.

## 16. Phase 8-A live contract notes (2026-12-07)

This section supersedes proposal-only read/write details above where they differ from the applied Phase 6-B migration. The live catalog confirms `get_transactions(p_from_date date DEFAULT NULL,p_to_date date DEFAULT NULL)` returns the declared transaction fields with `amount_minor text`; date arguments must be both NULL or both present. It has no type/category/account/search/limit/offset parameters. `get_period_totals(date,date)` returns currency-grouped income, expense and net text; `get_account_balances()` returns account ID, currency and balance text. `void_transaction(uuid,text)` requires a nonblank reason. `create_account`, `create_category`, `create_transaction`, and `create_transfer` return UUIDs with the input signatures defined in `supabase/migrations/20261213200553_ledger_rpcs.sql`.

Phase 8-A applies pagination and non-date filters in the server repository after the supported transaction RPC. The page size is 25; response retrieval itself remains unbounded and must not be described as database-side pagination. For one-sided dates, the app calls the unfiltered RPC then applies the date bound server-side. The application writes IRT only, groups account balances by currency without conversion, and excludes non-IRT transaction rows from IRT ledger views. No schema/migration/policy changes were made.

A live rollback-only synthetic-user contract run passed 6 assertions covering idempotency, both transfer balances, transfer-excluded totals, result row count/shape and void exclusion; it ended in `ROLLBACK`. This is database contract verification only, not a browser login or production deployment check.

## 17. Phase 9-A applied installment schema (authoritative, 2026-12-07)

This section and [`supabase/README.md`](../supabase/README.md) supersede the Phase 6-A installment sketches above wherever their columns, RPC names/signatures, constraints, status handling, grants, or lifecycle rules differ. Phase 9-A is SQL/documentation only: `/installments` remains a mock-backed, preview-only application route. No app integration is claimed.

The Dara database (`ubukhwyfqomoniicmrht`, `eu-central-1`) has three installment tables: `installment_plans`, `installments`, and `installment_payments`. Remote versions and names are in the migration ledger in `supabase/README.md`; remote version IDs differ from these repository filename timestamps. The table migrations enforce positive integer minor-unit amounts below `10^38`, IRT currency, schedule sequence uniqueness, idempotency keys, void shape, payment-kind shape, composite same-owner/same-currency foreign keys, and unique transaction links. The only persisted plan lifecycle marker is `cancelled_at`; plan/item status is derived from active payments and an explicit `p_today`. No hard-delete RPC exists; trigger guards preserve records.

Actual ledger entries are made only for nonzero prepayments and actual installment payments. Each operation atomically creates one expense `transactions` row and its matching payment row, with account, currency, amount, date and status asserted by a deferred constraint trigger. Unpaid plans/due rows have no account or ledger effect. The account is required for payments, must be IRT, and must have adequate derived balance. Both creation and payment use idempotency keys. The generic `void_transaction(uuid,text)` now rejects installment-linked transactions; `void_installment_payment(uuid,text)` is the dedicated atomic paired void.

After any active payment, `update_installment_plan_schedule` rejects with `SCHEDULE_LOCKED_AFTER_PAYMENT`; descriptive title/store/note edits remain possible. Once all installment payments are voided the schedule can be edited, provided referenced history is not discarded. Cancellation retains history, prevents future payments, and is represented with `cancelled_at` plus a nonblank reason.

Read RPCs are `get_installment_plans(date)` and `get_installments_due(date,date,date)`. Monetary outputs, including nested schedule/payment JSON amounts, are decimal text. Status derives from active payments and `p_today`; overdue means due date is earlier than `p_today`. The plan’s overall status follows the canonical precedence cancelled, completed, overdue, in progress, pending.

Security is enforced by forced RLS and owner-only SELECT policies on each table. Authenticated has selected non-money column SELECT only; direct DML, money columns and idempotency-key columns are not granted. The six mutation RPCs and two read RPCs are executable by authenticated only. Private schedule validation and trigger helpers have no application-role EXECUTE grant. Catalog checks observed no table/column or RPC privileges for `anon` or `service_role`. Definer RPCs derive the actor from `auth.uid()`, use an empty `search_path`, qualify names, and check ownership. Their definer mode is deliberate: mutation RPCs require atomic writes despite revoked direct DML, and read RPCs must access exact numeric columns withheld from direct SELECT so they can expose only text money values. Trigger/validation helpers are not executable by application roles.

Rollback-only SQL evidence: the three installment test scripts passed 11/11 anonymous permission assertions, 12/12 grant assertions and 26/26 CRUD/status/ledger checks. The existing core suite files `01`–`12` also passed individually (all end in `ROLLBACK`). The read-only inventory after all tests observed 0 installment plans/installments/payments, 0 synthetic Auth users, and 0 matching synthetic core rows; current aggregate core counts are profiles 2, accounts 2, categories 18, transactions 1. Fake Auth fixtures were synthetic and transaction-local; existing core rows were not used or modified.

**Phase 9-B contract only, not an implementation:** future server repositories may use the catalog-confirmed signatures `create_installment_plan(text,text,text,text,text,integer,integer,date,uuid,jsonb,text,date)`, `pay_installment(uuid,text,uuid,date,text)`, `void_installment_payment(uuid,text)`, `cancel_installment_plan(uuid,text)`, `update_installment_plan_details(uuid,text,text,text)`, `update_installment_plan_schedule(uuid,text,integer,integer,date,jsonb)`, `get_installment_plans(date)`, and `get_installments_due(date,date,date)`. No user ID is accepted. Keep amounts as decimal strings until the checked bigint boundary; do not perform direct table writes.

## 18. Phase 10-A applied goals database (authoritative)

Phase 10-A applied goal persistence to Dara (`ubukhwyfqomoniicmrht`, `eu-central-1`); `/goals` remains mock-backed until Phase 10-B. Repository-to-remote migration version mappings are in `supabase/README.md`. The applied schema contains `goals` and `goal_contributions`, with forced RLS, authenticated owner-only SELECT policies, safe-column reads only, and RPC-only writes. No debt, asset, portfolio, note, or other later-phase tables were added.

Goals retain `title`, positive integer `target_amount_minor`, IRT `currency_code`, `start_date`, optional `due_date`, TypeScript priority (`high|medium|low`), note, and archive timestamp/reason. A due date must be strictly after start. Contributions have positive integer amount, same-owner/same-currency composite goal FK, date, note, `active|void`, optional void timestamp/reason, and a unique per-user idempotency key. Date constraints are enforced by the write RPC: not before goal start and no more than 30 days after PostgreSQL `CURRENT_DATE`.

**Approved owner rule:** contributions are standalone records and intentionally do not create transactions or change account balances. They do not reconcile against cash balances, and future code must not add account or ledger effects without a new owner decision. There is no delete-goal RPC; archive is the safe removal behavior. Voids retain history. Active and void contribution rows are returned in history; only active rows contribute to computed totals.

No progress, remaining, completed status, or summary total is stored. `get_goals(p_today DEFAULT CURRENT_DATE,p_month_start DEFAULT NULL,p_month_end DEFAULT NULL)` returns target/current/remaining text amounts, `progress_bp=floor(current*10000/target)` clamped to `0..10000`, completed boolean and computed `in_progress|completed`, archived marker/reason, optional saved-this-month amount, and ordered contribution JSON with amount strings and status/void metadata. `p_today` is returned as the read's as-of date; estimate-to-completion remains TypeScript-only using Jalali contribution windows.

The applied functions are `create_goal`, `update_goal_details`, `add_goal_contribution`, `void_goal_contribution`, `archive_goal`, and `get_goals`. Every public function derives ownership from `auth.uid()`, uses `SECURITY DEFINER` only to implement the restricted atomic boundary, fixes `search_path=''`, and is executable by `authenticated` only. Trigger guard helpers are not executable by app roles. Raw target/contribution numerics and idempotency keys are not selectable by authenticated clients; RPCs serialize money as text.

Remote correction history is deliberate: the first applied guard draft compared archived due date against the new value, then the next additive migration corrected it; the first read function draft schema-qualified SQL `GREATEST`/`LEAST` special forms and was corrected in another additive migration. Applied files are not rewritten; both fixes are represented by their own migrations and remote versions in the README.

The final post-migration core/installment SQL suite was rerun file-by-file with synthetic Auth fixtures and `ROLLBACK`; new goal contract probes also passed. The detailed per-file results, final catalog inventory, and no-residue check are recorded in `supabase/README.md` and `PROJECT_STATUS.md`. These are live database results, not a live owner-browser test.


## Phase 15 market-link schema (applied on Dara development)

Repository migration `20261217150000_phase15_market_links.sql` is registered remotely as version `20261217154626`. It adds nullable `market_symbol` columns to `assets` and `portfolio_trades`; trades also receive nullable confirmed-mark amount/date/provider/fetch-time fields. CHECK constraints restrict asset identifiers to the approved Nerkhsanj set, trade identifiers to Nobitex BTC/ETH/USDT RLS, and mark values to positive integer IRT minor units with valid date/provenance shape. Five owner-scoped `SECURITY DEFINER` RPCs use an empty search path and are executable only by `authenticated`; direct client DML remains denied. RPCs verify both supplied and stored currency are IRT, exact crypto symbol mappings, asset archival, and open/non-void trade state. Asset quotes remain transient and never enter valuation history automatically. The Phase 13 mutation guard was compared with the live baseline before migration and only extended to permit these metadata fields while preserving prior identity/close/void restrictions. The rollback-only Phase 15 SQL contract passed 36/36 checks; no test user remained. No Production database was changed. See [`docs/PHASE15_MARKET_LINKS.md`](PHASE15_MARKET_LINKS.md).
