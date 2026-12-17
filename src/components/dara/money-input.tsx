"use client";

import { forwardRef, useEffect, useId, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import {
  countMoneyDigits,
  formatMoneyInput,
  formatMoneyShort,
  getMoneyCaretPosition,
  parseMoneyInput,
} from "@/lib/format/money-input";
import { formatNumberFa } from "@/lib/format/numbers";
import { cn } from "@/lib/utils";

export type MoneyInputValue = number | bigint | null | undefined;
export type MoneyInputProps = Omit<
  React.ComponentPropsWithoutRef<"input">,
  "type" | "value" | "defaultValue" | "onChange" | "inputMode" | "max"
> & {
  value?: MoneyInputValue;
  onChange: (value: MoneyInputValue) => void;
  max?: number | bigint;
  error?: string | boolean;
  helperAmount?: boolean;
  unit?: string;
};

// Formats integer money values on every edit and keeps the caret by digit index.
export const MoneyInput = forwardRef<HTMLInputElement, MoneyInputProps>(
  function MoneyInput(
    {
      value,
      onChange,
      max,
      error,
      helperAmount = false,
      unit = "تومان",
      id,
      className,
      onBlur,
      onFocus,
      disabled,
      ...inputProps
    },
    forwardedRef,
  ) {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const helperId = `${inputId}-helper`;
    const errorId = `${inputId}-error`;
    const inputRef = useRef<HTMLInputElement | null>(null);
    const pendingCaret = useRef<number | null>(null);
    const [display, setDisplay] = useState(() => formatMoneyInput(value));
    const [focused, setFocused] = useState(false);

    useEffect(() => {
      setDisplay(formatMoneyInput(value));
    }, [value]);
    useEffect(() => {
      if (pendingCaret.current === null || !inputRef.current) return;
      inputRef.current.setSelectionRange(
        pendingCaret.current,
        pendingCaret.current,
      );
      pendingCaret.current = null;
    }, [display]);

    const setRef = (node: HTMLInputElement | null) => {
      inputRef.current = node;
      if (typeof forwardedRef === "function") forwardedRef(node);
      else if (forwardedRef) forwardedRef.current = node;
    };
    const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
      const raw = event.currentTarget.value;
      const digitsBeforeCaret = countMoneyDigits(
        raw.slice(0, event.currentTarget.selectionStart ?? raw.length),
      );
      const amount = parseMoneyInput(raw);
      const formatted = formatMoneyInput(amount);
      pendingCaret.current = getMoneyCaretPosition(
        formatted,
        digitsBeforeCaret,
      );
      setDisplay(formatted);
      onChange(amount);
    };
    const describedBy =
      [
        helperAmount && value !== null && value !== undefined
          ? helperId
          : undefined,
        error ? errorId : undefined,
        inputProps["aria-describedby"],
      ]
        .filter(Boolean)
        .join(" ") || undefined;

    return (
      <div className="min-w-0 space-y-1">
        <div className="relative">
          <Input
            {...inputProps}
            ref={setRef}
            id={inputId}
            type="text"
            inputMode="numeric"
            dir="rtl"
            value={display}
            disabled={disabled}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy}
            onChange={handleChange}
            onFocus={(event) => {
              setFocused(true);
              onFocus?.(event);
            }}
            onBlur={(event) => {
              setFocused(false);
              onBlur?.(event);
            }}
            className={cn(
              "font-financial ps-20 tabular-nums",
              error && "border-danger focus-visible:ring-danger/30",
              className,
            )}
          />
          <span className="text-caption text-muted-foreground pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 whitespace-nowrap">
            {unit}
          </span>
        </div>
        {(max !== undefined ||
          (helperAmount && value !== null && value !== undefined)) && (
          <div className="text-caption text-muted-foreground flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
            {max !== undefined && (
              <span>
                حداکثر {formatNumberFa(max)} {unit}
              </span>
            )}
            {helperAmount && value !== null && value !== undefined && (
              <span id={helperId}>{formatMoneyShort(value)}</span>
            )}
          </div>
        )}
        {error && typeof error === "string" && (
          <p id={errorId} role="alert" className="text-danger text-caption">
            {error}
          </p>
        )}
        <span className="sr-only" aria-live={focused ? "polite" : "off"}>
          {display}
        </span>
      </div>
    );
  },
);
MoneyInput.displayName = "MoneyInput";
