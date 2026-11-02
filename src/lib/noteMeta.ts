import type { Note } from "../types/note";
import { formatShortDueDate } from "./dateFormat";
import { toLocalDateString } from "./localDate";

const SEPARATOR = " · ";

// DESIGN_SPEC.md Notes list meta line: date · time · open count, any missing
// part left out with its separator. The date is dropped for a note in the
// Σήμερα section, by the same local-date test groupNotesByDate buckets on. An
// invalid timestamp drops both date and time.
export function formatNoteMeta(
  note: Pick<Note, "timestamp" | "openActionCount">,
  now: Date,
): string {
  const created = new Date(note.timestamp);
  const valid = Number.isFinite(created.getTime());
  const createdLocal = valid ? toLocalDateString(created) : null;
  const date =
    createdLocal && createdLocal < toLocalDateString(now)
      ? formatShortDueDate(createdLocal, now)
      : null;
  const time = valid
    ? `${String(created.getHours()).padStart(2, "0")}:${String(created.getMinutes()).padStart(2, "0")}`
    : null;
  const open = note.openActionCount ?? 0;
  const count = open === 0 ? null : open === 1 ? "1 εργασία" : `${open} εργασίες`;
  return [date, time, count].filter(Boolean).join(SEPARATOR);
}
