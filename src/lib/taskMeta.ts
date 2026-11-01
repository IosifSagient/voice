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

// DESIGN_SPEC.md section 5 meta line, split so a row can colour the date on its
// own. `rest` is person · time, and any missing part is left out with its
// separator. Nothing is backfilled from the summary. "Timed" matches
// getAllOpenTasks: all_day = 0 AND a due_time.
export function formatTaskMetaParts(
  task: TaskWithContext,
  now: Date,
): { date: string | null; rest: string } {
  const time =
    !task.allDay && task.dueTime ? task.dueTime.replace(/^(\d):/, "0$1:") : null;
  return {
    date: task.dueDate ? dateLabel(task.dueDate, now) : null,
    rest: [task.notePeople[0], time].filter(Boolean).join(SEPARATOR),
  };
}

// date · person · time.
export function formatTaskMeta(task: TaskWithContext, now: Date): string {
  const { date, rest } = formatTaskMetaParts(task, now);
  return [date, rest].filter(Boolean).join(SEPARATOR);
}
