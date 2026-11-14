import { noteTasks } from "../src/lib/noteTasks";
import type { ActionItem, Note } from "../src/types/note";

function mkNote(actionItems: ActionItem[]): Note {
  return {
    id: "n1",
    timestamp: 0,
    summary: "Συνάντηση με τη Μαρία",
    people: ["Μαρία", "Γιώργος"],
    topics: [],
    decisions: [],
    action_items: actionItems,
    transcript: "",
  };
}

describe("noteTasks", () => {
  it("maps every field TaskRow reads, with the note's id and summary", () => {
    const [task] = noteTasks(
      mkNote([
        {
          id: "a1",
          text: "Να πάρω τον γιατρό",
          due_date: "2026-11-04",
          due_time: "14:30",
          all_day: false,
          status: "open",
          calendar_event_id: "cal-1",
          notification_id: "notif-1",
        },
      ]),
    );
    expect(task).toEqual({
      id: "a1",
      noteId: "n1",
      text: "Να πάρω τον γιατρό",
      dueDate: "2026-11-04",
      dueTime: "14:30",
      allDay: false,
      status: "open",
      calendarEventId: "cal-1",
      notificationId: "notif-1",
      createdAt: 0,
      starred: false,
      sortOrder: null,
      noteSummary: "Συνάντηση με τη Μαρία",
      notePeople: [],
    });
  });

  it("never carries the note's people, so the meta line has no person", () => {
    const tasks = noteTasks(mkNote([{ id: "a1", text: "x", due_date: null }]));
    expect(tasks[0].notePeople).toEqual([]);
  });

  it("fills missing optional fields: no time, all-day, open, no reminders", () => {
    const [task] = noteTasks(mkNote([{ id: "a1", text: "x", due_date: null }]));
    expect(task).toMatchObject({
      dueDate: null,
      dueTime: null,
      allDay: true,
      status: "open",
      calendarEventId: null,
      notificationId: null,
    });
  });

  it("keeps a done status", () => {
    const [task] = noteTasks(
      mkNote([{ id: "a1", text: "x", due_date: null, status: "done" }]),
    );
    expect(task.status).toBe("done");
  });

  it("skips a task without an id, keeping the order of the rest", () => {
    const tasks = noteTasks(
      mkNote([
        { id: "a1", text: "first", due_date: null },
        { text: "draft", due_date: null },
        { id: "a3", text: "third", due_date: null },
      ]),
    );
    expect(tasks.map((t) => t.id)).toEqual(["a1", "a3"]);
  });

  it("carries the star, and reads a missing one as unstarred", () => {
    const tasks = noteTasks(
      mkNote([
        { id: "a1", text: "starred", due_date: null, starred: true },
        { id: "a2", text: "plain", due_date: null },
      ]),
    );
    expect(tasks.map((t) => t.starred)).toEqual([true, false]);
  });
});
