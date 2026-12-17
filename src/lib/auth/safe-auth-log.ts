export type AuthLogAction =
  | "signup"
  | "login"
  | "forgot-password"
  | "reset-password"
  | "change-password"
  | "sign-out"
  | "delete-account";

type SafeAuthLog = Readonly<{
  action: AuthLogAction;
  code: string | null;
  status: number | null;
  name: string | null;
}>;

// Logs only stable provider metadata; never include messages, email, or credentials.
export function safeAuthLogFields(
  action: AuthLogAction,
  error: unknown,
): SafeAuthLog {
  const candidate =
    typeof error === "object" && error !== null
      ? (error as Record<string, unknown>)
      : {};
  return {
    action,
    code: typeof candidate.code === "string" ? candidate.code : null,
    status: typeof candidate.status === "number" ? candidate.status : null,
    name: typeof candidate.name === "string" ? candidate.name : null,
  };
}

export function logAuthActionError(action: AuthLogAction, error: unknown) {
  console.warn("Auth action failed", safeAuthLogFields(action, error));
}
