"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type {
  AuthActionState,
  AuthServerAction,
} from "@/lib/auth/action-state";
import { getPasswordStrengthHint } from "@/lib/auth/schemas";

type FormAction = AuthServerAction;

function FormMessage({ state }: { state: AuthActionState | undefined }) {
  if (!state?.message) return null;
  return (
    <p
      role={
        state.kind === "validation" || state.kind === "auth-error"
          ? "alert"
          : "status"
      }
      aria-live="polite"
      className={
        state.kind === "auth-error"
          ? "text-danger text-sm leading-7"
          : "text-muted-foreground text-sm leading-7"
      }
    >
      {state.message}
    </p>
  );
}

function FieldError({ message, id }: { message?: string; id?: string }) {
  return message ? (
    <p
      id={id}
      role="alert"
      aria-live="polite"
      className="text-danger text-xs leading-6"
    >
      {message}
    </p>
  ) : null;
}

function FieldErrors({
  state,
  name,
}: {
  state: AuthActionState | undefined;
  name: string;
}) {
  return (
    <FieldError
      id={`auth-${name}-error`}
      message={state?.fieldErrors?.[name]?.[0]}
    />
  );
}

function useFocusFirstInvalidField(state: AuthActionState | undefined) {
  useEffect(() => {
    if (!state?.fieldErrors) return;
    const firstField = Object.keys(state.fieldErrors).find(
      (key) => state.fieldErrors?.[key]?.length,
    );
    if (firstField) {
      const id = `auth-${firstField}`;
      document.getElementById(id)?.focus();
    }
  }, [state]);
}

function useFailureCooldown(state: AuthActionState | undefined) {
  const [seconds, setSeconds] = useState(0);
  const failures = useRef(0);
  const lastState = useRef<AuthActionState | undefined>(undefined);

  useEffect(() => {
    if (state?.kind !== "auth-error" || lastState.current === state) return;
    lastState.current = state;
    failures.current += 1;
    if (failures.current >= 3) setSeconds(30);
  }, [state]);

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = window.setTimeout(
      () => setSeconds((remaining) => remaining - 1),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [seconds]);

  // This short UI cooldown is a usability safeguard only; Supabase enforces rate limits.
  return seconds;
}

function PendingButton({
  label,
  pending,
  cooldown = 0,
}: {
  label: string;
  pending: boolean;
  cooldown?: number;
}) {
  const disabled = pending || cooldown > 0;
  return (
    <Button type="submit" disabled={disabled} className="w-full">
      {pending
        ? "در حال بررسی…"
        : cooldown > 0
          ? `کمی صبر کنید (${cooldown.toLocaleString("fa-IR")})`
          : label}
    </Button>
  );
}

function PasswordField({
  id,
  name,
  label,
  error,
  autoComplete,
  onChange,
}: {
  id: string;
  name: string;
  label: string;
  error?: string;
  autoComplete: string;
  onChange?: (value: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className="pe-12"
          onChange={(event) => onChange?.(event.currentTarget.value)}
        />
        <button
          type="button"
          className="text-muted-foreground hover:text-foreground absolute end-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-md"
          aria-label={visible ? "پنهان کردن رمز عبور" : "نمایش رمز عبور"}
          aria-pressed={visible}
          onClick={() => setVisible((value) => !value)}
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-danger text-xs">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function LoginForm({
  nextPath,
  action,
  notice,
}: {
  nextPath: string;
  action: FormAction;
  notice?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  useFocusFirstInvalidField(state);
  const cooldown = useFailureCooldown(state);
  return (
    <form action={formAction} noValidate className="space-y-4">
      <input type="hidden" name="next" value={nextPath} />
      {notice ? (
        <p role="status" aria-live="polite" className="text-primary text-sm">
          {notice}
        </p>
      ) : null}
      <FormMessage state={state} />
      <div className="space-y-2">
        <Label htmlFor="auth-email">ایمیل</Label>
        <Input
          id="auth-email"
          name="email"
          type="email"
          autoComplete="email"
          aria-invalid={Boolean(state?.fieldErrors?.email)}
          aria-describedby={
            state?.fieldErrors?.email?.length ? "auth-email-error" : undefined
          }
        />
        <FieldErrors state={state} name="email" />
      </div>
      <div className="space-y-2">
        <PasswordField
          id="auth-password"
          name="password"
          label="رمز عبور"
          autoComplete="current-password"
          error={state?.fieldErrors?.password?.[0]}
        />
      </div>
      <div className="flex justify-start">
        <Link
          href="/forgot-password"
          className="text-primary text-sm underline-offset-4 hover:underline"
        >
          فراموشی رمز عبور؟
        </Link>
      </div>
      <PendingButton label="ورود" pending={pending} cooldown={cooldown} />
      <p className="text-muted-foreground text-center text-sm">
        حساب ندارید؟{" "}
        <Link
          href="/signup"
          className="text-primary font-medium underline-offset-4 hover:underline"
        >
          ثبت‌نام کنید
        </Link>
      </p>
    </form>
  );
}

export function SignupForm({ action }: { action: FormAction }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [password, setPassword] = useState("");
  useFocusFirstInvalidField(state);
  const cooldown = useFailureCooldown(state);

  if (state?.kind === "confirmation") {
    return (
      <div className="space-y-4 text-center">
        <p
          role="status"
          aria-live="polite"
          className="text-primary leading-7 font-medium"
        >
          ایمیل خود را بررسی کنید
        </p>
        <p className="text-muted-foreground text-sm leading-7">
          {state.message}
        </p>
        <Link
          href="/login"
          className="text-primary text-sm underline-offset-4 hover:underline"
        >
          بازگشت به ورود
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} noValidate className="space-y-4">
      <FormMessage state={state} />
      <div className="space-y-2">
        <Label htmlFor="auth-fullName">نام و نام خانوادگی</Label>
        <Input
          id="auth-fullName"
          name="fullName"
          autoComplete="name"
          aria-invalid={Boolean(state?.fieldErrors?.fullName)}
          aria-describedby={
            state?.fieldErrors?.fullName?.length
              ? "auth-fullName-error"
              : undefined
          }
        />
        <FieldErrors state={state} name="fullName" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="auth-email">ایمیل</Label>
        <Input
          id="auth-email"
          name="email"
          type="email"
          autoComplete="email"
          aria-invalid={Boolean(state?.fieldErrors?.email)}
          aria-describedby={
            state?.fieldErrors?.email?.length ? "auth-email-error" : undefined
          }
        />
        <FieldErrors state={state} name="email" />
      </div>
      <PasswordField
        id="auth-password"
        name="password"
        label="رمز عبور"
        autoComplete="new-password"
        onChange={setPassword}
        error={state?.fieldErrors?.password?.[0]}
      />
      <p className="text-muted-foreground text-xs leading-6" aria-live="polite">
        {getPasswordStrengthHint(password)}
      </p>
      <PasswordField
        id="auth-passwordConfirmation"
        name="passwordConfirmation"
        label="تکرار رمز عبور"
        autoComplete="new-password"
        error={state?.fieldErrors?.passwordConfirmation?.[0]}
      />
      <PendingButton label="ساخت حساب" pending={pending} cooldown={cooldown} />
      <p className="text-muted-foreground text-center text-sm">
        قبلاً ثبت‌نام کرده‌اید؟{" "}
        <Link
          href="/login"
          className="text-primary font-medium underline-offset-4 hover:underline"
        >
          وارد شوید
        </Link>
      </p>
    </form>
  );
}

export function ForgotPasswordForm({ action }: { action: FormAction }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  useFocusFirstInvalidField(state);
  const cooldown = useFailureCooldown(state);
  return (
    <form action={formAction} noValidate className="space-y-4">
      <FormMessage state={state} />
      <div className="space-y-2">
        <Label htmlFor="auth-email">ایمیل</Label>
        <Input
          id="auth-email"
          name="email"
          type="email"
          autoComplete="email"
          aria-invalid={Boolean(state?.fieldErrors?.email)}
          aria-describedby={
            state?.fieldErrors?.email?.length ? "auth-email-error" : undefined
          }
        />
        <FieldErrors state={state} name="email" />
      </div>
      <PendingButton
        label="ارسال پیوند بازیابی"
        pending={pending}
        cooldown={cooldown}
      />
      <p className="text-muted-foreground text-center text-sm">
        <Link
          href="/login"
          className="text-primary underline-offset-4 hover:underline"
        >
          بازگشت به ورود
        </Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm({
  action,
  recoveryFlow,
  email,
}: {
  action: FormAction;
  recoveryFlow: boolean;
  email: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  useFocusFirstInvalidField(state);
  const cooldown = useFailureCooldown(state);
  if (!recoveryFlow) {
    return (
      <div className="space-y-4">
        <p
          role="alert"
          aria-live="polite"
          className="text-danger text-sm leading-7"
        >
          برای تغییر رمز باید از پیوند بازیابی ایمیل وارد شوید.
        </p>
        <Link
          href="/forgot-password"
          className="text-primary text-sm underline-offset-4 hover:underline"
        >
          درخواست پیوند تازه
        </Link>
      </div>
    );
  }
  return (
    <form action={formAction} noValidate className="space-y-4">
      <input type="hidden" name="recoveryFlow" value="true" />
      <input type="hidden" name="email" value={email} />
      <FormMessage state={state} />
      <PasswordField
        id="auth-password"
        name="password"
        label="رمز عبور جدید"
        autoComplete="new-password"
        error={state?.fieldErrors?.password?.[0]}
      />
      <PasswordField
        id="auth-passwordConfirmation"
        name="passwordConfirmation"
        label="تکرار رمز عبور جدید"
        autoComplete="new-password"
        error={state?.fieldErrors?.passwordConfirmation?.[0]}
      />
      <PendingButton
        label="ذخیرهٔ رمز جدید"
        pending={pending}
        cooldown={cooldown}
      />
    </form>
  );
}
