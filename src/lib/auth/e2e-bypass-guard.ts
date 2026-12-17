export function assertAuthBypassEnvironment(
  vercelValue: string | undefined,
  bypassValue: string | undefined,
) {
  if (vercelValue !== undefined && bypassValue !== undefined) {
    throw new Error("E2E_AUTH_BYPASS must never be configured on Vercel.");
  }
}
