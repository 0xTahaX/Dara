export type DomainError = {
  code: string;
  field?: string;
  [detail: string]: unknown;
};

export type Result<T, E extends DomainError = DomainError> =
  { ok: true; value: T } | { ok: false; error: E };

export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const err = <E extends DomainError>(error: E): Result<never, E> => ({
  ok: false,
  error,
});

// Unwraps trusted adapters; failure means the existing caller violated its contract.
export function unwrapOrThrow<T>(result: Result<T>): T {
  if (result.ok) return result.value;
  const error = new Error(`Money operation failed: ${result.error.code}`);
  Object.assign(error, result.error);
  throw error;
}
