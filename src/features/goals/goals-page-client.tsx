"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Award, CalendarDays, CarFront, GraduationCap, Laptop, Plane, Plus, Target, WalletCards } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, JalaliDatePicker, MoneyInput, PageHeader, SectionCard, StatCard } from "@/components/dara";
import { MoneyText } from "@/features/shared/money-text";
import type { Goal, GoalIconKey, GoalPriority } from "@/features/goals/types";
import { getEstimatedCompletionDate, getGoalDisplayMetrics, getOverallGoalProgress, getTotalSavedThisMonth } from "@/features/goals/selectors";
import { formatJalaliDate } from "@/lib/format/dates";
import { addIsoDays, isIsoDate } from "@/lib/format/jalali-date";
import { formatNumberFa } from "@/lib/format/numbers";
import { integerAmountSchema } from "@/lib/validation/amount";
import { useIdempotencyKey } from "@/lib/idempotency/use-idempotency-key";
import { createGoalAction, updateGoalAction, addGoalContributionAction, voidGoalContributionAction, archiveGoalAction } from "@/app/actions/goals";

const goalSchema = z.object({
  title: z.string().trim().min(1, "عنوان هدف را وارد کنید.").max(120),
  target: integerAmountSchema({ requiredMessage: "مبلغ هدف را وارد کنید.", positiveMessage: "مبلغ هدف باید بیشتر از صفر باشد." }),
  startDate: z.string().refine(isIsoDate, "تاریخ شروع را انتخاب کنید."),
  dueDate: z.string().optional().refine((value) => !value || isIsoDate(value), "تاریخ پایان معتبر نیست."),
  priority: z.enum(["high", "medium", "low"]),
  note: z.string().max(2000),
}).superRefine((value, context) => {
  if (value.dueDate && value.dueDate <= value.startDate) context.addIssue({ code: "custom", path: ["dueDate"], message: "تاریخ پایان باید بعد از تاریخ شروع باشد." });
});
type GoalForm = z.input<typeof goalSchema>;

const contributionSchema = z.object({
  amount: integerAmountSchema({ requiredMessage: "مبلغ پس‌انداز را وارد کنید.", positiveMessage: "مبلغ باید بیشتر از صفر باشد." }),
  date: z.string().refine(isIsoDate, "تاریخ را انتخاب کنید."),
  note: z.string().max(2000),
});
type ContributionForm = z.input<typeof contributionSchema>;
const icons: Record<GoalIconKey, typeof Target> = { car: CarFront, plane: Plane, laptop: Laptop, graduation: GraduationCap };
const priorityLabel: Record<GoalPriority, string> = { high: "زیاد", medium: "متوسط", low: "کم" };
const gradient: Record<Goal["gradient"], string> = { green: "from-primary/25 to-card", blue: "from-info/20 to-card", violet: "from-chart-5/20 to-card", amber: "from-warning/20 to-card" };
const standaloneNotice = "این مبلغ از موجودی حساب‌ها کم نمی‌شود؛ فقط به عنوان پس‌انداز این هدف ثبت می‌شود.";

function GoalEditorDialog({ goal, today, open, onOpenChange }: { goal?: Goal; today: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const form = useForm<GoalForm>({ resolver: zodResolver(goalSchema), defaultValues: { title: goal?.title ?? "", target: goal?.targetAmount.amount, startDate: goal?.startDate.slice(0, 10) ?? today, dueDate: goal?.dueDate.slice(0, 10) ?? "", priority: goal?.priority ?? "medium", note: goal?.note ?? "" } });
  const startDate = useWatch({ control: form.control, name: "startDate" });
  async function submit(values: GoalForm) {
    setError("");
    const targetMinor = BigInt(values.target as number | bigint).toString();
    const result = goal
      ? await updateGoalAction({ goalId: goal.id, title: values.title, targetMinor, dueDate: values.dueDate || null, priority: values.priority, note: values.note || null })
      : await createGoalAction({ title: values.title, targetMinor, startDate: values.startDate, dueDate: values.dueDate || null, priority: values.priority, note: values.note || null });
    if (!result.ok) { setError(result.message); return; }
    router.refresh();
    onOpenChange(false);
  }
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>{goal ? "ویرایش هدف" : "ایجاد هدف جدید"}</DialogTitle><DialogDescription>{goal ? "تاریخ شروع و ارز هدف پس از ایجاد تغییر نمی‌کنند." : "هدف پس‌انداز خود را ثبت کنید."}</DialogDescription></DialogHeader>
    <form className="space-y-4" onSubmit={form.handleSubmit(submit)}>
      <div className="space-y-2"><Label htmlFor="goal-title">عنوان هدف</Label><Input id="goal-title" {...form.register("title")} />{form.formState.errors.title && <p role="alert" className="text-danger text-caption">{form.formState.errors.title.message}</p>}</div>
      <div className="space-y-2"><Label htmlFor="goal-target">مبلغ هدف</Label><Controller control={form.control} name="target" render={({ field, fieldState }) => <MoneyInput id="goal-target" value={field.value} onChange={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} helperAmount />} />{form.formState.errors.target && <p role="alert" className="text-danger text-caption">{form.formState.errors.target.message?.toString()}</p>}</div>
      {!goal && <div className="space-y-2"><Label>تاریخ شروع</Label><Controller control={form.control} name="startDate" render={({ field, fieldState }) => <JalaliDatePicker id="goal-start" value={field.value} onChange={field.onChange} label="تاریخ شروع هدف" error={fieldState.error?.message} />} /></div>}
      <div className="space-y-2"><Label>تاریخ پایان (اختیاری)</Label><Controller control={form.control} name="dueDate" render={({ field, fieldState }) => <JalaliDatePicker id="goal-due" value={field.value} onChange={field.onChange} min={addIsoDays(startDate || goal?.startDate.slice(0, 10) || today, 1)} label="تاریخ پایان هدف" error={fieldState.error?.message} />} />{form.formState.errors.dueDate && <p role="alert" className="text-danger text-caption">{form.formState.errors.dueDate.message}</p>}</div>
      <div className="space-y-2"><Label htmlFor="goal-priority">اولویت</Label><select id="goal-priority" {...form.register("priority")} className="border-input bg-background h-10 w-full rounded-md border px-3"><option value="high">زیاد</option><option value="medium">متوسط</option><option value="low">کم</option></select></div>
      <div className="space-y-2"><Label htmlFor="goal-note">یادداشت (اختیاری)</Label><Textarea id="goal-note" maxLength={2000} {...form.register("note")} /></div>
      {error && <p role="alert" className="text-danger text-caption">{error}</p>}
      <DialogFooter><Button type="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? "در حال ثبت…" : goal ? "ذخیره تغییرات" : "ایجاد هدف"}</Button></DialogFooter>
    </form></DialogContent></Dialog>;
}

function ContributionDialog({ goal, today, open, onOpenChange }: { goal: Goal; today: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const keys = useIdempotencyKey();
  const [error, setError] = useState("");
  const form = useForm<ContributionForm>({ resolver: zodResolver(contributionSchema), defaultValues: { amount: undefined, date: today, note: "" } });
  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      keys.reset();
      form.reset({ amount: undefined, date: today, note: "" });
      setError("");
    }
    onOpenChange(nextOpen);
  }
  async function submit(values: ContributionForm) {
    setError("");
    const payload = { goalId: goal.id, amountMinor: BigInt(values.amount as number | bigint).toString(), contributedOn: values.date, note: values.note || null };
    const result = await addGoalContributionAction({ ...payload, goalStartDate: goal.startDate.slice(0, 10), idempotencyKey: keys.keyFor(payload) });
    if (!result.ok) { setError(result.message); return; }
    keys.reset(); router.refresh(); handleOpenChange(false);
  }
  return <Dialog open={open} onOpenChange={handleOpenChange}><DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>افزودن پس‌انداز</DialogTitle><DialogDescription>{goal.title}</DialogDescription></DialogHeader>
    <div className="border-info/25 bg-info/5 text-caption rounded-xl border p-3 leading-6">{standaloneNotice}</div>
    <form className="space-y-4" onSubmit={form.handleSubmit(submit)}><div className="space-y-2"><Label>مبلغ پس‌انداز</Label><Controller control={form.control} name="amount" render={({ field, fieldState }) => <MoneyInput value={field.value} onChange={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} helperAmount />} />{form.formState.errors.amount && <p role="alert" className="text-danger text-caption">{form.formState.errors.amount.message?.toString()}</p>}</div>
      <div className="space-y-2"><Label>تاریخ مشارکت</Label><Controller control={form.control} name="date" render={({ field, fieldState }) => <JalaliDatePicker value={field.value} onChange={field.onChange} min={goal.startDate.slice(0, 10)} max={addIsoDays(today, 30)} label="تاریخ مشارکت" error={fieldState.error?.message} />} /></div>
      <div className="space-y-2"><Label>یادداشت (اختیاری)</Label><Textarea maxLength={2000} {...form.register("note")} /></div>{error && <p role="alert" className="text-danger text-caption">{error}</p>}
      <DialogFooter><Button type="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? "در حال ثبت…" : "ثبت پس‌انداز"}</Button></DialogFooter></form></DialogContent></Dialog>;
}

function ReasonDialog({ title, description, onConfirm, open, onOpenChange }: { title: string; description: string; onConfirm: (reason: string | null) => Promise<{ ok: boolean; message?: string }>; open: boolean; onOpenChange: (open: boolean) => void }) {
  const [reason, setReason] = useState(""); const [error, setError] = useState(""); const [pending, setPending] = useState(false); const router = useRouter();
  async function confirmAction() { setPending(true); setError(""); const result = await onConfirm(reason.trim() || null); setPending(false); if (!result.ok) { setError(result.message ?? "عملیات انجام نشد."); return; } router.refresh(); onOpenChange(false); setReason(""); }
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent dir="rtl"><DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader><div className="space-y-2"><Label>دلیل (اختیاری)</Label><Textarea value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} />{error && <p role="alert" className="text-danger text-caption">{error}</p>}</div><DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>انصراف</Button><Button disabled={pending} onClick={confirmAction}>{pending ? "در حال انجام…" : "تأیید"}</Button></DialogFooter></DialogContent></Dialog>;
}

function GoalDetailsDialog({ goal, open, onOpenChange }: { goal: Goal; open: boolean; onOpenChange: (open: boolean) => void }) {
  const [voiding, setVoiding] = useState<string | null>(null);
  const [voidTarget, setVoidTarget] = useState<string | null>(null);
  return <><Dialog open={open} onOpenChange={onOpenChange}><DialogContent dir="rtl" className="max-h-[85dvh] overflow-y-auto"><DialogHeader><DialogTitle>{goal.title}</DialogTitle><DialogDescription>تاریخچهٔ مشارکت‌های این هدف</DialogDescription></DialogHeader>
    {goal.contributions.length ? <ul className="divide-border divide-y">{goal.contributions.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="text-caption text-muted-foreground">{formatJalaliDate(item.date, "medium")}</p><p className="font-semibold"><MoneyText value={item.amount} /></p>{item.note && <p className="text-caption text-muted-foreground">{item.note}</p>}</div><div className="flex items-center gap-2">{item.status === "void" ? <Badge variant="danger">باطل‌شده</Badge> : <><Badge variant="success">فعال</Badge><Button size="sm" variant="outline" onClick={() => setVoidTarget(item.id)}>ابطال</Button></>}</div></li>)}</ul> : <EmptyState title="مشارکتی ثبت نشده" description="هنوز پس‌اندازی برای این هدف ثبت نشده است." />}
    <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>بستن</Button></DialogFooter></DialogContent></Dialog>
    {voidTarget && <ReasonDialog open onOpenChange={(value) => !value && setVoidTarget(null)} title="ابطال مشارکت" description="این مشارکت در تاریخچه باقی می‌ماند و از مبلغ فعال کم می‌شود." onConfirm={async (reason) => { setVoiding(voidTarget); const result = await voidGoalContributionAction({ contributionId: voidTarget, reason }); setVoiding(null); return result; }} />}
    {voiding && <span className="sr-only" aria-live="polite">در حال ابطال مشارکت</span>}
  </>;
}

function GoalCard({ goal, today, onDetails, onEdit, onArchive }: { goal: Goal; today: string; onDetails: () => void; onEdit: () => void; onArchive: () => void }) {
  const [contributeOpen, setContributeOpen] = useState(false);
  const Icon = icons[goal.icon] ?? Target;
  const metrics = getGoalDisplayMetrics(goal);
  const progress = metrics.progressPercent;
  const estimate = getEstimatedCompletionDate(goal, today);
  return <article className="border-border bg-card rounded-2xl border p-4 sm:p-5"><div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center"><div className={`bg-gradient-to-br ${gradient[goal.gradient]} grid size-14 place-items-center rounded-2xl`}><Icon className="text-primary size-7" aria-hidden="true" /></div><div className="min-w-0 space-y-2"><div className="flex flex-wrap items-center gap-2"><h2 className="text-base font-semibold">{goal.title}</h2><Badge variant={goal.status === "completed" ? "success" : "info"}>{goal.status === "completed" ? "تکمیل‌شده" : "در مسیر"}</Badge><Badge variant="neutral">اولویت {priorityLabel[goal.priority]}</Badge></div><p className="text-caption text-muted-foreground">هدف: <MoneyText value={goal.targetAmount} /></p><div className="text-caption flex flex-wrap justify-between gap-2"><span>پس‌انداز: <MoneyText value={metrics.current} /></span><span>باقی‌مانده: <MoneyText value={metrics.remaining} /></span></div><div className="flex items-center gap-3"><Progress value={progress} aria-label={`پیشرفت ${goal.title}: ${Math.round(progress)} درصد`} /><span className="text-caption shrink-0">{formatNumberFa(Math.round(progress))}٪</span></div></div><div className="flex flex-col items-start gap-2 sm:items-end"><p className="text-caption text-muted-foreground">{goal.dueDate ? `مهلت: ${formatJalaliDate(goal.dueDate, "short")}` : "بدون تاریخ پایان"}</p><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={onDetails}>جزئیات</Button>{!goal.archived && <><Button size="sm" onClick={() => setContributeOpen(true)}>افزودن پس‌انداز</Button><Button size="sm" variant="outline" onClick={onEdit}>ویرایش</Button><Button size="sm" variant="ghost" onClick={onArchive}>بایگانی</Button></>}</div></div></div><p className="text-caption text-muted-foreground mt-3">تخمین رسیدن به هدف: {estimate ? formatJalaliDate(estimate, "medium") : "—"} <span className="text-warning">(تخمین)</span></p><ContributionDialog goal={goal} today={today} open={contributeOpen} onOpenChange={setContributeOpen} /></article>;
}

export function GoalsPageClient({ goals, today }: { goals: Goal[]; today: string }) {
  const [showArchived, setShowArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [archiving, setArchiving] = useState<Goal | null>(null);
  const activeGoals = useMemo(() => goals.filter((goal) => !goal.archived), [goals]);
  const archivedGoals = useMemo(() => goals.filter((goal) => goal.archived), [goals]);
  const overview = useMemo(() => getOverallGoalProgress(activeGoals), [activeGoals]);
  const savedThisMonth = useMemo(() => getTotalSavedThisMonth(activeGoals, today), [activeGoals, today]);
  const activeCount = activeGoals.filter((goal) => goal.status === "in_progress").length;
  const selected = selectedId ? goals.find((goal) => goal.id === selectedId) ?? null : null;
  return <main className="mx-auto w-full max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
    <PageHeader title="پس‌انداز و اهداف" subtitle="اهداف و مشارکت‌های پس‌انداز شما" icon={Target} action={<Button onClick={() => setCreating(true)}><Plus className="me-2 size-4" />ایجاد هدف جدید</Button>} />
    <div className="border-info/25 bg-info/5 text-caption rounded-xl border p-3 leading-6">{standaloneNotice}</div>
    <section aria-label="خلاصه اهداف" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><StatCard title="کل پس‌انداز اهداف" value={<MoneyText value={overview.saved} />} icon={WalletCards} className="surface-glow" /><StatCard title="اهداف فعال" value={formatNumberFa(activeCount)} unit="هدف" icon={Target} /><StatCard title="پیشرفت کلی" value={`${formatNumberFa(Math.round(overview.percentage))}٪`} icon={Award} /><StatCard title="پس‌انداز این ماه" value={<MoneyText value={savedThisMonth} />} icon={CalendarDays} /></section>
    <section className="space-y-4">{activeGoals.length ? activeGoals.map((goal) => <GoalCard key={goal.id} goal={goal} today={today} onDetails={() => setSelectedId(goal.id)} onEdit={() => setEditing(goal)} onArchive={() => setArchiving(goal)} />) : <EmptyState title="اولین هدف پس‌انداز خود را بسازید" description="با ایجاد هدف، مبلغ و پیشرفت پس‌انداز خود را دنبال کنید." action={<Button onClick={() => setCreating(true)}>ایجاد هدف جدید</Button>} />}</section>
    <SectionCard title="پیشرفت کلی اهداف" icon={Target}>{activeGoals.length ? <div className="text-caption space-y-2"><p>جمع پس‌انداز: <MoneyText value={overview.saved} /></p><p>جمع مبلغ هدف‌ها: <MoneyText value={overview.target} /></p><Progress value={overview.percentage} aria-label="پیشرفت وزنی اهداف" /></div> : <EmptyState title="هدفی برای محاسبه نیست" />}</SectionCard>
    <SectionCard title="نکته»" icon={Award}><p className="text-caption leading-6">مشارکت‌های این بخش فقط تاریخچهٔ پس‌انداز هدف را ثبت می‌کنند و موجودی حساب‌ها یا دفتر تراکنش را تغییر نمی‌دهند.</p></SectionCard>
    <div className="flex justify-start"><Button variant="outline" onClick={() => setShowArchived((value) => !value)}>{showArchived ? "پنهان‌کردن بایگانی‌شده‌ها" : "نمایش بایگانی‌شده‌ها"} ({formatNumberFa(archivedGoals.length)})</Button></div>
    {showArchived && <section aria-label="اهداف بایگانی‌شده" className="space-y-4">{archivedGoals.length ? archivedGoals.map((goal) => <GoalCard key={goal.id} goal={goal} today={today} onDetails={() => setSelectedId(goal.id)} onEdit={() => setEditing(goal)} onArchive={() => setArchiving(goal)} />) : <EmptyState title="هدف بایگانی‌شده‌ای وجود ندارد" />}</section>}
    <GoalEditorDialog key={editing?.id ?? "new-goal"} today={today} open={creating || Boolean(editing)} goal={editing ?? undefined} onOpenChange={(open) => { if (!open) { setCreating(false); setEditing(null); } }} />
    {selected && <GoalDetailsDialog goal={selected} open onOpenChange={(open) => !open && setSelectedId(null)} />}
    {archiving && <ReasonDialog open title="بایگانی هدف" description="هدف و سابقهٔ مشارکت‌ها حفظ می‌شوند و افزودن پس‌انداز جدید غیرفعال خواهد شد." onOpenChange={(open) => !open && setArchiving(null)} onConfirm={(reason) => archiveGoalAction({ goalId: archiving.id, reason })} />}
  </main>;
}
