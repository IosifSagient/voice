export type TaskWithContext = {
  id: string;
  noteId: string;
  text: string;
  dueDate: string | null; // ISO 'YYYY-MM-DD' (converted from ms at read time)
  dueTime: string | null;
  allDay: boolean;
  status: "open" | "done";
  calendarEventId: string | null;
  notificationId: string | null;
  createdAt: number;
  starred: boolean;
  // Manual position in «Με αστέρι», lowest first. Null until a star or a reorder
  // sets it, and cleared by unstarring (DESIGN_SPEC.md section 6, Grouping).
  sortOrder: number | null;
  // parent note context
  noteSummary: string;
  notePeople: string[];
};

// What reorderStarredActionItems wrote: `updated` in the order given, and the
// ids it skipped because they weren't open and starred.
export type StarredReorderResult = {
  updated: string[];
  ignored: string[];
};

// TaskWithContext narrowed to rows that are guaranteed to have a due date
// (what getTasksWithDueDates returns) — lets callers use dueDate as a string
// without null-checking.
export type TaskWithDueDate = TaskWithContext & { dueDate: string };

// One task row's place in Home's completion or delete sequence
// (hooks/useHomeCompletion.ts drives it, TaskRow and TaskCheckbox draw it).
// A type, so both layers can share it without importing each other.
export type TaskPhase =
  | "idle"
  | "filling" // ring filling, no check yet
  | "holding" // full ring and check
  | "collapsing" // completed, row folding away
  | "reversing" // the completion write failed, ring emptying
  | "undoing" // undo running, row coming back
  | "reopening" // a done row's checkbox was tapped, ring emptying
  | "deleting"; // deleted, row folding away
