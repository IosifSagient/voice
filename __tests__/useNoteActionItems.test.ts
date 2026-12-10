import * as React from "react";
import { act, create } from "react-test-renderer";
import { useNoteActionItems } from "../src/hooks/useNoteActionItems";
import { notesRepository } from "../src/services/notesRepository";
import { removeReminder } from "../src/services/calendar";
import { cancelReminder } from "../src/services/notifications";
import type { ActionItem, Note } from "../src/types/note";
import type { TaskWithContext } from "../src/types/tasks";

jest.mock("../src/services/notesRepository", () => ({
  notesRepository: {
    completeActionItem: jest.fn(),
    deleteActionItem: jest.fn(),
    setNotificationId: jest.fn(),
    get: jest.fn(),
    reopenActionItem: jest.fn(),
    getTasksWithDueDates: jest.fn(),
    setStarred: jest.fn(),
  },
}));

jest.mock("../src/services/calendar", () => ({
  removeReminder: jest.fn(),
}));

jest.mock("../src/services/notifications", () => ({
  cancelReminder: jest.fn(),
  scheduleReminder: jest.fn(),
}));

const mockComplete = notesRepository.completeActionItem as jest.Mock;
const mockDelete = notesRepository.deleteActionItem as jest.Mock;
const mockSetNotificationId = notesRepository.setNotificationId as jest.Mock;
const mockRemoveReminder = removeReminder as jest.Mock;
const mockCancelReminder = cancelReminder as jest.Mock;

function mkNote(actionItems: ActionItem[]): Note {
  return {
    id: "n1",
    timestamp: 0,
    summary: "summary",
    people: [],
    topics: [],
    decisions: [],
    action_items: actionItems,
    transcript: "t",
  };
}

// Manual render-hook helper — no @testing-library/react-hooks is installed. Holds note state in the test
// component itself, the same way NoteDetailScreen owns it.
async function renderUseNoteActionItems(initialNote: Note) {
  let hookResult!: ReturnType<typeof useNoteActionItems>;
  let currentNote!: Note | null;
  let setCurrentNote!: (note: Note) => void;
  const reload = jest.fn(async () => {});
  function TestComponent() {
    const [note, setNote] = React.useState<Note | null>(initialNote);
    currentNote = note;
    setCurrentNote = setNote;
    hookResult = useNoteActionItems(note, setNote, reload);
    return null;
  }
  await act(async () => {
    create(React.createElement(TestComponent));
  });
  return {
    getResult: () => hookResult,
    getNote: () => currentNote,
    // Another note on the same screen, as a notification tap does.
    showNote: (note: Note) =>
      act(async () => {
        setCurrentNote(note);
      }),
    reload,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
});

const mockGet = notesRepository.get as jest.Mock;
const mockReopen = notesRepository.reopenActionItem as jest.Mock;
const mockGetTasksWithDueDates = notesRepository.getTasksWithDueDates as jest.Mock;

function mkTask(id: string, overrides: Partial<TaskWithContext> = {}): TaskWithContext {
  return {
    id,
    noteId: "n1",
    text: "Call the plumber",
    dueDate: null,
    dueTime: null,
    allDay: true,
    status: "open",
    calendarEventId: null,
    notificationId: null,
    createdAt: 0,
    starred: false,
    sortOrder: null,
    noteSummary: "summary",
    notePeople: [],
    ...overrides,
  };
}

const silenceErrors = () => jest.spyOn(console, "error").mockImplementation(() => {});

describe("useNoteActionItems — complete", () => {
  it("writes the completion and keeps the row until dismiss", async () => {
    const note = mkNote([{ id: "a1", text: "Call the plumber", due_date: null }]);
    const { getResult, getNote } = await renderUseNoteActionItems(note);

    let ok!: boolean;
    await act(async () => {
      ok = await getResult().complete(mkTask("a1"));
    });

    expect(ok).toBe(true);
    expect(mockComplete).toHaveBeenCalledWith("a1");
    expect(getNote()!.action_items.map((it) => it.id)).toEqual(["a1"]);
  });

  it("cancels the scheduled notification through the shared completion path", async () => {
    const note = mkNote([{ id: "a1", text: "x", due_date: null, notification_id: "notif-1" }]);
    const { getResult } = await renderUseNoteActionItems(note);

    await act(async () => {
      await getResult().complete(mkTask("a1", { notificationId: "notif-1" }));
    });

    expect(mockCancelReminder).toHaveBeenCalledWith("notif-1");
    expect(mockSetNotificationId).toHaveBeenCalledWith("a1", null);
  });

  it("resolves false and keeps the row when the write fails", async () => {
    const errorSpy = silenceErrors();
    mockComplete.mockRejectedValueOnce(new Error("db"));
    const note = mkNote([{ id: "a1", text: "x", due_date: null }]);
    const { getResult, getNote } = await renderUseNoteActionItems(note);

    let ok!: boolean;
    await act(async () => {
      ok = await getResult().complete(mkTask("a1"));
    });

    expect(ok).toBe(false);
    expect(getNote()!.action_items).toHaveLength(1);
    errorSpy.mockRestore();
  });
});

describe("useNoteActionItems — dismiss", () => {
  it("takes only that row out of the note", async () => {
    const note = mkNote([
      { id: "a1", text: "first", due_date: null },
      { id: "a2", text: "second", due_date: null },
    ]);
    const { getResult, getNote } = await renderUseNoteActionItems(note);

    await act(async () => {
      getResult().dismiss("a1");
    });

    expect(getNote()!.action_items.map((it) => it.id)).toEqual(["a2"]);
  });
});

describe("useNoteActionItems — reopen", () => {
  it("reopens the task and re-reads the note, bringing the row back", async () => {
    mockGetTasksWithDueDates.mockResolvedValueOnce([]);
    const fresh = mkNote([{ id: "a1", text: "Call the plumber", due_date: null }]);
    mockGet.mockResolvedValueOnce(fresh);
    const { getResult, getNote } = await renderUseNoteActionItems(mkNote([]));

    let ok!: boolean;
    await act(async () => {
      ok = await getResult().reopen("a1");
    });

    expect(ok).toBe(true);
    expect(mockReopen).toHaveBeenCalledWith("a1");
    expect(mockGet).toHaveBeenCalledWith("n1");
    expect(getNote()).toEqual(fresh);
  });

  it("resolves false without re-reading when the reopen write fails", async () => {
    const errorSpy = silenceErrors();
    mockReopen.mockRejectedValueOnce(new Error("db"));
    const { getResult } = await renderUseNoteActionItems(mkNote([]));

    let ok!: boolean;
    await act(async () => {
      ok = await getResult().reopen("a1");
    });

    expect(ok).toBe(false);
    expect(mockGet).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("a re-read that a newer completion overtook brings back only the reopened row", async () => {
    mockGetTasksWithDueDates.mockResolvedValueOnce([]);
    let resolveGet!: (note: Note) => void;
    mockGet.mockReturnValueOnce(new Promise<Note>((resolve) => (resolveGet = resolve)));
    const start = mkNote([{ id: "a2", text: "second", due_date: null }]);
    const { getResult, getNote, reload } = await renderUseNoteActionItems(start);

    let reopening!: Promise<boolean>;
    await act(async () => {
      reopening = getResult().reopen("a1");
      await Promise.resolve();
    });
    await act(async () => {
      await getResult().complete(mkTask("a2"));
      getResult().dismiss("a2");
    });
    let ok!: boolean;
    await act(async () => {
      // Read before a2's completion landed, so it still has a2 open.
      resolveGet(
        mkNote([
          { id: "a1", text: "first", due_date: null },
          { id: "a2", text: "second", due_date: null },
        ]),
      );
      ok = await reopening;
    });

    expect(ok).toBe(true);
    expect(getNote()!.action_items.map((it) => it.id)).toEqual(["a1"]);
    expect(reload).not.toHaveBeenCalled();
  });

  it("keeps a star given while the re-read ran", async () => {
    mockGetTasksWithDueDates.mockResolvedValueOnce([]);
    let resolveGet!: (note: Note) => void;
    mockGet.mockReturnValueOnce(new Promise<Note>((resolve) => (resolveGet = resolve)));
    const { getResult, getNote } = await renderUseNoteActionItems(
      mkNote([{ id: "a2", text: "second", due_date: null }]),
    );

    let reopening!: Promise<boolean>;
    await act(async () => {
      reopening = getResult().reopen("a1");
      await Promise.resolve();
    });
    await act(async () => {
      await getResult().star(mkTask("a2"), true);
    });
    await act(async () => {
      resolveGet(
        mkNote([
          { id: "a1", text: "first", due_date: null },
          { id: "a2", text: "second", due_date: null },
        ]),
      );
      await reopening;
    });

    expect(getNote()!.action_items).toEqual([
      { id: "a1", text: "first", due_date: null },
      { id: "a2", text: "second", due_date: null, starred: true },
    ]);
  });

  it("reloads the note when the re-read fails, and still resolves true", async () => {
    const errorSpy = silenceErrors();
    mockGetTasksWithDueDates.mockResolvedValueOnce([]);
    const failure = new Error("db busy");
    mockGet.mockRejectedValueOnce(failure);
    const start = mkNote([]);
    const { getResult, getNote, reload } = await renderUseNoteActionItems(start);

    let ok!: boolean;
    await act(async () => {
      ok = await getResult().reopen("a1");
    });

    expect(ok).toBe(true);
    expect(errorSpy).toHaveBeenCalledWith(
      "[useNoteActionItems:reopen] failed to re-read the note",
      failure,
    );
    expect(reload).toHaveBeenCalledTimes(1);
    expect(getNote()).toBe(start);
    errorSpy.mockRestore();
  });

  it("reloads the note when the re-read doesn't hold the reopened task", async () => {
    mockGetTasksWithDueDates.mockResolvedValueOnce([]);
    mockGet.mockResolvedValueOnce(mkNote([]));
    const { getResult, reload } = await renderUseNoteActionItems(mkNote([]));

    await act(async () => {
      await getResult().reopen("a1");
    });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("doesn't put the row into another note that arrived during the re-read", async () => {
    mockGetTasksWithDueDates.mockResolvedValueOnce([]);
    let resolveGet!: (note: Note) => void;
    mockGet.mockReturnValueOnce(new Promise<Note>((resolve) => (resolveGet = resolve)));
    const { getResult, getNote, showNote, reload } = await renderUseNoteActionItems(mkNote([]));

    let reopening!: Promise<boolean>;
    await act(async () => {
      reopening = getResult().reopen("a1");
      await Promise.resolve();
    });
    const other = { ...mkNote([]), id: "n2" };
    await showNote(other);
    let ok!: boolean;
    await act(async () => {
      resolveGet(mkNote([{ id: "a1", text: "first", due_date: null }]));
      ok = await reopening;
    });

    expect(ok).toBe(true);
    expect(getNote()).toBe(other);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("useNoteActionItems — remove", () => {
  it("deletes the item, removes its calendar event and notification, and keeps the row until dismiss", async () => {
    mockDelete.mockResolvedValueOnce({ calendarEventId: "cal-1", notificationId: "notif-1" });
    const note = mkNote([{ id: "a1", text: "x", due_date: null }]);
    const { getResult, getNote } = await renderUseNoteActionItems(note);

    let ok!: boolean;
    await act(async () => {
      ok = await getResult().remove(mkTask("a1"));
    });

    expect(ok).toBe(true);
    expect(mockDelete).toHaveBeenCalledWith("a1");
    expect(mockRemoveReminder).toHaveBeenCalledWith("cal-1");
    expect(mockCancelReminder).toHaveBeenCalledWith("notif-1");
    expect(getNote()!.action_items).toHaveLength(1);
  });

  it("skips the cleanups when there is no calendar event or notification", async () => {
    mockDelete.mockResolvedValueOnce({ calendarEventId: null, notificationId: null });
    const { getResult } = await renderUseNoteActionItems(
      mkNote([{ id: "a1", text: "x", due_date: null }]),
    );

    await act(async () => {
      await getResult().remove(mkTask("a1"));
    });

    expect(mockRemoveReminder).not.toHaveBeenCalled();
    expect(mockCancelReminder).not.toHaveBeenCalled();
  });

  it("resolves false when the delete fails, and still true when only a cleanup fails", async () => {
    const errorSpy = silenceErrors();
    const { getResult } = await renderUseNoteActionItems(
      mkNote([{ id: "a1", text: "x", due_date: null }]),
    );

    mockDelete.mockRejectedValueOnce(new Error("db"));
    let failed!: boolean;
    await act(async () => {
      failed = await getResult().remove(mkTask("a1"));
    });
    expect(failed).toBe(false);
    expect(mockRemoveReminder).not.toHaveBeenCalled();

    mockDelete.mockResolvedValueOnce({ calendarEventId: "cal-1", notificationId: null });
    mockRemoveReminder.mockRejectedValueOnce(new Error("calendar"));
    let cleanedUp!: boolean;
    await act(async () => {
      cleanedUp = await getResult().remove(mkTask("a1"));
    });
    expect(cleanedUp).toBe(true);
    errorSpy.mockRestore();
  });
});

describe("useNoteActionItems — star", () => {
  const mockSetStarred = notesRepository.setStarred as jest.Mock;

  it("shows the new star on the note at once, writes it and resolves true", async () => {
    mockSetStarred.mockResolvedValue(undefined);
    const note = mkNote([
      { id: "a1", text: "x", due_date: null },
      { id: "a2", text: "y", due_date: null },
    ]);
    const { getResult, getNote } = await renderUseNoteActionItems(note);

    let ok!: boolean;
    await act(async () => {
      ok = await getResult().star(mkTask("a1"), true);
    });

    expect(ok).toBe(true);
    expect(mockSetStarred).toHaveBeenCalledWith("a1", true);
    expect(getNote()!.action_items.map((it) => [it.id, it.starred])).toEqual([
      ["a1", true],
      ["a2", undefined],
    ]);
  });

  it("puts the old star back, logs and resolves false when the write fails", async () => {
    const errorSpy = silenceErrors();
    mockSetStarred.mockRejectedValue(new Error("db"));
    const note = mkNote([{ id: "a1", text: "x", due_date: null, starred: true }]);
    const { getResult, getNote } = await renderUseNoteActionItems(note);

    let ok!: boolean;
    await act(async () => {
      ok = await getResult().star(mkTask("a1", { starred: true }), false);
    });

    expect(ok).toBe(false);
    expect(getNote()!.action_items[0].starred).toBe(true);
    expect(errorSpy).toHaveBeenCalledWith(
      "[useNoteActionItems:star] write failed",
      expect.any(Error),
    );
    errorSpy.mockRestore();
  });
});
