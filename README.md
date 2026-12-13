# Dara

Dara is a Persian-first, RTL personal finance web app. The repository contains the Phase 0 setup, Phase 1 design system, Phase 2 app shell, Phase 3 mock-only dashboard, transaction history, and accounts views, plus Phase 4-A mock-only reports, savings goals, and installment plans, Phase 4-B mock-only assets, portfolio, debts, and profile pages, and the pure Phase 5-A bigint money core and ledger logic.

## Stack

Next.js App Router, React, strict TypeScript, Tailwind CSS v4, shadcn/ui, Radix UI, next-themes, Vazirmatn, Zod, React Hook Form, Recharts, Sonner, date-fns-jalali, Vitest, fast-check, Playwright, ESLint, and Prettier. Deployment is planned for Vercel. A Supabase Phase 6-B core schema is applied and versioned, but the application still uses mock repositories: there is no app authentication, database connection, or persistence.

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

The app shell wraps the product routes in the `(app)` route group. `/` redirects to `/dashboard` until authentication gates it in Phase 7. The mobile menu, active navigation state, topbar, and shared loading/error states are part of the shell. Dashboard, transactions, and accounts were implemented in Phase 3 against mock repositories; reports, goals, and installments are implemented in Phase 4-A against mock repositories, while remaining product UI is scheduled for later phases.

- `src/app/(app)/layout.tsx` — shared app shell layout and route-group boundary.
- `src/components/layout` — sidebar, topbar, responsive shell, and shared placeholder page.
- `src/config/navigation.ts` — single source for sidebar labels, URLs, icons, and order.
- `src/lib/mock/current-user.ts` — clearly marked placeholder user identity, to be replaced in Phase 7.
- `src/app/(app)/loading.tsx` and `error.tsx` — shell loading and recovery states; `src/app/not-found.tsx` — Persian 404.

Search, notifications, logout, and create/transfer submissions are UI-only. Phase 3 calculations and filters operate on invented in-memory sample data; there is no real financial data, authentication, database connection, or persistence.

### Mock data layer

Accounts, categories, and transactions are read through domain repository interfaces backed by in-memory mock implementations. Selectors calculate IRT integer totals, exclude void entries, and treat transfers separately from income and expenses. Replace the mock repositories with the planned Supabase implementation in Phase 8; Phase 3 forms deliberately do not persist.

### Phase 4-B mock data

`/assets`, `/portfolio`, `/debts`, and `/profile` read through feature repositories backed by invented in-memory examples. Asset cash is reconciled from the existing account and transaction selectors; other asset values, portfolio trades and price history, debt/receivable records, and profile details are illustrative samples, not live market data. Selector calculations use integer IRT values and keep rounding to display/distribution allocation. Creation, payment, and profile forms validate and show «نمایشی: ذخیره نشد» without saving, changing account balances, or mutating the sample ledger. Theme choice uses the existing theme provider; email, language, and currency remain read-only, and security/account deletion controls are disabled until authentication is implemented.

Debt and receivable semantics are provisional pending product-owner approval: one IRT principal, direction, due date, optional note, and dated payments; the remaining amount is principal less payments, with status determined against an explicit `today`. No interest or account balance effects are included. See `PROJECT_STATUS.md` for current assumptions and limits. The UI remains mock-only; Phase 6-B introduces a database schema but not app persistence or authentication.

### Phase 4-A mock data

`/reports`, `/goals`, and `/installments` read through feature repository interfaces backed only by deterministic in-memory sample data. Domain selectors calculate report periods, goal progress and contribution summaries, installment schedules, and partial/full payment validation. Forms are preview-only: they validate and show a Persian notice such as «نمایشی: ذخیره نشد» but never mutate the sample records, account balances, or transaction ledger. Sample insight copy is explicitly illustrative and is not financial advice. This phase introduces no database connection, authentication, server mutation, or persistence; empty, loading, and shared route error states are presentation states over the mock repositories.

Transactions include deterministic sample coverage for the twelve recent Jalali months; account totals reconcile against the existing mock ledger. Monetary values remain integer IRT amounts; percentages stay precise in selectors and are rounded only for display, and money display helpers preserve complete values with bidi-safe formatting.

### Phase 5-A money core and ledger

`src/lib/money` provides bigint minor-unit money values, a currency registry (IRT, USD, EUR, AED, USDT, BTC, ETH), exact operations, allocation, basis-point percentages, decimal parsing, serialization, checked display conversion, and explicit rational exchange rates. `src/lib/ledger` provides pure account-balance, transfer validation, void/amend, per-currency period totals, category breakdown, Jalali monthly series, and savings-rate logic. Account, transaction, report, and dashboard-facing selectors adapt existing number-based IRT fixtures into the core and preserve characterized screen outputs. The only newly added dependency is the dev-only `fast-check` package for algebraic property tests.

Phase 5-B completes the bigint goal, installment, debt, asset, and portfolio domain logic and moves report savings-rate and expense-breakdown display logic to integer basis points. Installment plan and item badges use canonical statuses; largest-remainder legends sum to exactly 100.00%. Debt payments remain preview-only and do not affect account balances; asset, portfolio, and market examples remain labeled as sample data, with no live prices. See `docs/MONEY.md` for money and ledger details.

### Phase 6-B Supabase core schema

Dara's Supabase project has the additive core migration set for `profiles`, `accounts`, `categories`, and `transactions`, plus owner-scoped ledger RPCs, forced RLS, and explicit grants. The migrations and rollback SQL tests are versioned in `supabase/`; see [`supabase/README.md`](supabase/README.md) for the recorded migration-version mapping and detailed security/data invariants. Amounts are exact integer minor units in PostgreSQL `numeric` and cross the RPC boundary as decimal `TEXT`; balances are derived from active ledger rows; categories are per-user copies of defaults, and income/expense categories are optional. There are no direct transaction delete rights.

This is database groundwork only. Phase 7 auth and Phase 8 application integration remain deferred: no client code changed, no credentials are used by the app, and all screens continue to read mock data. The recorded remote checks found healthy project services and empty core tables after rollback tests. See `PROJECT_STATUS.md` for the precise verification state and unfinished release checks.

## Structure

- `src/app` — App Router layouts, styles, and routes.
- `src/components/ui` — shadcn-style primitives (form controls, overlays, cards, and more).
- `src/components/dara` — reusable Dara presentation components and the design-system showcase.
- `src/components/layout` — shared app shell; unimplemented routes retain placeholder page components.
- `src/features` — feature domains, repositories, UI, and checked legacy adapters for the bigint ledger.
- `src/lib/format` — Persian number, Toman, and Jalali date display helpers.
- `src/lib/money` and `src/lib/ledger` — pure bigint financial primitives and ledger/domain logic.
- `tests/unit` and `tests/e2e` — Vitest/fast-check and Playwright tests.
- `supabase/migrations` and `supabase/tests` — applied Phase 6-B core schema and rollback-only SQL tests; `supabase/README.md` maps them to the remote migration ledger.
- `docs/PRODUCT.md` — source product specification; `PROJECT_STATUS.md` tracks implementation status.
- `design/references` — supplied brand board and UI reference screenshots.

## Modal calendar interaction and verification (2026-12-07)

The transaction, goal, installment, and quick-pay date fields share a Jalali picker. The desktop popup participates in Radix dismissable/focus behavior; mobile uses a bottom Sheet at the documented breakpoints. Dates remain ISO Gregorian date-only form values and display as Jalali. The week grid starts Saturday, uses equal day cells, follows RTL month navigation, and renders visible numerals in Persian. Goal end dates are constrained to at least one day after the start; other date fields allow past dates.

Phase 4-B validation: local lint, typecheck, unit tests (17 files / 97 tests), and build passed. CI run [49122769733](https://github.com/0xTahaX/Dara-/actions/runs/49122769733) passed both verify and E2E; all 14 browser tests passed, including four 375px route smoke checks. Local Playwright could not launch because Chromium was unavailable in the sandbox.

Earlier validation: CI run [49106837446](https://github.com/0xTahaX/Dara-/actions/runs/49106837446) passed both verify and E2E; all 10 browser tests passed. The local Chromium installation attempt failed because the browser CDN was unreachable, so browser verification is performed in CI.
