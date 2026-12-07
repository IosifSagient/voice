// Real SQL through the app's real schema (helpers/expoSqliteMock), with
// NoteDetail's three data hooks wired as the screen wires them: whether a task
// ticked after an edit really completes depends on which ids the shown note
// holds once the save is done.
import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { useNote } from "../src/hooks/useNote";
import { useSaveNote } from "../src/hooks/useSaveNote";
import { useNoteActionItems } from "../src/hooks/useNoteActionItems";
import { noteTasks } from "../src/lib/noteTasks";
import { cancelReminder, scheduleReminder } from "../src/services/notifications";
import { copyNote, type Note } from "../src/types/note";

jest.mock("expo-sqlite", () => require("./helpers/expoSqliteMock").createExpoSqliteMock());
jest.mock("../src/services/widgetSync", () => ({
  scheduleWidgetSync: jest.fn(),
}));
jest.mock("../src/services/calendar", () => ({
  removeReminder: jest.fn(),
}));
jest.mock("../src/services/notifications", () => ({
  cancelReminder: jest.fn(),
  scheduleReminder: jest.fn(),
}));

const db = require("../src/db");

const mockCancelReminder = cancelReminder as jest.Mock;
const mockScheduleReminder = scheduleReminder as jest.Mock;

const ITEM = {
  text: "Τηλέφωνο Γιώργο",
  due_date: "2099-01-01",
  due_time: null,
  all_day: true,
};

type Harness = ReturnType<typeof useNote> &
  ReturnType<typeof useSaveNote> &
  ReturnType<typeof useNoteActionItems>;

let activeRenderers: ReactTestRenderer[] = [];

beforeAll(async () => {
  await db.initDb();
});

beforeEach(() => {
  jest.clearAllMocks();
  const raw = jest.requireMock("expo-sqlite").raw;
  raw.exec("DELETE FROM action_items");
  raw.exec("DELETE FROM notes");
});

afterEach(async () => {
  await act(async () => {
    activeRenderers.forEach((r) => r.unmount());
  });
  activeRenderers = [];
});

async function noteWithOneTask(): Promise<string> {
  return db.saveNote(
    { summary: "Περίληψη", people: [], topics: [], action_items: [ITEM] },
    "Να πάρω τον Γιώργο",
  );
}

async function renderNoteDetailHooks(id: string) {
  let result!: Harness;
  function TestComponent() {
    const note = useNote(id);
    const save = useSaveNote(note.setNote);
    const items = useNoteActionItems(note.note, note.setNote, note.reload);
    result = { ...note, ...save, ...items };
    return null;
  }
  await act(async () => {
    activeRenderers.push(create(React.createElement(TestComponent)));
  });
  return () => result;
}

async function editAndSave(result: () => Harness, edit: (draft: Note) => Note) {
  const draft = edit(copyNote(result().note as Note));
  await act(async () => {
    await result().saveNote(draft);
  });
}

async function tickFirstTask(result: () => Harness) {
  const [task] = noteTasks(result().note as Note);
  await act(async () => {
    await result().complete(task);
  });
}

describe("ticking a task after editing its note", () => {
  it("completes a task whose title was edited", async () => {
    const id = await noteWithOneTask();
    const result = await renderNoteDetailHooks(id);

    await editAndSave(result, (d) => ({
      ...d,
      action_items: [{ ...d.action_items[0], text: "Τηλέφωνο Γιώργο για ραντεβού" }],
    }));
    await tickFirstTask(result);

    expect(await db.getAllOpenTasks()).toHaveLength(0);
    expect(await db.getAllDoneTasks()).toHaveLength(1);
  });

  it("cancels the rescheduled notification of a task whose due date was edited", async () => {
    const id = await noteWithOneTask();
    const [stored] = await db.getAllOpenTasks();
    await db.setActionNotificationId(stored.id, "notif-old");
    mockScheduleReminder.mockResolvedValue("notif-new");
    const result = await renderNoteDetailHooks(id);

    await editAndSave(result, (d) => ({
      ...d,
      action_items: [{ ...d.action_items[0], due_date: "2099-02-01" }],
    }));
    mockCancelReminder.mockClear();
    await tickFirstTask(result);

    expect(mockCancelReminder).toHaveBeenCalledWith("notif-new");
    expect(mockCancelReminder).not.toHaveBeenCalledWith("notif-old");
    expect(await db.getAllOpenTasks()).toHaveLength(0);
  });

  it("shows a task added in edit mode right after the save", async () => {
    const id = await noteWithOneTask();
    const result = await renderNoteDetailHooks(id);

    await editAndSave(result, (d) => ({
      ...d,
      action_items: [...d.action_items, { text: "Αγορά ψωμιού", due_date: null }],
    }));

    // Order-free: getNote sorts by created_at, which both rows can share
    // within the same millisecond here.
    expect(
      noteTasks(result().note as Note)
        .map((t) => t.text)
        .sort(),
    ).toEqual(["Αγορά ψωμιού", "Τηλέφωνο Γιώργο"]);
  });
});
