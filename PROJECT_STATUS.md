# Project status

Statuses: Not started / Partial / Implemented & tested / Implemented but not fully tested / Needs config / Deferred / Known issue.

Current browser status: calendar modal/touch coverage is verified in GitHub Actions run [49106837446](https://github.com/0xTahaX/Dara-/actions/runs/49106837446) (both `verify` and `e2e` passed; 10/10 Playwright tests passed). Older notes below describe earlier checkpoints and are superseded for this picker scope by the current result.

| Feature                                                                                    | Status                                                    |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| Project setup (Phase 0 tooling and placeholder)                                            | Implemented & tested                                      |
| Vercel deployment                                                                          | Not started                                               |
| Phase 1: design tokens, dark/light themes, typography, RTL                                 | Implemented & tested                                      |
| Phase 1: theme provider and reusable theme toggle                                          | Implemented & tested                                      |
| Phase 1: shadcn-style UI primitives                                                        | Implemented & tested                                      |
| Phase 1: reusable Dara presentation components                                             | Implemented & tested                                      |
| Phase 1: Persian number, Toman, and Jalali date display helpers                            | Implemented & tested                                      |
| Phase 1: internal design-system showcase in both themes                                    | Implemented & tested                                      |
| UI controls: Jalali single/range pickers and integer Toman input                           | Implemented & tested                                      |
| Modal date-picker interaction, responsive breakpoints, Persian digits                      | Implemented & browser-verified                            |
| Playwright calendar screenshots and independent CI e2e job                                 | Verified in CI (10/10)                                    |
| Phase 12 reminder: remove or protect `/design-system` before production                    | Known issue                                               |
| Phase 2: app route group, shell layout, and 11 product routes                              | Implemented & tested                                      |
| Phase 2: single-source RTL navigation and active route state                               | Implemented & tested                                      |
| Phase 2: responsive mobile navigation drawer and topbar                                    | Implemented but not fully tested                          |
| Phase 2: loading, error, and not-found page states                                         | Implemented & tested                                      |
| Phase 2: user identity is mock data; replace during Phase 7 authentication                 | Deferred                                                  |
| Phase 2: search, notifications, and logout are UI-only placeholders                        | Deferred                                                  |
| Phase 3: mock repository layer for accounts, categories, and transactions                  | Implemented & tested                                      |
| Phase 3: integer IRT balance, period, category, and monthly trend selectors                | Implemented & tested                                      |
| Phase 3: dashboard, transactions, and accounts mock-data pages                             | Implemented but not fully tested                          |
| Phase 3: transaction creation, account creation, and transfers                             | UI-only; no persistence                                   |
| Budget status and budgeting (awaiting product definition)                                  | Not started                                               |
| Phase 4-A: deterministic mock transactions spanning 12 recent Jalali months                | Implemented & tested                                      |
| Phase 4-A: reports, selectable periods, trends, expense categories, and best month         | Implemented & tested                                      |
| Phase 4-A: goal repositories, progress, contributions, timeline, and selectors             | Implemented & tested                                      |
| Phase 4-A: mock-only goals UI, form validation, detail, and illustrative insights          | Implemented & tested                                      |
| Phase 4-A: installment repositories, schedules, and payment selectors/validation           | Implemented & tested                                      |
| Phase 4-A: mock-only installment UI, partial/full quick-pay validation, and history        | Implemented & tested                                      |
| Phase 4-A: all submissions are preview-only; no DB, auth, mutation, or persistence         | Implemented                                               |
| Installment plan cancellation and archiving                                                | Deferred                                                  |
| Phase 4-B: assets dashboard, ledger-reconciled cash, shares, history, growth, UI-only form | Implemented & tested                                      |
| Phase 4-B: portfolio trades, P&L, return, fees, distribution, recent trades                | Implemented & tested                                      |
| Phase 4-B: debt/receivable balances, dates, payments, preview-only forms                   | Implemented & tested                                      |
| Phase 4-B: profile details, theme preference, read-only fields, disabled security UI       | Implemented & tested                                      |
| Net worth and asset value history                                                          | Partial (mock-only asset value history)                   |
| Trading journal: trades, strategy, and mental state                                        | Partial (mock trades; no strategy or mental-state fields) |
| Trading tools: risk/return, stop loss, targets, performance analysis, statistics           | Partial (basic mock portfolio statistics only)            |
| Notes: create, organize, search, pin, and link to supported records                        | Not started                                               |
| Shared expenses                                                                            | Not started                                               |
| Achievements and progress system                                                           | Not started                                               |
| Notifications and reminders                                                                | Not started                                               |
| Economic news and Fear & Greed index                                                       | Not started                                               |
| Telegram integration                                                                       | Not started                                               |
| Read-only blockchain integrations                                                          | Not started                                               |
| AI financial assistant                                                                     | Not started                                               |
| Phase 5-A: bigint money primitives, currencies, exact decimal parsing and serialization    | Implemented & tested                                      |
| Phase 5-A: allocation, exact basis-point percentages and explicit exchange rates           | Implemented & tested                                      |
| Phase 5-A: pure ledger balances, validation, transfer, void/amend and period selectors     | Implemented & tested                                      |
| Phase 5-A: account/transaction/dashboard/report selector migration with golden coverage    | Implemented & tested                                      |
| Phase 5-B: bigint domains/selectors for goals, installments, debts, assets, portfolio      | Implemented & tested (CI run 49129878617)                 |
| Phase 5-B: ledger-backed reports/dashboard calculations and exact basis-point display      | Implemented & tested (CI run 49129878617)                 |
| Money calculation core and financial rule coverage                                         | Implemented & tested for Phase 5-A and Phase 5-B          |
| Phase 6-A: database design proposal (documentation only)                                   | Superseded by applied Phase 6-B core; history retained    |
| Phase 6-B: core tables, additive migrations, RLS, grants, and ledger RPCs                  | Implemented & database-verified; app not integrated       |
| Phase 6-B: rollback SQL coverage and final full rerun                                      | Individual groups verified; complete suite rerun pending  |
| Repository/service data access layer                                                       | Partial (mock repositories only)                          |
| Supabase PostgreSQL schema and incremental migrations                                      | Applied to Dara; 10 recorded migrations mapped            |
| Row Level Security and ownership enforcement                                               | Implemented & database-verified for four core tables      |
| Supabase Auth, secure sessions, and profile                                                | Not started                                               |
| Connect modules to real user data                                                          | Not started                                               |
| Market data providers, freshness, and error handling                                       | Not started                                               |
| Security, accessibility, and full final E2E hardening                                      | Not started                                               |

## Phase 2 notes

- `/` redirects to `/dashboard` for the unauthenticated shell preview. Authentication will gate this redirect and protected routes in Phase 7.
- `src/lib/mock/current-user.ts` provides placeholder identity data until Phase 7. It is not an authenticated profile.
- Global search, notifications, and both logout controls are UI-only and have no backend behavior.
- The Playwright interaction tests are written but could not be run because Chromium was unavailable and its browser CDN download failed. Server-rendered checks verified all 11 routes, their active links, the root redirect, `/design-system`, and the 404 fallback.

## Date and money input notes

- Reusable `JalaliDatePicker`, `JalaliDateRangePicker`, and `MoneyInput` controls are showcased at `/design-system` and used in goals, installment/quick-pay, transaction creation and filters, and account transfer forms. These remain UI-only and do not introduce persistence.
- Date values remain ISO Gregorian date-only (`YYYY-MM-DD`) in forms; Jalali conversion is display/selection-only. Pure helpers validate bounds and calculate Jalali month lengths and inclusive range presets. Date-only parsing uses local calendar fields to avoid UTC shifts.
- The calendar uses a custom accessible grid with Saturday-first weekdays, keyboard navigation, month/year selection, min/max, optional clearing, a desktop viewport-positioned popover, and a bottom Sheet on narrow screens. `date-fns-jalali` was already installed; no dependency was added.
- Money values are integer toman with Persian/Arabic/Latin digit parsing, grouping, stable caret adjustments, and empty values represented as `undefined`; formatted helper output preserves the complete underlying amount. Follow-up component-level tests now exercise picker and real-form interactions in jsdom; they do not replace browser verification.
- Installment selector review confirmed that overdue count is distinct from the `waiting` legend: five overdue entries coexist with zero waiting and two active plans in the fixture. Added a regression test; no selector logic change was needed.
- Validation on 2026-12-07: `corepack pnpm format`, `corepack pnpm lint`, `corepack pnpm typecheck`, and `corepack pnpm test` passed (11 files / 40 tests). Date/money unit files also passed under `TZ=America/Los_Angeles` and date tests under `TZ=Pacific/Kiritimati`. Browser review was not run because no Playwright browser binary is installed in the workspace.

## Date picker crash and overlay layout regression fix

- Component tests reproduced the opening crash: the exact `RangeError: ISO date is invalid.` originated in the app helper `src/lib/format/jalali-date.ts`, not a third-party date library. `value=""` was selected via nullish coalescing and passed to `isoToJalaliParts`; malformed non-empty values were formatted from the trigger. The picker now validates incoming date/range values and optional bounds before any conversion, falling back to today or an empty range.
- The transparent popup came from missing Tailwind v4 `--color-popover` and `--color-popover-foreground` mappings. Added opaque light/dark palette tokens in `src/app/globals.css` and applied them to picker, menu, select, dialog, sheet and tooltip surfaces. The range calendar uses a wider desktop panel with preset controls at RTL start; it stacks in the mobile Sheet. Calendar week rows keep an explicit seven-column grid.
- jsdom/React Testing Library regression tests cover empty/null/undefined/valid/invalid date values, grid headers and day counts, keyboard navigation, bounds, presets, money input, goal/transaction/installment/quick-pay/filter/transfer form entry points, and overlay theme token/source classes. The transfer form has a money field rather than a date picker.
- Chromium install was attempted via `pnpm exec playwright install chromium` but failed because TLS to `cdn.playwright.dev` was reset (`ECONNRESET`). No screenshots or real-browser verification were performed.

## Phase 4-A mock-data notes

- `/reports`, `/goals`, and `/installments` read through their domain repository interfaces and pure selectors; UI components do not import feature mock-data modules directly. Their server routes render dynamically so Jalali month/status calculations do not freeze at build time. All records are deterministic, invented examples. Transaction examples cover the twelve recent Jalali months and preserve the Phase 3 account-ledger totals.
- Report range selection drives its period income/expense/net/savings metrics, monthly trend, expense breakdown, and best-month calculation. Transfers and void transactions are excluded from income/expense reports; account balance is a current-ledger snapshot.
- Goal progress is bounded from zero to 100 percent. Contributions are de-duplicated; exact percentage calculations are rounded only in the UI. Display-only time estimates and example insights are explicitly labeled as illustrative. Goal creation is a validated preview and does not save.
- Installment prepayments and actual payments are counted once; due-but-unpaid installments do not affect account cash. Selectors reject duplicate payments and amounts above the remaining balance, support partial/full payments, and keep computed balances non-negative. Quick-pay and plan forms are preview-only.
- Phase 4-A adds no package dependencies, database, authentication, network mutation, or persistence. Mock repositories can be replaced in a later data phase. Loading skeletons, feature empty states, and the shared app-route error boundary are presentation-only.
- Final-tree validation: `pnpm lint`, `pnpm typecheck`, `pnpm test` (9 files / 32 tests), and `pnpm build` passed. No new package dependencies were added. Playwright coverage is separate and remains governed by the existing browser availability note.

## Phase 4-B mock-data notes

- `/assets`, `/portfolio`, `/debts`, and `/profile` use feature repository interfaces and deterministic invented records; page components do not import feature mock-data modules. All amounts are integer IRT. Assets cash is derived from the existing account/transaction repositories through the established `getTotalBalance` selector; no second balance source is introduced. History, holdings, trades, profile, debts, and payments are samples only; there are no live prices, backend calls, authentication, or persistence.
- Asset and portfolio shares use integer/largest-remainder allocation where a distribution must sum to 100%; percentages are rounded only for display. Financial values are not truncated. Asset history and portfolio period filters are selector-driven. Debts status and due-window selectors require an explicit `today` ISO date.
- Asset creation, debt creation, debt payments, and profile edits validate but only show «نمایشی: ذخیره نشد». Debt payments reject zero and overpayment; they do not change account balances or the transaction ledger. Theme preference is wired to the existing `next-themes` provider; language and currency remain read-only, while security/account deletion controls are disabled until Phase 7.
- **Debts - assumptions pending owner approval:** A debt/receivable is a single IRT principal with a direction (`i_owe` or `owed_to_me`), one Gregorian ISO due date, optional note, and a list of dated integer IRT payments. Remaining amount is principal minus recorded payments; status is paid at zero remaining, overdue when the due date precedes `today`, otherwise active. The due-soon count includes active items from today through 30 calendar days inclusive. No interest, partial settlements across currencies, account effects, reminders, recurring debts, or legal semantics are modeled. These assumptions are provisional pending product-owner approval.
- Added selector tests and RTL tests for assets/debts/profile forms, MoneyInput, date selection, and zero/overpayment validation. Playwright smoke coverage visits the four routes at 375px and checks key content, console/page errors, overflow, and route screenshots.
- Phase 4-B verification: local `pnpm lint`, `pnpm typecheck`, `pnpm test` (17 files / 97 tests), and `pnpm build` passed. Local Playwright was attempted but could not launch because this sandbox has no Chromium executable. CI run [49122769733](https://github.com/0xTahaX/Dara-/actions/runs/49122769733) passed both `verify` and `e2e`; 14/14 Playwright browser tests passed, including four Phase 4-B route smokes. Artifact: `calendar-e2e-49122769733-1`. The first CI run exposed an outdated `/assets` placeholder assertion in `home.spec.ts`; that test was corrected to keep only `/admin` as a placeholder, then the full CI run passed.

## Phase 5-A money core and ledger notes

- Added `src/lib/money` with bigint minor-unit values, a currency registry, exact add/subtract/compare, largest-remainder allocation and basis-point shares, decimal parsing/multiplication, strict serialization, and explicit rational exchange rates. `src/lib/ledger` contains pure account, transfer validation, void/amend, per-currency period totals, expense breakdown, Jalali monthly series, and savings-rate functions. Expected business failures use machine-readable `Result` error codes.
- Existing account, transaction, dashboard, and report-facing selectors delegate financial calculations to the new core through `src/features/shared/ledger-adapter.ts`; selector signatures and IRT UI types remain in place. The Step-0 golden snapshot locks per-account and total balances, four reporting ranges, category shares, 12 monthly values, and dashboard totals/rate/best month. Phase 5-B updates only its expense-breakdown percentages to exact 2-decimal basis-point allocations; account balances, period money totals, monthly values, dashboard money values, and best-month selections remain characterized.
- The legacy UI contract still exposes percentage numbers. The exact library provides basis-point outputs; `legacyPercentageNumberForDisplay` is isolated in `src/lib/money/display.ts` solely to preserve the old number-returning selector precision at the presentation boundary. Do not reuse that output for calculations. `eslint.config.mjs` prohibits direct `Number(...)`, `parseFloat`, `toFixed`, and `Math.*` calls in the money core outside `display.ts`.
- Property tests use the new dev-only `fast-check` dependency. No pages or visual components, backend, database, authentication, persistence, or market feed were added.
- At the Phase 5-A checkpoint, Phase 5-B was identified as the next phase for goal, installment, debt, report, asset, and portfolio migrations; this work is now recorded in the Phase 5-B section below.
- Test baseline before refactoring: 18 files / 98 tests (including the committed characterization test). After Phase 5-A additions, local validation passes 22 files / 122 unit tests; the increase is 24 tests across money, property, exchange-rate, and ledger coverage. Local lint, typecheck, build, and unit tests pass. Local Playwright cannot launch because this sandbox has no Chromium executable; GitHub Actions run [49125680866](https://github.com/0xTahaX/Dara-/actions/runs/49125680866) passed both `verify` and `e2e` for this branch (14/14 browser tests).

## Phase 3 mock-data notes

- Dashboard, transaction history, and accounts use in-memory repositories and invented sample records only. The repository interfaces are intended to be replaceable by Supabase in Phase 8; this phase adds no database, authentication, or persistence.
- Money is represented as integer IRT amounts. Transfers affect account balances but are excluded from income/expense totals; void transactions are excluded from calculations.
- Create-transaction, add-account, and transfer controls validate input and show explicit mock-only notices; they do not save records.
- The savings-goal card and insight text are static presentation examples, not calculated advice. Filters and charts operate only on the bundled mock ledger.
- Known limitation: there is no live financial data, server mutation, account sync, or persistence. The app loading/error boundary is shared at the app route-group level; empty states are handled by each feature view.
- Phase 3 review fixes: financial values no longer truncate and now use isolated LTR digits with an explicit minus sign; Jalali chart years render without grouping; transaction date headers stay on one line. Shared account overview totals are covered by repository-backed reconciliation tests.

## Calendar dialog regression (2026-12-07; browser-verified in CI)

- Reproduced the desktop modal date-selection failure with RTL/user-event: Radix modal dialogs set `body` to `pointer-events: none` and trap focus, while the custom desktop calendar portal was mounted directly under `document.body`. The popup is now registered as a Radix dismiss/focus branch with pointer input enabled.
- The touch E2E exposed a second, real mobile modal defect: `DialogContent` used the logical RTL utility `start-1/2` alongside a physical `translate-x-1/2`-direction transform, placing the dialog partly off-screen (the date button's measured x-coordinate was -302px on a 375px viewport). Centering now uses physical `left-1/2`, matching the transform. The mobile regression asserts the entire transaction dialog is within the viewport before tapping the date control.
- Goal start dates, transaction dates, installment start dates, and quick-pay dates have no `min`/`max` restrictions. Goal end dates alone require a value at least one day after the selected start; the schema also enforces end-after-start. Past dates remain selectable wherever product rules do not constrain them.
- The calendar is Saturday-first with square 40px day/blank cells, Persian digits and ungrouped Persian years. Single-date pickers switch to a bottom Sheet below `md` (768px); range pickers switch below `lg` (1024px). RTL month controls align their labels, actions, and chevrons.
- RTL/user-event coverage exercises selection and valid ISO submission in the real transaction dialog, goal start/end constraints, installment and quick-pay selection, range selection/presets, breakpoints, square cells, Persian digits, and leap Esfand month lengths. Playwright coverage adds light/dark viewport screenshots and desktop/touch interactions. The isolated `e2e` CI job builds and starts the app, installs Chromium, runs Playwright, and uploads `test-results/` plus `playwright-report/` as `calendar-e2e-<run_id>-<attempt>`.
- Verification: local lint, typecheck, all 74 unit tests, and production build pass. Local Chromium installation remains blocked by unavailable Debian package repositories and `cdn.playwright.dev`; therefore E2E is intentionally verified in CI. CI run [49106837446](https://github.com/0xTahaX/Dara-/actions/runs/49106837446) passed both `verify` and `e2e`; all 10 Playwright tests passed and the screenshot/report artifact uploaded successfully. Earlier CI runs helped identify the RTL centering defect and a stale placeholder assertion in the general route test; both are fixed. Browser verification is complete for this picker scope.

## Phase 5-B money-core migration (2026-12-07)

- Added pure bigint/Money domains and selectors for installments, goals, debts, assets, and portfolio; report savings rate now uses ledger `savingsRateBp`, and best-month comparisons/net display use exact integer Money. Existing repositories, routes, and preview-only forms remain. The IRT-only legacy UI adapter is checked; multi-currency domain summaries remain grouped per currency.
- Installment schedule allocations use largest remainder, Jalali month-end clamping, real-payment-only expenses, idempotency, cancellation history retention, and schedule locking after prepayment/payment. Item statuses are `paid`, `partial`, `overdue`, `upcoming`; overdue partially-paid items carry `partial: true`. Plan statuses are `completed`, `overdue`, `in_progress`, `pending`, `cancelled`. As of the mock date, `washer-i1` changed from partial to overdue, the plan badges for `plan-phone` and `plan-washer` changed from active/in-progress to overdue, and the overdue note count increased from 5 to 6 because overdue partial payments are included. The plan legend now distinguishes overdue (2) from in-progress (0); pending and cancelled are also represented (both 0). Pending/upcoming item labels remain «در انتظار». A same-day due item now also uses that canonical badge instead of the former «سررسید امروز» label; no mock item is due exactly on the mock `today`.
- Exact percentage display changes are restricted to basis-point breakdowns/legends. Asset tiles previously rounded cash/crypto/investment to 63/9/20%; they now show 62.70/9.37/20.06%. Exact category shares are cash 62.70%, crypto 9.37%, investment 20.06%, gold/FX 5.22%, other 2.65%; the grouped asset legend changes from 63/9/20/8% to cash 62.70%, crypto 9.37%, investment 20.07%, other 7.86% (10,000 bp total). Portfolio positions change from BTC/fund/gold/ETH 4/7/80/9% to 3.95/6.88/79.85/9.32% (10,000 bp total); the prior remainder-ranked legend order is preserved. Expense legends on dashboard/reports/transactions now use exact two-decimal shares from largest-remainder allocation (replacing rounded labels: 1m `61/21/8/6/4`, 3m `59/25/5/5/5`, 6m `41/24/12/11/7/5`, 12m `33/22/21/13/7/4` percent, in the category order below). The resulting values by category are:
  - 1 month: housing 61.07%, groceries 21.37%, health 7.63%, transport 5.60%, leisure 4.33%.
  - 3 months: housing 59.38%, groceries 25.13%, leisure 5.42%, transport 5.25%, health 4.82%.
  - 6 months: housing 41.42%, groceries 23.93%, leisure 12.07%, installments 10.52%, transport 7.33%, health 4.73%.
  - 12 months: housing 32.93%, installments 21.99%, groceries 20.63%, leisure 13.27%, transport 6.99%, health 4.19%.
    Each breakdown sums to exactly 100.00%. Report savings-rate card keeps its prior whole-percent rounding; it now derives from integer basis points and shows `—` for null. Portfolio rate labels and asset growth labels retain their prior one-/whole-percent display precision while storing `bigint` basis points.
- Goal progress outputs now use basis points and estimates average the preceding six full Jalali months. Mock estimates change accordingly: car 2029-02-04 → 2028-12-06; travel 2027-12-07 → 2028-01-06; learning 2028-02-05 → 2029-05-05. Reasons: use the explicitly required preceding full Jalali-month window and integer rounding. The existing displayed whole-percent goal labels and monetary totals are unchanged.
- Debts remain simple principal records with dated same-currency payments; payment changes do not affect account balances or ledger entries. Provisional semantics still need owner approval: direction, principal minus payments, `paid` at zero, overdue only when due date is before explicit `today`, and due-soon inclusive from today through 30 days. No interest, recurring debt, legal semantics, reminders, or cross-currency settlement. Ledger integration remains deferred to Phase 8. Market history/prices remain samples labeled `داده نمایشی`; no live feed was added.
- Test count increased from the Phase 5-A baseline of 22 unit files / 122 tests to 28 files / 146 tests (+6 files / +24 tests), including the committed golden snapshots and domain/property coverage. Local lint, typecheck, unit tests, and production build passed. Local Playwright could not launch Chromium; CI run [49129878617](https://github.com/0xTahaX/Dara-/actions/runs/49129878617) passed both `verify` and `e2e` on PR head `e57d6c3809c32708baf6bf810fdaa3e4c98194d3`.

## Phase 6-A database design proposal (historical; superseded)

- The design proposal and Persian decision summary remain as design history. `docs/DATABASE_DESIGN.md` now labels the Phase 6-A SQL as superseded; the applied schema is the ordered migration set documented in `supabase/README.md`.
- Phase 6-B applies the explicit owner decisions: exact integer minor units in bounded PostgreSQL `numeric` with TEXT transport; currencies `IRT, USD, EUR, AED, USDT, BTC, ETH`; nonnegative opening balances; user-owned copies of category defaults; optional income/expense categories; overdraft rejection; derived account cash; transfer and void history; same-owner composite references.

## Phase 6-B core database (applied to Dara)

- Project identity was checked before DDL: **Dara**, `ubukhwyfqomoniicmrht`, region **eu-central-1**. Ten additive migrations are recorded in Supabase and represented by matching repository filenames. The first nine filenames were aligned to the actual recorded timestamps; the recorded names differ and are mapped in `supabase/README.md`.
- Scope is limited to `profiles`, `accounts`, `categories`, `transactions`, helper/RPCs, RLS, grants, and rollback-only tests. No later-phase tables or app-code changes were made. The final optional-category migration was applied as version `20261213201252` / `20261207001000_optional_transaction_categories` and verified by catalog inspection and a rollback RPC test.
- Database-verified: RLS enabled and forced on all four tables; policy counts are profiles 4, accounts 4, categories 4, transactions 3; transactions have no DELETE policy. `anon` has no app access. `service_role` has no public schema usage, application-table SELECT, or listed function EXECUTE; authenticated access is explicit and limited. Provisioning trigger and security-definer/search-path settings were inspected. Listed ledger functions use empty `search_path`; authenticated can execute the eight public RPCs, not the private balance helper.
- Rollback tests use synthetic Auth users and the supported `request.jwt.claims` mechanism and end in `ROLLBACK`. Individually observed results: anon permissions 12/12, RLS owner isolation 14/14, composite owner FKs 2/2, user provisioning 4/4, constraints 11/11, updated ledger logic 23/23, mass assignment 11/11, money precision 2/2, delete/history rules 4/4, Auth-user cascade 1/1, optional categories 2/2. The earlier full run's reported aggregate was 80 before additional assertions; the current eleven-file suite has not been executed as one fresh full pass, so no new all-suite aggregate is claimed.
- Read-only inventory found zero synthetic users and zero rows in `profiles`, `accounts`, `categories`, and `transactions`; project health reported listed services `ACTIVE_HEALTHY`. These are observed remote results, not assumptions.
- Docs updated: `supabase/README.md`, `docs/DATABASE_DESIGN.md`, `docs/MONEY.md`, `README.md`, and this status file. The app remains mock-backed; Auth rollout is Phase 7 and repository integration Phase 8.
- Local quality gates passed on 2026-12-07: `corepack pnpm lint`, `typecheck`, `test` (28 files / 146 tests), and `build`. Markdown formatting and `git diff --check` also passed. CI `verify`/`e2e`, a fresh full eleven-file SQL suite run, final migration/file review, commit, push, and the requested PR remain pending.
