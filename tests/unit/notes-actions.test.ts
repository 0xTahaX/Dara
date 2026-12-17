import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  repos: vi.fn(),
  user: vi.fn(),
  bypass: vi.fn(),
  revalidate: vi.fn(),
  save: vi.fn(),
  archive: vi.fn(),
  mark: vi.fn(),
  dismiss: vi.fn(),
  preference: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("@/features/shared/data-repositories", () => ({
  getRepositories: mocks.repos,
}));
vi.mock("@/lib/auth/server-user", () => ({ getVerifiedAuthUser: mocks.user }));
vi.mock("@/lib/auth/e2e-bypass", () => ({
  isE2eAuthBypassEnabled: mocks.bypass,
}));
import {
  archiveNoteAction,
  dismissNotificationAction,
  markNotificationReadAction,
  saveNoteAction,
  setInstallmentReminderDaysAction,
} from "@/app/actions/notes";

const noteId = "11111111-1111-4111-8111-111111111111";
const targetId = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.bypass.mockReturnValue(false);
  mocks.user.mockResolvedValue({ id: "verified-user" });
  for (const fn of [mocks.save, mocks.archive, mocks.mark, mocks.dismiss])
    fn.mockResolvedValue(noteId);
  mocks.preference.mockResolvedValue(3);
  mocks.repos.mockResolvedValue({
    notes: {
      createOrUpdate: mocks.save,
      archive: mocks.archive,
      markNotificationRead: mocks.mark,
      dismissNotification: mocks.dismiss,
      setInstallmentReminderDays: mocks.preference,
    },
  });
});

describe("notes Server Actions", () => {
  it("requires an authenticated user and validates optional single-target links", async () => {
    mocks.user.mockResolvedValue(null);
    expect(
      await saveNoteAction({
        title: "A",
        content: "B",
        targetType: null,
        targetId: null,
        isPinned: false,
      }),
    ).toMatchObject({ ok: false });
    mocks.user.mockResolvedValue({ id: "verified-user" });
    expect(
      await saveNoteAction({
        title: "A",
        content: "B",
        targetType: "debt",
        targetId: null,
        isPinned: false,
      }),
    ).toMatchObject({ ok: false });
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("persists a valid note through the repository and revalidates the note views", async () => {
    const input = {
      title: "  Review  ",
      content: "Follow up",
      targetType: "debt",
      targetId,
      isPinned: true,
      idempotencyKey: noteId,
    };
    expect(await saveNoteAction(input)).toMatchObject({ ok: true, id: noteId });
    expect(mocks.save).toHaveBeenCalledWith({ ...input, title: "Review" });
    expect(mocks.revalidate).toHaveBeenCalledWith("/notes");
  });

  it("routes archive and notification state transitions through owner-scoped RPCs", async () => {
    expect(await archiveNoteAction({ id: noteId })).toMatchObject({ ok: true });
    expect(await markNotificationReadAction({ id: noteId })).toMatchObject({
      ok: true,
    });
    expect(await dismissNotificationAction({ id: noteId })).toMatchObject({
      ok: true,
    });
    expect(mocks.archive).toHaveBeenCalledWith(noteId);
    expect(mocks.mark).toHaveBeenCalledWith(noteId);
    expect(mocks.dismiss).toHaveBeenCalledWith(noteId);
  });

  it("bounds the configurable installment lead time", async () => {
    expect(await setInstallmentReminderDaysAction({ days: 31 })).toMatchObject({
      ok: false,
    });
    expect(mocks.preference).not.toHaveBeenCalled();
    expect(await setInstallmentReminderDaysAction({ days: 0 })).toMatchObject({
      ok: true,
      days: 3,
    });
    expect(mocks.preference).toHaveBeenCalledWith(0);
  });
});
