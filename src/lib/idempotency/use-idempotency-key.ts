"use client";

import { useRef } from "react";

type Attempt = { fingerprint: string; key: string };

// Reuses one request key until inputs change or the caller confirms success.
export function useIdempotencyKey() {
  const attempt = useRef<Attempt | null>(null);

  function keyFor(input: unknown): string {
    const fingerprint = JSON.stringify(input, (_key, value: unknown) =>
      typeof value === "bigint" ? value.toString() : value,
    );
    if (!attempt.current || attempt.current.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: crypto.randomUUID() };
    }
    return attempt.current.key;
  }

  function reset() {
    attempt.current = null;
  }

  return { keyFor, reset };
}
