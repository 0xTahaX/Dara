// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NotesPageClient } from "@/features/notes/notes-page-client";
import type { InAppNotification, Note } from "@/features/notes/types";

const actions = vi.hoisted(() => ({
  save: vi.fn(),
  archive: vi.fn(),
  mark: vi.fn(),
  dismiss: vi.fn(),
  preference: vi.fn(),
}));
vi.mock("@/app/actions/notes", () => ({
  saveNoteAction: actions.save,
  archiveNoteAction: actions.archive,
  markNotificationReadAction: actions.mark,
  dismissNotificationAction: actions.dismiss,
  setInstallmentReminderDaysAction: actions.preference,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const noteId = "11111111-1111-4111-8111-111111111111";
const notificationId = "22222222-2222-4222-8222-222222222222";
const note = (overrides: Partial<Note> = {}): Note => ({
  id: noteId,
  title: "برنامهٔ سفر",
  content: "رزرو هتل و بلیت",
  targetType: null,
  targetId: null,
  isPinned: true,
  archivedAt: null,
  createdAt: "2026-12-01T10:00:00Z",
  updatedAt: "2026-12-01T10:00:00Z",
  ...overrides,
});
const notification: InAppNotification = {
  id: notificationId,
  type: "debt_due",
  debtId: noteId,
  installmentId: null,
  dueDate: "2026-12-10",
  title: "سررسید بدهی",
  body: "یادآوری نمونه",
  readAt: null,
  createdAt: "2026-12-01T10:00:00Z",
};

function renderPage(
  notes: Note[] = [],
  notifications: InAppNotification[] = [],
  archivedNotes: Note[] = [],
) {
  return render(
    <NotesPageClient
      notes={notes.filter((item) => !item.archivedAt)}
      archivedNotes={
        archivedNotes.length
          ? archivedNotes
          : notes.filter((item) => item.archivedAt)
      }
      notifications={notifications}
      reminderDays={3}
      today="2026-12-01"
    />,
  );
}

describe("notes and in-app notification UI", () => {
  it("shows the notes empty state and filters notes by title or body", async () => {
    const user = userEvent.setup();
    renderPage([
      note(),
      note({
        id: notificationId,
        title: "خرید هفتگی",
        content: "شیر و نان",
        isPinned: false,
      }),
    ]);
    expect(screen.getByText("برنامهٔ سفر")).toBeInTheDocument();
    const searchInput = screen.getByRole("searchbox", {
      name: "جستجو در یادداشت‌ها",
    });
    await user.type(searchInput, "هتل");
    expect(searchInput).toHaveValue("هتل");
    expect(screen.getByText("برنامهٔ سفر")).toBeInTheDocument();
    expect(screen.getByText("1 یادداشت")).toBeInTheDocument();
    expect(screen.queryByText("خرید هفتگی")).not.toBeInTheDocument();
    await user.clear(
      screen.getByRole("searchbox", { name: "جستجو در یادداشت‌ها" }),
    );
    expect(screen.getByText("خرید هفتگی")).toBeInTheDocument();
  });

  it("shows archived notes without offering edit or archive actions", async () => {
    const user = userEvent.setup();
    renderPage([], [], [note({ archivedAt: "2026-12-02T10:00:00Z" })]);
    await user.click(
      screen.getByRole("button", { name: "نمایش بایگانی‌شده‌ها" }),
    );
    expect(screen.getByText("برنامهٔ سفر")).toBeInTheDocument();
    expect(screen.getByText("بایگانی‌شده")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "ویرایش" }),
    ).not.toBeInTheDocument();
  });

  it("renders notification actions and invokes read, dismiss, and reminder preference actions", async () => {
    const user = userEvent.setup();
    actions.mark.mockResolvedValue({ ok: true, id: notificationId });
    actions.dismiss.mockResolvedValue({ ok: true, id: notificationId });
    actions.preference.mockResolvedValue({ ok: true, days: 5 });
    renderPage([], [notification]);
    expect(screen.getByText("1 خوانده‌نشده")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "خواندم" }));
    expect(actions.mark).toHaveBeenCalledWith({ id: notificationId });
    await user.click(screen.getByRole("button", { name: "ردکردن" }));
    expect(actions.dismiss).toHaveBeenCalledWith({ id: notificationId });
    await user.clear(screen.getByRole("spinbutton"));
    await user.type(screen.getByRole("spinbutton"), "5");
    await user.click(screen.getByRole("button", { name: "ذخیره" }));
    expect(actions.preference).toHaveBeenCalledWith({ days: 5 });
  });
});
