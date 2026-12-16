import type { InAppNotification, Note, NoteTargetType } from "./types";

export type NoteInput = {
  id?: string;
  title: string;
  content: string;
  targetType: NoteTargetType | null;
  targetId: string | null;
  isPinned: boolean;
  idempotencyKey?: string;
};

export interface NotesRepository {
  listNotes(query?: string, includeArchived?: boolean): Promise<Note[]>;
  createOrUpdate(input: NoteInput): Promise<string>;
  archive(id: string): Promise<string>;
  syncDueNotifications(today: string): Promise<number>;
  listNotifications(unreadOnly?: boolean): Promise<InAppNotification[]>;
  unreadNotificationCount(): Promise<number>;
  markNotificationRead(id: string): Promise<string>;
  dismissNotification(id: string): Promise<string>;
  getInstallmentReminderDays(): Promise<number>;
  setInstallmentReminderDays(days: number): Promise<number>;
}

export class MockNotesRepository implements NotesRepository {
  async listNotes() {
    return [];
  }
  async createOrUpdate(): Promise<string> {
    throw new Error("نمونه‌ها قابل ویرایش نیستند.");
  }
  async archive(): Promise<string> {
    throw new Error("نمونه‌ها قابل ویرایش نیستند.");
  }
  async syncDueNotifications() {
    return 0;
  }
  async listNotifications() {
    return [];
  }
  async unreadNotificationCount() {
    return 0;
  }
  async markNotificationRead(): Promise<string> {
    throw new Error("نمونه‌ها قابل ویرایش نیستند.");
  }
  async dismissNotification(): Promise<string> {
    throw new Error("نمونه‌ها قابل ویرایش نیستند.");
  }
  async getInstallmentReminderDays() {
    return 3;
  }
  async setInstallmentReminderDays(days: number) {
    return days;
  }
}
