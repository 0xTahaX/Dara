export type AuthActionState = {
  kind?: "validation" | "auth-error" | "message" | "confirmation" | "success";
  message?: string;
  fieldErrors?: Record<string, string[]>;
};

export type AuthServerAction = (
  previousState: AuthActionState | undefined,
  formData: FormData,
) => Promise<AuthActionState>;
