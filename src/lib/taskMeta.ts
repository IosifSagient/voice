import type { TaskWithContext } from "../types/tasks";
import { formatShortDueDate } from "./dateFormat";
import { toLocalDateString } from "./localDate";

const SEPARATOR = " · ";

function dateLabel(dueDate: string, now: Date): string {
  if (dueDate === toLocalDateString(now)) return "Σήμερα";
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  if (dueDate === toLocalDateString(tomorrow)) return "Αύριο";
  return formatShortDueDate(dueDate, now);
}

// DESIGN_SPEC.md section 5 meta line: date · person · time. Missing parts are
// left out with their separator, and nothing is backfilled from the summary.
// "Timed" matches getAllOpenTasks: all_day = 0 AND a due_time.
export function formatTaskMeta(task: TaskWithContext, now: Date): string {
  const time =
    !task.allDay && task.dueTime ? task.dueTime.replace(/^(\d):/, "0$1:") : null;
  return [
    task.dueDate ? dateLabel(task.dueDate, now) : null,
    task.notePeople[0],
    time,
  ]
    .filter(Boolean)
    .join(SEPARATOR);
}
