"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, Bell, BellOff, Pin, PinOff, Plus, Save } from "lucide-react";
import {
  archiveNoteAction,
  dismissNotificationAction,
  markNotificationReadAction,
  saveNoteAction,
  setInstallmentReminderDaysAction,
} from "@/app/actions/notes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatJalaliDate } from "@/lib/format/dates";
import {
  NOTE_TARGET_TYPES,
  type InAppNotification,
  type Note,
  type NoteTargetType,
} from "./types";

type Props = {
  notes: Note[];
  archivedNotes: Note[];
  notifications: InAppNotification[];
  reminderDays: number;
  today: string;
};
const targetLabels: Record<NoteTargetType, string> = {
  transaction: "تراکنش",
  account: "حساب",
  goal: "هدف",
  installment: "قسط",
  debt: "بدهی",
  asset: "دارایی",
  portfolio_trade: "معامله",
};

export function NotesPageClient({
  notes,
  archivedNotes,
  notifications,
  reminderDays,
  today,
}: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState<Note | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [targetType, setTargetType] = useState<NoteTargetType | "">("");
  const [pinned, setPinned] = useState(false);
  const [days, setDays] = useState(String(reminderDays));
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const displayedNotes = showArchived ? archivedNotes : notes;
  const visibleNotes = displayedNotes.filter((note) =>
    `${note.title} ${note.content}`
      .toLocaleLowerCase()
      .includes(search.trim().toLocaleLowerCase()),
  );

  function startEdit(note: Note) {
    setEditing(note);
    setTargetType(note.targetType ?? "");
    setPinned(note.isPinned);
    const form = document.querySelector<HTMLFormElement>("#note-form");
    if (form) {
      (form.elements.namedItem("title") as HTMLInputElement).value = note.title;
      (form.elements.namedItem("content") as HTMLTextAreaElement).value =
        note.content;
      (form.elements.namedItem("targetId") as HTMLInputElement).value =
        note.targetId ?? "";
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function save(formData: FormData) {
    setBusy(true);
    setMessage("");
    const type = String(formData.get("targetType") || "") as
      NoteTargetType | "";
    const id = String(formData.get("targetId") || "").trim();
    const result = await saveNoteAction({
      ...(editing
        ? { id: editing.id }
        : { idempotencyKey: crypto.randomUUID() }),
      title: String(formData.get("title") || ""),
      content: String(formData.get("content") || ""),
      targetType: type || null,
      targetId: id || null,
      isPinned: pinned,
    });
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setEditing(null);
    setTargetType("");
    setPinned(false);
    setMessage("یادداشت ذخیره شد.");
    (document.querySelector("#note-form") as HTMLFormElement | null)?.reset();
    router.refresh();
  }

  async function archive(id: string) {
    const result = await archiveNoteAction({ id });
    setMessage(result.ok ? "یادداشت بایگانی شد." : result.message);
    router.refresh();
  }

  async function updateReminder() {
    const result = await setInstallmentReminderDaysAction({
      days: Number(days),
    });
    setMessage(result.ok ? "تنظیم یادآوری ذخیره شد." : result.message);
    router.refresh();
  }

  async function notificationAction(id: string, dismiss: boolean) {
    const result = dismiss
      ? await dismissNotificationAction({ id })
      : await markNotificationReadAction({ id });
    setMessage(result.ok ? "وضعیت اعلان به‌روز شد." : result.message);
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8" dir="rtl">
      <header className="space-y-1">
        <p className="text-primary text-sm font-semibold">فضای شخصی</p>
        <h1 className="text-2xl font-bold sm:text-3xl">
          یادداشت‌ها و اعلان‌ها
        </h1>
        <p className="text-muted-foreground">
          یادداشت‌های شما و یادآوری‌های یک‌بارهٔ سررسیدها؛ تاریخ امروز{" "}
          {formatJalaliDate(today, "short")}
        </p>
      </header>

      <section className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(18rem,0.8fr)]">
        <form
          id="note-form"
          action={save}
          className="bg-card border-border space-y-4 rounded-2xl border p-5 shadow-sm"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">
              {editing ? "ویرایش یادداشت" : "یادداشت تازه"}
            </h2>
            {editing && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setEditing(null);
                  setTargetType("");
                  setPinned(false);
                }}
              >
                لغو ویرایش
              </Button>
            )}
          </div>
          <label className="block space-y-1.5 text-sm font-medium">
            عنوان
            <Input
              name="title"
              required
              maxLength={120}
              placeholder="مثلاً برنامهٔ ماهانه"
            />
          </label>
          <label className="block space-y-1.5 text-sm font-medium">
            متن یادداشت
            <Textarea
              name="content"
              required
              maxLength={10000}
              rows={5}
              placeholder="جزئیات یادداشت..."
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5 text-sm font-medium">
              پیوند اختیاری به یک رکورد
              <select
                name="targetType"
                value={targetType}
                onChange={(event) =>
                  setTargetType(event.target.value as NoteTargetType | "")
                }
                className="border-input bg-background h-10 w-full rounded-md border px-3 text-sm"
              >
                <option value="">بدون پیوند</option>
                {NOTE_TARGET_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {targetLabels[type]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              شناسهٔ رکورد
              <Input
                name="targetId"
                disabled={!targetType}
                placeholder={
                  targetType ? "UUID رکورد" : "ابتدا نوع پیوند را انتخاب کنید"
                }
                dir="ltr"
              />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(event) => setPinned(event.target.checked)}
            />{" "}
            سنجاق‌کردن یادداشت
          </label>
          {message && (
            <p role="status" className="text-muted-foreground text-sm">
              {message}
            </p>
          )}
          <Button type="submit" disabled={busy} className="gap-2">
            <Save className="size-4" />
            {busy ? "در حال ذخیره..." : "ذخیرهٔ یادداشت"}
          </Button>
        </form>

        <section className="bg-card border-border rounded-2xl border p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Bell className="text-primary size-5" />
            <h2 className="text-lg font-semibold">اعلان‌های درون‌برنامه‌ای</h2>
            <span className="bg-primary/10 text-primary rounded-full px-2 py-0.5 text-xs">
              {notifications.filter((item) => !item.readAt).length} خوانده‌نشده
            </span>
          </div>
          {notifications.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              اعلان تازه‌ای ندارید.
            </p>
          ) : (
            <ul className="space-y-3">
              {notifications.map((item) => (
                <li
                  key={item.id}
                  className="border-border rounded-xl border p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{item.title}</p>
                      <p className="text-muted-foreground mt-1 text-sm">
                        {item.body}
                      </p>
                      <time className="text-muted-foreground mt-2 block text-xs">
                        سررسید: {formatJalaliDate(item.dueDate, "short")}
                      </time>
                    </div>
                    {!item.readAt && (
                      <span
                        className="bg-primary mt-1 size-2 shrink-0 rounded-full"
                        aria-label="خوانده‌نشده"
                      />
                    )}
                  </div>
                  <div className="mt-3 flex gap-2">
                    {!item.readAt && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => notificationAction(item.id, false)}
                      >
                        خواندم
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => notificationAction(item.id, true)}
                    >
                      <BellOff className="me-1 size-3.5" />
                      ردکردن
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="border-border mt-5 border-t pt-4">
            <label className="block space-y-2 text-sm font-medium">
              یادآوری قسط، چند روز پیش از سررسید؟
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={0}
                  max={30}
                  value={days}
                  onChange={(event) => setDays(event.target.value)}
                  className="max-w-24"
                />
                <span className="text-muted-foreground">روز (۰ تا ۳۰)</span>
                <Button variant="outline" size="sm" onClick={updateReminder}>
                  ذخیره
                </Button>
              </div>
            </label>
            <p className="text-muted-foreground mt-2 text-xs">
              برای بدهی‌ها، مهلت از تنظیم هر بدهی گرفته می‌شود. هر سررسید حداکثر
              یک اعلان می‌سازد.
            </p>
          </div>
        </section>
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-semibold">
              {showArchived ? "یادداشت‌های بایگانی‌شده" : "یادداشت‌های من"}
            </h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowArchived((value) => !value)}
            >
              {showArchived ? "بازگشت به یادداشت‌ها" : "نمایش بایگانی‌شده‌ها"}
            </Button>
          </div>
          <div className="flex items-center gap-3">
            <Input
              type="search"
              aria-label="جستجو در یادداشت‌ها"
              placeholder="جستجو در یادداشت‌ها"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="w-52"
            />
            <span className="text-muted-foreground text-sm">
              {visibleNotes.length} یادداشت
            </span>
          </div>
        </div>
        {displayedNotes.length === 0 ? (
          <div className="bg-card border-border rounded-2xl border p-8 text-center">
            <Plus className="text-muted-foreground mx-auto mb-2 size-6" />
            <p className="font-medium">
              {showArchived
                ? "یادداشت بایگانی‌شده‌ای ندارید"
                : "هنوز یادداشتی ندارید"}
            </p>
            {!showArchived && (
              <p className="text-muted-foreground mt-1 text-sm">
                از فرم بالا یادداشت اولتان را بسازید.
              </p>
            )}
          </div>
        ) : visibleNotes.length === 0 ? (
          <p className="text-muted-foreground bg-card border-border rounded-2xl border p-6 text-center text-sm">
            یادداشتی با این عبارت پیدا نشد.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {visibleNotes.map((note) => (
              <article
                key={note.id}
                className="bg-card border-border rounded-2xl border p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="truncate font-semibold">{note.title}</h3>
                      {note.isPinned && (
                        <Pin
                          className="text-primary size-3.5"
                          aria-label="سنجاق‌شده"
                        />
                      )}
                      {note.archivedAt && (
                        <span className="text-muted-foreground text-xs">
                          بایگانی‌شده
                        </span>
                      )}
                    </div>
                    <p className="text-muted-foreground mt-2 line-clamp-5 text-sm whitespace-pre-wrap">
                      {note.content}
                    </p>
                  </div>
                </div>
                {note.targetType && (
                  <p className="text-muted-foreground mt-3 truncate text-xs">
                    پیوند: {targetLabels[note.targetType]} ·{" "}
                    <span dir="ltr">{note.targetId}</span>
                  </p>
                )}
                {!note.archivedAt && (
                  <div className="mt-4 flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => startEdit(note)}
                    >
                      {note.isPinned ? (
                        <PinOff className="me-1 size-3.5" />
                      ) : (
                        <Pin className="me-1 size-3.5" />
                      )}
                      ویرایش
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => archive(note.id)}
                    >
                      <Archive className="me-1 size-3.5" />
                      بایگانی
                    </Button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
