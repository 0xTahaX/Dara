# Dara Supabase database — Phases 6-B, 9-A, 9-B, and 10-A

The Supabase schema includes the core ledger, installment-purchase ledger, and goals/contribution database boundary. The live project is Dara (`ubukhwyfqomoniicmrht`, `eu-central-1`). Phase 9-A added the installment database boundary; Phase 9-B connects `/installments` through approved authenticated RPCs. Phase 10-A adds goals SQL only; `/goals` remains on mock data until Phase 10-B.

## Remote migration ledger

The connector’s `create_migration` operation executes the submitted migration against the selected project. Each successful migration below was therefore followed by a read-only database/catalog check. Remote version values are authoritative and sometimes differ from the date-like repository filename prefix; do not infer remote versions from filenames.

| Repository filename                                  |   Remote version | Remote migration name                            | Purpose                                                  |
| ---------------------------------------------------- | ---------------: | ------------------------------------------------ | -------------------------------------------------------- |
| `20261213200408_core_foundations.sql`                | `20261213200408` | `20261207000100_core_foundations`                | Safe schema defaults and timestamp helper                |
| `20261213200421_profiles.sql`                        | `20261213200421` | `20261207000200_profiles`                        | Owner profile                                            |
| `20261213200429_categories.sql`                      | `20261213200429` | `20261207000300_categories`                      | User-owned categories                                    |
| `20261213200438_accounts.sql`                        | `20261213200438` | `20261207000400_accounts`                        | Accounts and opening balances                            |
| `20261213200450_transactions.sql`                    | `20261213200450` | `20261207000500_transactions`                    | Ledger and mutation guards                               |
| `20261213200459_auth_user_defaults.sql`              | `20261213200459` | `20261207000600_auth_user_defaults`              | Auth provisioning trigger                                |
| `20261213200553_ledger_rpcs.sql`                     | `20261213200553` | `20261207000700_ledger_rpcs`                     | Core ledger RPCs                                         |
| `20261213200610_core_rls_grants.sql`                 | `20261213200610` | `20261207000800_core_rls_grants`                 | Core RLS and explicit grants                             |
| `20261213201033_revoke_service_role_defaults.sql`    | `20261213201033` | `20261207000900_revoke_service_role_defaults`    | Revoke app-object access from `service_role`             |
| `20261213201252_optional_transaction_categories.sql` | `20261213201252` | `20261207001000_optional_transaction_categories` | Nullable income/expense categories                       |
| `20261214210000_installment_tables.sql`              | `20261214203330` | `20261214210000_installment_tables`              | Three normalized installment tables and base constraints |
| `20261214210100_installment_rls_grants.sql`          | `20261214203350` | `20261214210100_installment_rls_grants`          | Owner SELECT policies and column SELECT grants           |
| `20261214210200_installment_write_rpcs.sql`          | `20261214203647` | `20261214210200_installment_write_rpcs`          | Write RPCs, ledger integrity and mutation guards         |
| `20261214210300_installment_read_rpcs.sql`           | `20261214203727` | `20261214210300_installment_read_rpcs`           | Read/status and due-date RPCs                            |
| `20261214210400_block_generic_installment_void.sql`  | `20261214203741` | `20261214210400_block_generic_installment_void`  | Prevent generic void of a linked installment transaction |

Applied migrations are immutable. Add a new migration for any correction. Preserve the exact filename/name/version mapping above when reviewing repository state against `list_migrations`.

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
