"use client";

import { useMemo, useState } from "react";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import {
  Award,
  CalendarDays,
  CarFront,
  GraduationCap,
  Laptop,
  Plane,
  Plus,
  Target,
  WalletCards,
} from "lucide-react";
import {
  Cell,
  ChartContainer,
  ChartTooltip,
  Pie,
  PieChart,
  ResponsiveContainer,
} from "@/components/ui/chart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  EmptyState,
  JalaliDatePicker,
  MoneyInput,
  PageHeader,
  SectionCard,
  StatCard,
} from "@/components/dara";
import { MoneyText } from "@/features/shared/money-text";
import type { Goal, GoalIconKey } from "@/features/goals/types";
import {
  getEstimatedCompletionDate,
  getGoalCurrentAmount,
  getGoalProgressPercent,
  getGoalRemaining,
  getOverallGoalProgress,
  getTotalSavedThisMonth,
} from "@/features/goals/selectors";
import { formatJalaliDate } from "@/lib/format/dates";
import { addIsoDays, isIsoDate } from "@/lib/format/jalali-date";
import { formatNumberFa } from "@/lib/format/numbers";
import { getTodayIso } from "@/lib/format/today";
import { integerAmountSchema } from "@/lib/validation/amount";

const amountSchema = integerAmountSchema({
  requiredMessage: "مبلغ هدف را وارد کنید.",
  positiveMessage: "مبلغ هدف باید بیشتر از صفر باشد.",
});
const isoDateSchema = (message: string) =>
  z
    .string()
    .optional()
    .refine((value) => Boolean(value && isIsoDate(value)), message);

const goalSchema = z
  .object({
    title: z.string().trim().min(1, "عنوان هدف را وارد کنید."),
    targetAmount: amountSchema,
    startDate: isoDateSchema("تاریخ شروع را انتخاب کنید."),
    dueDate: isoDateSchema("تاریخ پایان را انتخاب کنید."),
  })
  .superRefine((values, context) => {
    if (
      values.startDate &&
      values.dueDate &&
      values.dueDate <= values.startDate
    ) {
      context.addIssue({
        code: "custom",
        path: ["dueDate"],
        message: "تاریخ پایان باید بعد از تاریخ شروع باشد.",
      });
    }
  });
type GoalFormInput = z.input<typeof goalSchema>;
type GoalFormValues = z.output<typeof goalSchema>;

const iconByKey = {
  car: CarFront,
  plane: Plane,
  laptop: Laptop,
  graduation: GraduationCap,
} satisfies Record<GoalIconKey, typeof CarFront>;
const gradientByKey = {
  green: "from-primary/30 via-primary/10 to-card",
  blue: "from-info/25 via-info/5 to-card",
  violet: "from-chart-5/25 via-chart-5/5 to-card",
  amber: "from-warning/25 via-warning/5 to-card",
};

function GoalCreateDialog() {
  const [open, setOpen] = useState(false);
  const form = useForm<GoalFormInput, unknown, GoalFormValues>({
    resolver: zodResolver(goalSchema),
    defaultValues: {
      title: "",
      targetAmount: undefined,
      startDate: "",
      dueDate: "",
    },
  });
  const submit = form.handleSubmit(() => {
    toast.info("نمایشی: ذخیره نشد", {
      description: "هدف در این نسخه ذخیره نمی‌شود.",
    });
    form.reset();
    setOpen(false);
  });
  const startDate = useWatch({ control: form.control, name: "startDate" });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="me-2 size-4" />
          ایجاد هدف جدید
        </Button>
      </DialogTrigger>
      <DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>ایجاد هدف جدید</DialogTitle>
          <DialogDescription>
            این فرم فقط نمایشی است و داده‌ای ذخیره نمی‌شود.
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor="goal-title">عنوان هدف</Label>
            <Input
              id="goal-title"
              {...form.register("title")}
              placeholder="مثلاً سفر خانوادگی"
            />
            {form.formState.errors.title && (
              <p role="alert" className="text-danger text-caption">
                {form.formState.errors.title.message}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="goal-target">مبلغ هدف</Label>
            <Controller
              control={form.control}
              name="targetAmount"
              render={({ field, fieldState, formState }) => (
                <MoneyInput
                  id="goal-target"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  placeholder="مبلغ را وارد کنید"
                  helperAmount
                  error={
                    fieldState.isTouched || formState.isSubmitted
                      ? fieldState.error?.message
                      : undefined
                  }
                />
              )}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="goal-start">تاریخ شروع</Label>
              <Controller
                control={form.control}
                name="startDate"
                render={({ field, fieldState, formState }) => (
                  <JalaliDatePicker
                    id="goal-start"
                    value={field.value}
                    onChange={(value) => {
                      field.onChange(value);
                      field.onBlur();
                    }}
                    placeholder="انتخاب تاریخ شروع"
                    label="تاریخ شروع هدف"
                    error={
                      fieldState.isTouched || formState.isSubmitted
                        ? fieldState.error?.message
                        : undefined
                    }
                  />
                )}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="goal-due">تاریخ پایان</Label>
              <Controller
                control={form.control}
                name="dueDate"
                render={({ field, fieldState, formState }) => (
                  <JalaliDatePicker
                    id="goal-due"
                    value={field.value}
                    onChange={(value) => {
                      field.onChange(value);
                      field.onBlur();
                    }}
                    placeholder="انتخاب تاریخ پایان"
                    label="تاریخ پایان هدف"
                    min={startDate ? addIsoDays(startDate, 1) : undefined}
                    error={
                      fieldState.isTouched || formState.isSubmitted
                        ? fieldState.error?.message
                        : undefined
                    }
                  />
                )}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit">ثبت نمایشی</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Shows goal progress and date estimates without writing contributions.
export function GoalsPageClient({
  goals,
  currentMonth,
}: {
  goals: Goal[];
  currentMonth: string;
}) {
  const [selectedGoal, setSelectedGoal] = useState<Goal | null>(null);
  const overview = useMemo(() => getOverallGoalProgress(goals), [goals]);
  const savedThisMonth = useMemo(
    () => getTotalSavedThisMonth(goals, currentMonth),
    [goals, currentMonth],
  );
  const donutSaved = Math.min(overview.saved.amount, overview.target.amount);
  const donutData = [
    { label: "پس‌اندازشده", amount: donutSaved, color: "var(--chart-1)" },
    {
      label: "باقی‌مانده",
      amount: Math.max(0, overview.target.amount - donutSaved),
      color: "var(--muted)",
    },
  ];

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="پس‌انداز و اهداف"
        subtitle="هدف‌ها و مشارکت‌های مالی نمونه"
        icon={Target}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="info">داده نمایشی</Badge>
            <GoalCreateDialog />
          </div>
        }
      />

      <section
        aria-label="خلاصه اهداف"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          title="کل پس‌انداز اهداف"
          value={<MoneyText value={overview.saved} />}
          icon={WalletCards}
          className="surface-glow"
        />
        <StatCard
          title="اهداف فعال"
          value={formatNumberFa(
            goals.filter((goal) => goal.status === "in_progress").length,
          )}
          unit="هدف"
          icon={Target}
        />
        <StatCard
          title="پیشرفت کلی"
          value={`${formatNumberFa(Math.round(overview.percentage))}٪`}
          icon={Award}
        />
        <StatCard
          title="پس‌انداز این ماه"
          value={<MoneyText value={savedThisMonth} />}
          icon={CalendarDays}
        />
      </section>

      <section className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(19rem,0.8fr)]">
        <div className="space-y-4">
          {!goals.length ? (
            <EmptyState
              title="هدفی ساخته نشده"
              description="با ایجاد هدف، پیشرفت آن را در این بخش ببینید."
            />
          ) : (
            goals.map((goal) => {
              const Icon = iconByKey[goal.icon];
              const current = getGoalCurrentAmount(goal);
              const remaining = getGoalRemaining(goal);
              const progress = getGoalProgressPercent(goal);
              const estimate = getEstimatedCompletionDate(goal, getTodayIso());
              return (
                <article
                  key={goal.id}
                  className="border-border bg-card overflow-visible rounded-2xl border p-4 sm:p-5"
                >
                  <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
                    <div
                      className={`bg-gradient-to-br ${gradientByKey[goal.gradient]} grid size-16 place-items-center rounded-2xl`}
                    >
                      <Icon
                        className="text-primary size-8"
                        aria-hidden="true"
                      />
                    </div>
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold">
                          {goal.title}
                        </h2>
                        <Badge
                          variant={
                            goal.status === "completed" ? "success" : "info"
                          }
                        >
                          {goal.status === "completed"
                            ? "تکمیل‌شده"
                            : "در حال پیشرفت"}
                        </Badge>
                      </div>
                      <p className="text-caption text-muted-foreground">
                        هدف: <MoneyText value={goal.targetAmount} />
                      </p>
                      <div className="text-caption flex flex-wrap justify-between gap-2">
                        <span>
                          موجودی: <MoneyText value={current} />
                        </span>
                        <span>
                          باقی‌مانده: <MoneyText value={remaining} />
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <Progress
                          value={progress}
                          aria-label={`پیشرفت ${goal.title}: ${Math.round(progress)} درصد`}
                        />
                        <span className="text-caption shrink-0">
                          {formatNumberFa(Math.round(progress))}٪
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-row items-center justify-between gap-3 sm:flex-col sm:items-end">
                      <p className="text-caption text-muted-foreground">
                        {goal.status === "completed" ? "تکمیل در" : "مهلت"}
                        <br />
                        {formatJalaliDate(
                          goal.status === "completed"
                            ? goal.dueDate
                            : goal.dueDate,
                          "short",
                        )}
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSelectedGoal(goal)}
                      >
                        مشاهده جزئیات
                      </Button>
                    </div>
                  </div>
                  {goal.status === "in_progress" && estimate && (
                    <p className="text-caption text-muted-foreground mt-4">
                      تخمین تکمیل: {formatJalaliDate(estimate, "medium")}{" "}
                      <span className="text-warning">(تخمین نمایشی)</span>
                    </p>
                  )}
                </article>
              );
            })
          )}
        </div>

        <aside className="space-y-5">
          <SectionCard title="پیشرفت کلی اهداف" icon={Target}>
            {goals.length ? (
              <div className="grid grid-cols-2 items-center gap-3">
                <ChartContainer
                  config={{
                    saved: { label: "پس‌اندازشده", color: "--chart-1" },
                    remaining: { label: "باقی‌مانده", color: "--chart-6" },
                  }}
                  label="نمودار پیشرفت کلی اهداف"
                  className="h-44 w-full"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={donutData}
                        dataKey="amount"
                        nameKey="label"
                        innerRadius={42}
                        outerRadius={68}
                        stroke="none"
                      >
                        {donutData.map((slice) => (
                          <Cell key={slice.label} fill={slice.color} />
                        ))}
                      </Pie>
                      <ChartTooltip
                        formatter={(value) => [
                          `${formatNumberFa(Number(value ?? 0))} تومان`,
                          "مبلغ",
                        ]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </ChartContainer>
                <div className="text-caption min-w-0 space-y-3">
                  <div>
                    <p className="text-muted-foreground">جمع فعلی</p>
                    <p className="mt-1 break-words">
                      <MoneyText value={overview.saved} />
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">جمع هدف‌ها</p>
                    <p className="mt-1 break-words">
                      <MoneyText value={overview.target} />
                    </p>
                  </div>
                  <Badge variant="success">
                    {formatNumberFa(Math.round(overview.percentage))}٪ پیشرفت
                  </Badge>
                </div>
              </div>
            ) : (
              <EmptyState title="هدفی برای محاسبه نیست" />
            )}
          </SectionCard>
          <SectionCard title="نکته‌های نمونه" icon={Award}>
            <div className="from-primary/15 via-elevated to-card rounded-xl bg-gradient-to-br p-4">
              <p className="font-semibold">یک قدم در هر بار!</p>
              <p className="text-caption text-muted-foreground mt-2 leading-6">
                برای این پیش‌نمایش، مبلغ‌ها و پیشرفت‌ها ساختگی‌اند. انتخاب مبلغ
                و زمان‌بندی را بر اساس شرایط واقعی خودتان انجام دهید.
              </p>
            </div>
          </SectionCard>
        </aside>
      </section>

      <Dialog
        open={Boolean(selectedGoal)}
        onOpenChange={(open) => !open && setSelectedGoal(null)}
      >
        <DialogContent dir="rtl" className="max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{selectedGoal?.title}</DialogTitle>
            <DialogDescription>
              فهرست مشارکت‌های نمایشی این هدف
            </DialogDescription>
          </DialogHeader>
          {selectedGoal &&
            (selectedGoal.contributions.length ? (
              <ul className="divide-border divide-y">
                {selectedGoal.contributions.map((contribution) => (
                  <li
                    key={contribution.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3"
                  >
                    <span className="text-caption text-muted-foreground">
                      {formatJalaliDate(contribution.date, "medium")}
                    </span>
                    <MoneyText value={contribution.amount} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="مشارکتی ثبت نشده" />
            ))}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedGoal(null)}>
              بستن
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
