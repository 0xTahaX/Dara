import { NotesPageClient } from "@/features/notes/notes-page-client";
import { getRepositories } from "@/features/shared/data-repositories";
import { getTodayIso } from "@/lib/format/today";

export const dynamic = "force-dynamic";

export default async function NotesPage() {
  const repositories = await getRepositories();
  const today = getTodayIso();
  const [notes, archivedNotes, notifications, reminderDays] = await Promise.all(
    [
      repositories.notes.listNotes(),
      repositories.notes.listNotes(undefined, true),
      repositories.notes.listNotifications(),
      repositories.notes.getInstallmentReminderDays(),
    ],
  );
  return (
    <NotesPageClient
      notes={notes}
      archivedNotes={archivedNotes.filter((note) => note.archivedAt !== null)}
      notifications={notifications}
      reminderDays={reminderDays}
      today={today}
    />
  );
}
