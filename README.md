# Dara

Dara is a Persian-first, right-to-left personal finance web app for tracking accounts, transactions, reports, installments, goals, debts, assets, and reminders in one place.

It was built as a complete portfolio project around a real problem: most finance tools are not designed for Persian language, Jalali dates, Toman amounts, and RTL layouts.

**Live demo:** https://dara-swart.vercel.app

> **Status:** development is complete as a portfolio project. The live demo opens at the sign-in page; running the full app locally requires your own Supabase project.

## Screenshots

Screenshots use the app's deterministic sample data, not real financial records.

![Reports and financial analysis](docs/screenshots/reports.png)

<p>
  <img src="docs/screenshots/dashboard.png" alt="Dashboard" width="49%" />
  <img src="docs/screenshots/installments.png" alt="Installment plans" width="49%" />
</p>

## Features

- Email/password authentication with Supabase Auth and protected routes
- Accounts, categories, income, expenses, and transfers
- Jalali-month reports with income, expense, trend, and category summaries
- Installment plans, debts, goals, assets, and portfolio records
- Notes, in-app reminders, and global record search
- Persian numbers, Toman formatting, Jalali date pickers, and full RTL layout
- Dark and light themes with a responsive mobile interface
- Unit, property-based, and browser tests

## Built with

- **Frontend:** Next.js App Router, React, strict TypeScript, Tailwind CSS
- **UI:** shadcn-style components, Radix UI, Vazirmatn, Recharts
- **Backend and data:** Supabase Auth, PostgreSQL, Row Level Security, and RPCs
- **Validation and forms:** Zod and React Hook Form
- **Testing:** Vitest, fast-check, and Playwright

## Decisions and trade-offs

- **Money is never stored as a floating-point value.** Amounts use integer minor units and a `bigint` money/ledger core, so balances do not drift because of decimal rounding.
- **Balances are derived from ledger records.** Account totals are calculated from active transactions instead of being kept as a separate number that can disagree with the history.
- **Jalali is a display format, not the storage format.** Dates are shown in the Jalali calendar, while forms and records use date-only ISO values (`YYYY-MM-DD`).
- **Data access is owner-scoped.** The signed-in Supabase session identifies the user, and database policies and RPCs enforce ownership.
- **Mocks are kept out of normal use.** Deterministic mock data is reserved for tests and the guarded CI auth bypass; signed-in requests use Supabase repositories.

## Known limitations

- The live demo requires an account; no shared demo login is provided.
- A full local run needs a Supabase project, its migrations, and the public environment values described below.
- Some final owner-browser and production checks are still recorded in [`PROJECT_STATUS.md`](PROJECT_STATUS.md).
- Report aggregation currently has a documented analysis cap for very large histories. See [`docs/DATA_ACCESS.md`](docs/DATA_ACCESS.md).

## Run locally

Requirements: Node.js 22 or newer and pnpm.

```sh
pnpm install
cp .env.example .env.local
pnpm dev
```

Fill in the public Supabase values in `.env.local` before using authenticated features. Never add a Supabase service-role key to this app.

Useful checks:

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## Documentation

- [`docs/PRODUCT.md`](docs/PRODUCT.md) — product specification
- [`docs/DATA_ACCESS.md`](docs/DATA_ACCESS.md) — data-access contracts and limitations
- [`docs/MONEY.md`](docs/MONEY.md) — money and ledger rules
- [`docs/AUTH.md`](docs/AUTH.md) — authentication setup and behavior
- [`docs/IMPLEMENTATION_NOTES.md`](docs/IMPLEMENTATION_NOTES.md) — detailed implementation history
- [`PROJECT_STATUS.md`](PROJECT_STATUS.md) — verification status and remaining checks
