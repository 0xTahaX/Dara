import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { NOTE_TARGET_TYPES } from "./types";
import type { NotesRepository, NoteInput } from "./repository";

const uuid = z.string().uuid();
const targetType = z.enum(NOTE_TARGET_TYPES).nullable();
const noteRow = z.object({
  note_id: uuid,
  title: z.string(),
  content: z.string(),
  target_type: targetType,
  target_id: uuid.nullable(),
  is_pinned: z.boolean(),
  archived_at: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});
const notificationRow = z.object({
  notification_id: uuid,
  notification_type: z.enum(["debt_due", "installment_due"]),
  debt_id: uuid.nullable(),
  installment_id: uuid.nullable(),
  due_date: z.string(),
  title: z.string(),
  body: z.string(),
  read_at: z.string().nullable(),
  dismissed_at: z.string().nullable(),
  created_at: z.string(),
});

async function ownerClient() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("پیکربندی Supabase کامل نیست.");
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("UNAUTHORIZED");
  return supabase;
}

export class SupabaseNotesRepository implements NotesRepository {
  async listNotes(query?: string, includeArchived = false) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("get_notes", {
      p_query: query?.trim() || null,
      p_include_archived: includeArchived,
      p_limit: 100,
    });
    if (error) throw error;
    return z
      .array(noteRow)
      .parse(data ?? [])
      .map((row) => ({
        id: row.note_id,
        title: row.title,
        content: row.content,
        targetType: row.target_type,
        targetId: row.target_id,
        isPinned: row.is_pinned,
        archivedAt: row.archived_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
  }

  async createOrUpdate(input: NoteInput) {
    const supabase = await ownerClient();
    if (input.id) {
      const { data, error } = await supabase.rpc("update_note", {
        p_note_id: input.id,
        p_title: input.title,
        p_content: input.content,
        p_target_type: input.targetType,
        p_target_id: input.targetId,
        p_is_pinned: input.isPinned,
      });
      if (error) throw error;
      return uuid.parse(data);
    }
    const { data, error } = await supabase.rpc("create_note", {
      p_title: input.title,
      p_content: input.content,
      p_target_type: input.targetType,
      p_target_id: input.targetId,
      p_idempotency_key: input.idempotencyKey,
    });
    if (error) throw error;
    return uuid.parse(data);
  }

  async archive(id: string) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("archive_note", {
      p_note_id: id,
    });
    if (error) throw error;
    return uuid.parse(data);
  }

  async syncDueNotifications(today: string) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("sync_due_notifications", {
      p_today: today,
    });
    if (error) throw error;
    return z.number().int().nonnegative().parse(data);
  }

  async listNotifications(unreadOnly = false) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("get_notifications", {
      p_unread_only: unreadOnly,
      p_limit: 50,
    });
    if (error) throw error;
    return z
      .array(notificationRow)
      .parse(data ?? [])
      .filter((row) => !row.dismissed_at)
      .map((row) => ({
        id: row.notification_id,
        type: row.notification_type,
        debtId: row.debt_id,
        installmentId: row.installment_id,
        dueDate: row.due_date,
        title: row.title,
        body: row.body,
        readAt: row.read_at,
        createdAt: row.created_at,
      }));
  }

  async unreadNotificationCount() {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("get_notification_unread_count");
    if (error) throw error;
    return z.number().int().nonnegative().parse(data);
  }

  async markNotificationRead(id: string) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("mark_notification_read", {
      p_notification_id: id,
    });
    if (error) throw error;
    return uuid.parse(data);
  }

  async dismissNotification(id: string) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("dismiss_notification", {
      p_notification_id: id,
    });
    if (error) throw error;
    return uuid.parse(data);
  }

  async getInstallmentReminderDays() {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("get_installment_reminder_days");
    if (error) throw error;
    return z.number().int().min(0).max(30).parse(data);
  }

  async setInstallmentReminderDays(days: number) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc(
      "set_installment_reminder_days",
      { p_reminder_days: days },
    );
    if (error) throw error;
    return z.number().int().min(0).max(30).parse(data);
  }
}
