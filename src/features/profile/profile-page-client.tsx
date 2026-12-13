"use client";

import { useSyncExternalStore } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { toast } from "sonner";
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
import { EmptyState, PageHeader } from "@/components/dara";
import { profileFormSchema } from "./selectors";
import type { Profile, ProfileFormValues } from "./types";

export type ProfileFormPayload = z.infer<typeof profileFormSchema>;

// Validates local profile edits but leaves the mock identity unchanged.
export function ProfileForm({
  profile,
  onPreview,
}: {
  profile: Profile;
  onPreview?: (values: ProfileFormPayload) => void;
}) {
  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: { fullName: profile.fullName, phone: profile.phone },
  });
  const submit = form.handleSubmit((values) => {
    onPreview?.(values);
    toast.info("نمایشی: ذخیره نشد", {
      description: "تغییرات پروفایل در این نسخه ذخیره نمی‌شوند.",
    });
  });

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="profile-name">نام و نام خانوادگی</Label>
        <Input id="profile-name" {...form.register("fullName")} />
        {form.formState.errors.fullName && (
          <p role="alert" className="text-danger text-caption">
            {form.formState.errors.fullName.message}
          </p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="profile-email">ایمیل</Label>
        <Input
          id="profile-email"
          value={profile.email}
          readOnly
          aria-readonly="true"
        />
        <p className="text-caption text-muted-foreground">
          ایمیل نمونه و فقط‌خواندنی است.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="profile-phone">شمارهٔ تلفن</Label>
        <Input id="profile-phone" inputMode="tel" {...form.register("phone")} />
        {form.formState.errors.phone && (
          <p role="alert" className="text-danger text-caption">
            {form.formState.errors.phone.message}
          </p>
        )}
      </div>
      <Button type="submit">ثبت نمایشی</Button>
    </form>
  );
}

const subscribeToHydration = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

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
        انتخاب پوسته فقط از طریق فراهم‌کنندهٔ فعلی تم انجام می‌شود.
      </p>
    </div>
  );
}

function DisabledFeature({
  icon: Icon,
  title,
}: {
  icon: LucideIcon;
  title: string;
}) {
  return (
    <div className="border-border flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
      <div className="flex min-w-0 items-center gap-3">
        <span className="bg-muted text-muted-foreground grid size-10 shrink-0 place-items-center rounded-xl">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <span className="font-medium">{title}</span>
      </div>
      <Button type="button" variant="outline" disabled>
        غیرفعال
      </Button>
    </div>
  );
}

// Shows mock contact details, theme preferences, and future-only security UI.
export function ProfilePageClient({ profile }: { profile: Profile }) {
  if (!profile.fullName.trim() && !profile.email.trim()) {
    return (
      <main className="mx-auto w-full max-w-[1200px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <PageHeader
          title="پروفایل کاربر"
          subtitle="اطلاعات و ترجیحات نمایشی"
          icon={UserRound}
        />
        <Badge variant="info">داده نمایشی</Badge>
        <EmptyState title="اطلاعات پروفایلی برای نمایش نیست" />
      </main>
    );
  }
  return (
    <main className="mx-auto w-full max-w-[1200px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="پروفایل کاربر"
        subtitle="اطلاعات و ترجیحات نمایشی"
        icon={UserRound}
      />
      <div className="flex items-center gap-3">
        <Badge variant="info">داده نمایشی</Badge>
        <span className="text-caption text-muted-foreground">
          این هویت نمونه است و حساب کاربری واقعی وجود ندارد.
        </span>
      </div>
      <section className="grid min-w-0 gap-5 lg:grid-cols-2">
        <Card className="min-w-0 p-5">
          <div className="mb-5 flex items-center gap-3">
            <span className="bg-primary/10 text-primary grid size-12 shrink-0 place-items-center rounded-full text-lg font-bold">
              {profile.fullName.trim().slice(0, 1)}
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
              این بخش با ورود به حساب در فاز ۷ فعال می‌شود.
            </p>
          </div>
          <DisabledFeature icon={KeyRound} title="تغییر رمز عبور" />
          <DisabledFeature icon={UserRound} title="نشست‌های فعال" />
        </Card>
        <Card className="border-danger/30 min-w-0 space-y-4 p-5">
          <div>
            <h2 className="text-section-title text-danger flex items-center gap-2 font-semibold">
              <AlertTriangle className="size-4" aria-hidden="true" />
              ناحیهٔ پرخطر
            </h2>
            <p className="text-caption text-muted-foreground mt-2">
              این بخش با ورود به حساب در فاز ۷ فعال می‌شود.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-medium">حذف حساب</p>
              <p className="text-caption text-muted-foreground">
                حساب نمونه‌ای برای حذف وجود ندارد.
              </p>
            </div>
            <Button type="button" variant="danger" disabled>
              حذف حساب
            </Button>
          </div>
        </Card>
      </section>
    </main>
  );
}
