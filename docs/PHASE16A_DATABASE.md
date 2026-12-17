# Phase 16-A database work (Dara Development)

**Status:** database portion applied and verified on Dara Development (`ubukhwyfqomoniicmrht`, `eu-central-1`). This does not complete the separate application work in roadmap items 1–3: transaction edit UI, report/dashboard repository integration, profile controls, and sign-out after account deletion remain pending. No Production database or deployment was touched. No account was actually deleted outside a rollback-only test.

## Applied migrations

| Repository file                                         | Supabase remote version | Change                                                                                                                              |
| ------------------------------------------------------- | ----------------------: | ----------------------------------------------------------------------------------------------------------------------------------- |
| `20261219160000_phase16a_database_work.sql`             |        `20261217160839` | Replacement link/FK and uniqueness, atomic `amend_transaction`, monthly/category report aggregates, caller-only `delete_my_account` |
| `20261219161000_phase16a_transaction_link_readback.sql` |        `20261217161055` | Adds the replacement link to the existing `get_transactions` safe RPC readback and authenticated safe-column grant                  |

Supabase assigns remote versions independently from repository filename timestamps; use the mapping above. Both migrations are registered after Phase 15 in Development.

## Database contracts

- `transactions.replaces_transaction_id` is nullable, owner-bound by a composite self-FK, unique per original transaction, and immutable after insertion. `get_transactions(date,date)` exposes the link while preserving its existing caller-scoped/SECURITY DEFINER boundary.
- `amend_transaction(...)` locks the original row and all affected accounts in stable UUID order, refuses an already-void original and installment/debt-linked payments, then voids and inserts the replacement in one transaction. It accepts income, expense, and same-currency transfer replacements; validates exact positive minor-unit text, category ownership/type, and overdraft; returns the original and replacement IDs. A per-user advisory lock plus stored idempotency key returns the same replacement for a matching retry and rejects key reuse for different payloads. Failed replacement creation rolls the original void back.
- `get_report_monthly_totals(jsonb)` accepts 1–24 caller-supplied Jalali month labels and ISO date boundaries (the month label is intentionally independent of Gregorian month boundaries). It rejects malformed, duplicate, or overlapping periods and returns every requested month, including zero rows, with income/expense/net as exact decimal text. `get_report_category_totals(date,date)` returns active IRT expenses by category, including a `NULL` category bucket. Both exclude transfers and void rows and derive ownership from `auth.uid()`.
- `delete_my_account()` takes no target ID. It deletes only `auth.uid()` from `auth.users`, relying on existing `ON DELETE CASCADE` FKs. There is no service-role key or client-supplied user ID in this path. Development catalog inventory found all 19 public tables with a `user_id` column have a direct `ON DELETE CASCADE` FK to `auth.users`; the rollback test repeats this as a fail-closed inventory assertion and checks no caller rows survive while another test user remains intact.
- New RPCs are `SECURITY DEFINER`, use `search_path=''`, grant EXECUTE only to `authenticated`, and were verified to deny `anon` and `service_role` execution. `replaces_transaction_id` is the only new direct safe-column grant.

## Verification

`supabase/tests/28-phase16a-database-contract.sql` passed **7/7** reported contract groups on Development and ended in `ROLLBACK`. It covers amendment history/link, balance and period-total reconciliation, idempotent retry, already-void refusal, atomic overdraft failure, linked debt-payment refusal, awkward exact-number monthly/category aggregates (including uncategorized expenses while excluding void/transfer/non-IRT), duplicate range rejection, cascade inventory, and caller-only account deletion with another user preserved.

Read-only catalog verification confirmed both constraints, all four new RPCs as `SECURITY DEFINER` with empty search path, authenticated-only execution, and zero matching synthetic Auth users/accounts/transactions after rollback. The existing user-table cascade inventory returned 19/19. A complete historical SQL suite was not rerun for this focused change. No browser sign-in or app integration is claimed.

## Remaining Phase 16-A work

- Add transaction edit action/form and amendment history link handling in the UI.
- Switch reports/dashboard to the SQL aggregate RPCs and remove the 5,000-row cap only when those aggregates are integrated and covered by app tests.
- Finish profile security UI/server actions (other-session sign-out, current-password verification, typed-email account-deletion confirmation, and sign-out after deletion).
- Run the focused and full CI gates, update user-facing Persian strings/manual checks, and obtain approval before any merge. Production remains untouched and requires separate approval.
