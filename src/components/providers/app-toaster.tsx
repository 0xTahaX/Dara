"use client";

import { useTheme } from "next-themes";
import { Toaster } from "sonner";

// Matches toast colors to the persisted light or dark app theme.
export function AppToaster() {
  const { resolvedTheme } = useTheme();
  return (
    <Toaster
      dir="rtl"
      position="bottom-left"
      theme={resolvedTheme === "light" ? "light" : "dark"}
      richColors
    />
  );
}
