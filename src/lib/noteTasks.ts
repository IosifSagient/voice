import type { Note } from "../types/note";
import type { TaskWithContext } from "../types/tasks";

// A note's action items as Home's TaskRow rows. notePeople stays empty so the
// meta line carries no person: every row would repeat the same note's. A task
// without an id can't be completed or deleted, so it's skipped; getNote always
// sets one. An unknown all_day counts as all-day, so a time shows only on an
// explicitly timed task. createdAt isn't loaded and TaskRow doesn't read it.
export function noteTasks(note: Note): TaskWithContext[] {
  return note.action_items.flatMap((item) =>
    item.id
      ? [
          {
            id: item.id,
            noteId: note.id,
            text: item.text,
            dueDate: item.due_date,
            dueTime: item.due_time ?? null,
            allDay: item.all_day ?? true,
            status: item.status === "done" ? ("done" as const) : ("open" as const),
            calendarEventId: item.calendar_event_id ?? null,
            notificationId: item.notification_id ?? null,
            createdAt: 0,
            starred: item.starred ?? false,
            sortOrder: item.sort_order ?? null,
            noteSummary: note.summary,
            notePeople: [],
          },
        ]
      : [],
  );
}
