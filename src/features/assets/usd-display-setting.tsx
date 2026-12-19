"use client";

import { useState } from "react";

const COOKIE = "show_usd_equivalents";
const DAYS = 365;

export function useUsdDisplay(defaultValue: boolean) {
  const [enabled, setEnabled] = useState(defaultValue);
  function update(next: boolean) {
    setEnabled(next);
    document.cookie = `${COOKIE}=${next ? "1" : "0"}; Path=/; Max-Age=${DAYS * 24 * 60 * 60}; SameSite=Lax`;
  }
  return [enabled, update] as const;
}
