# Dara Supabase core schema (Phase 6-B)

The migrations in `supabase/migrations/` implement only the Auth profile and core ledger tables: `profiles`, `accounts`, `categories`, and `transactions`. Goals, installments, debts, assets, portfolio, notes, notifications, and market data are intentionally out of scope. Application pages still use mock repositories; this is a database foundation, not app integration or authentication rollout.

## Migration ledger

These files are the exact repository SQL submitted to Dara project `ubukhwyfqomoniicmrht` (Dara, `eu-central-1`). Supabase recorded different timestamps than the filename prefixes for the first ten migrations; the recorded version is shown beside the migration name. The latest repository filename prefix follows the recorded version.

| Repository filename                                  | Supabase recorded version | Name recorded in Supabase                        | Scope                                                                   |
| ---------------------------------------------------- | ------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------- |
| `20261213200408_core_foundations.sql`                | `20261213200408`          | `20261207000100_core_foundations`                | Safe public-schema privilege defaults and `updated_at` helper           |
| `20261213200421_profiles.sql`                        | `20261213200421`          | `20261207000200_profiles`                        | Owner profile                                                           |
| `20261213200429_categories.sql`                      | `20261213200429`          | `20261207000300_categories`                      | User-owned category schema/default provisioning data                    |
| `20261213200438_accounts.sql`                        | `20261213200438`          | `20261207000400_accounts`                        | Accounts and nonnegative opening balance                                |
| `20261213200450_transactions.sql`                    | `20261213200450`          | `20261207000500_transactions`                    | Append/history transaction ledger and integrity guards                  |
| `20261213200459_auth_user_defaults.sql`              | `20261213200459`          | `20261207000600_auth_user_defaults`              | Auth profile/category provisioning                                      |
| `20261213200553_ledger_rpcs.sql`                     | `20261213200553`          | `20261207000700_ledger_rpcs`                     | Account/category/transaction/transfer/void/balance/report RPCs          |
| `20261213200610_core_rls_grants.sql`                 | `20261213200610`          | `20261207000800_core_rls_grants`                 | Forced RLS and explicit authenticated policies/grants                   |
| `20261213201033_revoke_service_role_defaults.sql`    | `20261213201033`          | `20261207000900_revoke_service_role_defaults`    | Revoke app-object access from `service_role`                            |
| `20261213201252_optional_transaction_categories.sql` | `20261213201252`          | `20261207001000_optional_transaction_categories` | Permit NULL category for income/expense; replace create RPC accordingly |

All ten versions were visible in the final `list_migrations` result. The first nine files are timestamp-renamed to match their recorded version while their recorded names preserve the original migration labels. Do not edit any applied migration; create an additive migration for future changes.

## Data and security invariants

- Amounts are exact integer minor units in PostgreSQL `numeric`, checked for integer-ness and range, and returned to clients as decimal `TEXT`. Currency codes are constrained to `IRT`, `USD`, `EUR`, `AED`, `USDT`, `BTC`, and `ETH`.
- Accounts start at nonnegative opening balances. Current balance is derived from active transactions and is not cached. Expenses and transfers reject overdrafts.
- Categories are user-owned copies of the reviewed Persian mock defaults. Income and expense transactions may omit categories; any supplied category must belong to that user and match the transaction type. Transfers have no category.
- Transactions are retained and voided through an RPC; there is no direct transaction delete policy. Composite owner FKs prevent cross-owner references.
- All four application tables have RLS enabled and forced. `anon`, `PUBLIC`, and `service_role` have no application table/RPC access. Authenticated grants are explicit and column-limited where appropriate; financial mutations use RPCs.
- Definer RPCs qualify application objects and use an empty `search_path`; they derive ownership from `auth.uid()`. Account rows are locked where needed to serialize overdraft checks.
- Auth-user deletion cascades the user's profile and core ledger data. This is separate from direct client deletion, which remains restricted by RLS/grants/RPC design.

## Rollback SQL tests

`tests/*.sql` contains SQL assertion scripts. Each test inserts only synthetic fixtures and ends with `ROLLBACK`; do not remove the rollback or run these scripts against any project other than the explicitly verified Dara project when doing remote validation. Test scripts set the supported JWT claims using `request.jwt.claims` and switch to `authenticated` where needed. Run each independently through the approved read-only test path. They are not production seed data.

Verified rollback results recorded during Phase 6-B: anon access 12/12; owner isolation 14/14; composite ownership FKs 2/2; user provisioning 4/4; constraints 11/11; updated ledger logic 23/23; mass assignment 11/11; money precision 2/2; delete/history behavior 4/4; Auth-user cascade 1/1; optional categories 2/2. The initial suite's earlier 80-check aggregate predates the expanded ledger assertions; the entire eleven-file set has not been rerun as a single final pass. The final read-only inventory recorded zero fixture users and zero rows in the four application tables.

## Change discipline

Only the Supabase connector's project inspection, health, migration listing, DDL migration submission, and read-only query/test tools were used. Before applying a migration, verify the project name and region. Compare local migration files with `list_migrations`, then verify the new database state using read-only catalog/data checks. Never include keys, JWTs, or secrets in logs, test output, repository files, or reports.

## Phase 8-A application contract

The live function signatures and return columns were inspected through the Supabase catalog on 2026-12-07 and matched against migration `20261207000700_ledger_rpcs`. `get_transactions(date,date)` accepts an optional _paired_ date range and returns every matching row; it has no server paging/type/category/account/search arguments. `get_account_balances()` and `get_period_totals(date,date)` return money as text. `void_transaction(uuid,text)` requires a reason; the app supplies a default when the UI omits one. No Phase 8-A migration or policy change was made.

A fresh authenticated fake-user rollback contract run passed 6/6 checks for retry idempotency, derived balances on both sides of a transfer, transfer exclusion from period income/expense totals, row shape, and void exclusion. No rows were retained. The app's 25-row pagination and remaining filters are applied server-side after the existing RPC returns rows; the database response itself is not capped. See [`docs/DATA_ACCESS.md`](../docs/DATA_ACCESS.md) for end-to-end boundaries and limitations.
