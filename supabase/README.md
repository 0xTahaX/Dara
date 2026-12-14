# Dara Supabase database — Phases 6-B and 9-A

The Supabase schema now includes the core ledger and an installment-purchase ledger. The live project is Dara (`ubukhwyfqomoniicmrht`, `eu-central-1`). Phase 9-A is database-only: `/installments` and its form/repository remain mock-backed; no application code or persistence wiring was changed.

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

## Phase 9-B RPC contract for future app integration

No repository, server action, page, or UI calls these functions yet. Any future integration must use only the reviewed authenticated RPC boundary:

- `create_installment_plan(text,text,text,text,text,integer,integer,date,uuid,jsonb,text,date)` — plan details, total/prepayment minor-unit text, count/interval, first due date, optional prepayment account, validated schedule JSON, idempotency key, and optional paid-on date; returns plan UUID, optional prepayment payment/transaction UUIDs, and installment UUID array.
- `pay_installment(uuid,text,uuid,date,text)` — installment UUID, amount text, account UUID, paid date, idempotency key; returns payment and transaction UUIDs.
- `void_installment_payment(uuid,text)` — payment UUID and reason; returns paired IDs after atomic linked void.
- `cancel_installment_plan(uuid,text)` — plan UUID and reason; retains history.
- `update_installment_plan_details(uuid,text,text,text)` — plan UUID, title, store, note.
- `update_installment_plan_schedule(uuid,text,integer,integer,date,jsonb)` — plan UUID, total text, count, interval, first date, schedule; active payments lock it.
- `get_installment_plans(date)` — optional `p_today`; returns derived status, totals as text, and schedule/payment JSON.
- `get_installments_due(date,date,date)` — date window and optional `p_today`; returns unsettled due rows, derived status, and text money values.

The connector catalog confirms these signatures, but client repositories, validation/error mapping, user/browser testing, and Phase 9-B integration remain future work. Do not send numeric money through JavaScript numbers.
