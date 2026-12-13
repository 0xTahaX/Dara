export const E2E_FAKE_USER = {
  id: "00000000-0000-4000-8000-000000000007",
  email: "e2e-user@example.test",
  name: "کاربر آزمایشی",
  initials: "آ",
  role: "حساب آزمایشی",
} as const;

// This fake identity is limited to the CI e2e server and never applies on Vercel.
export function isE2eAuthBypassEnabled() {
  return (
    process.env.E2E_AUTH_BYPASS === "true" &&
    typeof process.env.VERCEL === "undefined"
  );
}
