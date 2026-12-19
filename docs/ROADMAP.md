# Dara — Remaining Phases (agent execution spec)

> Audience: the coding agent (Arena Agent Mode). Language of this file: English. The owner talks to you in Persian; your final reports to the owner must be in Persian, with code, file names and error codes in English.
> This file contains ONLY the remaining work and the rules that apply to it. Do not add features that are not written here.

---

## 0. How to use this file

1. Save this file as `docs/ROADMAP.md` in the repository and add one line to `AGENTS.md`: "Remaining phases and execution rules: `docs/ROADMAP.md` (read it before every task)". Open a docs-only PR for that. Do NOT execute any phase in that PR.
2. The owner starts a phase with a short message such as: "Execute Phase 12-A from docs/ROADMAP.md". Execute ONLY that phase. Never start the next phase on your own, even if you finish early.
3. Before starting a phase, verify the real state (do not trust memory): read `PROJECT_STATUS.md`, `docs/DATA_ACCESS.md`, `supabase/README.md`, run `git log --oneline -20`, check merged PRs, and (when the connector is available) `list_migrations`. If the phase's prerequisites are not merged, or the phase is already done, STOP and tell the owner instead of improvising.
4. One phase = one branch state = one Pull Request. Phases marked "A" (database) never change application code; phases marked "B" (connection) never change the database.
5. If something in a phase is ambiguous or needs an owner decision that is not written here, do NOT guess: write the question in the final report, implement only the unambiguous part, and keep the ambiguous part disabled or out of scope.

---

## 1. Context snapshot

- **Product:** Dara, a Persian (RTL) personal finance web app. Full product spec: `docs/PRODUCT.md`. Money rules: `docs/MONEY.md`. Database design and applied status: `docs/DATABASE_DESIGN.md`, `supabase/README.md`. Data access pattern and RPC contracts: `docs/DATA_ACCESS.md`. Auth model: `docs/AUTH.md`.
- **Stack:** Next.js (App Router; use the file convention the installed version supports for request interception), React, TypeScript strict, Tailwind v4, shadcn/ui, React Hook Form + Zod, Recharts, Vitest + React Testing Library, Playwright, pnpm, Supabase (Postgres + Auth + RLS), Vercel.
- **Infrastructure:** GitHub repo `0xTahaX/Dara-`; Arena branch `arena/2f1b08c4-dara` (you cannot rename it); Vercel project `dara` (production domain `dara-swart.vercel.app`); Supabase project "Dara", ref `ubukhwyfqomoniicmrht`, region `eu-central-1` (this is the DEVELOPMENT database; a separate production project is created in Phase 16-C).
- **Delivery flow:** sync the branch with the latest `main` -> work -> small Conventional Commits -> push -> open a NEW PR into `main`. The owner merges PRs and then checks the live site. The owner is a beginner: he cannot debug code, he reports what he sees in screenshots.
- **Already done (real data through Supabase):** auth; accounts; categories; transactions (ledger, transfers, void); reports; installments; goals; debts. Plans/DB for these are documented in the docs above.
- **Still mock:** assets, portfolio. Notes, notifications, market data, trading journal do not exist yet.
- **Phase numbering (authoritative; fix any older document that disagrees):** 12 assets (A database, B connection); 13 portfolio and trading journal (A, B); 14 notes and reminders (A, B); 15 market data; 16 deferred items, hardening and production release (A, B, C); 17 assets UX and USD equivalents (app-only; any database extension requires explicit owner approval).

---

## 2. Global rules (apply to EVERY phase)

### R1. Delivery protocol

- R1.1 Sync with the latest `main` first and report if the sync needed anything special.
- R1.2 The work is not done until it is COMMITTED, PUSHED and in an open PR. Always give the owner the PR number and link. (Twice in the past work stayed uncommitted: never repeat this.) If pushing fails, output the exact error and the git commands the owner must run, plus the full list of changed files.
- R1.3 Small logical Conventional Commits (never one giant commit).
- R1.4 After pushing, wait for CI and report the run id and the result of BOTH jobs (`verify` and `e2e`). If `e2e` fails, read the failure, fix it and push again until green, or explain exactly why you cannot.
- R1.5 Never merge PRs yourself. Never force-push. Never rewrite history.

### R2. Honesty and verification

- R2.1 Never claim a check passed unless you ran it. Never claim a flow works unless you executed it.
- R2.2 You cannot sign in to the real app from your sandbox and cannot launch Chromium locally. Browser verification exists only through CI (which runs with the CI-only auth bypass and mock data). Say this explicitly in every report.
- R2.3 In every report separate three levels: (a) verified against the REAL database (connector, rolled back), (b) verified in CI/unit tests, (c) NOT verified. Do not blur them.
- R2.4 Every phase that touches user-visible behavior ends with a MANUAL TEST CHECKLIST in Persian for the owner, with exact expected numbers.
- R2.5 If you skip any required part of a prompt, say so explicitly in the report (do not silently replace it with something weaker).

### R3. Supabase connector rules

- ALLOWED: `list_projects`, `get_project`, `get_project_health`, `list_migrations`, `create_migration` (only in "A"/database phases), `execute_query` (read-only SELECTs, and tests wrapped in `begin; ... rollback;`).
- FORBIDDEN: every other tool: project create/delete/pause/restore/update, API key tools, secrets tools, auth config tools, branch tools, edge function tools.
- Before any database action call `get_project` and confirm the project is "Dara" in `eu-central-1` (ref `ubukhwyfqomoniicmrht`). If it is not, STOP. (Exception: Phase 16-C, where the owner explicitly names the production project in the task.)
- Test method: `set local role authenticated; select set_config('request.jwt.claims', '{"sub":"<uuid>","role":"authenticated"}', true);` with a clearly FAKE user (and fake accounts/rows) created INSIDE a transaction that ends with ROLLBACK.
- NEVER use the owner's real user id for writes. NEVER read or print owner data beyond counts. NEVER leave data behind: the final check of every database phase must show zero leftover test rows in `auth.users` and every table. NEVER insert seed data.
- NEVER print any key, token, password, JWT or full email address (mask emails like t***@gmail.com).
- If the connector returns 401: tell the owner to reconnect it in Arena, do the repo-only parts, and stop the database parts. Never fake results.

### R4. Database conventions (follow the existing migrations; reuse existing helper functions, do not duplicate them)

- R4.1 Migrations are additive and live in `supabase/migrations/`. Apply them one at a time with `create_migration`, verify each with read-only queries, NEVER edit an applied migration (fix with a NEW migration), then make repo file names match the recorded remote versions (or document the mapping in `supabase/README.md`).
- R4.2 Every table: `id uuid` pk, `user_id uuid not null references auth.users(id) on delete cascade`, `created_at`/`updated_at` with the updated_at trigger. Child rows carry `user_id` and use COMPOSITE foreign keys `(user_id, id)` so a row can never reference another user's row.
- R4.3 Money: integer-valued `numeric` with the integer CHECK, currency text with the registry CHECK (IRT only in the UI for now), amounts transported as TEXT. Dates are `date` (ISO). No floats anywhere.
- R4.4 RLS ENABLED and FORCED on every user table; owner-only policies using `(select auth.uid())`. Grants: explicit, to `authenticated` only, SELECT on safe columns only; NO grants to `anon`, `public` or `service_role`; NO direct INSERT/UPDATE/DELETE for clients: all writes go through RPCs. (The project has "auto-grant to API" OFF: every grant must be explicit.)
- R4.5 RPCs: `set search_path = ''`, fully qualified names, `revoke all ... from public; grant execute ... to authenticated;`. SECURITY DEFINER only when justified, and then EVERY function checks `auth.uid()` ownership itself. Use row locking (`for update`) where concurrent writes could overspend/overpay. Money returned as TEXT integer strings.
- R4.6 Financial history is never hard-deleted by clients: use void (with optional reason, `voided_at`) or archive (`archived_at`, reason). Derived values (status, remaining, progress, totals) are COMPUTED from data and a `p_today date` parameter, not stored. Idempotency keys (unique per user) on every create/pay/charge/valuation operation.
- R4.7 Error codes are stable strings, reuse existing names (`INSUFFICIENT_FUNDS`, `OVERPAYMENT`, `INVALID_AMOUNT`, `ALREADY_VOID`, `IDEMPOTENCY_KEY_REUSED`, `*_LOCKED_AFTER_*`, `*_REQUIRES_DEDICATED_VOID`, ...). New codes must be listed in `docs/DATA_ACCESS.md`.
- R4.6b Any ledger-linked record (payment -> transaction) must be voided only through its dedicated RPC; the generic `void_transaction` must refuse linked transactions (extend its guard through a NEW migration when a new linked record type is introduced; keep older guards working).
- R4.8 Every database phase delivers SQL tests in `supabase/tests/` (run through the connector inside rolled-back transactions): anonymous denied; user A cannot touch user B's rows; cross-user references rejected; `user_id` cannot be changed; direct DML by `authenticated` fails; constraints; RPC logic and error codes; idempotent retries; no partial writes on failure. After the new migrations RE-RUN THE ENTIRE existing test suite as one final pass and report per-file results; finish with an inventory query (tables, RLS enabled/forced, policies, grants, functions with security type and search_path) and zero leftover rows.
- R4.9 Update `supabase/README.md` (migration list with recorded versions, how to run tests), `docs/DATABASE_DESIGN.md` (applied status, decisions), `docs/MONEY.md` (DB-level rules), `docs/DATA_ACCESS.md` (the exact RPC contracts the following "B" phase will call: names, parameters, result shapes, error codes).

### R5. Money and ledger rules

- R5.1 All money math uses `src/lib/money` (bigint `Money`, basis points, largest-remainder allocation, Result types, explicit rounding). Never use floating point for money or percentages. Percentages shown in one legend must sum to EXACTLY 100% (use `percentBreakdown`).
- R5.2 Transfers are NOT income or expense. Void transactions are excluded everywhere. Nothing is counted twice. Different currencies are never summed without an explicit rate (UI is IRT-only; other currencies are never mixed into IRT totals).
- R5.3 One real payment = exactly ONE ledger transaction (installment or debt payment), atomic and idempotent. Creating a plan/debt/goal/asset/trade creates no ledger entry unless a phase explicitly says so.
- R5.4 Standalone records (goal contributions, asset valuations, trades, notes) NEVER change account balances. Cash is never stored as an asset: it is always derived from account balances.
- R5.5 "Today" and every Jalali month window come from ONE helper: `getTodayIso()` in the `Asia/Tehran` time zone (injectable instant for tests). No other way of creating "today" for business logic; selectors receive `today` as a parameter. Test around Tehran midnight (20:29Z vs 20:31Z) and month/year boundaries.
- R5.6 Dates are ISO `YYYY-MM-DD` internally; Jalali only for display and picking.

### R6. Data access pattern (read `docs/DATA_ACCESS.md`)

- R6.1 Repository interface per domain; a single resolver chooses the implementation. CI-only auth bypass (`E2E_AUTH_BYPASS=true`, ignored whenever `VERCEL` is set) => MOCK implementations. Otherwise Supabase for every migrated domain and mock only for domains not yet migrated. Update resolver tests in every "B" phase.
- R6.2 Fetch on the server (Server Components/functions), pass plain serializable props to client components. Mutations are Server Actions that: check `getUser()`, validate with Zod (uuid, ISO date, integer money strings), call the RPC, `revalidatePath` every affected page. Never trust a client-supplied `user_id`/status. Never use the service role in application code.
- R6.3 Validate every RPC response with Zod before use (corrupted rows fail safely). Convert money text to `Money` at the boundary only.
- R6.4 ONE central error table maps every database/domain error code to a Persian message; a unit test fails if a code returned by any RPC has no message. Unknown errors show a generic Persian message and log only `{ action, code }` (and for auth `{ action, code, status, name }`): never emails, passwords, tokens or raw messages.
- R6.5 Files with `'use server'` export ONLY async functions (constants/objects go in another module).
- R6.6 Idempotency keys: create ONCE per logical attempt, REUSE on retries after network/unknown errors, create a new key only after a confirmed success, after the user changes any input of the attempt, or when the dialog is reopened.
- R6.7 Remove the page-level "داده نمایشی" badge from a page only when ALL its data is real; any remaining mock card gets its own small "نمونه" badge.
- R6.8 Remove legacy number-shaped selectors/adapters only for domains that no longer need them.

### R7. UI rules

- RTL with logical Tailwind classes only (`ms- me- ps- pe- start end`); chevrons/arrows flip; both themes; Persian digits; mobile 375px without horizontal overflow; touch targets >= 40px.
- Use existing design-system components, `JalaliDatePicker`, `JalaliDateRangePicker`, `MoneyInput`. Popovers/dialogs/sheets have opaque backgrounds.
- NEVER truncate a money value; years never get a thousands separator ("۱۴۰۵"); negative amounts show the sign BEFORE the digits; legends sum to exactly 100%.
- NO native `prompt`/`confirm`/`alert`: use design-system Dialogs (optional reason textarea, pending state, errors inside the dialog). A test scans `src/` for them.
- Every page has Loading (skeleton), Empty (with a call to action) and Error (with retry) states. If the user has no account, forms that need one show a hint with a link to `/accounts` and disable submit.
- Show helper texts that prevent misunderstanding (for example: "this does not change account balances").

### R8. Testing rules

- Every phase reports test counts BEFORE and AFTER (baseline from `main`) and lists new test files.
- "B" phases: unit tests for repository (mocked Supabase client: right RPC, parameters, money as text), Zod schemas (valid and corrupted), mappers, error-table completeness, Tehran-today boundaries, idempotency key reuse, resolver; Server Action tests (unauthenticated rejected, validation, revalidation, error mapping); component tests (dialogs, validation, empty/error states, helper texts); cross-page consistency tests (a change shows up identically everywhere, exactly once, and reverts on void); real-database contract checks (rolled back) of the exact result shapes and error codes BEFORE writing app code (Part 0 of every "B" phase: this was skipped once; it is REQUIRED).
- Keep ALL existing tests green. CI `e2e` runs with the CI-only bypass and MOCK data; existing e2e must keep passing; `pnpm build` must work WITHOUT Supabase env vars.
- Definition of done for every phase: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` pass; CI `verify` and `e2e` green.

### R9. Security rules

- No service role / secret key in application code, repo, logs or chat. Only the public URL (origin only, no path) and publishable key are used by the app. Never print or commit secrets.
- Redirect targets are validated with `getSafeRedirectPath`. No `dangerouslySetInnerHTML` with user data. Do not disable Next's Server Action origin checks.
- Never weaken user RLS for admin features. Never request or store wallet seed phrases or private keys.

### R10. Documentation and code style

- Update `PROJECT_STATUS.md` every phase (status values: not started / partial / implemented and tested / implemented, tests incomplete / needs configuration / deferred / known issue), `docs/DATA_ACCESS.md`, `docs/MONEY.md` when rules change, brief `README.md`. Add any new agent rule you learn to `AGENTS.md`.
- In code, add a few short comments (not many) explaining what each function/component does. No new dependencies unless truly needed; list any in the report.

---

## 3. Final report template (required at the end of EVERY phase)

Numbered list, in Persian:

1. PR number and link; branch; confirmation that everything is committed and pushed.
2. What was done (short) and the list of changed files.
3. Commands run with real results (`lint`, `typecheck`, `test`, `build`), test counts before/after, new test files.
4. CI run id and the result of BOTH jobs; confirmation that the build works without Supabase env vars.
5. For database phases: migrations applied with recorded versions; per-file SQL test results (including the full re-run of ALL existing suites); inventory output; zero leftover rows. For "B" phases: the verified RPC contracts (Part 0) with exact error code strings, and every difference from `docs/DATA_ACCESS.md`.
6. Deviations from this spec and why; scenarios you did NOT run.
7. What was verified against the real database / in CI / not verified (R2.3).
8. Manual test checklist for the owner (Persian, with exact numbers).
9. Known limitations and security notes (confirm: no secret printed or committed; no service role in app code; for "B" phases no schema/policy change; for "A" phases no application code change).
10. Anything you need from the owner.

---

## 4. Phases

Execution order: 12-A, 12-B, 13-A, 13-B, 14-A, 14-B, 15, 16-A, 16-B, 16-C, 17.

---

### PHASE 12-A — Assets database (DB only)

**PR title:** "Phase 12-A: assets database". Also fix the phase numbering everywhere (see section 1).

**Owner decisions**

1. MANUAL VALUATION: an asset has name, category, optional quantity and unit, cost basis, and a history of valuations. Current value = the LATEST ACTIVE valuation (by `valued_on`; ties broken by creation order). Creating an asset requires an initial value and date and creates the first valuation atomically. No price/market columns.
2. Stored categories: `crypto`, `investment`, `gold_fx`, `other` (use the exact values and Persian labels of the TypeScript assets domain in `src/features/assets/`). CASH is never stored (a CHECK makes a cash category impossible).
3. Assets are STANDALONE: no ledger transaction, no account balance change. (Buying/selling an asset from an account is a possible future feature; do not build it.)
4. Quantity (`numeric`, up to 18 decimals, nullable) and unit (short text, nullable) are informational: stored and returned, never used in calculations.
5. IRT only (keep the currency column and checks); valuations share the asset's currency.
6. Cost basis is money >= 0 (zero allowed); editable.
7. No hard deletes: valuations are VOIDED via RPC (optional reason); assets are ARCHIVED. The last remaining active valuation cannot be voided (`LAST_VALUATION`). Archived assets accept no valuations or edits.
8. Valuations are idempotent. A valuation date may not be in the future (one day tolerance because the database is UTC and the app uses Tehran time; document it).
9. Derived values (growth, shares, totals, percentages) are NOT stored and NOT computed in SQL: the read RPC returns raw text money and the valuation history; TypeScript computes percentages in basis points.

**Tasks**

- Tables `assets` (name, category, quantity, unit, currency, cost_basis_amount, opened_on nullable, note, archived_at, archive_reason) and `asset_valuations` (asset_id, value_amount, valued_on, note, status active|void, voided_at, void_reason, idempotency_key) with constraints and composite FKs; RLS/grants; RPCs `create_asset`, `update_asset_details`, `add_asset_valuation`, `void_asset_valuation`, `archive_asset`, `get_assets(p_today date default current_date)` (text money; current value and its date; archived flag; informational fields; full valuation history, active and void marked).
- SQL tests: anonymous denied; owner isolation and cross-user references; constraints (empty/overlong name, negative or fractional amounts, unknown currency, cash category rejected, currency mismatch, void field consistency); `create_asset` atomic with exactly one valuation, idempotent, NO ledger transaction and NO balance change (assert); current-value switching with out-of-order dates and same-date ties; future date beyond tolerance rejected; archived rejects changes; void rules (last valuation protected, double void rejected, fallback to previous); `get_assets` shape/ordering with awkward numbers and values above the bigint range (as text); full re-run of ALL existing suites; inventory; zero leftovers.
- Docs per R4.9 (contracts for 12-B).

---

### PHASE 12-B — Connect assets (app only)

**PR title:** "Phase 12-B: real assets". **Prerequisite:** 12-A merged.

**Part 0 (required):** with a fake user, rolled back, run the real flow and record exact shapes and error codes: `create_asset`, `add_asset_valuation` (out-of-order dates, same-date ties, future date, archived asset, duplicate key), `void_asset_valuation` (normal, last valuation, double void), `update_asset_details`, `archive_asset`, `get_assets`; assert no ledger/balance change. Report differences from `docs/DATA_ACCESS.md` and update it. If an RPC lacks something the UI needs, do NOT add a migration: adapt, document, and tell the owner.

**Tasks**

1. Supabase assets repository + resolver update (portfolio stays mock).
2. `/assets` page (keep layout/components): header with "افزودن دارایی جدید"; stat cards (total assets value; share of cash, crypto, investment); value-trend chart with period pills (1 month / 3 months / 1 year / all) that really change the series; distribution donut + legend (percentages via basis points summing to exactly 100%; keep the existing visual grouping, gold_fx and other may stay grouped as "سایر"); "your assets" list; "best growth" card computed from cost basis vs current value (growth in basis points; `null` and shown as "—" when cost is zero; deterministic tie-break); static CTA card only if clearly static.
3. Totals: total = CASH (sum of the user's IRT account balances, from the accounts source of truth, a test must prove it equals the accounts page total) + current values of non-archived assets. Never mix non-IRT amounts into IRT totals.
4. Trend series (deterministic, documented): non-cash part = step function over valuations (value at date d = latest ACTIVE valuation with `valued_on <= d`; before the first valuation the asset contributes nothing: never guess; archived assets stop contributing from their archive date). Cash part = derived BACKWARDS from today's balances: balance at date d = current balance minus the net effect of active transactions after d (transfers net to zero in total; void excluded), using the paginated `get_transactions` loop with the sane cap used elsewhere (show a notice if the cap is hit). Granularity: 1 month = weekly points, 3 months = weekly, 1 year = Jalali month ends, all = Jalali month ends from the earliest data; at most about 60 points; all dates from the Tehran today.
5. Dialogs: add asset (name, category, quantity, unit, cost basis, initial value, valuation date, optional opened date, note); add valuation ("ثبت ارزش جدید"); edit details; void valuation (not the last); archive asset. Archived assets hidden by default with a toggle. Show each asset's value date ("ارزش در تاریخ ... ثبت شده"), and a subtle "قدیمی‌تر از ۳۰ روز" hint when older than 30 days (Tehran today).
6. Helper texts: "ارزش دارایی‌ها دستی است و قیمت زنده نیست" and "ثبت دارایی یا ارزش جدید موجودی حساب‌ها را تغییر نمی‌دهد". If the user has no accounts, the cash share is 0 with a hint linking to `/accounts`.
7. Error table entries for every assets RPC code (`LAST_VALUATION`, future date, archived, etc.). Remove the "داده نمایشی" badge from `/assets`.
8. Tests per R8 plus: valuation step-function (ties, before first valuation, archived cutoff), backward cash history (transfers zero, void excluded, current-balance anchor), granularity at Tehran midnight, percentages sum to 10000 bp, growth `null` at zero cost, best-growth tie-break, cash equals accounts total.

**Manual checklist (expected numbers; user starts with 10,000,000 in accounts):**

1. Create asset "بیت‌کوین" (crypto), cost 4,000,000, initial value 5,000,000 -> total 15,000,000; cash 66.67% / crypto 33.33%; growth +25.00%; account balances unchanged.
2. Add valuation 6,000,000 -> total 16,000,000; cash 62.50% / crypto 37.50%; growth +50.00%.
3. Create "طلا" (gold_fx), cost 2,000,000, value 2,000,000 -> total 18,000,000; cash 55.56% / crypto 33.33% / other 11.11% (sum exactly 100%).
4. Void the 6,000,000 valuation -> back to 5,000,000 (total 17,000,000); try voiding the only valuation of "طلا" -> rejected with a Persian message.
5. Create an asset with an initial valuation dated two months ago, then a later valuation -> the 3-month trend shows a step.
6. Archive "بیت‌کوین" -> hidden by default, total drops, visible with the toggle; no new valuations accepted.
7. `/accounts`, `/transactions`, `/dashboard` balances unchanged throughout.

---

### PHASE 13-A — Portfolio and trading journal database (DB only)

**PR title:** "Phase 13-A: portfolio and journal database". Read the TypeScript domain in `src/features/portfolio/` and `docs/MONEY.md` first and mirror its definitions; the database stores RAW values only.

**Owner decisions (defaults; flag any conflict with the domain instead of silently changing it)**

1. A trade is a round trip record: symbol, side (`buy` = long, `sell` = short), quantity, entry price per unit, entry fee, opened date, status `open | closed`, and for closed trades exit price, exit fee and closed date. Plus `void` status for mistakes (void keeps history, excluded everywhere).
2. Trades are STANDALONE: no ledger transaction, no balance change.
3. IRT only (price per unit and fees in IRT integer minor units); quantity `numeric` up to 18 decimals. Totals (quantity x price) are computed in TypeScript with `mulDecimal` and the documented rounding mode; the database never computes P&L, returns, win rate or totals.
4. Journal fields live on the trade: `strategy` (text), `mental_state` (text, short), `stop_loss_price`, `target_price` (money, nullable), `note`. (Product spec: journal, strategy, mental state, risk/reward, stop loss, targets, history and statistics.)
5. Open positions are valued with a manual MARK price on the trade (`mark_price`, `mark_price_on`, nullable), updated through an RPC, until live prices exist in Phase 15. If no mark exists, the UI uses the entry price and says so.
6. Editing: open trades are editable; a closed trade keeps its figures (only journal fields/note editable). No hard deletes; void via RPC with optional reason.

**Tasks**

- Table `trades` (+ constraints: quantity > 0, prices >= 0, fees >= 0, closed fields all-or-nothing and consistent with status, void fields consistent, closed date >= opened date, dates not in the far future with the same one-day UTC tolerance), composite FKs, RLS/grants. RPCs: `create_trade` (idempotent), `update_trade_details`, `update_trade_mark`, `close_trade` (idempotent-safe; only open trades), `void_trade`, `get_trades(p_today date default current_date)` (raw text money, decimal quantity as text, journal fields, flags).
- SQL tests per R4.8 (including: closing twice rejected, closing a void trade rejected, closed trade immutable except journal fields, no ledger effect, quantity precision round trip with 18 decimals as text, awkward numbers), full re-run of all suites, inventory, zero leftovers. Docs per R4.9.

---

### PHASE 13-B — Connect portfolio and journal (app only)

**PR title:** "Phase 13-B: real portfolio and trading journal". **Prerequisite:** 13-A merged. Part 0 contract verification is REQUIRED (R8).

**Tasks**

1. Supabase trades repository + resolver update (nothing is mock after this phase except what is not yet built).
2. `/portfolio` page (keep layout, reference screenshot `design/references/08-trading-portfolio.png`): stat cards (portfolio value of open positions, total profit/loss, total return in basis points, win rate); performance chart with period pills (cumulative REALIZED P&L by closed date; unrealized shown separately; document the definition); distribution donut of OPEN positions by value (mark price, or entry price when no mark, with a visible "قیمت بازار ثبت نشده" hint); asset performance list; recent trades table; period/filter state in URL params.
3. Calculations ONLY with the tested TypeScript domain on the money library (fees included; breakeven is NOT a win; win rate `null` -> "—" when no closed trades; returns in basis points; percentages sum to exactly 100%). Data comes raw from `get_trades`.
4. Dialogs: new trade (with journal fields), close trade (exit price, fee, date), edit details/journal, update mark price, void trade (with reason). A trade detail view/sheet shows the journal fields and the computed risk/reward from stop loss and target (computed in TypeScript, labelled as an estimate). Empty states, loading, error. Helper text: "معاملات موجودی حساب‌ها را تغییر نمی‌دهند". Remove the "داده نمایشی" badge from `/portfolio`.
5. Tests per R8 plus domain edge cases: zero trades, one trade, breakeven, fractional quantities (8 decimals), very large amounts, short trades, void excluded.

**Manual checklist:** buy "ABC" quantity 10 at 1,000,000, fee 10,000; close at 1,200,000 with exit fee 12,000 -> realized P&L = (1,200,000 - 1,000,000) x 10 - 10,000 - 12,000 = 1,978,000; win rate 100%; add a losing trade -> win rate 50%; a breakeven trade is not counted as a win; void a trade -> excluded from all numbers; account balances never change.

---

### PHASE 14-A — Notes and reminders database (DB only)

**PR title:** "Phase 14-A: notes and reminders database".

**Owner decisions (defaults)**

1. NOTES (product spec: personal notes, organize, search, pin, link to entities): table `notes` (title nullable, body text with a length limit, pinned boolean, archived_at). Notes are personal text, not financial records: the owner may hard-delete a note through an RPC (links cascade); archive is also available.
2. LINKS: follow the recommendation in `docs/DATABASE_DESIGN.md` (notes section). If it does not decide, use ONE link table `note_links` with one nullable FK column per linkable entity (transaction, account, goal, installment plan, debt, asset, trade) and a CHECK that EXACTLY ONE is set, composite same-owner FKs, unique per (note, entity). Linked entities never lose referential integrity.
3. SEARCH: safe case-insensitive substring search over title and body (escape wildcard characters; no raw user input in patterns), with pagination (limit/offset or keyset) and a maximum page size. Persian text must work.
4. REMINDERS are COMPUTED, not scheduled: no cron, no email, no push in this project phase. An RPC `get_reminders(p_today date, p_horizon_days int default 14)` derives reminders from existing data: installments (unpaid, not cancelled: upcoming within the default window of 3 days before the due date, and overdue), debts (remaining > 0, not archived: within the debt's own `remind_days_before` when set, else the default 3 days, and overdue), goals (not completed, not archived: due within 7 days). Each reminder has a deterministic key (`installment:<id>:<due_date>`, `debt:<id>:<due_date>`, `goal:<id>:<due_date>`), kind, entity id, due date, amount (text), title, and whether it is overdue.
5. STATE: table `reminder_states` (user_id, key, state `read | dismissed`, state_at) with RPC `set_reminder_state(key, state)`; `get_reminders` returns the state per reminder and by default hides dismissed ones (parameter to include them). States of reminders that no longer exist are harmless and can be cleaned by a maintenance RPC (optional).

**Tasks**

- Tables, constraints (length limits, link CHECK), RLS/grants, RPCs: `create_note`, `update_note` (incl. pin), `archive_note`, `delete_note`, `link_note`, `unlink_note`, `get_notes(search, include_archived, limit, offset)` (returns links with entity type/id and a display label if cheaply available, else ids only), `get_reminders`, `set_reminder_state`.
- SQL tests: standard security set (R4.8); link CHECK and cross-user link rejection; search escaping (`%`, `_`, backslash, Persian text), pagination; reminders computed correctly for several `p_today` values and window edges (due today, due yesterday, exactly N days before, paid-off, cancelled, archived, completed goal), keys deterministic, dismissed hidden/shown; reminder states cannot be set for another user; no financial table is modified. Full re-run, inventory, zero leftovers. Docs per R4.9.

---

### PHASE 14-B — Connect notes and reminders (app only)

**PR title:** "Phase 14-B: notes and reminders". **Prerequisite:** 14-A merged. Part 0 contract verification is REQUIRED.

**Tasks**

1. Supabase notes/reminders repositories + resolver (CI bypass => mock implementations so e2e still works).
2. NEW page `/notes` and a new navigation item "یادداشت‌ها" in `src/config/navigation.ts` (update navigation tests and e2e). Features: list with search box (debounced, URL param), pinned notes first, create/edit dialog (title, body), pin/unpin, archive/unarchive toggle view, delete with Dialog confirmation, link picker to attach a note to an entity (searchable list of the user's accounts, goals, installment plans, debts, assets, trades, recent transactions) and link chips that navigate to the entity's page. Empty states and error states. No other pages are redesigned.
3. Topbar notification bell becomes REAL: unread count badge from `get_reminders`, dropdown or sheet listing reminders grouped (overdue first, then upcoming), each with a Persian text, amount, Jalali date and a link to the entity page; actions "خوانده شد" and "نادیده بگیر" (`set_reminder_state`); empty state "یادآوری‌ای وجود ندارد". Counts use the Tehran today. No email/push: say in the UI footer text that reminders are shown inside the app.
4. Reminder wording is deterministic and tested (Persian, with amounts in Toman and Jalali dates).
5. Tests per R8 plus: search param handling, note body length limits, link picker, bell count at Tehran midnight, dismiss/read flows, no horizontal overflow on mobile.

**Manual checklist:** create an installment due in 2 days and a debt due tomorrow with `remind_days_before` 3 -> two reminders appear in the bell; dismiss one -> count drops and it stays hidden after refresh; pay the installment -> its reminder disappears; create a note, pin it, search it, link it to a goal, open the goal from the chip, delete the note.

---

### PHASE 15 — Market data (COMPLETED)

Phase 15 is implemented and applied on Dara development. Server-side provider quotes remain transient; asset and trade links plus user-confirmed portfolio marks use IRT-only owner-scoped RPCs. The live guard matched its Phase 13 baseline before the reviewed extension. Repo migration `20261217150000_phase15_market_links.sql` is registered remotely as `20261217154626`; rollback-only SQL contract `27-phase15-market-links.sql` passed 36/36 checks. Full implementation/contract record: [`docs/PHASE15_MARKET_LINKS.md`](PHASE15_MARKET_LINKS.md). No Production database or deployment was changed.

---

### PHASE 16-A — Deferred product items

**PR title:** "Phase 16-A: transaction amend, SQL aggregates, profile security". One PR, but the database part and the app part are separate commits; database migrations are applied through the connector (R3, R4) and the app part follows R6-R8. The database portion is applied and rollback-tested on Dara Development only; exact migration mappings and evidence are in [`docs/PHASE16A_DATABASE.md`](PHASE16A_DATABASE.md). Transaction amendment is implemented and owner-tested. Report/dashboard aggregate integration and profile-security UI/actions are implemented; focused unit coverage passes. Report/dashboard and profile still need owner/browser verification. No Production deployment is authorized by this status.

1. **Transaction editing ("ویرایش")** = atomic VOID + CREATE. New RPC `amend_transaction(...)` that voids the original and creates the replacement in one transaction, keeps an additive link `replaces_transaction_id` (nullable, composite same-owner FK, new migration), is idempotent, validates overdraft like normal expenses, refuses transactions linked to installments/debts (their dedicated flows apply), and refuses already-void transactions. UI: "ویرایش" in the transaction row menu opens the new-transaction dialog pre-filled; the history shows the replaced transaction as void with a link to the new one. Tests: balances and period totals exact before/after, double amend, concurrent safety reasoning, linked refusal.
2. **SQL aggregates** replacing the client-side 5000-row cap on reports and dashboard: RPCs returning (as text money) monthly income/expense series and category totals for a date range, excluding transfers and void, one row per Jalali month boundary supplied by the caller as date ranges (the app computes Jalali month boundaries in TypeScript with the Tehran today and passes them in). Add SQL tests AND app tests proving the aggregates equal the existing TypeScript selectors on the same data (golden comparison with awkward numbers). Remove the cap notice only when the aggregates are used.
3. **Profile security (the disabled sections on `/profile`)**: (a) "sign out other devices" using the auth API's `others` scope; (b) change password requires the CURRENT password (verify it server-side before updating; map errors to Persian; owner may also enable Supabase's "Require current password when updating"); (c) DELETE ACCOUNT: a confirmation dialog requiring the user to type their email, then an RPC `delete_my_account` (SECURITY DEFINER, `auth.uid()` only, deletes the caller's `auth.users` row so cascades remove all their data) or an equivalent server-side mechanism that does NOT put the service role key in application code; tests (rolled back) prove only the caller's data is removed, cascades cover every user table (add an inventory check that fails if a user table is missing the cascade), and nothing is left. The app signs the user out afterwards. Explain irreversibility in the dialog. Do not store personal data after deletion.
4. Tests per R8, docs, `PROJECT_STATUS.md`.

---

### PHASE 16-B — Security hardening and audit

**PR title:** "Phase 16-B: security hardening". Deliver `docs/SECURITY_REVIEW.md` (findings with severity, fixes, residual risks) in addition to the fixes below.

1. **Automated database audit** (a SQL script in `supabase/tests/` plus a documented manifest of expected tables/functions): fails if any user table lacks RLS enabled and forced; any grant to `anon`/`public`/`service_role` exists on app objects; any app table grants direct DML to `authenticated`; any SECURITY DEFINER function lacks `search_path = ''` or an `auth.uid()` ownership check (review each by reading its body); any function is executable by `public`/`anon`; any user table lacks a cascade to `auth.users`. Run it and report.
2. **Cross-user matrix test:** for EVERY RPC and every table, a rolled-back test that user B cannot read, change, void or reference user A's rows (generate the matrix; report per-object results).
3. **Ledger integrity boundary:** earlier phases rejected a deferred trigger for payment/transaction consistency. Now implement a read-only `verify_ledger_integrity()` (per calling user) that checks: every active installment/debt payment has exactly one ACTIVE linked transaction with equal amount, account, date and type; no active transaction is linked to a void payment; paid/charge sums are consistent; no transaction is linked twice. Add tests (including deliberately corrupted data inside rolled-back transactions to prove it detects problems). Evaluate whether a constraint trigger can enforce the same safely; implement it only if all existing suites stay green, otherwise document why not.
4. **Application security:** security headers in `next.config` (CSP compatible with the app, HSTS, frame-ancestors/X-Frame-Options, Referrer-Policy, Permissions-Policy, X-Content-Type-Options) with tests; verify cookie flags; audit EVERY Server Action for Zod validation, `getUser()` check and error mapping (report a table); confirm no endpoint trusts client-supplied user ids; error pages leak no internals; logs contain no PII or secrets.
5. **Abuse protection:** rely on Supabase Auth rate limits for auth endpoints; document recommended Vercel Firewall rate-limit rules for the owner to configure; add a lightweight per-user throttle for mutation Server Actions ONLY if it needs no new paid infrastructure (otherwise document and skip). OWNER DECISION if a third-party service is needed.
6. **Supply chain:** `pnpm audit` (fix or document each finding), Dependabot config, a secret-scanning step in CI, lockfile review.
7. **CI-only bypass:** add a build/runtime assertion that fails if `E2E_AUTH_BYPASS` is set anywhere on Vercel, and a test proving it cannot be enabled in production.
8. **Remove or protect `/design-system`:** default = REMOVE the route and any link to it (keep component showcase out of production); update tests.
9. **Accessibility and performance:** run axe checks in Playwright on every page (dark and light) and fix serious/critical issues; check bundle size and fix obvious regressions; document results.
10. **Optional real-database e2e (only if the owner provides a STAGING Supabase project and test-user credentials as GitHub Actions secrets):** add a separate manually-triggered/nightly workflow `e2e-real` that signs in as the test user and runs the core flows (account, transaction, transfer, void, installment payment, goal contribution, debt payment) against STAGING only; it must refuse to run if the configured project ref equals the production ref. If the owner has not provided staging, skip and say so.

**Implementation status (2026-12-07):** Phase 16-B artifacts are on the current workspace branch; migration, audit/integrity contracts, and the all-object cross-owner matrix ran on Dara Development only. `supabase/tests/32-phase16b-cross-owner-matrix.sql` passed in a rollback-only transaction: all 64 authenticated RPCs and 19 user-owned tables received per-object results; owner-A rows stayed unchanged, foreign references were rejected, and no synthetic Auth users remained afterward. Production remains untouched. The matrix closes the former mandatory gap; Vercel Firewall and the remaining Phase 16-B review/release items still require disposition, so do not call the phase complete or deploy. Details: [`docs/SECURITY_REVIEW.md`](SECURITY_REVIEW.md).

---

### PHASE 16-C — Production release (owner-led; the agent prepares and verifies)

**PR title:** "Phase 16-C: production release preparation". Most steps are OWNER ACTIONS; the agent writes the instructions, scripts and checks, and performs database steps on the production project ONLY if the owner explicitly names the production project ref in the task and allows connector access to it (then R3 applies to that project: same tools, `create_migration` allowed only for applying the already-reviewed repo migrations in order).

**Owner actions (the agent must write a step-by-step Persian guide for each, with screenshots described in words):**

1. Create a SEPARATE production Supabase project (Frankfurt; Data API on; auto-grant OFF; auto-RLS ON; strong DB password stored safely).
2. Apply all migrations in order to production (consolidated script + CLI alternative), then run the verification queries and the full SQL test suite there (rolled back) and the inventory.
3. Supabase Auth settings for production: Site URL and Redirect URLs (final domain), "Confirm email" ON, minimum password length 8, custom SMTP with a domain the owner owns (provider account, DNS records SPF/DKIM/DMARC), email templates in Persian, "Require current password when updating" ON.
4. Vercel: production environment variables point to the production project (URL origin only, publishable key); Preview environment variables keep pointing to the development project; custom domain; confirm `NEXT_PUBLIC_SITE_URL` (HTTPS).
5. Admin panel decision: unless the owner defines it, `/admin` is NOT built: remove it from the navigation and make the route return 404 for everyone (document). Never give any role access to other users' financial rows.
6. Backups: document the Supabase plan's actual backup capabilities (verify in the dashboard; do not assume), and give the owner a manual export procedure and schedule.
7. Monitoring: Vercel logs guidance; optional error monitoring only if the owner opens an account (OWNER DECISION).
8. Legal pages (privacy policy, terms) are an owner/legal matter: list them as a launch checklist item; do not write legal text as if it were legal advice.

**Agent deliverables:** `docs/RELEASE.md` (launch checklist, smoke-test script in Persian for the owner, rollback plan, how to rotate keys, how to apply future migrations safely: staging first, then production), the consolidated migration script and verification queries, final `PROJECT_STATUS.md`, and a last full-suite report.

---

### PHASE 17 — Assets UX and USD equivalents (app only; database changes gated)

**PR title:** "Phase 17: Assets UX and USD equivalents". **Prerequisite:** Phase 12-B and Phase 15 merged. Start from the latest `main`. This phase may change application UI/domain/presentation code and tests only; it must not alter existing assets or any stored amount.

**Non-negotiable money/provider boundary**

1. IRT/Toman remains the stored and primary value. USD is derived only for display, never saved. Use exactly one exchange quote for every row, card, subtotal and total: `nerkhsanj:dollar`, Toman per USD. Reject missing, malformed, zero, negative, stale, or failed quotes. Use Phase 15's 120-second Nerkhsanj freshness threshold and preserve its source/fetch timestamps; do not substitute another quote or a fabricated fallback.
2. Use bigint/exact decimal and `Money`; convert Toman to USD cents with `half_up` rounding. No `number`, floating point, `parseFloat`, or `toFixed` in calculations. Only positive values get an approximate USD line. Show which dollar quote and time were used. Hide USD and clearly report unavailability when the quote is stale or errored.
3. Never change existing assets, including the sample asset named "دلار". Do not alter database/schema/RPCs, run SQL, or use database connectors in this phase. Crypto market-symbol persistence is disabled until explicit owner approval for a separate additive migration; crypto can be created only as a manual asset with category `crypto`, and the UI must say that no live rate is connected.

**Tasks**

- Redesign the "افزودن دارایی جدید" dialog as a searchable combobox sourced from the already-supported `ASSET_MARKET_SYMBOLS`/provider quote catalog: currencies; gold and coins; silver; and BTC, ETH, USDT. Search matches Persian names and English symbols, normalizes ی/ي, ک/ك, Persian/Arabic/Latin digits, whitespace and half-spaces. Include a permanent manual/no-rate option for property, vehicles, stocks and other unsupported instruments; only manual assets ask the user for name/category/unit. For linked Nerkhsanj choices, fill name/category and conventional unit automatically. Keep crypto choices in the picker as manually priced `crypto` entries and explicitly state they are not live-linked while the migration is gated.
- On an available fresh quote, multiply exact quantity by price with `mulDecimal`, prefill the editable IRT initial value, and always require the user to confirm the value/date before saving. Require quantity when selecting a rate. If the quote is unavailable/stale, show why and allow manual value entry. Fields: quantity, current value, optional cost basis (label "مبلغ خرید"), Tehran-today valuation date, note; unit is editable only for manual entries. Preserve the existing idempotency-key lifecycle per R6.6.
- Use existing `create_asset` to atomically create the asset and initial valuation; then call `set_asset_market_symbol` for supported Nerkhsanj symbols. If symbol linking fails, keep the successfully created asset and explain it can be linked later from its menu. Do not send crypto symbols to the current Nerkhsanj-only RPC. The dialog has a fixed submit footer, contained scrolling, a suitable desktop width and mobile bottom-sheet behavior; loading/error/pending states are explicit.
- Add a cookie-backed, default-on "نمایش معادل دلاری" toggle. Show exact approximate USD beneath primary Toman values in the asset rows and applicable summary cards/form; display a consistent conversion note. Keep the historical trend chart in Toman. The display toggle changes no stored data.
- Rework the asset list: clean rows with name/category, quantity/unit, prominent registered IRT value, derived USD, share bar, and gain/loss against purchase amount (show "—" at zero cost, with an accessible explanation). Put register-value, edit, market-link/change, and archive actions in each asset's opaque overflow menu. For linked assets, separate saved value from live market value, show quote/time and require explicit confirmation to record a market-based value.
- Separate account cash from the non-cash asset list as a fixed "وجه نقد (از حساب‌ها)" card linking to `/accounts`; it has no growth bar/ranking. Best performance considers only non-cash assets with positive purchase cost; otherwise show the specified empty explanation. Remove the static follow-assets CTA; move the no-live-price/no-advice disclaimer to the page footer. In the reference board, show announcement and receipt times once in the header, not repeated per row, and keep the نرخ‌سنج credit.
- Respect RTL/logical utilities, both themes, Persian digits, 375px without horizontal overflow, >=40px touch targets, opaque popovers/dialogs, and Loading/Empty/Error states. Do not truncate money. Keep `/assets` within its current authenticated/data boundaries.

**Database follow-up is not part of this phase.** Once the owner explicitly authorizes it, prepare additive SQL and rollback for the three Nobitex asset symbols (`nobitex:btc-rls`, `nobitex:eth-rls`, `nobitex:usdt-rls`) and consider whether `create_asset` needs an optional market-symbol parameter to make creation/linking atomic. Before applying any migration, show the complete SQL and rollback, confirm the Dara Development target, and run only the explicitly approved rollback-only verification suite. Until then, do not create, dry-run, or apply database SQL.

**Tests**

- Exact quantity × quote and USD conversion, half-up boundaries, very large bigint amounts, invalid/nonpositive/stale/error dollar quotes, consistent dollar rate across rows/cards/totals, no float use, and a cookie test for the default-on visibility toggle.
- Search normalization and matching by Persian name/English ticker; correct auto-filled category/unit/provider; manual and crypto-manual behavior; missing/stale quote handling; explicit confirm; create-success/link-failure preservation; create dialog idempotency, loading/error and mobile footer behavior.
- Asset row menu and market-value confirmation; cash separation and `/accounts` link; best-performance excludes cash/zero cost; grouped reference-board timestamps; E2E and axe in both themes. Run lint, typecheck, build and the complete unit suite once at the end.

**Manual checklist (expected values):** enter quantity `2.5` for linked USD at a fresh `287500` Toman/USD quote: the editable initial value must be `718750` Toman and its derived display `≈ 2.50 USD`; no asset is saved until submit. Change the value to `800000`: Toman remains primary and USD shows `≈ 2.78` after half-up cent rounding. At a zero/stale/error dollar quote, the USD line is hidden and "نرخ دلار در دسترس نیست" appears without a fallback. Toggle USD display, refresh and confirm the choice persists. Create a manual car/property and a manual BTC asset; neither claims a live link. Verify cash is a separate `/accounts` card and does not appear in best performance; inspect overflow actions and mobile 375px in both themes.

---

## 5. Explicitly NOT scheduled (do not build; they need owner decisions or belong after v1)

Budgeting (no definition exists), "exclude from reports" flag for debt payments, multi-currency accounts and transfers, automatic interest calculation on debts, buying/selling assets from accounts, goal contributions that move account money, shared expenses, achievements, Telegram/email/push notifications, economic news, Fear & Greed index, blockchain connections (read-only public address only, future), AI financial assistant, admin tooling that reads user data.
