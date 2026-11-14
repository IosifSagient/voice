import { getDb } from "./connection";
import { parseDueDate, safeParseArray } from "./shared";

export async function getActionItemsFiltered({
  status,
  dueBefore,
  dueAfter,
  overdue,
  todayAthens,
} = {}) {
  const db = await getDb();
  const conditions = [];
  const params = [];

  if (overdue) {
    // Strict day-boundary against the SAME Athens "today" the agent's date
    // reasoning uses (agent.ts), computed here in code rather than by the
    // LLM. Mirrors Home's overdue section (lib/groupHomeTasks.ts): open, dated,
    // due before today — see __tests__/getActionItemsFiltered.test.js for the
    // parity check. Home uses device-local today, so the two can differ near
    // midnight outside Athens (DESIGN_SPEC.md section 9).
    // due_before/due_after are ignored: "overdue" isn't a range query.
    const todayTs = parseDueDate(todayAthens);
    if (todayTs != null) {
      conditions.push(
        "a.status = 'open' AND a.due_date IS NOT NULL AND a.due_date < ?",
      );
      params.push(todayTs);
    }
  } else {
    if (status) {
      conditions.push("a.status = ?");
      params.push(status);
    }
    if (dueBefore) {
      const ts = parseDueDate(dueBefore);
      if (ts != null) {
        // inclusive: end of that day
        conditions.push("a.due_date IS NOT NULL AND a.due_date <= ?");
        params.push(ts + 86400000 - 1);
      }
    }
    if (dueAfter) {
      const ts = parseDueDate(dueAfter);
      if (ts != null) {
        conditions.push("(a.due_date IS NULL OR a.due_date > ?)");
        params.push(ts + 86400000 - 1);
      }
    }
  }

  const where =
    conditions.length > 0 ? "WHERE " + conditions.join(" AND ") : "";
  const rows = await db.getAllAsync(
    `SELECT a.id, a.text, a.due_date, a.due_time, a.all_day, a.status,
       a.calendar_event_id, a.notification_id, a.created_at, a.note_id,
       n.summary AS note_summary, n.people_json
     FROM action_items a
     JOIN notes n ON a.note_id = n.id
     ${where}
     ORDER BY (a.due_date IS NULL), a.due_date ASC
     LIMIT 50`,
    ...params,
  );
  return rows.map((r) => ({
    id: r.id,
    noteId: r.note_id,
    text: r.text,
    dueDate: r.due_date
      ? new Date(r.due_date).toISOString().slice(0, 10)
      : null,
    dueTime: r.due_time ?? null,
    allDay: r.all_day !== 0,
    status: r.status,
    calendarEventId: r.calendar_event_id ?? null,
    notificationId: r.notification_id ?? null,
    createdAt: r.created_at,
    noteSummary: r.note_summary ?? "",
    notePeople: safeParseArray(r.people_json, r.note_id, "people_json"),
  }));
}

// Every open action item, dated or undated — uncapped, unlike the list
// queries here (LIMIT 50), so a count above 50 is still exact.
export async function countOpenActionItems() {
  const db = await getDb();
  const row = await db.getFirstAsync(
    `SELECT COUNT(*) AS count FROM action_items WHERE status = 'open'`,
  );
  return row?.count ?? 0;
}

// The first `limit` open action items for the lock-screen widget: earliest
// due date first, timed before untimed on the same day, undated last, then
// created_at/id so ties are deterministic. No note join — the widget shows
// task text only.
export async function getOpenActionItemsForWidget(limit) {
  const db = await getDb();
  const rows = await db.getAllAsync(
    `SELECT id, text, short_title, due_date, due_time, all_day
     FROM action_items
     WHERE status = 'open'
     ORDER BY due_date IS NULL, due_date ASC,
              due_time IS NULL, due_time ASC,
              created_at ASC, id ASC
     LIMIT ?`,
    limit,
  );
  return rows.map((r) => ({
    id: r.id,
    text: r.text,
    shortTitle: r.short_title ?? null,
    dueDate: r.due_date
      ? new Date(r.due_date).toISOString().slice(0, 10)
      : null,
    dueTime: r.due_time ?? null,
    allDay: r.all_day !== 0,
  }));
}

// All open action items with a due_date, joined with parent note context.
// No date grouping here — Home groups its tasks in lib/groupHomeTasks.ts,
// so the boundary logic is testable in JS.
export async function getTasksWithDueDates() {
  const db = await getDb();
  const rows = await db.getAllAsync(
    `SELECT a.id, a.text, a.due_date, a.due_time, a.all_day, a.status,
       a.calendar_event_id, a.notification_id, a.created_at, a.note_id, a.starred, a.sort_order,
       n.summary AS note_summary, n.people_json
     FROM action_items a
     JOIN notes n ON a.note_id = n.id
     WHERE a.status = 'open' AND a.due_date IS NOT NULL
     ORDER BY a.due_date ASC`,
  );
  return rows.map((r) => ({
    id: r.id,
    noteId: r.note_id,
    text: r.text,
    dueDate: new Date(r.due_date).toISOString().slice(0, 10),
    dueTime: r.due_time ?? null,
    allDay: r.all_day !== 0,
    status: r.status,
    calendarEventId: r.calendar_event_id ?? null,
    notificationId: r.notification_id ?? null,
    createdAt: r.created_at,
    starred: r.starred === 1,
    sortOrder: r.sort_order ?? null,
    noteSummary: r.note_summary ?? "",
    notePeople: safeParseArray(r.people_json, r.note_id, "people_json"),
  }));
}

function toTaskWithContext(r) {
  return {
    id: r.id,
    noteId: r.note_id,
    text: r.text,
    dueDate: r.due_date
      ? new Date(r.due_date).toISOString().slice(0, 10)
      : null,
    dueTime: r.due_time ?? null,
    allDay: r.all_day !== 0,
    status: r.status,
    calendarEventId: r.calendar_event_id ?? null,
    notificationId: r.notification_id ?? null,
    createdAt: r.created_at,
    starred: r.starred === 1,
    sortOrder: r.sort_order ?? null,
    noteSummary: r.note_summary ?? "",
    notePeople: safeParseArray(r.people_json, r.note_id, "people_json"),
  };
}

// Every open action item, dated or undated, joined with parent note context.
// Uncapped, unlike getActionItemsFiltered (the agent's LIMIT 50 query): earliest
// due date first, timed before untimed on the same day, undated last, then
// created_at/id so ties are deterministic. "Timed" means all_day = 0 AND a
// due_time, matching computeFireTime in services/notifications.ts.
export async function getAllOpenTasks() {
  const db = await getDb();
  const rows = await db.getAllAsync(
    `SELECT a.id, a.text, a.due_date, a.due_time, a.all_day, a.status,
       a.calendar_event_id, a.notification_id, a.created_at, a.note_id, a.starred, a.sort_order,
       n.summary AS note_summary, n.people_json
     FROM action_items a
     JOIN notes n ON a.note_id = n.id
     WHERE a.status = 'open'
     ORDER BY a.due_date IS NULL, a.due_date ASC,
              (a.all_day = 0 AND a.due_time IS NOT NULL) DESC, a.due_time ASC,
              a.created_at ASC, a.id ASC`,
  );
  return rows.map(toTaskWithContext);
}

// Every done action item, newest note first. Uncapped, like getAllOpenTasks.
// There is no completion timestamp, so created_at (shared by tasks from one
// note) orders them, with id as the tie-break.
export async function getAllDoneTasks() {
  const db = await getDb();
  const rows = await db.getAllAsync(
    `SELECT a.id, a.text, a.due_date, a.due_time, a.all_day, a.status,
       a.calendar_event_id, a.notification_id, a.created_at, a.note_id, a.starred, a.sort_order,
       n.summary AS note_summary, n.people_json
     FROM action_items a
     JOIN notes n ON a.note_id = n.id
     WHERE a.status = 'done'
     ORDER BY a.created_at DESC, a.id DESC`,
  );
  return rows.map(toTaskWithContext);
}
