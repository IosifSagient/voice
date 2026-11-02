import { formatShortDueDate } from "./dateFormat";
import { toLocalDateString } from "./localDate";

// NoteDetail's header: the note's creation date and time, "Σήμερα, 14:30" for
// a note from today, otherwise "1 Νοε, 14:30" (the year only when it differs
// from `now`'s). An invalid timestamp gives an empty title.
export function noteDetailTitle(timestamp: number, now: Date): string {
  const created = new Date(timestamp);
  if (!Number.isFinite(created.getTime())) return "";
  const createdLocal = toLocalDateString(created);
  const date =
    createdLocal === toLocalDateString(now)
      ? "Σήμερα"
      : formatShortDueDate(createdLocal, now);
  const time = `${String(created.getHours()).padStart(2, "0")}:${String(created.getMinutes()).padStart(2, "0")}`;
  return `${date}, ${time}`;
}
