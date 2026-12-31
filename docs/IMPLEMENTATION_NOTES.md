# Dara implementation notes

> Detailed implementation history moved from the repository README so the project overview stays short. For current verification status, see [`../PROJECT_STATUS.md`](../PROJECT_STATUS.md).

Dara is a Persian-first, RTL personal finance web app. Accounts, categories, transactions, reports, installments, goals, debts, assets, portfolio, notes, and reminders use authenticated Supabase repositories through the signed-in SSR session, with deterministic mocks reserved for tests and the guarded CI bypass. Goal contributions and asset valuations remain standalone records and do not change account balances or the ledger. The app also includes Supabase Auth, server-fetched market quotes, global record search, and the bigint money/ledger core.

## Stack

Next.js App Router, React, strict TypeScript, Tailwind CSS v4, shadcn/ui, Radix UI, next-themes, Vazirmatn, Zod, React Hook Form, Recharts, Sonner, date-fns-jalali, Supabase Auth via `@supabase/ssr` and `@supabase/supabase-js`, Vitest, fast-check, Playwright, ESLint, and Prettier. Deployment targets Vercel. Phase 7 adds email/password authentication and the user's own profile; Phase 8 connects ledger accounts, categories, transactions, reports, and dashboard summaries; Phase 9-B connects installments; Phase 10-B connects goals through the existing Phase 10-A RPCs.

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

The app shell wraps product routes in the `(app)` route group. `/` routes authenticated users to `/dashboard` and signed-out users to `/login`; protected routes validate the Supabase user server-side. The mobile menu, active navigation state, global search/quick transaction action, topbar, and shared loading/error states are part of the shell. Dashboard ledger widgets, goal summaries, and due reminders derive from owner-scoped live sources.

- `src/app/(app)/layout.tsx` — shared app shell layout and route-group boundary.
- `src/components/layout` — sidebar, topbar, responsive shell, and shared placeholder page.
- `src/config/navigation.ts` — single source for sidebar labels, URLs, icons, and order.
- `src/lib/auth` and `src/lib/supabase` — server-validated identity, safe redirect rules, schemas, error mapping, and SSR cookie/session helpers.
- `src/app/(app)/loading.tsx` and `error.tsx` — shell loading and recovery states; `src/app/not-found.tsx` — Persian 404.

Global search queries owner-scoped repository read models on explicit submit; the dashboard surfaces the next unread due reminders, while the notes page remains the full reminder center. Transaction CSV export is limited to the currently visible page and neutralizes spreadsheet-formula prefixes. Logout uses Supabase Auth. Account, transaction, transfer, installment, goal, debt, asset, portfolio, and note submissions use authenticated Server Actions; ledger-linked events use paired RPCs where required. The CI-only auth bypass continues to use deterministic in-memory fixtures and does not verify real sign-in.

### Mock data layer

Domain repository interfaces preserve mock fixtures for tests and the CI-only auth bypass. In normal authenticated requests, the owner's SSR Supabase client backs accounts, categories, transactions, reports, installments, goals, debts, assets, portfolio, notes, and reminders through their approved RPCs/column reads. Selectors exclude void entries and keep transfers out of income/expense totals. See [`docs/DATA_ACCESS.md`](DATA_ACCESS.md) for contracts, scale limits, and the owner checklist.

### Phase 4-B mock data

`/assets` and `/portfolio` use the signed-in user's owner-scoped repositories in normal requests; persisted asset valuations and trades are not automatically sourced from market prices. Live market quotes are transient reference data, and mock repositories are used only in tests/CI auth bypass. `/debts` also uses the signed-in user's owner-scoped RPCs. Debt creation and manual charges do not move account money; actual debt payments/receipts create linked expense/income transactions, and dedicated void reverses both records. `/profile` reads the authenticated user's own `profiles` row and allows updating only the granted display-name column; email is read-only and password changes use Supabase Auth. Theme choice uses the existing theme provider. Session management and account deletion remain disabled with explanatory notes.

Debt rules are no longer provisional for this phase: IRT principal, `i_owe|owed_to_me` direction, optional due date, manually entered positive `interest|fee|adjustment` charges, remaining = principal + active charges − active payments, and paired account-linked payments/voids. Reminders are stored only; no automatic interest or reminder scheduler exists. See `docs/DATA_ACCESS.md` and `docs/MONEY.md` for current RPC, error, security, and owner-verification details.

### Phase 4-A mock data

Historically, `/reports`, `/goals`, and `/installments` began on deterministic sample repositories. Reports were connected in Phase 8-B, installments in Phase 9-B, and goals in Phase 10-B; mock fixtures remain confined to tests and the guarded CI bypass. Pure selectors continue to calculate estimates and display summaries, while RPC-provided goal progress, remaining amount, and completion remain authoritative.

Transactions include deterministic sample coverage for the twelve recent Jalali months; account totals reconcile against the existing mock ledger. Monetary values remain integer IRT amounts; percentages stay precise in selectors and are rounded only for display, and money display helpers preserve complete values with bidi-safe formatting.

### Phase 5-A money core and ledger

`src/lib/money` provides bigint minor-unit money values, a currency registry (IRT, USD, EUR, AED, USDT, BTC, ETH), exact operations, allocation, basis-point percentages, decimal parsing, serialization, checked display conversion, and explicit rational exchange rates. `src/lib/ledger` provides pure account-balance, transfer validation, void/amend, per-currency period totals, category breakdown, Jalali monthly series, and savings-rate logic. Account, transaction, report, and dashboard-facing selectors adapt existing number-based IRT fixtures into the core and preserve characterized screen outputs. The only newly added dependency is the dev-only `fast-check` package for algebraic property tests.

Phase 5-B originally completed the bigint goal, installment, debt, asset, and portfolio domains and moved report savings-rate and expense-breakdown display logic to integer basis points. Its note that debt payments were preview-only is historical and superseded by Phase 11-B's authenticated account-linked RPC workflow. Asset and portfolio values/history remain sample or manually recorded data; separate Phase 15 reference boards now show server-fetched provider quotes without changing saved values. See `docs/MONEY.md` and `docs/MARKET_DATA.md` for the money and provider contracts.

### Phase 6-B Supabase core schema

Dara's Supabase project has the additive core migration set for `profiles`, `accounts`, `categories`, and `transactions`, plus owner-scoped ledger RPCs, forced RLS, and explicit grants. The migrations and rollback SQL tests are versioned in `supabase/`; see [`supabase/README.md`](../supabase/README.md) for the recorded migration-version mapping and detailed security/data invariants. Amounts are exact integer minor units in PostgreSQL `numeric` and cross the RPC boundary as decimal `TEXT`; balances are derived from active ledger rows; categories are per-user copies of defaults, and income/expense categories are optional. There are no direct transaction delete rights.

This is the database foundation for Phase 8-A. No credentials are checked into source. See `PROJECT_STATUS.md` for the precise verification state and unfinished release checks.

### Phase 8-A ledger integration

The owner-scoped accounts/categories/transactions repositories use server-validated Supabase Auth and the already-applied ledger RPCs. IRT account creation, income/expense, transfers, voiding and derived account balances are live; transaction filters are URL-synced and paginated at 25 rows in the server-rendered application. The dashboard uses period-total and account-balance RPCs for its ledger cards. Existing non-ledger widgets keep their individual sample labels. No schema/policy changes or dependencies were added. See [`docs/DATA_ACCESS.md`](DATA_ACCESS.md) for verified contracts, current filter/query constraints, and the owner browser checklist.

### Phase 8-B reports

The `/reports` route reads period totals, balances, and transaction rows through authenticated server repositories. Jalali month-to-date ranges are URL-shareable (`?period=1m|3m|6m|12m`); trend and category analysis use the bigint ledger functions, with a 5,000-row analysis cap and an explicit cap notice. Period totals remain complete database aggregates. The page is IRT-only and flags other currencies; its goal-status card reads the same authenticated goal RPC data as `/goals` and `/dashboard`. See [`docs/DATA_ACCESS.md`](DATA_ACCESS.md) for exact range semantics, contract-test evidence, scale limits, and the owner checklist. This phase adds no schema, migration, policy, or package changes.

### Phase 9-B installment integration

`/installments` now reads plans, schedules, payments, and IRT account metadata for the signed-in SSR user using `get_installment_plans` and `get_installments_due`. Create, payment, paired void, cancellation, details edit, and schedule edit call the Phase 9-A RPCs through validated Server Actions; real payments update the existing ledger, account balances, transactions, reports, and dashboard. `getTodayIso()` derives date-only values using `Asia/Tehran`. The CI auth bypass is mock-only and read-only for this feature. No schema, migration, policy, grant, or dependency was changed. The sandbox did not sign in through a real browser; see [`docs/DATA_ACCESS.md`](DATA_ACCESS.md) for tested RPC contracts, limitations, and the Persian owner checklist.

## Structure

- `src/app` — App Router layouts, styles, and routes.
- `src/components/ui` — shadcn-style primitives (form controls, overlays, cards, and more).
- `src/components/dara` — reusable Dara presentation components and the design-system showcase.
- `src/components/layout` — shared app shell; unimplemented routes retain placeholder page components.
- `src/features` — feature domains, repositories, UI, and checked legacy adapters for the bigint ledger.
- `src/lib/format` — Persian number, Toman, and Jalali date display helpers.
- `src/lib/money` and `src/lib/ledger` — pure bigint financial primitives and ledger/domain logic.
- `tests/unit` and `tests/e2e` — Vitest/fast-check and Playwright tests.
- `supabase/migrations` and `supabase/tests` — applied core, installment, goals, debts, and Phase 12-A asset schema/RPCs with rollback-only SQL contracts; `supabase/README.md` maps exact repository filenames to remote migration versions.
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

Signup supports both Supabase confirmation modes: with confirmation enabled, users see a check-email state and enter through the PKCE callback after confirming; with confirmation disabled, the newly created session enters the app immediately. Forgot/reset-password uses the same code-exchange callback and does not put access tokens in URLs. Login errors are deliberately generic. Passwords require at least eight characters and cannot equal the email. See [`docs/AUTH.md`](AUTH.md) for flows, redirect constraints, provider error mapping, and the Phase 16 final-hardening checklist.

The E2E fake identity is strictly test-only: CI sets `E2E_AUTH_BYPASS=true` at build and browser-server startup, and runtime code also requires `VERCEL` to be absent. The separate `test:e2e:auth` project runs with bypass disabled and no Supabase configuration. Do not set the bypass in local or deployed environments; it is intentionally absent from `.env.example`.

### Phase 10-A goals database

The Dara Supabase project has the owner-scoped goals/contributions schema and RPC boundary from Phase 10-A. Phase 10-B connects `/goals`, dashboard goal summaries, and the reports goal-status card through authenticated repositories and Server Actions. Goal contributions are standalone records by owner decision: they do not create ledger transactions or affect account balances. RPC-computed progress and status remain authoritative. See [`supabase/README.md`](../supabase/README.md), [`docs/DATABASE_DESIGN.md`](DATABASE_DESIGN.md), [`docs/MONEY.md`](MONEY.md), and [`docs/DATA_ACCESS.md`](DATA_ACCESS.md) for migration versions, rules, verified contracts, and test evidence.

### Phase 12-A assets database

The Dara project now has an owner-scoped assets and manual valuation-history database boundary. Initial valuations are created atomically with their assets; cash remains derived from accounts, assets never change ledger balances, and `/assets` remains mock-backed until Phase 12-B. Valuation values and cost basis cross the RPC boundary as decimal text; derived growth, shares, totals, and distribution percentages remain TypeScript-only. The existing mock `AssetCategory` still contains `cash`; the applied database deliberately accepts only `crypto`, `investment`, `gold_fx`, and `other`. Phase 12-B must reconcile that mock/domain type before connecting the route.

### Roadmap after Phase 12

- **Phase 12-B:** connect `/assets` to the authenticated assets RPCs.
- **Phase 13:** portfolio and trading journal.
- **Phase 14:** notes, notifications, and due reminders for installments and debts.
- **Phase 15:** market data.
- **Phase 16 — FINAL HARDENING:** security, accessibility, production configuration, and full end-to-end review.
