# Authentication (Phase 7)

Dara authenticates with Supabase Auth email/password using `@supabase/ssr` 0.12.7 and `@supabase/supabase-js` 2.120.0. Supabase access is limited to the Auth API and the signed-in user's own `profiles` row. Financial tables and repositories remain mock-backed until Phase 8. No migrations or schema changes are part of Phase 7.

## Configuration and boundaries

Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; `NEXT_PUBLIC_SUPABASE_ANON_KEY` is a legacy public-key fallback. `NEXT_PUBLIC_SITE_URL` should be the canonical HTTPS origin in deployed environments so email links use a predictable callback origin. Local development falls back to `http://localhost:3000`. Empty configuration is tolerated: the user is treated as signed out, auth pages show a Persian not-configured explanation, and protected app pages redirect to login.

No service-role/secret key is used. Do not put auth tokens in localStorage or token-bearing URLs. Supabase SSR cookie methods are the only session-cookie mechanism; server refreshes set HttpOnly, SameSite=Lax cookies and Secure on production/Vercel deployments. `src/proxy.ts` refreshes cookies and calls `auth.getUser()`; the `(app)` layout also validates the user server-side before rendering. The internal `/design-system` showcase route has been removed.

## Flows

```mermaid
flowchart TD
    U[Visitor] --> L[Login]
    U --> S[Signup]
    L -->|valid credentials| G[Server Action: signInWithPassword]
    G -->|auth.getUser verified| A[Protected app]
    G -->|failure| E[Generic Persian login error]
    S --> R[Server Action: signUp]
    R -->|confirmation disabled; session returned| A
    R -->|confirmation enabled; no session| C[Check email]
    C -->|Supabase PKCE code| CB[/auth/callback]
    CB --> X[exchangeCodeForSession]
    X --> A
```

```mermaid
flowchart TD
    F[Forgot password] -->|validated email| M[resetPasswordForEmail]
    M --> C[Recovery email]
    C -->|PKCE code and recovery flow| CB[/auth/callback]
    CB --> X[exchangeCodeForSession]
    X --> RP[Reset password form]
    RP -->|verified user + validated password| UP[auth.updateUser]
    UP --> SO[sign out and return to login]
```

The callback exchanges the one-time code server-side and stores session cookies through `@supabase/ssr`. It does not accept or construct access-token URLs. Passwords are at least 8 characters and must differ from the account email; the form also shows a simple strength hint. Confirmation-mode behavior is deliberately compatible with the owner choosing either setting.

## Protected routes and redirects

- The `(app)` route group requires server-validated `auth.getUser()` and redirects signed-out visitors to `/login?next=...`.
- `/` sends signed-in users to `/dashboard`, otherwise `/login`.
- Signed-in visitors to login, signup, and forgot-password are sent to the dashboard; reset-password requires a verified recovery session.
- `getSafeRedirectPath` accepts only a bounded, same-origin absolute path beginning with one slash. It rejects protocol-relative paths, external schemes, backslashes, controls, malformed encoding, and repeatedly encoded open-redirect forms. Invalid values become `/dashboard`.
- Next.js Server Action origin checks remain enabled. Callback origins use `NEXT_PUBLIC_SITE_URL` or the local development origin; production signup/recovery asks for canonical origin configuration rather than guessing a host.

## Persian error mapping

| Situation                                          | User-facing behavior                                                                      |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Login credential mismatch or unknown login failure | Generic «ایمیل یا رمز عبور اشتباه است.»                                                   |
| Unconfirmed email                                  | Ask the user to check the confirmation email                                              |
| Existing account at signup                         | Suggest login or password recovery without exposing provider response                     |
| Weak password                                      | Ask for a stronger password                                                               |
| Provider rate limit                                | Ask the user to retry later; the form also has a short UI-only cooldown                   |
| Network failure                                    | Suggest checking connectivity                                                             |
| Unknown provider error                             | Stable generic Persian retry message; raw provider responses are never rendered or logged |
| Forgot-password unknown account                    | Same neutral success message as a sent email, to avoid account enumeration                |

Server Zod validation is authoritative. Forms expose associated field errors, pending state and duplicate-submit protection; the client cooldown is only a usability aid, not a security or rate-limit control.

## Profile and deferred account controls

The profile route reads the user's own profile row and falls back to the email local part for display. Profile updates submit only `display_name`, which is within the authenticated grant; email remains read-only and Supabase Auth owns email/password identity. Password changes use `auth.updateUser`, with matching confirmation and email/password constraints. Phase 16-A added the Development-only `delete_my_account()` database RPC; the typed-email confirmation UI, server action, post-delete sign-out, and current-session re-authentication remain pending. Session listing/revocation, admin operations, SMTP/domain setup and production confirmation policy remain follow-ups. Financial features still show mock data and the «داده نمایشی» badge.

## Test-only bypass

`E2E_AUTH_BYPASS=true` enables a deterministic fake identity only when `VERCEL` is absent. CI enables it at the build and bypassed browser-server start for existing authenticated application E2E. A separate Playwright config explicitly sets it false and covers signed-out protection, auth page rendering/validation, missing Supabase configuration, mobile overflow and light/dark screenshots. There is no enabled bypass in `.env.example`; the Vercel guard remains in code even if the flag is present.

## Phase 16 FINAL HARDENING checklist

- [ ] Decide and configure email confirmation policy after product approval.
- [ ] Configure production Supabase Auth Site URL and exact callback allow-list; verify custom domain and HTTPS.
- [ ] Configure verified SMTP sender/domain, deliverability and reset/confirmation templates.
- [ ] Run owner-controlled confirmation-on and confirmation-off signup checks; test recovery email end to end.
- [ ] Review re-authentication requirements for password/profile-sensitive changes.
- [ ] Connect the Development-only `delete_my_account()` RPC to typed-email confirmation and sign-out; review data-retention policy, sessions/revocation, and admin recovery workflows.
- [ ] Verify auth pages and callback on the intended production domain after the owner configures the canonical site URL, callback allow-list, verified SMTP/domain, and confirmation policy.
- [ ] Complete remaining module integrations only in their assigned phases: assets (12-B), portfolio/trading journal (13), notes/notifications/reminders (14), and market data (15), with owner-approved access and RLS verification.

## Phase 8-A configuration and logging hardening

`NEXT_PUBLIC_SUPABASE_URL` is accepted only as a strict origin: HTTPS, or HTTP on exactly `localhost`. Paths (including a trailing slash), query strings, fragments, credentials and surrounding whitespace are rejected rather than stripped; auth surfaces a clear Persian setup message. Auth action failures log only `{ action, code, status, name }`; provider messages, email addresses, passwords and tokens are not included.
