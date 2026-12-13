"use client";

import { useActionState, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import {
  AlertTriangle,
  KeyRound,
  Monitor,
  Moon,
  Sun,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageHeader } from "@/components/dara";
import { changePasswordAction, updateProfileAction } from "@/app/actions/auth";
import type {
  AuthActionState,
  AuthServerAction,
} from "@/lib/auth/action-state";
import type { Profile } from "./types";

const subscribeToHydration = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function ActionMessage({ state }: { state: AuthActionState | undefined }) {
  if (!state?.message) return null;
  return (
    <p
      role={
        state.kind === "auth-error" || state.kind === "validation"
          ? "alert"
          : "status"
      }
      aria-live="polite"
      className={
        state.kind === "auth-error"
          ? "text-danger text-sm"
          : "text-muted-foreground text-sm"
      }
    >
      {state.message}
    </p>
  );
}

export function ProfileForm({
  profile,
  action = updateProfileAction,
}: {
  profile: Profile;
  action?: AuthServerAction;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} noValidate className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="profile-name">نام و نام خانوادگی</Label>
        <Input
          id="profile-name"
          name="fullName"
          defaultValue={profile.fullName}
          aria-invalid={Boolean(state?.fieldErrors?.fullName)}
          aria-describedby={
            state?.fieldErrors?.fullName?.length
              ? "profile-name-error"
              : undefined
          }
        />
        {state?.fieldErrors?.fullName?.[0] ? (
          <p
            id="profile-name-error"
            role="alert"
            aria-live="polite"
            className="text-danger text-caption"
          >
            {state.fieldErrors.fullName[0]}
          </p>
        ) : null}
      </div>
      <div className="space-y-2">
        <Label htmlFor="profile-email">ایمیل</Label>
        <Input
          id="profile-email"
          type="email"
          value={profile.email}
          readOnly
          aria-readonly="true"
        />
        <p className="text-caption text-muted-foreground">
          ایمیل حساب فقط‌خواندنی است و توسط Supabase Auth مدیریت می‌شود.
        </p>
      </div>
      <ActionMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "در حال ذخیره…" : "ذخیرهٔ نام"}
      </Button>
    </form>
  );
}

function ChangePasswordForm({
  action = changePasswordAction,
}: {
  action?: AuthServerAction;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} noValidate className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="profile-new-password">رمز عبور جدید</Label>
        <Input
          id="profile-new-password"
          name="password"
          type="password"
          autoComplete="new-password"
          aria-invalid={Boolean(state?.fieldErrors?.password)}
        />
        {state?.fieldErrors?.password?.[0] ? (
          <p role="alert" className="text-danger text-caption">
            {state.fieldErrors.password[0]}
          </p>
        ) : null}
      </div>
      <div className="space-y-2">
        <Label htmlFor="profile-confirm-password">تکرار رمز عبور جدید</Label>
        <Input
          id="profile-confirm-password"
          name="passwordConfirmation"
          type="password"
          autoComplete="new-password"
          aria-invalid={Boolean(state?.fieldErrors?.passwordConfirmation)}
        />
        {state?.fieldErrors?.passwordConfirmation?.[0] ? (
          <p role="alert" className="text-danger text-caption">
            {state.fieldErrors.passwordConfirmation[0]}
          </p>
        ) : null}
      </div>
      <ActionMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "در حال تغییر…" : "تغییر رمز عبور"}
      </Button>
    </form>
  );
}

function ThemePreferences() {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    subscribeToHydration,
    getClientHydrated,
    getServerHydrated,
  );
  const selectedTheme = mounted ? (theme ?? "system") : "system";
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="profile-theme">پوستهٔ نمایش</Label>
        <Select
          value={selectedTheme}
          onValueChange={(value) => setTheme(value)}
        >
          <SelectTrigger id="profile-theme" aria-label="پوستهٔ نمایش">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="light">
              <span className="flex items-center gap-2">
                <Sun className="size-4" />
                روشن
              </span>
            </SelectItem>
            <SelectItem value="dark">
              <span className="flex items-center gap-2">
                <Moon className="size-4" />
                تیره
              </span>
            </SelectItem>
            <SelectItem value="system">
              <span className="flex items-center gap-2">
                <Monitor className="size-4" />
                سیستم
              </span>
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="profile-currency">واحد نمایش</Label>
          <Input
            id="profile-currency"
            value="تومان"
            readOnly
            aria-readonly="true"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="profile-language">زبان</Label>
          <Input
            id="profile-language"
            value="فارسی"
            readOnly
            aria-readonly="true"
          />
        </div>
      </div>
      <p className="text-caption text-muted-foreground">
        ترجیحات مالی در این فاز به داده‌های حساب متصل نیستند.
      </p>
    </div>
  );
}

function DisabledFeature({
  icon: Icon,
  title,
  note,
}: {
  icon: LucideIcon;
  title: string;
  note: string;
}) {
  return (
    <div className="border-border flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
      <div className="flex min-w-0 items-center gap-3">
        <span className="bg-muted text-muted-foreground grid size-10 shrink-0 place-items-center rounded-xl">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div>
          <p className="font-medium">{title}</p>
          <p className="text-caption text-muted-foreground">{note}</p>
        </div>
      </div>
      <Button type="button" variant="outline" disabled>
        بعداً
      </Button>
    </div>
  );
}

export function ProfilePageClient({ profile }: { profile: Profile }) {
  return (
    <main className="mx-auto w-full max-w-[1200px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="پروفایل کاربر"
        subtitle="اطلاعات حساب و ترجیحات"
        icon={UserRound}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Badge variant="info">داده نمایشی</Badge>
        <span className="text-caption text-muted-foreground">
          اطلاعات حساب واقعی است؛ داده‌های مالی هنوز نمایشی هستند.
        </span>
      </div>
      <section className="grid min-w-0 gap-5 lg:grid-cols-2">
        <Card className="min-w-0 p-5">
          <div className="mb-5 flex items-center gap-3">
            <span className="bg-primary/10 text-primary grid size-12 shrink-0 place-items-center rounded-full text-lg font-bold">
              {profile.fullName.slice(0, 1)}
            </span>
            <div className="min-w-0">
              <h2 className="text-section-title font-semibold">اطلاعات شخصی</h2>
              <p className="text-caption text-muted-foreground">
                {profile.role}
              </p>
            </div>
          </div>
          <ProfileForm profile={profile} />
        </Card>
        <Card className="min-w-0 p-5">
          <h2 className="text-section-title mb-5 flex items-center gap-2 font-semibold">
            <Monitor className="text-primary size-4" aria-hidden="true" />
            ترجیحات
          </h2>
          <ThemePreferences />
        </Card>
        <Card className="min-w-0 space-y-4 p-5">
          <div>
            <h2 className="text-section-title flex items-center gap-2 font-semibold">
              <KeyRound className="text-primary size-4" aria-hidden="true" />
              امنیت
            </h2>
            <p className="text-caption text-muted-foreground mt-2">
              تغییر رمز عبور به Supabase Auth متصل است.
            </p>
          </div>
          <ChangePasswordForm />
          <DisabledFeature
            icon={Monitor}
            title="نشست‌های فعال"
            note="مدیریت نشست‌ها در فاز بعدی اضافه می‌شود."
          />
        </Card>
        <Card className="border-danger/30 min-w-0 space-y-4 p-5">
          <div>
            <h2 className="text-section-title text-danger flex items-center gap-2 font-semibold">
              <AlertTriangle className="size-4" aria-hidden="true" />
              ناحیهٔ پرخطر
            </h2>
            <p className="text-caption text-muted-foreground mt-2">
              حذف حساب در این فاز در دسترس نیست.
            </p>
          </div>
          <DisabledFeature
            icon={AlertTriangle}
            title="حذف حساب"
            note="سیاست حذف و نگه‌داری داده باید پیش از فعال‌سازی تعریف شود."
          />
        </Card>
      </section>
    </main>
  );
}
