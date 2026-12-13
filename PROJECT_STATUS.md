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
| Phase 5-B: migrate goals, installments, debts and report feature logic onto money core     | Not started                                               |
| Phase 5-B: migrate asset/portfolio-specific calculations to core where applicable          | Not started                                               |
| Money calculation core and financial rule coverage                                         | Implemented for Phase 5-A; Phase 5-B domain migration remains |
| Repository/service data access layer                                                       | Partial (mock repositories only)                          |
| Supabase PostgreSQL schema and incremental migrations                                      | Not started                                               |
| Row Level Security and ownership enforcement                                               | Not started                                               |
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
- Existing account, transaction, dashboard, and report-facing selectors delegate financial calculations to the new core through `src/features/shared/ledger-adapter.ts`; selector signatures and IRT UI types remain in place. The Step-0 golden snapshot locks per-account and total balances, four reporting ranges, category shares, 12 monthly values, and dashboard totals/rate/best month. It passes unchanged after the refactor, so no fixture/dashboard number changed.
- The legacy UI contract still exposes percentage numbers. The exact library provides basis-point outputs; `legacyPercentageNumberForDisplay` is isolated in `src/lib/money/display.ts` solely to preserve the old number-returning selector precision at the presentation boundary. Do not reuse that output for calculations. `eslint.config.mjs` prohibits direct `Number(...)`, `parseFloat`, `toFixed`, and `Math.*` calls in the money core outside `display.ts`.
- Property tests use the new dev-only `fast-check` dependency. No pages or visual components, backend, database, authentication, persistence, or market feed were added.
- Remaining for Phase 5-B: migrate goal contribution/progress calculations, installment schedules/payments, debt/receivable validation and balances, report-specific analytics, and applicable asset/portfolio domain calculations onto Money/Ledger; add integration only when those later-phase scopes are approved. No Phase 5-B behavior was added in this PR.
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
