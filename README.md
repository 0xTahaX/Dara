# Dara

Dara is a Persian-first, RTL personal finance web app. Accounts, categories, transactions, dashboard ledger widgets, and the `/reports` financial summaries use authenticated Supabase access. The goals card on `/reports` remains explicitly marked as sample data. Goals, installments, debts, assets, portfolio, notes, and notifications remain mock-backed in the application. Phase 9-A adds a database-only installment schema and RPC boundary; the `/installments` UI and repositories are not integrated and remain preview-only. The app also includes Supabase Auth and the bigint money/ledger core.

## Stack

Next.js App Router, React, strict TypeScript, Tailwind CSS v4, shadcn/ui, Radix UI, next-themes, Vazirmatn, Zod, React Hook Form, Recharts, Sonner, date-fns-jalali, Supabase Auth via `@supabase/ssr` and `@supabase/supabase-js`, Vitest, fast-check, Playwright, ESLint, and Prettier. Deployment targets Vercel. Phase 7 adds email/password authentication and the user's own profile; Phase 8-A connects only ledger accounts, categories, transactions and their dashboard summaries.

## Run locally

```sh
pnpm install
pnpm dev
```

## Scripts

- `pnpm dev` — start the development server.
- `pnpm build` / `pnpm start` — create and serve a production build.
- `pnpm lint` — run ESLint.
- `pnpm typecheck` — run TypeScript without emitting files.
- `pnpm test` — run unit tests with Vitest.
- `pnpm test:e2e` — run Playwright browser tests (install Chromium and system dependencies first with `pnpm exec playwright install --with-deps chromium`).
- `pnpm format` — format repository files with Prettier.

## Design system

Design tokens live in `src/app/globals.css` as Tailwind v4 theme variables and CSS variables for both dark and light themes. `next-themes` persists the selected class-based theme; dark is the default. Base shadcn-style primitives live in `src/components/ui`, reusable Dara components live in `src/components/dara`, and display-only Persian/Jalali formatters live in `src/lib/format`. `JalaliDatePicker`, `JalaliDateRangePicker`, and `MoneyInput` are in `src/components/dara`; their pure helpers live in `src/lib/format`. Date pickers display Jalali dates but accept and emit date-only ISO Gregorian strings (`YYYY-MM-DD`); never store Jalali-formatted display values in forms or records. The Jalali calendar grid is built with the installed `date-fns-jalali` package because `react-day-picker` is not installed. Visit `/design-system` to try the controls and review the showcase; remove or protect this route before production.

## App shell

The app shell wraps product routes in the `(app)` route group. `/` routes authenticated users to `/dashboard` and signed-out users to `/login`; protected routes validate the Supabase user server-side. The mobile menu, active navigation state, topbar, and shared loading/error states are part of the shell. Accounts, categories and transactions use Phase 8-A server repositories; selected dashboard widgets derive from the ledger. Reports, goals, installments, debts, assets, portfolio, notes and notifications remain sample data.

- `src/app/(app)/layout.tsx` — shared app shell layout and route-group boundary.
- `src/components/layout` — sidebar, topbar, responsive shell, and shared placeholder page.
- `src/config/navigation.ts` — single source for sidebar labels, URLs, icons, and order.
- `src/lib/auth` and `src/lib/supabase` — server-validated identity, safe redirect rules, schemas, error mapping, and SSR cookie/session helpers.
- `src/app/(app)/loading.tsx` and `error.tsx` — shell loading and recovery states; `src/app/not-found.tsx` — Persian 404.

Search and notifications remain UI-only. Logout uses Supabase Auth. Account, transaction and transfer submissions use authenticated Server Actions; transaction rows are immutable and can only be voided. `/reports` loads IRT period aggregates, balances and transactions through owner-scoped server repositories; the goals card remains marked `نمونه`. The CI-only auth bypass continues to use deterministic in-memory fixtures.

### Mock data layer

Domain repository interfaces preserve mock fixtures for tests and the CI-only auth bypass. In normal authenticated requests, Phase 8-A uses the owner's SSR Supabase client for accounts, categories and transactions; Server Actions call the approved ledger RPCs. Selectors exclude void entries and keep transfers out of income/expense totals. See [`docs/DATA_ACCESS.md`](docs/DATA_ACCESS.md) for filtering, pagination and IRT limitations.

### Phase 4-B mock data

`/assets`, `/portfolio`, and `/debts` use invented in-memory examples; their values are not live market data. `/profile` reads the authenticated user's own `profiles` row and allows updating only the granted display-name column; email is read-only and password changes use Supabase Auth. Theme choice uses the existing theme provider. Session management and account deletion remain disabled with explanatory notes. Financial example values remain mock-only.

Debt and receivable semantics are provisional pending product-owner approval: one IRT principal, direction, due date, optional note, and dated payments; the remaining amount is principal less payments, with status determined against an explicit `today`. No interest or account balance effects are included. See `PROJECT_STATUS.md` for current assumptions and limits. The UI remains mock-only; Phase 6-B introduces a database schema but not app persistence or authentication.

### Phase 4-A mock data

`/reports`, `/goals`, and `/installments` read through feature repository interfaces backed only by deterministic in-memory sample data. Domain selectors calculate report periods, goal progress and contribution summaries, installment schedules, and partial/full payment validation. Forms are preview-only: they validate and show a Persian notice such as «نمایشی: ذخیره نشد» but never mutate the sample records, account balances, or transaction ledger. Sample insight copy is explicitly illustrative and is not financial advice. This phase introduces no database connection, authentication, server mutation, or persistence; empty, loading, and shared route error states are presentation states over the mock repositories.

Transactions include deterministic sample coverage for the twelve recent Jalali months; account totals reconcile against the existing mock ledger. Monetary values remain integer IRT amounts; percentages stay precise in selectors and are rounded only for display, and money display helpers preserve complete values with bidi-safe formatting.

### Phase 5-A money core and ledger

`src/lib/money` provides bigint minor-unit money values, a currency registry (IRT, USD, EUR, AED, USDT, BTC, ETH), exact operations, allocation, basis-point percentages, decimal parsing, serialization, checked display conversion, and explicit rational exchange rates. `src/lib/ledger` provides pure account-balance, transfer validation, void/amend, per-currency period totals, category breakdown, Jalali monthly series, and savings-rate logic. Account, transaction, report, and dashboard-facing selectors adapt existing number-based IRT fixtures into the core and preserve characterized screen outputs. The only newly added dependency is the dev-only `fast-check` package for algebraic property tests.

Phase 5-B completes the bigint goal, installment, debt, asset, and portfolio domain logic and moves report savings-rate and expense-breakdown display logic to integer basis points. Installment plan and item badges use canonical statuses; largest-remainder legends sum to exactly 100.00%. Debt payments remain preview-only and do not affect account balances; asset, portfolio, and market examples remain labeled as sample data, with no live prices. See `docs/MONEY.md` for money and ledger details.

### Phase 6-B Supabase core schema

Dara's Supabase project has the additive core migration set for `profiles`, `accounts`, `categories`, and `transactions`, plus owner-scoped ledger RPCs, forced RLS, and explicit grants. The migrations and rollback SQL tests are versioned in `supabase/`; see [`supabase/README.md`](supabase/README.md) for the recorded migration-version mapping and detailed security/data invariants. Amounts are exact integer minor units in PostgreSQL `numeric` and cross the RPC boundary as decimal `TEXT`; balances are derived from active ledger rows; categories are per-user copies of defaults, and income/expense categories are optional. There are no direct transaction delete rights.

This is the database foundation for Phase 8-A. No credentials are checked into source. See `PROJECT_STATUS.md` for the precise verification state and unfinished release checks.

### Phase 8-A ledger integration

The owner-scoped accounts/categories/transactions repositories use server-validated Supabase Auth and the already-applied ledger RPCs. IRT account creation, income/expense, transfers, voiding and derived account balances are live; transaction filters are URL-synced and paginated at 25 rows in the server-rendered application. The dashboard uses period-total and account-balance RPCs for its ledger cards. Existing non-ledger widgets keep their individual sample labels. No schema/policy changes or dependencies were added. See [`docs/DATA_ACCESS.md`](docs/DATA_ACCESS.md) for verified contracts, current filter/query constraints, and the owner browser checklist.

### Phase 8-B reports

The `/reports` route reads period totals, balances, and transaction rows through authenticated server repositories. Jalali month-to-date ranges are URL-shareable (`?period=1m|3m|6m|12m`); trend and category analysis use the bigint ledger functions, with a 5,000-row analysis cap and an explicit cap notice. Period totals remain complete database aggregates. The page is IRT-only and flags other currencies; the goals card is the sole remaining sample card on this route. See [`docs/DATA_ACCESS.md`](docs/DATA_ACCESS.md) for exact range semantics, contract-test evidence, scale limits, and the owner checklist. This phase adds no schema, migration, policy, or package changes.

### Phase 9-A installment database (application remains mock-only)

Dara's database now contains normalized installment plans, due rows, linked payments, forced owner-only RLS, restricted grants, and authenticated RPCs for create/pay/void/cancel/edit/read. Real prepayments and payments pair one expense transaction with one payment atomically; balances and statuses follow the reviewed ledger contract. The `/installments` route, quick-pay forms, repositories, and browser flows were **not** connected: every application surface remains preview-only. SQL tests run with synthetic Auth users inside transactions ending in `ROLLBACK`; see [`supabase/README.md`](supabase/README.md) for remote migration versions, per-file results and the future Phase 9-B RPC contract. No application code or UI changed in Phase 9-A.

## Structure

- `src/app` — App Router layouts, styles, and routes.
- `src/components/ui` — shadcn-style primitives (form controls, overlays, cards, and more).
- `src/components/dara` — reusable Dara presentation components and the design-system showcase.
- `src/components/layout` — shared app shell; unimplemented routes retain placeholder page components.
- `src/features` — feature domains, repositories, UI, and checked legacy adapters for the bigint ledger.
- `src/lib/format` — Persian number, Toman, and Jalali date display helpers.
- `src/lib/money` and `src/lib/ledger` — pure bigint financial primitives and ledger/domain logic.
- `tests/unit` and `tests/e2e` — Vitest/fast-check and Playwright tests.
- `supabase/migrations` and `supabase/tests` — applied Phase 6-B core plus Phase 9-A installment schema/RPCs and rollback-only SQL tests; `supabase/README.md` maps exact repository filenames to remote migration versions.
- `docs/PRODUCT.md` — source product specification; `PROJECT_STATUS.md` tracks implementation status.
- `design/references` — supplied brand board and UI reference screenshots.

## Modal calendar interaction and verification (2026-12-07)

The transaction, goal, installment, and quick-pay date fields share a Jalali picker. The desktop popup participates in Radix dismissable/focus behavior; mobile uses a bottom Sheet at the documented breakpoints. Dates remain ISO Gregorian date-only form values and display as Jalali. The week grid starts Saturday, uses equal day cells, follows RTL month navigation, and renders visible numerals in Persian. Goal end dates are constrained to at least one day after the start; other date fields allow past dates.

Phase 4-B validation: local lint, typecheck, unit tests (17 files / 97 tests), and build passed. CI run [49122769733](https://github.com/0xTahaX/Dara-/actions/runs/49122769733) passed both verify and E2E; all 14 browser tests passed, including four 375px route smoke checks. Local Playwright could not launch because Chromium was unavailable in the sandbox.

Earlier validation: CI run [49106837446](https://github.com/0xTahaX/Dara-/actions/runs/49106837446) passed both verify and E2E; all 10 browser tests passed. The local Chromium installation attempt failed because the browser CDN was unreachable, so browser verification is performed in CI.

### Phase 7 authentication

Supabase Auth uses email/password with `@supabase/ssr` 0.12.7 and `@supabase/supabase-js` 2.120.0. Configure the following public values in the local environment; the publishable key is preferred, with the legacy anon key accepted as fallback. Never add a service-role key.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
# Optional legacy fallback:
NEXT_PUBLIC_SUPABASE_ANON_KEY=
# Canonical HTTPS origin used for confirmation and recovery callbacks:
NEXT_PUBLIC_SITE_URL=https://your-app.example
```

Set the matching callback paths `/auth/callback` in the owner-managed Supabase Auth URL allow-list and supply the SMTP/domain configuration before enabling email confirmation. This repository does not change those owner settings. Without the Supabase URL and public key, the app builds and auth screens explain that authentication is not configured; protected routes treat the visitor as signed out.

Signup supports both Supabase confirmation modes: with confirmation enabled, users see a check-email state and enter through the PKCE callback after confirming; with confirmation disabled, the newly created session enters the app immediately. Forgot/reset-password uses the same code-exchange callback and does not put access tokens in URLs. Login errors are deliberately generic. Passwords require at least eight characters and cannot equal the email. See [`docs/AUTH.md`](docs/AUTH.md) for flows, redirect constraints, provider error mapping, and the Phase 12 checklist.

The E2E fake identity is strictly test-only: CI sets `E2E_AUTH_BYPASS=true` at build and browser-server startup, and runtime code also requires `VERCEL` to be absent. The separate `test:e2e:auth` project runs with bypass disabled and no Supabase configuration. Do not set the bypass in local or deployed environments; it is intentionally absent from `.env.example`.
