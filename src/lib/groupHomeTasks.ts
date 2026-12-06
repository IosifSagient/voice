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
// query has it oldest first, and the spec wants newest first. A starred task
// shows only in «Με αστέρι», first: by sortOrder ascending, then the tasks with
// none in the query's order. The query's order also breaks sortOrder ties.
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
  const sunday = toLocalDateString(new Date(y, m, d + ((7 - now.getDay()) % 7)));

  const starred: TaskWithContext[] = [];
  const overdue: TaskWithContext[] = [];
  const dueToday: TaskWithContext[] = [];
  const dueTomorrow: TaskWithContext[] = [];
  const days = new Map<string, TaskWithContext[]>();
  const later: TaskWithContext[] = [];
  const undated: TaskWithContext[] = [];

  for (const task of openTasks) {
    const due = task.dueDate;
    if (task.starred) starred.push(task);
    else if (due === null) undated.push(task);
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
    { key: "starred", title: "Με αστέρι", tone: "default", data: byStarredOrder(starred) },
    { key: "overdue", title: "Εκπρόθεσμες", tone: "overdue", data: overdue },
    { key: "today", title: "Σήμερα", tone: "default", data: dueToday },
    { key: "tomorrow", title: "Αύριο", tone: "default", data: dueTomorrow },
    ...daySections,
    { key: "later", title: "Αργότερα", tone: "default", data: later },
    { key: "undated", title: "Χωρίς ημερομηνία", tone: "default", data: undated.reverse() },
  ];

  return sections.filter((section) => section.data.length > 0);
}

// Explicit index tie-break rather than relying on sort stability.
function byStarredOrder(tasks: TaskWithContext[]): TaskWithContext[] {
  return tasks
    .map((task, index) => ({ task, index }))
    .sort((a, b) => {
      const x = a.task.sortOrder;
      const y = b.task.sortOrder;
      if (x !== y) {
        if (x === null) return 1;
        if (y === null) return -1;
        return x - y;
      }
      return a.index - b.index;
    })
    .map(({ task }) => task);
}

// The summary chips' counts. A starred task still counts: it is out of its
// date section, but it is still overdue or due today.
export function countDueBuckets(openTasks: TaskWithContext[], now: Date) {
  const today = toLocalDateString(now);
  let overdue = 0;
  let dueToday = 0;
  for (const task of openTasks) {
    if (task.dueDate === null) continue;
    if (task.dueDate < today) overdue++;
    else if (task.dueDate === today) dueToday++;
  }
  return { overdue, today: dueToday };
}
