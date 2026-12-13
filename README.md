# Dara

Dara is a Persian-first, RTL personal finance web app. The repository contains the Phase 0 setup, Phase 1 design system, Phase 2 app shell, Phase 3 mock-only dashboard, transaction history, and accounts views, plus Phase 4-A mock-only reports, savings goals, and installment plans, Phase 4-B mock-only assets, portfolio, debts, and profile pages, and the pure Phase 5-A bigint money core and ledger logic.

## Stack

Next.js App Router, React, strict TypeScript, Tailwind CSS v4, shadcn/ui, Radix UI, next-themes, Vazirmatn, Zod, React Hook Form, Recharts, Sonner, date-fns-jalali, Vitest, fast-check, Playwright, ESLint, and Prettier. Deployment is planned for Vercel; the Phase 3 finance pages use mock data only, with no database, authentication, or persistence.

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

Search, notifications, logout, and create/transfer submissions are UI-only. Phase 3 calculations and filters operate on invented in-memory sample data; there is no real financial data, authentication, database, or persistence.

### Mock data layer

Accounts, categories, and transactions are read through domain repository interfaces backed by in-memory mock implementations. Selectors calculate IRT integer totals, exclude void entries, and treat transfers separately from income and expenses. Replace the mock repositories with the planned Supabase implementation in Phase 8; Phase 3 forms deliberately do not persist.

### Phase 4-B mock data

`/assets`, `/portfolio`, `/debts`, and `/profile` read through domain repositories backed by invented in-memory examples. Asset cash is reconciled from the existing account and transaction selectors; other asset values, portfolio trades and price history, debt/receivable records, and profile details are illustrative samples, not live market data. Selector calculations use integer IRT values and keep rounding to display/distribution allocation. Creation, payment, and profile forms validate and show «نمایشی: ذخیره نشد» without saving, changing account balances, or mutating the sample ledger. Theme choice uses the existing theme provider; email, language, and currency remain read-only, and security/account deletion controls are disabled until authentication is implemented.

Debt and receivable semantics are provisional pending product-owner approval: one IRT principal, direction, due date, optional note, and dated payments; the remaining amount is principal less payments, with status determined against an explicit `today`. No interest or account balance effects are included. See `PROJECT_STATUS.md` for the current assumptions and limits. This phase adds no backend, database, authentication, market feed, persistence, or dependency.

### Phase 4-A mock data

`/reports`, `/goals`, and `/installments` read through feature repository interfaces backed only by deterministic in-memory sample data. Domain selectors calculate report periods, goal progress and contribution summaries, installment schedules, and partial/full payment validation. Forms are preview-only: they validate and show a Persian notice such as «نمایشی: ذخیره نشد» but never mutate the sample records, account balances, or transaction ledger. Sample insight copy is explicitly illustrative and is not financial advice. This phase introduces no database, authentication, server mutation, or persistence; empty, loading, and shared route error states are presentation states over the mock repositories.

Transactions include deterministic sample coverage for the twelve recent Jalali months; account totals reconcile against the existing mock ledger. Monetary values remain integer IRT amounts; percentages stay precise in selectors and are rounded only for display, and money display helpers preserve complete values with bidi-safe formatting.

### Phase 5-A money core and ledger

`src/lib/money` provides bigint minor-unit money values, a currency registry (IRT, USD, EUR, AED, USDT, BTC, ETH), exact operations, allocation, basis-point percentages, decimal parsing, serialization, checked display conversion, and explicit rational exchange rates. `src/lib/ledger` provides pure account-balance, transfer validation, void/amend, per-currency period totals, category breakdown, Jalali monthly series, and savings-rate logic. Account, transaction, report, and dashboard-facing selectors adapt the existing number-based IRT fixtures into the core and preserve the characterized screen outputs. The only newly added dependency is the dev-only `fast-check` package for algebraic property tests.

This phase has no database, authentication, market feed, pages, or visual redesign. Phase 5-B completes the remaining goal, installment, debt, asset, and portfolio financial domain migrations, and moves report savings-rate and expense-breakdown display logic to integer basis points. Installment plan and item badges now use canonical statuses; largest-remainder legends sum to exactly 100.00%. Debt payments remain preview-only and do not affect account balances, pending owner approval of the assumptions in `PROJECT_STATUS.md`; ledger connection is deferred to Phase 8. The asset, portfolio, and market examples remain labeled as sample data, with no live prices. See `docs/MONEY.md` for use, rounding, exchange-rate, serialization, and database-scale guidance; follow the rule in `AGENTS.md` for all future financial math.

## Structure

- `src/app` — App Router layouts, styles, and routes.
- `src/components/ui` — shadcn-style primitives (form controls, overlays, cards, and more).
- `src/components/dara` — reusable Dara presentation components and the design-system showcase.
- `src/components/layout` — shared app shell; unimplemented routes retain placeholder page components.
- `src/features` — feature domains, repositories, UI, and checked legacy adapters for the bigint ledger.
- `src/lib/format` — Persian number, Toman, and Jalali date display helpers.
- `src/lib/money` and `src/lib/ledger` — pure bigint financial primitives and ledger/domain logic.
- `tests/unit` and `tests/e2e` — Vitest/fast-check and Playwright tests.
- `docs/PRODUCT.md` — source product specification; `PROJECT_STATUS.md` tracks implementation status.
- `design/references` — supplied brand board and UI reference screenshots.

## Modal calendar interaction and verification (2026-12-07)

The date fields in the transaction, goal, installment, and quick-pay dialogs share one Jalali picker. The desktop popup is registered as a Radix dismissable/focus branch with pointer input enabled, so it can be used without dismissing the surrounding form. The mobile touch regression also exposed an RTL centering bug in `DialogContent`: logical `start-1/2` positioning was combined with a physical negative X translation, placing the modal outside the viewport. It now centers with physical `left-1/2`, and the phone E2E asserts the modal fits before tapping the picker. Dates remain ISO Gregorian `YYYY-MM-DD` form values and display as Jalali dates; these changes do not alter the app's integer-toman currency model or introduce persistence.

The week grid starts Saturday, day and blank cells are equal 40px squares, the month navigation follows RTL, and all visible calendar/year/range numerals are Persian (Jalali years have no grouping separators). Single-date pickers use a bottom Sheet below 768px; range pickers use one below 1024px. Goal end dates are the only date field constrained relative to another date (at least one day after the goal start); transaction, goal start, installment start, and quick-pay dates allow past dates.

Phase 4-B validation: local `pnpm lint`, `pnpm typecheck`, `pnpm test` (17 files / 97 tests), and `pnpm build` passed. Local Playwright could not launch because the sandbox lacks the Chromium executable. CI run [49122769733](https://github.com/0xTahaX/Dara-/actions/runs/49122769733) passed both verify and E2E; all 14 browser tests passed, including the four 375px route smoke checks. The uploaded artifact is `calendar-e2e-49122769733-1`. Debt assumptions are provisional pending owner approval as detailed in `PROJECT_STATUS.md`.

Validation: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test` (12 files / 74 tests), and `corepack pnpm build` passed. CI run [49106837446](https://github.com/0xTahaX/Dara-/actions/runs/49106837446) passed both the independent `verify` and Playwright `e2e` jobs; all 10 browser tests passed, including desktop, mobile viewport, RTL dialog bounds, and touch date selection. CI uploaded the screenshot and HTML-report artifact as `calendar-e2e-49106837446-1`. Local Chromium installation remains blocked in this sandbox because Debian package mirrors are unreachable and TLS to `cdn.playwright.dev` resets, so browser verification is performed by CI rather than locally.
