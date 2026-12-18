# Phase 16-B security review

**Status:** Phase 16-B implementation was merged by PR #39; its migration is applied to Dara Development only (history version `20261217172345`). SQL audit 29 and integrity contract 30 passed; a fresh read-only catalog check confirms 19/19 forced-RLS tables, 19/19 Auth cascades, 64/64 authenticated RPC definer contracts, and no authenticated direct-DML table grants. The all-64-RPC / 19-table cross-owner matrix also passed on Development in a rollback-only transaction. Production has not been touched. Vercel Firewall configuration and remaining release review items are still outstanding; do not call the phase fully validated or release until dispositioned with the owner.

## Evidence and current baseline

The read-only inspection targeted Dara Development (`ubukhwyfqomoniicmrht`, `eu-central-1`) after confirming the project identity. It found 19 public application tables, all with RLS enabled and forced; all 19 direct `auth.users` foreign keys use `ON DELETE CASCADE`. Before Phase 16-B, 62 authenticated-executable public RPC names were present. A catalog check found no public function executable by `PUBLIC`, `anon`, or `service_role`, and all 62 authenticated RPCs had `SECURITY DEFINER`, `search_path = ''`, and an `auth.uid()` reference. The existing `rls_auto_enable()` event trigger was the one SECURITY DEFINER exception: its configured path was `pg_catalog`; this migration replaces it with the required empty path.

Read-only grant checks found direct `DELETE` on `accounts` and `categories` for `authenticated`, plus column-level `UPDATE` grants on `accounts`, `categories`, and `profiles`. The approved Development migration revokes table-level writes and the identified column-level grants; application profile-name writes use `update_my_profile_name`. The post-migration catalog audit passed. The inventory query found no direct table grants to `PUBLIC`, `anon`, or `service_role` in the inspected project. Production was not changed.

## Findings and disposition

| Severity | Finding                                                                                                                                                                               | Disposition / residual risk                                                                                                                                                                                                                                                          |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| High     | Authenticated had direct delete grants on accounts/categories and direct update grants on selected columns. RLS was enabled, but these bypassed the intended RPC-only write boundary. | Migration `20261220170000_phase16b_security_integrity.sql` is applied on Development only. The catalog audit confirms the direct DML and observed column grants are revoked there; Production remains untouched.                                                                     |
| High     | A profile-name server action and Auth callback wrote `profiles` directly.                                                                                                             | Both now call caller-scoped `update_my_profile_name(p_display_name)`, with validation and `auth.uid()` enforced in the SECURITY DEFINER RPC. Unit coverage, the Development catalog audit, and the full Development cross-owner matrix pass.                                  |
| Medium   | The provisioning-related RLS event trigger used `search_path = pg_catalog`, not the required empty search path.                                                                       | The Development migration replaces its implementation with catalog-qualified references and `SET search_path = ''`; post-migration catalog audit passed.                                                                                                                             |
| Medium   | SSR auth cookies inherited `@supabase/ssr` defaults (`httpOnly: false`).                                                                                                              | Server and session-refresh cookie writes now add `HttpOnly`, `SameSite=Lax`, and `Secure` on production/Vercel. Unit coverage and hosted Playwright checks pass.                                                                                                                     |
| Medium   | Responses lacked an explicit CSP and other baseline browser security headers.                                                                                                         | `next.config.ts` sets CSP, HSTS, frame denial, Referrer-Policy, Permissions-Policy, and nosniff; hosted E2E header assertions pass. The CSP retains `'unsafe-inline'` for Next.js bootstrapping; use nonce-based CSP only after a compatible Next rendering design is tested.        |
| Medium   | App error boundaries logged the supplied exception object, which can contain internal or user-provided details.                                                                       | They now log static messages only. Authentication error logging already limits output to action, provider code, status, and error name; it excludes message/email/credentials.                                                                                                       |
| Low      | `/design-system` exposed internal component examples publicly.                                                                                                                        | Route and showcase component removed; the no-bypass E2E suite now expects 404.                                                                                                                                                                                                       |
| Medium   | The CI fake identity used a fail-closed runtime predicate but did not make a misconfigured Vercel build fail.                                                                         | A shared guard now runs from `next.config.ts` at build/config load and from the runtime bypass predicate. A unit test covers Vercel with the flag set (including `false`); the clean hosted preview build passes, but an intentionally misconfigured Vercel build was not attempted. |

## Database object manifests

`supabase/tests/29-phase16b-security-audit.sql` contains the fail-closed catalog manifest and grant/RLS/cascade assertions. It expects 19 tables and 64 authenticated RPC names after the two Phase 16-B functions are installed. The table inventory is:

```text
accounts, asset_valuations, assets, categories, debt_charges, debt_payments,
debts, goal_contributions, goals, installment_payments, installment_plans,
installments, notes, notifications, portfolio_trades, profiles,
trading_journal_entries, transactions, user_notification_preferences
```

Expected authenticated RPC names:

```text
add_asset_valuation, add_debt_charge, add_debt_payment, add_goal_contribution,
amend_transaction, archive_asset, archive_debt, archive_goal, archive_note,
cancel_installment_plan, close_portfolio_trade, create_account, create_asset,
create_category, create_debt, create_goal, create_installment_plan, create_note,
create_portfolio_trade, create_transaction, create_transfer, delete_my_account,
dismiss_notification, get_account_balances, get_asset_market_symbols, get_assets,
get_debts, get_goals, get_installment_plans, get_installment_reminder_days,
get_installments_due, get_notes, get_notification_unread_count, get_notifications,
get_period_totals, get_portfolio_market_data, get_portfolio_trades,
get_report_activity_flags, get_report_category_totals, get_report_monthly_totals,
get_transactions, mark_notification_read, pay_installment,
save_trading_journal_entry, set_asset_market_symbol, set_installment_reminder_days,
set_portfolio_trade_mark_price, set_portfolio_trade_market_symbol,
sync_due_notifications, update_asset_details, update_debt_details,
update_goal_details, update_installment_plan_details,
update_installment_plan_schedule, update_my_profile_name, update_note,
verify_ledger_integrity, void_asset_valuation, void_debt_charge, void_debt_payment,
void_goal_contribution, void_installment_payment, void_portfolio_trade,
void_transaction
```

The catalog assertion reviews every public function for `PUBLIC`/`anon`/`service_role` execution, requires authenticated APIs to be SECURITY DEFINER with empty `search_path` and an `auth.uid()` reference, and rejects unmanifested internal SECURITY DEFINER routines. Review of function bodies and runtime cross-owner contracts remains necessary; a text reference to `auth.uid()` alone is not proof of correct row ownership.

## Ledger integrity boundary

The migration adds `verify_ledger_integrity()`, a stable, read-only SECURITY DEFINER RPC scoped only to `auth.uid()`. It reports counts for payment/transaction mismatches, active transactions linked to void payments, installment schedule and paid-total inconsistencies, debt overpayment, and transactions linked more than once. `supabase/tests/30-phase16b-integrity-contract.sql` creates valid installment and debt payment pairs, verifies a clean ledger, then tests nine verifier findings/assertions: debt overpayment, installment/debt transaction amount mismatch, installment schedule mismatch, installment and plan overpayment, and an active transaction linked to a void payment. All synthetic rows are inside a rollback-only transaction.

A new constraint trigger is not added. The installment consistency constraint is already deferred and checks writes through the payment path; an independent transaction-side trigger risks rejecting historical repair and complicating existing multi-row RPCs. The read-only verifier provides detection without changing payment semantics. The rollback-only Development contract passed and confirmed the expected verifier behavior without changing persistent payment semantics.

## Application Server Action audit

All mutation actions accept unknown/form data and validate with Zod before invoking repositories/RPCs. The action families use shared `getVerifiedAuthUser()`/`requireOwner()` boundaries (or the explicit non-Vercel CI bypass for the test-only modules); target row IDs are supplied where needed, but callers do not provide an owner `user_id`. Ownership remains derived by the database RPC from `auth.uid()`.

| File / action family                                             | Validation                                                   | Identity / boundary                                                                                                              | Error handling                                               |
| ---------------------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `actions/auth.ts` — login/signup/recovery/reset                  | Dedicated Zod schemas; recovery state also checked           | Public auth flows use Supabase Auth; reset requires `getVerifiedAuthUser()`                                                      | Persian mapped errors; safe auth logger excludes PII/secrets |
| `actions/auth.ts` — profile/password/session/account deletion    | Dedicated Zod schemas (session sign-out has no caller input) | Verified user required; profile update and account deletion use caller-scoped RPCs; password change re-verifies current password | Static/Persian messages and safe provider metadata logs      |
| `actions/ledger.ts` — accounts/transactions/transfers/amend/void | Per-action Zod schema                                        | `requireOwner()` uses `getVerifiedAuthUser()`; writes go through RPC repositories                                                | Ledger error-code map and Persian validation copy            |
| `actions/installments.ts`                                        | Per-action Zod schema; date/schedule validation              | Verified owner; server repositories call owner-scoped RPCs                                                                       | Installment error map and Persian messages                   |
| `actions/goals.ts`, `actions/debts.ts`                           | Per-action Zod schema                                        | Verified owner; IDs are target IDs, never user IDs                                                                               | Module error maps/Persian messages                           |
| `actions/assets.ts`, `actions/portfolio.ts`                      | Per-action Zod schema and domain constraints                 | Verified owner; CI bypass also fails on Vercel                                                                                   | Stable module error handling                                 |
| `actions/notes.ts`                                               | Per-action Zod schema                                        | Verified owner; CI bypass also fails on Vercel                                                                                   | Persists mapped safe errors                                  |

Source audit found no service-role key use, no token-bearing localStorage flow, no direct Supabase table insert/update/delete in app code, and no caller-supplied `user_id` in Server Action inputs. This is a manual/code-search review, not a formal proof. New static tests and browser tests should continue to guard these boundaries.

## Cross-owner and table matrix coverage

Existing rollback contracts cover representative ownership/read/write cases in `supabase/tests/02-rls-owner-isolation.sql`, `07-mass-assignment.sql`, `13-installment-crud-contract.sql`, `16-goals-owner-security.sql`, `20-debt-rpc-contract.sql`, `22-assets-contract.sql`, `24-portfolio-contract.sql`, `26-notes-notifications-contract.sql`, `27-phase15-market-links.sql`, and `28-phase16a-database-contract.sql`. The new catalog audit checks all 19 tables for forced RLS, direct DML denial, and Auth cascade, and the RPC manifest checks the whole authenticated API surface.

**Cross-owner matrix:** `supabase/tests/32-phase16b-cross-owner-matrix.sql` ran successfully on Dara Development in one rollback-only transaction. The per-object report covered all 64 authenticated-executable RPCs and all 19 public tables with `user_id`: no owner-A fixture ID appeared in owner B's RPC results; all foreign object references were rejected (`*_NOT_FOUND` or the deferred `notes_debt_owner_fk`); direct table reads either returned no owner-A rows under forced RLS or were denied by column/table grants; all owner-A table snapshots remained unchanged. The synthetic caller-only account deletion behaved as expected and was rolled back; a follow-up read confirmed zero synthetic Auth users remained. No cross-owner disclosure or mutation was found. This is representative valid-argument coverage, not exhaustive fuzzing of every possible payload. The focused core probe `supabase/tests/31-phase16b-cross-owner-core.sql` also passed 13/13 rollback-only assertions; the read-only catalog audit remains current.

## Abuse, supply chain, accessibility, performance

- Auth endpoint throttling remains delegated to Supabase Auth. No paid third-party rate limiter or per-user mutation throttle was added. Owner recommendation: configure Vercel Firewall rate limits for repeated POSTs to `/login`, `/signup`, `/forgot-password`, and `/reset-password`, and a conservative burst limit on authenticated mutation Server Action POSTs; tune to avoid blocking normal bulk UI interactions. The agent did not change Firewall settings.
- `corepack pnpm audit --audit-level=high` reports **no known vulnerabilities** on the current working tree; `pnpm peers` reports no peer dependency issues. CI enforces the dependency audit and Gitleaks; the hosted `secret-scan`, `verify`, `e2e`, and Vercel checks all pass on commit `75e060c` (run `50112366979`). Dependabot checks npm and GitHub Actions weekly. The compatible PR updates for `@types/node`, `@testing-library/user-event`, Playwright, `@hookform/resolvers`, and the Radix dismissable-layer/switch/progress packages are included. ESLint remains at 9.39.5 because ESLint 10 is outside the supported peer ranges of the installed import, JSX-a11y, and React plugins; Radix Dialog remains at 1.3.3 because the 1.3.4 trial failed 7 focused UI tests, while the restored 1.3.3 passed all 41 focused tests.
- Playwright axe checks cover all 17 public/app routes in light and dark mode and fail on serious/critical violations. The latest hosted E2E run passed after addressing invalid tab relationships, missing Select names, date-label naming, scroll-region keyboard focus, and goal-button contrast. Chromium remains unavailable locally.
- Build output was inspected after the successful production build: `.next/static/chunks` totals about 2.1 MiB uncompressed; the largest emitted JS chunk is about 424 KiB (CSS about 60 KiB). No prior Phase 16-B bundle baseline or configured budget exists, so no regression comparison is claimed.
- Real-database E2E remains skipped because no dedicated staging project and test-user credentials were supplied.

## Required verification before release

1. **Done:** the owner-approved migration was applied only to Dara Development; migration history records `phase16b_security_integrity` at `20261217172345`. Production was not changed.
2. **Done:** SQL audit 29 passed against Development (19-table / 64-RPC manifest); SQL integrity contract 30 passed all nine assertions in a `BEGIN`/`ROLLBACK` transaction. The synthetic user and ledger rows were rolled back.
3. **Done:** `supabase/tests/32-phase16b-cross-owner-matrix.sql` passed against Dara Development (64/64 authenticated RPCs; 19/19 user-owned tables; rollback-only).
4. **Done locally on the current working tree:** 74 Vitest files / 364 tests, ESLint, TypeScript, production build, `pnpm audit --audit-level=high`, `pnpm peers`, and `git diff --check` pass. Hosted Playwright/axe and Vercel checks passed on the Phase 16-B merge head; no local Chromium run was possible.
5. The cross-owner matrix is complete. Keep Phase 16-B in progress until the remaining owner-controlled security/release items (including Vercel Firewall configuration) are dispositioned. No database changes, merge, or Production deployment were performed for this dependency/security review; Production deployment remains a separate owner-approved step.
