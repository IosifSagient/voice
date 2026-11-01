import type { TaskWithContext } from "../types/tasks";
import { formatDaySectionTitle } from "./dateFormat";
import { toLocalDateString } from "./localDate";

export type HomeSection = {
  key: string;
  title: string;
  tone: "overdue" | "default";
  data: TaskWithContext[];
};

// Groups getAllOpenTasks' rows into Home's sections (DESIGN_SPEC.md section 6),
// keeping that query's order inside each one. Undated is the exception: the
// query has it oldest first, and the spec wants newest first.
//
// Overdue is a day boundary, so a timed task from earlier today stays in Σήμερα.
// The week runs Monday to Sunday. Dates come from local Date-constructor
// arithmetic, the same DST-safe pattern as groupNotesByDate: a fixed-millis
// offset shifts by an hour across a DST transition.
export function groupHomeTasks(openTasks: TaskWithContext[], now: Date): HomeSection[] {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  const today = toLocalDateString(now);
  const tomorrow = toLocalDateString(new Date(y, m, d + 1));
  const sunday = toLocalDateString(new Date(y, m, d + (7 - now.getDay()) % 7));

  const overdue: TaskWithContext[] = [];
  const dueToday: TaskWithContext[] = [];
  const dueTomorrow: TaskWithContext[] = [];
  const days = new Map<string, TaskWithContext[]>();
  const later: TaskWithContext[] = [];
  const undated: TaskWithContext[] = [];

  for (const task of openTasks) {
    const due = task.dueDate;
    if (due === null) undated.push(task);
    else if (due < today) overdue.push(task);
    else if (due === today) dueToday.push(task);
    else if (due === tomorrow) dueTomorrow.push(task);
    else if (due <= sunday) days.set(due, [...(days.get(due) ?? []), task]);
    else later.push(task);
  }

  const daySections: HomeSection[] = [...days.keys()].sort().map((date) => ({
    key: `day-${date}`,
    title: formatDaySectionTitle(date),
    tone: "default",
    data: days.get(date) ?? [],
  }));

  const sections: HomeSection[] = [
    { key: "overdue", title: "Εκπρόθεσμες", tone: "overdue", data: overdue },
    { key: "today", title: "Σήμερα", tone: "default", data: dueToday },
    { key: "tomorrow", title: "Αύριο", tone: "default", data: dueTomorrow },
    ...daySections,
    { key: "later", title: "Αργότερα", tone: "default", data: later },
    { key: "undated", title: "Χωρίς ημερομηνία", tone: "default", data: undated.reverse() },
  ];

  return sections.filter((section) => section.data.length > 0);
}
