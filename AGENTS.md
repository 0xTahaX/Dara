# Rules for future agents

- Remaining phases and execution rules: `docs/ROADMAP.md` (read it before every task).
- Read `docs/PRODUCT.md` and `PROJECT_STATUS.md` before any change.
- Keep changes small, phased, and testable; do not rewrite or delete existing files without being asked.
- A file with `'use server'` may export only async functions. Keep shared constants and objects in a separate module; do not export values or types from Server Action modules.
- Never invent financial data or market prices; never mark untested work as tested.
- Money: integer minor units only (no JavaScript floating point); every amount has a currency.
- All money math must use `src/lib/money`. Never use floating point for money.
- Persian and RTL first; use logical Tailwind classes (`ms-`, `me-`, `ps-`, `pe-`, `start`, `end`).
- Business-calendar dates must use `src/lib/format/today.ts` (`Asia/Tehran`); do not read local/UTC today independently. Add regression tests for date boundaries when changing date behavior.
- Use design-system dialogs for confirmations/reasons; never call native `prompt`, `confirm`, or `alert`.
- Add a few short comments (not many) explaining what each function does.
- Never commit secrets; never ask for or store wallet seed phrases or private keys.
- End every task with lint, typecheck, test, and build, then a Conventional Commit.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
