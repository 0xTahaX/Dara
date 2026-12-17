"use client";

import { useActionState, useState } from "react";
import { AlertTriangle } from "lucide-react";
import {
  deleteAccountAction,
  signOutOtherSessionsAction,
} from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AuthActionState } from "@/lib/auth/action-state";

function StatusMessage({ state }: { state: AuthActionState | undefined }) {
  if (!state?.message) return null;
  const isError = state.kind === "auth-error" || state.kind === "validation";
  return (
    <p
      role={isError ? "alert" : "status"}
      aria-live="polite"
      className={
        isError
          ? "text-danger text-caption"
          : "text-caption text-muted-foreground"
      }
    >
      {state.message}
    </p>
  );
}

export function SignOutOtherSessionsForm() {
  const [state, formAction, pending] = useActionState(
    signOutOtherSessionsAction,
    undefined,
  );
  return (
    <form action={formAction} className="space-y-3">
      <p className="text-caption text-muted-foreground">
        نشست فعلی باز می‌ماند و نشست‌های دیگر این حساب از سرویس احراز هویت خارج
        می‌شوند.
      </p>
      <StatusMessage state={state} />
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? "در حال خروج…" : "خروج از نشست‌های دیگر"}
      </Button>
    </form>
  );
}

export function DeleteAccountDialog({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(
    deleteAccountAction,
    undefined,
  );
  return (
    <>
      <Button type="button" variant="danger" onClick={() => setOpen(true)}>
        حذف حساب
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-danger">حذف دائمی حساب</DialogTitle>
            <DialogDescription>
              این عمل برگشت‌ناپذیر است. حساب کاربری و همهٔ اطلاعات وابسته، از
              جمله حساب‌ها، تراکنش‌ها و سوابق مالی حذف می‌شوند و قابل بازیابی
              نیستند.
            </DialogDescription>
          </DialogHeader>
          <form action={formAction} className="space-y-4">
            <div className="border-danger/30 bg-danger/5 flex items-start gap-3 rounded-xl border p-3">
              <AlertTriangle
                className="text-danger mt-0.5 size-5 shrink-0"
                aria-hidden="true"
              />
              <p className="text-caption">
                برای تأیید، ایمیل این حساب را دقیق وارد کنید:{" "}
                <bdi dir="ltr" className="font-semibold">
                  {email}
                </bdi>
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="delete-account-email">ایمیل حساب</Label>
              <Input
                id="delete-account-email"
                name="confirmationEmail"
                type="email"
                autoComplete="email"
                required
                aria-invalid={Boolean(state?.fieldErrors?.confirmationEmail)}
                aria-describedby={
                  state?.fieldErrors?.confirmationEmail?.length
                    ? "delete-account-email-error"
                    : undefined
                }
              />
              {state?.fieldErrors?.confirmationEmail?.[0] ? (
                <p
                  id="delete-account-email-error"
                  role="alert"
                  className="text-danger text-caption"
                >
                  {state.fieldErrors.confirmationEmail[0]}
                </p>
              ) : null}
            </div>
            <StatusMessage state={state} />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                انصراف
              </Button>
              <Button type="submit" variant="danger" disabled={pending}>
                {pending ? "در حال حذف…" : "حذف دائمی حساب"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
