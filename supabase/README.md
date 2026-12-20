# Dara Supabase database — Phases 6-B, 9-A/B, 10-A/B, 11-A/B, 12-A/B, 13-A/B, and 14

The Supabase schema includes the core ledger, installments, goals, debts, assets/manual valuations, portfolio trades/trading journal, and Phase 14 notes/in-app due notifications. The live project is Dara (`ubukhwyfqomoniicmrht`, `eu-central-1`). Authenticated app requests connect `/assets`, `/portfolio`, and `/notes` through owner-verified RPC repositories; mock data is restricted to the guarded CI auth bypass. Phase 14 schema and rollback SQL contracts are applied and verified.

## Remote migration ledger

The connector’s `create_migration` operation executes the submitted migration against the selected project. Each successful migration below was therefore followed by a read-only database/catalog check. Remote version values are authoritative and sometimes differ from the date-like repository filename prefix; do not infer remote versions from filenames.

| Repository filename                                        |   Remote version | Remote migration name                            | Purpose                                                          |
| ---------------------------------------------------------- | ---------------: | ------------------------------------------------ | ---------------------------------------------------------------- |
| `20261213200408_core_foundations.sql`                      | `20261213200408` | `20261207000100_core_foundations`                | Safe schema defaults and timestamp helper                        |
| `20261213200421_profiles.sql`                              | `20261213200421` | `20261207000200_profiles`                        | Owner profile                                                    |
| `20261213200429_categories.sql`                            | `20261213200429` | `20261207000300_categories`                      | User-owned categories                                            |
| `20261213200438_accounts.sql`                              | `20261213200438` | `20261207000400_accounts`                        | Accounts and opening balances                                    |
| `20261213200450_transactions.sql`                          | `20261213200450` | `20261207000500_transactions`                    | Ledger and mutation guards                                       |
| `20261213200459_auth_user_defaults.sql`                    | `20261213200459` | `20261207000600_auth_user_defaults`              | Auth provisioning trigger                                        |
| `20261213200553_ledger_rpcs.sql`                           | `20261213200553` | `20261207000700_ledger_rpcs`                     | Core ledger RPCs                                                 |
| `20261213200610_core_rls_grants.sql`                       | `20261213200610` | `20261207000800_core_rls_grants`                 | Core RLS and explicit grants                                     |
| `20261213201033_revoke_service_role_defaults.sql`          | `20261213201033` | `20261207000900_revoke_service_role_defaults`    | Revoke app-object access from `service_role`                     |
| `20261213201252_optional_transaction_categories.sql`       | `20261213201252` | `20261207001000_optional_transaction_categories` | Nullable income/expense categories                               |
| `20261214210000_installment_tables.sql`                    | `20261214203330` | `20261214210000_installment_tables`              | Three normalized installment tables and base constraints         |
| `20261214210100_installment_rls_grants.sql`                | `20261214203350` | `20261214210100_installment_rls_grants`          | Owner SELECT policies and column SELECT grants                   |
| `20261214210200_installment_write_rpcs.sql`                | `20261214203647` | `20261214210200_installment_write_rpcs`          | Write RPCs, ledger integrity and mutation guards                 |
| `20261214210300_installment_read_rpcs.sql`                 | `20261214203727` | `20261214210300_installment_read_rpcs`           | Read/status and due-date RPCs                                    |
| `20261214210400_block_generic_installment_void.sql`        | `20261214203741` | `20261214210400_block_generic_installment_void`  | Prevent generic void of a linked installment transaction         |
| `20261216121338_phase12a_assets_tables.sql`                | `20261216121338` | `phase12a_assets_tables`                         | Asset/valuation tables, exact money/category/date/FK constraints |
| `20261216121419_phase12a_assets_rls_guards.sql`            | `20261216121419` | `phase12a_assets_rls_guards`                     | Forced owner RLS, safe-column grants, mutation guards            |
| `20261216121505_phase12a_assets_write_rpcs.sql`            | `20261216121505` | `phase12a_assets_write_rpcs`                     | Atomic create/edit/add/void/archive RPCs                         |
| `20261216121519_phase12a_assets_read_rpc.sql`              | `20261216121519` | `phase12a_assets_read_rpc`                       | Owner-scoped text-safe asset/history read                        |
| `20261216121604_phase12a_assets_safe_select_grants.sql`    | `20261216121717` | `phase12a_assets_safe_select_grants`             | Revoke direct reads of money/idempotency internals               |
| `20261216121746_phase12a_block_void_on_archived_asset.sql` | `20261216122259` | `phase12a_block_void_on_archived_asset`          | Reject valuation void after asset archive                        |

Applied migrations are immutable. Add a new migration for any correction. Preserve the exact filename/name/version mapping above when reviewing repository state against `list_migrations`.

## Phase 11-A applied debt schema and RPC contract

Phase 11-A was applied to the confirmed Dara project (`ubukhwyfqomoniicmrht`, `eu-central-1`). The connector's `create_migration` ran each migration separately; after each success, read-only catalog checks verified the new objects, RLS/grants, or RPC security. Remote versions below are from `list_migrations`; values differ from repository filename timestamps.

| Repository filename                                  |   Remote version | Remote name                                | Purpose                                                                           |
| ---------------------------------------------------- | ---------------: | ------------------------------------------ | --------------------------------------------------------------------------------- |
| `20261216210000_debt_tables.sql`                     | `20261216064723` | `phase11a_debt_tables`                     | Principal, charges, payments, indexes, exact money/owner/currency FKs, forced RLS |
| `20261216210100_debt_rls_guards.sql`                 | `20261216064811` | `phase11a_debt_rls_guards`                 | Owner-only read policies, safe-column SELECT grants, immutable/void guards        |
| `20261216210200_debt_write_rpcs.sql`                 | `20261216064843` | `phase11a_debt_write_rpcs`                 | Create/edit/charge/charge void/payment/payment void/archive RPCs                  |
| `20261216210300_debt_read_rpc.sql`                   | `20261216064853` | `phase11a_debt_read_rpc`                   | Computed status and text-safe summary/history read                                |
| `20261216210400_block_generic_debt_payment_void.sql` | `20261216064901` | `phase11a_block_generic_debt_payment_void` | Dedicated-void guard for debt and existing installment payments                   |

### Data model and invariants

- `debts` owns positive integer IRT principal, `i_owe|owed_to_me`, free-text counterparty, optional due date/reminder days, informational note/rate basis points, and archive metadata. Reminder days are NULL or 0–365; no reminder scheduler exists. Debt creation never changes accounts or transactions.
- `debt_charges` are manual positive `interest|fee|adjustment` entries with date/note and retained active/void history. They neither calculate interest nor move account money. Remaining is principal + active charges − active payments.
- `debt_payments` contain a positive amount/date, same-owner same-currency IRT debt/account/transaction references, per-user idempotency key, and retained active/void metadata. Unique `(user_id,transaction_id)` enforcement is supplied by `transaction_id UNIQUE`; both the core transaction FK and composite owner/currency FKs are deferred. Direct table writes are revoked. The RPC creates the transaction and payment together in one database transaction.
- Payment links are always `expense` with NULL category for `i_owe`, `income` with NULL category for `owed_to_me`. Only `i_owe` is checked against account balance before insertion. Owed-to-me income is not overdraft-checked. Both appear in ordinary income/expense reports until an exclusion feature is decided.
- The debt row is locked by charge, payment, charge-void, payment-void, archive and edit RPCs; account rows are locked by payment/void RPCs. Overpayment and account overdraft checks are inside the same atomic operation. Idempotency is unique per user and repeated identical payment payloads return the original payment/transaction IDs.
- `void_debt_payment(uuid,text)` voids both payment and transaction atomically and keeps both rows. The additive `void_transaction` replacement rejects debt-linked transactions with `DEBT_PAYMENT_REQUIRES_DEDICATED_VOID` while preserving `INSTALLMENT_PAYMENT_REQUIRES_DEDICATED_VOID`. Owed-to-me income reversal checks the core account balance before removing income and can raise `INSUFFICIENT_FUNDS`. Charge void that would produce a negative resulting balance raises `CHARGE_VOID_WOULD_OVERPAY`.
- Principal/direction changes are blocked with `DEBT_LOCKED_AFTER_ACTIVITY` while an active charge/payment exists. Descriptive edits are always allowed. Archive keeps history; new payments and charges fail `DEBT_ARCHIVED`. No client hard-delete is granted; row guards retain financial history.
- `get_debts(p_today DEFAULT CURRENT_DATE)` derives `paid` when remaining is zero; `overdue` only when remaining > 0 and due date is strictly less than `p_today`; otherwise `active`. It separately returns `is_archived`. All monetary fields, including nested charge/payment histories, are serialized as decimal strings. It returns void rows for history but excludes them from remaining.

### RPC signatures and stable business errors

| RPC                                                                                       | Contract                                                                                        |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `create_debt(text,text,text,date,integer,text,integer) → uuid`                            | direction, counterparty, principal text, optional due date/reminder/note/rate; no ledger effect |
| `update_debt_details(uuid,text,text,text,date,integer,text,integer) → uuid`               | full details replace; principal/direction protected after active activity                       |
| `add_debt_charge(uuid,text,text,date,text) → uuid`                                        | debt, charge kind, positive amount text, date, optional note                                    |
| `void_debt_charge(uuid,text) → uuid`                                                      | retained void history; refuses negative resulting remaining                                     |
| `add_debt_payment(uuid,text,uuid,date,text) → TABLE(payment_id uuid,transaction_id uuid)` | debt, amount text, IRT account, paid date, idempotency key                                      |
| `void_debt_payment(uuid,text) → TABLE(payment_id uuid,transaction_id uuid)`               | atomic paired void with retained reason/history                                                 |
| `archive_debt(uuid,text) → timestamptz`                                                   | archive reason; future charges/payments barred                                                  |
| `get_debts(date DEFAULT CURRENT_DATE)`                                                    | owner-scoped text-safe computed summaries and JSON histories                                    |

All public RPCs reject missing auth with `UNAUTHORIZED`, derive the owner only from `auth.uid()`, fix `search_path=''`, and are `SECURITY DEFINER` because direct table writes and sensitive amount-column reads are intentionally withheld. `authenticated` has execute only on the public RPCs; `anon` and `service_role` have no application grants. The private `_debt_remaining_minor(uuid,uuid)` helper is not executable by application roles. Errors include `INVALID_DIRECTION`, `INVALID_AMOUNT`, `INVALID_REMINDER_DAYS`, `INVALID_CHARGE_TYPE`, `INVALID_DATE`, `INVALID_IDEMPOTENCY_KEY`, `IDEMPOTENCY_KEY_REUSED`, `DEBT_NOT_FOUND`, `DEBT_ARCHIVED`, `DEBT_LOCKED_AFTER_ACTIVITY`, `OVERPAYMENT`, `PLAN_ALREADY_COMPLETED` (shared paid-debt rejection), `INSUFFICIENT_FUNDS`, `CHARGE_VOID_WOULD_OVERPAY`, `PAYMENT_TRANSACTION_MISMATCH`, `DEBT_PAYMENT_REQUIRES_DEDICATED_VOID`, `ALREADY_VOID`, and `INVALID_ARCHIVE_REASON`.

### Live SQL checks and limitations

The two new rollback-only tests passed 20/20 anonymous permission checks and 19/19 debt/payment/charge/ledger/status checks (39/39 total). After the final migration, all 22 core, installment, goals, and debt SQL test files were rerun individually on Dara; every transaction ended with `ROLLBACK` and no test failed:

| Suite        | Files                                                                                                                               |                             Result |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------: |
| Core         | `01`–`12`                                                                                                                           |                              92/92 |
| Installments | `13-installment-anon-permissions`, `13-installment-crud-contract`, `13-installment-rls-grants`, `14-installment-hardening-contract` | 49/49 numbered + 7 named scenarios |
| Goals        | `15`–`18`                                                                                                                           |                              70/70 |
| Debts        | `19-debts-anon-permissions`, `20-debt-rpc-contract`                                                                                 |                              39/39 |

Catalog verification observed all three debt tables with `relrowsecurity=true` and `relforcerowsecurity=true`, one owner-only SELECT policy each, no authenticated INSERT/UPDATE/DELETE, no anon/service-role SELECT, and no authenticated SELECT on money columns. RPC inspection observed empty search path, `SECURITY DEFINER`, no anon EXECUTE, authenticated EXECUTE only for public RPCs, and no app EXECUTE for the private remaining helper. The read-back generic void definition contained both debt and installment dedicated-void guards. Final read-only inventory found zero matching synthetic users/rows across Auth, core, installment, goals, and debt tables; total `debts`, `debt_charges`, and `debt_payments` counts were each zero. No live browser/app integration is claimed.

## Phase 10-A goals schema and invariants

Phase 10-A is applied on Dara (`ubukhwyfqomoniicmrht`, `eu-central-1`). The `/goals` route remains mock-backed until Phase 10-B. The connector's remote version differs from each repository migration filename; the mapping below is read from `list_migrations` after each application.

| Repository filename                             |   Remote version | Remote migration name                       | Purpose                                                                       |
| ----------------------------------------------- | ---------------: | ------------------------------------------- | ----------------------------------------------------------------------------- |
| `20261215220000_goal_tables.sql`                | `20261215120613` | `20261215220000_goal_tables`                | Goal/contribution tables, constraints, indexes, updated-at and history guards |
| `20261215220050_goal_guard_archive_fix.sql`     | `20261215120629` | `20261215220050_goal_guard_archive_fix`     | Correct guard for immutable due dates on archived goals                       |
| `20261215220100_goal_rls_grants.sql`            | `20261215120637` | `20261215220100_goal_rls_grants`            | Forced owner RLS, safe-column SELECT, no direct DML                           |
| `20261215220200_goal_write_rpcs.sql`            | `20261215120701` | `20261215220200_goal_write_rpcs`            | Create/update/contribute/void/archive RPCs                                    |
| `20261215220300_goal_read_rpc.sql`              | `20261215120710` | `20261215220300_goal_read_rpc`              | Computed goal summaries and contribution history                              |
| `20261215220350_goal_read_rpc_greatest_fix.sql` | `20261215120917` | `20261215220350_goal_read_rpc_greatest_fix` | Use SQL `GREATEST`/`LEAST` special forms in computed read                     |

Goals and contributions are IRT-only at this phase while retaining `currency_code` and the core supported-currency check plus an IRT-only check. A composite `(user_id,goal_id,currency_code)` foreign key prevents owner/currency mismatches. Contribution rows are standalone: they do not create ledger transactions, affect account balances, or feed reports. Progress (`floor(current * 10000 / target)`, clamped to 0–10000), remaining, and `in_progress|completed` status are calculated by `get_goals`; none are stored. The database has no hard-delete goal RPC: archive preserves history, and contribution void is the only supported contribution mutation. Contributions must be on/after the goal start date and no more than 30 days after PostgreSQL `CURRENT_DATE`.

All new SQL files are additive; applied migrations are immutable. The two corrective migrations above were deliberately added instead of editing already-applied SQL. `supabase/tests/15`–`18` contain rollback-only SQL tests. Run every `supabase/tests/*.sql` file separately against the intended disposable/staging target; each test manages a transaction and finishes with `ROLLBACK`.

### Final live SQL suite results (after all Phase 10-A migrations)

Each legacy core/installment file was rerun individually against Dara after the goals migrations. All scripts ended in `ROLLBACK`. The core/installment set returned 141 numbered assertions plus 7 named Phase 9-C scenarios, with no failures; Phase 10-A's four tests passed another 70 assertions.

| Test file                               |         Live result |
| --------------------------------------- | ------------------: |
| `01-anon-permissions.sql`               |               12/12 |
| `02-rls-owner-isolation.sql`            |               14/14 |
| `03-composite-owner-fks.sql`            |                 2/2 |
| `04-user-provisioning.sql`              |                 4/4 |
| `05-constraints.sql`                    |               11/11 |
| `06-ledger-rpc-logic.sql`               |               23/23 |
| `07-mass-assignment.sql`                |               11/11 |
| `08-money-precision.sql`                |                 2/2 |
| `09-delete-history-rules.sql`           |                 4/4 |
| `10-user-delete-cascade.sql`            |                 1/1 |
| `11-optional-categories.sql`            |                 2/2 |
| `12-reports-period-contract.sql`        |                 6/6 |
| `13-installment-anon-permissions.sql`   |               11/11 |
| `13-installment-crud-contract.sql`      |               26/26 |
| `13-installment-rls-grants.sql`         |               12/12 |
| `14-installment-hardening-contract.sql` | 7/7 named scenarios |
| `15-goals-anon-permissions.sql`         |               14/14 |
| `16-goals-owner-security.sql`           |               13/13 |
| `17-goals-constraints.sql`              |               27/27 |
| `18-goals-rpc-contract.sql`             |               16/16 |

Final residue query returned zero matching rows for the synthetic Auth IDs in `auth.users`, `profiles`, `accounts`, `categories`, `transactions`, all three installment tables, `goals`, and `goal_contributions`. Total goal and contribution table row counts were also zero. These are fixture-specific zero counts; existing owner data in unrelated core tables was not inspected or modified.

## Installment schema and invariants

- `installment_plans`, `installments`, and `installment_payments` normalize the purchase plan, scheduled rows, and payment history. Amounts are bounded integer minor-unit `numeric`, stored in IRT; foreign keys bind both owner and currency across plan, installment, account, and transaction relationships. Sequence and idempotency uniqueness are enforced.
- Plan/installment status is **not stored**. The only lifecycle field on a plan is `cancelled_at` (with reason). Read RPCs derive statuses using the caller-supplied `p_today`/server default, plus active payments; voided payment rows remain history. Cancel preserves the plan and history, suppresses future dues, and prevents new payments. No hard-delete RPC or policy exists; delete guards preserve financial history.
- A nonzero prepayment and each successful installment payment create exactly one active expense transaction and one linked payment atomically. Plan setup and unpaid due rows create no ledger transaction. All RPC money inputs/results are text. Account is required for an actual payment; same-currency IRT and sufficient balance are checked. An existing user `default_key='installment'` expense category is used when present; category is optional under the core transaction contract.
- Payment retries are keyed/idempotent. Void through `void_installment_payment` changes both payment and linked transaction in one transaction. The generic `void_transaction(uuid,text)` rejects linked installment transactions with `INSTALLMENT_PAYMENT_REQUIRES_DEDICATED_VOID`.
- An active payment locks schedule changes with `SCHEDULE_LOCKED_AFTER_PAYMENT`; title/store/note remain editable. Voiding all active payments reopens schedule editing. A schedule edit that would discard payment-linked history is rejected.
- All three tables have RLS enabled and forced, each with one owner-only authenticated SELECT policy. Authenticated receives selected non-money columns only; direct table DML, amount columns, and idempotency keys are not granted. RPC execution is granted only to `authenticated`. Catalog privilege checks observed no `anon` or `service_role` table/column or RPC access, including private schedule-validation helpers.
- SECURITY DEFINER is necessary at the RPC boundary: mutation RPCs need atomic DML while direct table writes are revoked; read RPCs must read exact numeric amount columns intentionally withheld from direct SELECT and serialize them as text/JSON text. Every public definer RPC checks `auth.uid()` and owner scope, uses an empty `search_path`, qualifies objects, and has a restricted execute grant. Private trigger/validation helpers have no application-role execute grants. Client-supplied `user_id` is not part of any RPC contract.

## SQL verification

Every test uses a synthetic Auth identity/claims where data mutation is required, runs in a transaction, and ends with `ROLLBACK`. No user-owned production rows or persistent seed fixtures are used.

Observed remote results on the Dara project:

| Test file                             |       Result |
| ------------------------------------- | -----------: |
| `01-anon-permissions.sql`             | 12/12 passed |
| `02-rls-owner-isolation.sql`          | 14/14 passed |
| `03-composite-owner-fks.sql`          |   2/2 passed |
| `04-user-provisioning.sql`            |   4/4 passed |
| `05-constraints.sql`                  | 11/11 passed |
| `06-ledger-rpc-logic.sql`             | 23/23 passed |
| `07-mass-assignment.sql`              | 11/11 passed |
| `08-money-precision.sql`              |   2/2 passed |
| `09-delete-history-rules.sql`         |   4/4 passed |
| `10-user-delete-cascade.sql`          |   1/1 passed |
| `11-optional-categories.sql`          |   2/2 passed |
| `12-reports-period-contract.sql`      |   6/6 passed |
| `13-installment-anon-permissions.sql` | 11/11 passed |
| `13-installment-rls-grants.sql`       | 12/12 passed |
| `13-installment-crud-contract.sql`    | 26/26 passed |

The `13-installment-crud-contract.sql` test covers create/pay idempotency, no ledger event for unpaid plans, one prepayment/payment expense, account balance and overdraft, partial/in-progress/overdue/cancelled status, date-driven reads, schedule lock and unlock after void, paired void, generic-void rejection, owner isolation, cancellation, and composite foreign-key inventory. One earlier draft run failed with `INVALID_SCHEDULE` because the test’s revised first due date disagreed with its schedule; the test was corrected and the final rollback-only run passed. The failure transaction rolled back.

The final read-only inventory observed `installment_plans=0`, `installments=0`, `installment_payments=0`, and zero synthetic Auth users or fixture rows in the core tables. The project’s existing core data was left untouched; total current row counts were `profiles=2`, `accounts=2`, `categories=18`, and `transactions=1`. Local quality gates passed; remote CI status is reported in `PROJECT_STATUS.md` when observed.

## Core ledger facts

Core amounts are exact integer minor units in `numeric` and are exposed as decimal `TEXT`. Balances derive from active transactions. Transfers are not income/expenses; void entries remain in history but do not affect balances/totals. Core categories are user-owned copies of nine defaults, with income/expense category optional. See [`docs/MONEY.md`](../docs/MONEY.md) and [`docs/DATABASE_DESIGN.md`](../docs/DATABASE_DESIGN.md).

## Phase 9-B application integration and fresh contract probes

The app now calls the existing RPC boundary through `src/features/installments/supabase-repository.ts` and signed-in SSR session validation. The repository validates every RPC result with Zod and keeps money as minor-unit text until checked mapping to the existing IRT presentation types. Server Actions derive identity from `auth.getUser()`, accept no user ID, rebuild create/schedule-edit JSON from bigint domain values, map known SQL errors to Persian copy, and invalidate installments plus the affected ledger routes. The CI-only auth bypass gets the read-only mock repository; there is no privileged app client or direct table write.

Fresh live catalog inspection on Dara returned these exact signatures/results:

- `create_installment_plan(text,text,text,text,text,integer,integer,date,uuid,jsonb,text,date)` returns `TABLE(plan_id uuid, prepayment_payment_id uuid, prepayment_transaction_id uuid, installment_ids uuid[])`.
- `pay_installment(uuid,text,uuid,date,text)` and `void_installment_payment(uuid,text)` return `TABLE(payment_id uuid, transaction_id uuid)`.
- `cancel_installment_plan(uuid,text)`, `update_installment_plan_details(uuid,text,text,text)`, and `update_installment_plan_schedule(uuid,text,integer,integer,date,jsonb)` return `uuid`.
- `get_installment_plans(date)` returns plan-level status `completed|overdue|in_progress|pending|cancelled`, amount columns as `text`, nested installment JSON status `paid|overdue|partial|upcoming`, and nested payment `active|void` history.
- `get_installments_due(date,date,date)` returns unsettled items with status `overdue|partial|upcoming`; the due-on-today boundary is not overdue because the SQL compares `due_date < p_today`.

Live rollback-only behavior probes used synthetic Auth user/account UUIDs and the supported `request.jwt.claims` claims. A create/prepayment + partial installment payment + paired void read returned the expected linked IDs, text amounts, in-progress/partial state, then retained void history and restored zero-active-paid on the installment. A second rollback probe created plans, updated descriptive and schedule fields, made two full payments, cancelled a separate unpaid plan, and read both status results. For the fake account, two 4000 expenses from a 1000000 opening balance yielded balance 992000, two active expense transaction rows, and period totals income 0 / expense 8000 / net -8000. This validates the ledger consistency of the database RPCs for the synthetic owner, not a real browser session.

The first test attempt omitted the fake `auth.users` record and was rejected by the expected FK; the whole transaction rolled back. Subsequent probes inserted fake Auth/account rows inside each `BEGIN` transaction, set the fake authenticated claims, executed calls, and ended in `ROLLBACK`. No schema, migration, policy, grants, or persistent fixture was altered. Final read-only fixture inventory is recorded in `PROJECT_STATUS.md`.

The checked-in code has unit tests for response schemas/mapping, decimal TEXT preservation, known error messages, resolver mode, action schedule validation, and Tehran date boundaries. CI E2E runs with the test-only bypass and mocked data; neither the live RPC probes nor CI E2E prove real account login in a browser. Run the owner checklist in [`docs/DATA_ACCESS.md`](../docs/DATA_ACCESS.md) after deployment.

## Phase 11-B consumer verification (no database changes)

Phase 11-B connected the app to the already-applied debt RPCs; no migration, schema, RLS, policy, or grant changes were made. Fresh read-only catalog inspection confirmed all eight debt function signatures/results, `SECURITY DEFINER`, `search_path=''`, authenticated EXECUTE, and no anon EXECUTE. Fresh privileges inspection confirmed all three debt tables retain forced RLS and one policy each; authenticated has only safe-column SELECT, no table DML or money/idempotency-key SELECT; `anon` and `service_role` have no SELECT.

Fresh live rollback verification passed `19-debts-anon-permissions` 20/20 anonymous denials and `20-debt-rpc-contract` 19/19 business/ledger assertions. A separate synthetic-owner scenario passed 16/16 assertions for principal/charge/payment/paired void, idempotent retry, overpayment, generic-void rejection, insufficient funds, receivable income/reversal, principal lock, and archive. A rollback readback matched the `get_debts` nested JSON/text shape with account balances, transaction history, and period totals. All inserted fake Auth/core/debt rows rolled back; final read-only inventory found zero matching synthetic fixtures and zero total debt/charge/payment rows. These database results do not establish real app/browser sign-in. Detailed observed contracts, differences, and the Persian owner checklist are in [`docs/DATA_ACCESS.md`](../docs/DATA_ACCESS.md).

## Phase 12-A assets database (database only)

Phase 12-A is applied on the confirmed Dara project (`ubukhwyfqomoniicmrht`, `eu-central-1`). Each migration was created separately and followed by read-only catalog checks. `/assets` remains mock-backed until Phase 12-B; no app/UI files or later-phase tables were changed.

### Contract and RPCs

- `assets` contains owner, name, category (`crypto|investment|gold_fx|other`; `cash` is deliberately excluded because cash comes from account balances), informational nonnegative quantity/unit, IRT currency, nonnegative integral cost basis (zero is valid), opened date/note, and archive metadata. The pre-existing mock TypeScript `AssetCategory` still includes `cash`; Phase 12-B must align it before connecting the app. `asset_valuations` retains manual active/void valuation history with exact integer IRT amount, date, note, per-user idempotency key, and identity-backed creation order for date ties. The composite `(user_id,asset_id,currency_code)` FK enforces same-owner/same-currency references.
- Initial asset and valuation creation is atomic. Asset creation, valuation additions, edits, voids, and archive never insert ledger rows or alter account balances. Quantity/unit are informational. Valuation history is voided, never deleted; assets are archived, never deleted; the last active valuation cannot be voided; archived assets reject changes and new valuations.
- Valuation date accepts through one day after the current Tehran business date. `opened_on` is the date the asset was acquired/opened and may not be in the future by Tehran calendar date; this prevents late-UTC/early-Tehran day skew. Database timestamps remain UTC instants. Growth, shares, totals, and distribution percentages are intentionally TypeScript-only.
- Both tables use forced owner RLS. Authenticated receives safe-column SELECT only; direct table DML and direct SELECT of cost/value amounts, idempotency keys, and internal tie order are revoked. RPCs are `SECURITY DEFINER`, `search_path=''`, derive owner only from `auth.uid()`, and are executable by `authenticated` only. Trigger helpers and numeric parsers are not app-executable.

| RPC                                                                      | Contract                                                                                                    |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `create_asset(text,text,text,text,text,date,text,text,date,text) → uuid` | Create asset and initial valuation atomically; identical per-user key retry returns same asset              |
| `update_asset_details(uuid,text,text,text,text,text,date,text) → uuid`   | Replace editable metadata, quantity/unit and zero-capable cost basis                                        |
| `add_asset_valuation(uuid,text,date,text,text) → uuid`                   | Add IRT valuation with per-user idempotency                                                                 |
| `void_asset_valuation(uuid,text) → uuid`                                 | Retain void history; reject repeat/last-active void                                                         |
| `archive_asset(uuid,text) → timestamptz`                                 | Preserve asset/history and bar further edits/valuations                                                     |
| `get_assets(boolean DEFAULT false)`                                      | Owner-scoped text-safe records, latest active value and complete ordered history; optional archived records |

The six repository migrations map to remote versions `20261216121338`, `20261216121419`, `20261216121505`, `20261216121519`, `20261216121717`, and `20261216122259` respectively; migration names are recorded in the ledger table above. The last repository filename prefix `20261216121604` differs from its remote version `20261216121717`.

Live rollback verification so far: `21-assets-anon-permissions.sql` passed 14/14 denials and `22-assets-contract.sql` ran individually with 26/26 lifecycle/security/read assertions plus four constraint assertions. Separate focused probes also passed 11/11 lifecycle/read-shape assertions, 6/6 edge cases, four constraints for cash category/fractional amount/non-IRT/cross-owner FK, standalone-ledger/balance isolation, smoke create/read, and the corrective archived-history rejection. The corrective RPC migration's archived-valuation-void rejection passed its own rollback probe. Catalog checks confirmed forced RLS, one owner policy per table, no authenticated direct DML, no anon/service-role SELECT, and no direct reads of cost/value amounts, idempotency keys, or tie-order internals. Final synthetic inventory and zero total asset rows were verified. The complete per-file core/installment/goals/debt SQL suite rerun is still required before this record is complete. No real owner data was read or modified.

## Phase 13-A portfolio and trading-journal schema

Phase 13-A is applied on Dara. Owner decisions recorded for the contract: trade quantity retains the existing three-decimal (thousandths) model; each trade has at most one structured journal entry. Persisted trades are IRT-only and have no ledger effect; P&L, holdings, distribution, and performance remain derived in TypeScript. Phase 13-B connects authenticated repository reads and trade create/close/void plus journal-save actions, with create, close, void and journal UI. Market pricing remains out of scope.

| Repository migration                               |   Remote version | Contract                                                                                   |
| -------------------------------------------------- | ---------------: | ------------------------------------------------------------------------------------------ |
| `20261217130000_phase13a_portfolio_tables.sql`     | `20261216172410` | `portfolio_trades`, `trading_journal_entries`, constraints, indexes and timestamp triggers |
| `20261217130100_phase13a_portfolio_rls_guards.sql` | `20261216172422` | Forced owner RLS, safe column grants, immutable state/history guards                       |
| `20261217130200_phase13a_portfolio_write_rpcs.sql` | `20261216172442` | Idempotent create, one-way close, retained void, journal upsert and exact text parsers     |
| `20261217130300_phase13a_portfolio_read_rpc.sql`   | `20261216172449` | Owner-scoped text-safe read, nested journal, optional voided history                       |

Public RPC signatures: `create_portfolio_trade(text,text,text,text,text,text,text,date,text,text,text) → uuid`; `close_portfolio_trade(uuid,text) → uuid`; `void_portfolio_trade(uuid,text) → uuid`; `save_trading_journal_entry(uuid,date,text,text,text,text) → uuid`; and `get_portfolio_trades(boolean DEFAULT false)`. Each derives ownership from `auth.uid()`, uses `SECURITY DEFINER` with an empty search path, and is executable only by `authenticated`. Direct authenticated DML is revoked. Trade quantity/price/fee/idempotency fields are not directly SELECT-granted; all financial values cross RPCs as decimal text.

`23-portfolio-anon-permissions.sql` passed 13/13 denials. `24-portfolio-contract.sql` passed 21/21 assertions for create/idempotency, quantity/currency validation, close retry/state, journal uniqueness/upsert, cross-owner isolation, void-history behavior, safe-column/no-DML grants, and no account-balance/ledger transaction effect. Both scripts ended in `ROLLBACK`; synthetic Auth rows were not retained. Read-only catalog verification confirmed both tables have forced RLS, no direct authenticated DML, no anon SELECT, and all five public RPCs have empty `search_path`, `SECURITY DEFINER`, authenticated EXECUTE and no anon EXECUTE. The complete per-file SQL suite for existing modules was not rerun in this phase.

## Phase 14 notes, notifications, and due reminders

Phase 14 is applied on Dara. Notes support create/update, soft archive, pinning, search, and at most one optional typed link to a transaction, account, goal, installment, debt, asset, or portfolio trade. Notifications are in-app only. Each due date is emitted at most once; debt lead time uses its `reminder_days`, while installment lead time is user-configurable from 0–30 days (default 3). Authenticated app requests synchronize due notifications using the Tehran business date; this is catch-up-on-visit behavior, not push delivery or an independently scheduled background job.

| Repository migration                                         |   Remote version | Contract                                                                    |
| ------------------------------------------------------------ | ---------------: | --------------------------------------------------------------------------- |
| `20261218140000_phase14a_notes_notifications_tables.sql`     | `20261216181110` | Owner-scoped notes, notification preferences/inbox, constraints and indexes |
| `20261218140100_phase14a_notes_notifications_rls_guards.sql` | `20261216181121` | Forced owner RLS, no direct table grants, immutable/archive guards          |
| `20261218140200_phase14a_notes_notifications_write_rpcs.sql` | `20261216181241` | Note create/update/archive, reminder preference/sync, read/dismiss RPCs     |
| `20261218140300_phase14a_notes_notifications_read_rpcs.sql`  | `20261216181251` | Owner-scoped notes/inbox reads, unread count and preference reads           |

`25-notes-notifications-anon-permissions.sql` passed 23/23 anonymous-denial assertions. A rollback-only remote contract probe passed 22/22 assertions for note idempotency and owner links, reminders/window/idempotency, preferences, notifications and ownership isolation; `26-notes-notifications-contract.sql` is the corresponding maintained repository test. Synthetic users/rows were rolled back. Catalog checks confirmed forced RLS, no direct SELECT/DML for `anon` or `authenticated`, and all 11 public RPCs use `SECURITY DEFINER`, empty search path, authenticated EXECUTE and no anon EXECUTE.

## Phase 15 market links (applied on Dara development)

| Repository migration                      |   Remote version | Purpose                                                                                                                                    |
| ----------------------------------------- | ---------------: | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `20261217150000_phase15_market_links.sql` | `20261217154626` | IRT-only asset/trade market symbols, confirmed trade marks, exact instrument mapping, owner-scoped RPCs and trade mutation-guard extension |

`27-phase15-market-links.sql` passed **36/36** rollback-only assertions on the development project after application. It validates anonymous denials, owner isolation, archived-asset refusal, USD/IRR rejection, BTC/ETH/USDT symbol matching, mark rules, no direct DML and no ledger effects. The final read-only check found zero synthetic Auth users. The full historical SQL suite was not rerun as part of this focused Phase 15 check. The registered remote version is later than the filename prefix because Supabase assigns the applied migration timestamp; use the exact mapping above.

## Phase 16-A transaction amendment, report aggregates, and account deletion

Phase 16-A database changes are applied on Dara Development (`ubukhwyfqomoniicmrht`, `eu-central-1`) only. Application integration remains pending; no Production deployment was performed.

| Repository migration                                    |   Remote version | Purpose                                                                                                     |
| ------------------------------------------------------- | ---------------: | ----------------------------------------------------------------------------------------------------------- |
| `20261219160000_phase16a_database_work.sql`             | `20261217160839` | Transaction amendment linkage/RPC, monthly and category aggregate RPCs, authenticated-user account deletion |
| `20261219161000_phase16a_transaction_link_readback.sql` | `20261217161055` | Expose `replaces_transaction_id` via the existing transactions read RPC                                     |

`amend_transaction(...)` atomically voids an active original and inserts an immutable replacement with a same-owner `replaces_transaction_id` link. It is idempotent, validates exact money, category/account ownership and overdraft, and rejects payment transactions that must use installment/debt-specific void/payment flows. Accounts are locked in stable ID order. `get_transactions(date,date)` returns the link as a safe additional field.

`get_report_monthly_totals(jsonb)` returns exact IRT income/expense/net decimal text for 1–24 caller-supplied month/date ranges, including zero-valued periods. `get_report_category_totals(date,date)` groups active IRT expenses by category, preserving the uncategorized bucket. Both exclude void rows and transfers. The caller supplies the Jalali label and boundaries computed in TypeScript.

`delete_my_account()` has no user-ID argument and deletes only `auth.uid()` from `auth.users`; the existing cascade graph removes that caller's records. It does not use the service role. The rollback-only test asserts every public table with a `user_id` column has a direct Auth cascade, that the caller's data is gone after the RPC, and another synthetic user's data remains. All new RPCs are SECURITY DEFINER with empty search path and authenticated-only EXECUTE.

`28-phase16a-database-contract.sql` passed 7/7 reported groups on Development and ended with `ROLLBACK`; it covers amendment/idempotency/balance and period totals, failed overdraft atomicity, linked debt refusal, awkward-number aggregate results, malformed duplicate month ranges, cascade inventory, and caller-only deletion. Read-only catalog checks confirmed the new constraints, grants, definer/search-path settings, and zero remaining synthetic test rows. See [`docs/PHASE16A_DATABASE.md`](../docs/PHASE16A_DATABASE.md) for complete evidence and outstanding app work. No full historical suite or browser login is claimed for this focused phase.

## Phase 16-B security hardening (Development validated; Production untouched)

The repository migration [`20261220170000_phase16b_security_integrity.sql`](migrations/20261220170000_phase16b_security_integrity.sql) has been applied to **Dara Development only** (migration history version `20261217172345`). It revokes direct table/column DML, adds owner-scoped `update_my_profile_name(text)`, normalizes sensitive helper/trigger functions to empty search paths, and adds the read-only caller-scoped `verify_ledger_integrity()` RPC. Production was not changed.

Rollback-only SQL validation on Dara Development:

- [`29-phase16b-security-audit.sql`](tests/29-phase16b-security-audit.sql): passed; 19 public tables and 64 authenticated RPC names matched the manifest, and RLS/grant/cascade/function privilege assertions passed. The test now identifies the existing RLS DDL event trigger by function and event rather than relying on a trigger name.
- [`30-phase16b-integrity-contract.sql`](tests/30-phase16b-integrity-contract.sql): passed all nine verifier assertions. Synthetic Auth and ledger fixtures were inserted and rolled back. The immutable transaction trigger is disabled only inside the rollback-only test to model otherwise unreachable corruption states, then re-enabled before rollback.

Development now has the expected authenticated RPC-only write boundary; the independent per-RPC cross-owner runtime matrix remains outstanding, so these catalog and integrity contracts are not a substitute for the full matrix. Production, PR merge, and Production deployment remain subject to separate approval. See [`docs/SECURITY_REVIEW.md`](../docs/SECURITY_REVIEW.md) for findings, verification evidence, and residual risks.

## Dashboard recent-transactions optimization (prepared; not applied)

`20261220180000_bounded_dashboard_transactions.sql` adds the authenticated, caller-scoped `get_recent_transactions()` read RPC. It returns at most five IRT ledger rows in newest-first order, with the same result columns as `get_transactions`. `34-dashboard-recent-transactions.sql` checks the limit, ordering, currency filtering, owner isolation, and unauthenticated rejection inside a transaction ending in `ROLLBACK`.

This migration has **not** been applied to Dara Development or Production, and its SQL contract has not been run against a database. Apply it only through the approved migration workflow, then record the actual remote version and test results here.
