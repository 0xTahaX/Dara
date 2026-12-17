export const E2E_FAKE_USER = {
  id: "00000000-0000-4000-8000-000000000007",
  email: "e2e-user@example.test",
  name: "کاربر آزمایشی",
  initials: "آ",
  role: "حساب آزمایشی",
} as const;

import { assertAuthBypassEnvironment } from "./e2e-bypass-guard";

export { assertAuthBypassEnvironment } from "./e2e-bypass-guard";

// This check runs both when Next loads its config/builds and at runtime.
assertAuthBypassEnvironment(process.env.VERCEL, process.env.E2E_AUTH_BYPASS);

// The fake identity is confined to non-Vercel CI browser-test servers.
export function isE2eAuthBypassEnabled() {
  assertAuthBypassEnvironment(process.env.VERCEL, process.env.E2E_AUTH_BYPASS);
  return process.env.E2E_AUTH_BYPASS === "true";
}
