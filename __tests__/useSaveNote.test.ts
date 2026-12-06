import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { useSaveNote } from "../src/hooks/useSaveNote";
import { notesRepository } from "../src/services/notesRepository";
import { removeReminder } from "../src/services/calendar";
import { cancelReminder, scheduleReminder } from "../src/services/notifications";
import type { Note } from "../src/types/note";

jest.mock("../src/services/notesRepository", () => ({
  notesRepository: {
    save: jest.fn(),
    setNotificationId: jest.fn(),
  },
}));
jest.mock("../src/services/calendar", () => ({
  removeReminder: jest.fn(),
}));
jest.mock("../src/services/notifications", () => ({
  cancelReminder: jest.fn(),
  scheduleReminder: jest.fn(),
}));

const mockSave = notesRepository.save as jest.Mock;
const mockSetNotificationId = notesRepository.setNotificationId as jest.Mock;
const mockRemoveReminder = removeReminder as jest.Mock;
const mockCancelReminder = cancelReminder as jest.Mock;
const mockScheduleReminder = scheduleReminder as jest.Mock;
const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

const DRAFT: Note = {
  id: "n1",
  timestamp: 0,
  transcript: "Να πάρω τον γιατρό",
  summary: "Τηλέφωνο στον γιατρό",
  people: [],
  topics: ["γιατρός"],
  decisions: [],
  action_items: [{ id: "a1", text: "Να πάρω τον γιατρό", due_date: "2099-01-01" }],
};

let activeRenderers: ReactTestRenderer[] = [];

afterEach(async () => {
  await act(async () => {
    activeRenderers.forEach((r) => r.unmount());
  });
  activeRenderers = [];
});

beforeEach(() => {
  jest.clearAllMocks();
});

async function renderUseSaveNote(setNote: jest.Mock) {
  let hookResult!: ReturnType<typeof useSaveNote>;
  function TestComponent() {
    hookResult = useSaveNote(setNote);
    return null;
  }
  await act(async () => {
    activeRenderers.push(create(React.createElement(TestComponent)));
  });
  return () => hookResult;
}

async function save(result: () => ReturnType<typeof useSaveNote>): Promise<boolean> {
  let saved!: boolean;
  await act(async () => {
    saved = await result().saveNote(DRAFT);
  });
  return saved;
}

describe("useSaveNote", () => {
  it("saves, cancels a removed task's reminders, then shows the draft, in that order", async () => {
    const calls: string[] = [];
    mockSave.mockImplementation(async () => {
      calls.push("save");
      return { removed: [{ calendarEventId: "cal-1", notificationId: "notif-1" }], changed: [] };
    });
    mockRemoveReminder.mockImplementation(async () => calls.push("removeReminder"));
    mockCancelReminder.mockImplementation(async () => calls.push("cancelReminder"));
    const setNote = jest.fn(() => calls.push("setNote"));
    const result = await renderUseSaveNote(setNote);

    const saved = await save(result);

    expect(saved).toBe(true);
    expect(mockSave).toHaveBeenCalledWith(DRAFT);
    expect(mockRemoveReminder).toHaveBeenCalledWith("cal-1");
    expect(mockCancelReminder).toHaveBeenCalledWith("notif-1");
    expect(setNote).toHaveBeenCalledWith(DRAFT);
    expect(calls).toEqual(["save", "removeReminder", "cancelReminder", "setNote"]);
  });

  it("reschedules a changed task's notification and records the new id", async () => {
    mockSave.mockResolvedValue({
      removed: [],
      changed: [
        {
          id: "a1",
          calendarEventId: null,
          notificationId: "notif-old",
          item: DRAFT.action_items[0],
        },
      ],
    });
    mockScheduleReminder.mockResolvedValue("notif-new");
    const result = await renderUseSaveNote(jest.fn());

    await save(result);

    expect(mockCancelReminder).toHaveBeenCalledWith("notif-old");
    expect(mockScheduleReminder).toHaveBeenCalledWith(
      expect.objectContaining({ id: "a1", note_id: "n1", task_id: "a1" }),
    );
    expect(mockSetNotificationId).toHaveBeenCalledWith("a1", "notif-new");
  });

  it("resolves false, touches no reminder and keeps the note when the save fails", async () => {
    mockSave.mockRejectedValue(new Error("disk full"));
    const setNote = jest.fn();
    const result = await renderUseSaveNote(setNote);

    const saved = await save(result);

    expect(saved).toBe(false);
    expect(mockRemoveReminder).not.toHaveBeenCalled();
    expect(mockCancelReminder).not.toHaveBeenCalled();
    expect(mockScheduleReminder).not.toHaveBeenCalled();
    expect(setNote).not.toHaveBeenCalled();
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "[useSaveNote:saveNote] save failed",
      expect.any(Error),
    );
  });

  it("still shows the saved draft and resolves true when the reminder step fails", async () => {
    mockSave.mockResolvedValue({
      removed: [{ calendarEventId: "cal-1", notificationId: null }],
      changed: [],
    });
    mockRemoveReminder.mockRejectedValue(new Error("calendar gone"));
    const setNote = jest.fn();
    const result = await renderUseSaveNote(setNote);

    const saved = await save(result);

    expect(saved).toBe(true);
    expect(setNote).toHaveBeenCalledWith(DRAFT);
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "[useSaveNote:saveNote] reminders failed",
      expect.any(Error),
    );
  });
});
