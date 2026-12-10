import * as React from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { NoteDetailScreen } from "../src/screens/NoteDetailScreen";
import { PressableScale } from "../src/components/PressableScale";
import { Snackbar } from "../src/components/Snackbar";
import { notesRepository } from "../src/services/notesRepository";
import { removeReminder } from "../src/services/calendar";
import { cancelReminder, scheduleReminder } from "../src/services/notifications";
import { extractNote } from "../src/services/extraction";
import type { Note } from "../src/types/note";

jest.mock("../src/services/notesRepository", () => ({
  notesRepository: {
    get: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
    setNotificationId: jest.fn(),
    completeActionItem: jest.fn(),
    reopenActionItem: jest.fn(),
    deleteActionItem: jest.fn(),
    getTasksWithDueDates: jest.fn(async () => []),
    setStarred: jest.fn(async () => {}),
  },
}));

jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(async () => {}),
  ImpactFeedbackStyle: { Light: "light" },
}));

jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }),
}));

jest.mock("../src/services/extraction", () => ({
  extractNote: jest.fn(),
}));

jest.mock("../src/services/calendar", () => ({
  removeReminder: jest.fn(),
}));

jest.mock("../src/services/notifications", () => ({
  cancelReminder: jest.fn(),
  scheduleReminder: jest.fn(),
}));

jest.mock("@react-navigation/elements", () => {
  const actual = jest.requireActual("@react-navigation/elements");
  return {
    ...actual,
    useHeaderHeight: () => 0,
  };
});

const mockGet = notesRepository.get as jest.Mock;
const mockSave = notesRepository.save as jest.Mock;
const mockDelete = notesRepository.delete as jest.Mock;
const mockRemoveReminder = removeReminder as jest.Mock;
const mockCancelReminder = cancelReminder as jest.Mock;
const mockScheduleReminder = scheduleReminder as jest.Mock;
const mockExtractNote = extractNote as jest.Mock;

const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});

async function confirmDelete() {
  const [, , buttons] = alertSpy.mock.calls[alertSpy.mock.calls.length - 1];
  const destructive = (buttons as { style?: string; onPress?: () => void }[]).find(
    (b) => b.style === "destructive",
  );
  await act(async () => {
    await destructive?.onPress?.();
  });
}

async function confirmRegenerate() {
  const [, , buttons] = alertSpy.mock.calls[alertSpy.mock.calls.length - 1];
  const destructive = (buttons as { style?: string; onPress?: () => void }[]).find(
    (b) => b.style === "destructive",
  );
  await act(async () => {
    await destructive?.onPress?.();
  });
}

function collectText(node: unknown): string[] {
  if (node == null) return [];
  if (typeof node === "string") return [node];
  if (Array.isArray(node)) return node.flatMap(collectText);
  if (typeof node === "object" && node !== null && "children" in node) {
    return collectText((node as { children: unknown }).children);
  }
  return [];
}

function renderedText(renderer: ReactTestRenderer): string {
  return collectText(renderer.toJSON()).join(" | ");
}

function mkNote(overrides: Partial<Note> = {}): Note {
  return {
    id: "n1",
    timestamp: 0,
    transcript: "t",
    summary: "A note",
    people: [],
    topics: [],
    decisions: [],
    action_items: [],
    ...overrides,
  };
}

const navigation = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() } as any;
const route = { params: { id: "n1" } } as any;

let activeRenderers: ReactTestRenderer[] = [];

afterEach(async () => {
  await act(async () => {
    activeRenderers.forEach((r) => r.unmount());
  });
  activeRenderers = [];
});

async function renderScreen() {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(React.createElement(NoteDetailScreen, { navigation, route }));
  });
  activeRenderers.push(renderer);
  return renderer;
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("NoteDetailScreen — delete cleans up child reminders", () => {
  it("cancels every reminder returned by notesRepository.delete() and navigates back", async () => {
    mockGet.mockResolvedValue(mkNote());
    mockDelete.mockResolvedValue([
      { calendarEventId: "cal-1", notificationId: "notif-1" },
      { calendarEventId: null, notificationId: "notif-2" },
    ]);
    const renderer = await renderScreen();

    await act(async () => {
      renderer.root.findByProps({ testID: "note-detail-delete" }).props.onPress();
    });
    await confirmDelete();

    expect(mockDelete).toHaveBeenCalledWith("n1");
    expect(mockRemoveReminder).toHaveBeenCalledTimes(1);
    expect(mockRemoveReminder).toHaveBeenCalledWith("cal-1");
    expect(mockCancelReminder).toHaveBeenCalledTimes(2);
    expect(mockCancelReminder).toHaveBeenCalledWith("notif-1");
    expect(mockCancelReminder).toHaveBeenCalledWith("notif-2");
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it("calls neither cleanup function when the note had no reminders", async () => {
    mockGet.mockResolvedValue(mkNote());
    mockDelete.mockResolvedValue([]);
    const renderer = await renderScreen();

    await act(async () => {
      renderer.root.findByProps({ testID: "note-detail-delete" }).props.onPress();
    });
    await confirmDelete();

    expect(mockRemoveReminder).not.toHaveBeenCalled();
    expect(mockCancelReminder).not.toHaveBeenCalled();
    expect(navigation.goBack).toHaveBeenCalled();
  });
});

describe("NoteDetailScreen — saveEdit applies the reminder diff", () => {
  it("a removed row: cancels the calendar event and notification, and returns to view mode", async () => {
    mockGet.mockResolvedValue(mkNote());
    mockSave.mockResolvedValue({
      removed: [{ calendarEventId: "cal-1", notificationId: "notif-1" }],
      changed: [],
    });
    const renderer = await renderScreen();

    await act(async () => {
      renderer.root.findByProps({ testID: "note-detail-edit" }).props.onPress();
    });
    await act(async () => {
      renderer.root.findByProps({ testID: "note-detail-save" }).props.onPress();
    });

    expect(mockSave).toHaveBeenCalled();
    expect(mockRemoveReminder).toHaveBeenCalledWith("cal-1");
    expect(mockCancelReminder).toHaveBeenCalledWith("notif-1");
    expect(renderedText(renderer)).toContain("Επεξεργασία");
    expect(renderedText(renderer)).not.toContain("Αποθήκευση");
  });

  it("a changed row: cancels the old notification and schedules a new one", async () => {
    mockGet.mockResolvedValue(mkNote());
    mockScheduleReminder.mockResolvedValue("notif-new");
    mockSave.mockResolvedValue({
      removed: [],
      changed: [
        {
          id: "a1",
          calendarEventId: "cal-1",
          notificationId: "notif-old",
          item: { id: "a1", text: "Call the plumber", due_date: "2099-01-01" },
        },
      ],
    });
    const renderer = await renderScreen();

    await act(async () => {
      renderer.root.findByProps({ testID: "note-detail-edit" }).props.onPress();
    });
    await act(async () => {
      renderer.root.findByProps({ testID: "note-detail-save" }).props.onPress();
    });

    expect(mockCancelReminder).toHaveBeenCalledWith("notif-old");
    expect(mockScheduleReminder).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "a1",
        due_date: "2099-01-01",
        note_id: "n1",
        task_id: "a1",
      }),
    );
    expect(mockRemoveReminder).not.toHaveBeenCalled();
  });
});

describe("NoteDetailScreen — saveEdit failures", () => {
  const consoleErrorSpy = jest.spyOn(console, "error");

  beforeEach(() => {
    consoleErrorSpy.mockImplementation(() => {});
  });

  afterAll(() => {
    consoleErrorSpy.mockRestore();
  });

  it("stays in edit mode, touches no reminder and logs when the save fails", async () => {
    mockGet.mockResolvedValue(mkNote());
    mockSave.mockRejectedValue(new Error("disk full"));
    const renderer = await renderScreen();

    await act(async () => {
      renderer.root.findByProps({ testID: "note-detail-edit" }).props.onPress();
    });
    await act(async () => {
      await renderer.root.findByProps({ testID: "note-detail-save" }).props.onPress();
    });

    expect(renderedText(renderer)).toContain("Αποθήκευση");
    expect(mockRemoveReminder).not.toHaveBeenCalled();
    expect(mockCancelReminder).not.toHaveBeenCalled();
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "[useSaveNote:saveNote] save failed",
      expect.any(Error),
    );
  });

  it("returns to view mode when the note saved but a reminder update failed", async () => {
    mockGet.mockResolvedValue(mkNote());
    mockSave.mockResolvedValue({
      removed: [{ calendarEventId: "cal-1", notificationId: null }],
      changed: [],
    });
    mockRemoveReminder.mockRejectedValueOnce(new Error("calendar gone"));
    const renderer = await renderScreen();

    await act(async () => {
      renderer.root.findByProps({ testID: "note-detail-edit" }).props.onPress();
    });
    await act(async () => {
      await renderer.root.findByProps({ testID: "note-detail-save" }).props.onPress();
    });

    expect(renderedText(renderer)).not.toContain("Αποθήκευση");
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "[useSaveNote:saveNote] reminders failed",
      expect.any(Error),
    );
  });
});

describe("NoteDetailScreen — transcript edit regenerates summary/tags only", () => {
  it("does not touch existing action items or their reminders on a transcript-only save", async () => {
    const existingActionItems = [
      {
        id: "a1",
        text: "Call the plumber",
        due_date: "2099-01-01",
        calendar_event_id: "cal-1",
        notification_id: "notif-1",
        status: "open",
      },
    ];
    mockGet.mockResolvedValue(
      mkNote({ transcript: "old transcript", action_items: existingActionItems }),
    );
    mockExtractNote.mockResolvedValue({
      summary: "new summary",
      people: ["New Person"],
      topics: ["new topic"],
      action_items: [{ text: "A hallucinated task", due_date: "2030-05-05" }],
    });
    mockSave.mockResolvedValue({ removed: [], changed: [] });

    const renderer = await renderScreen();

    await act(async () => {
      renderer.root.findByProps({ testID: "note-detail-transcript" }).props.onPress();
    });
    await act(async () => {
      renderer.root
        .findByProps({ testID: "note-detail-transcript-input" })
        .props.onChangeText("new transcript");
    });
    await act(async () => {
      renderer.root.findByProps({ testID: "note-detail-regenerate" }).props.onPress();
    });
    await confirmRegenerate();

    expect(mockSave).toHaveBeenCalledTimes(1);
    const savedNote = mockSave.mock.calls[0][0] as Note;
    expect(savedNote.action_items).toEqual(existingActionItems);
    expect(savedNote.summary).toBe("new summary");
    expect(savedNote.transcript).toBe("new transcript");
    expect(mockScheduleReminder).not.toHaveBeenCalled();
    expect(mockCancelReminder).not.toHaveBeenCalled();
    expect(mockRemoveReminder).not.toHaveBeenCalled();
  });
});

describe("NoteDetailScreen — missing and failed loads", () => {
  it('shows "not found" for a note that no longer exists', async () => {
    mockGet.mockResolvedValueOnce(null);
    const renderer = await renderScreen();

    const text = renderedText(renderer);
    expect(text).toContain("Η σημείωση δεν βρέθηκε");
    expect(text).toContain("Μπορεί να έχει διαγραφεί.");
    expect(renderer.root.findAllByProps({ testID: "note-detail-edit" })).toHaveLength(0);
  });

  it("shows the load failure with a retry that recovers into the note", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    mockGet.mockRejectedValueOnce(new Error("db down"));
    const renderer = await renderScreen();

    const text = renderedText(renderer);
    expect(text).toContain("Δεν φορτώθηκε η σημείωση");
    expect(text).not.toContain("db down");

    mockGet.mockResolvedValueOnce(mkNote({ summary: "Recovered note" }));
    await act(async () => {
      renderer.root.findByProps({ accessibilityLabel: "Δοκίμασε ξανά" }).props.onPress();
    });
    expect(renderedText(renderer)).toContain("Recovered note");
    errorSpy.mockRestore();
  });
});

describe("NoteDetailScreen — task completion and the bottom snackbar", () => {
  const TASK = { id: "a1", text: "Call the plumber", due_date: null, status: "open" };
  const withTask = () => mkNote({ action_items: [{ ...TASK }] });
  const checkbox = (renderer: ReactTestRenderer) =>
    renderer.root.findByProps({ label: "Ολοκλήρωση: Call the plumber" });
  // The one Snackbar under the bottom float, read through its props.
  const snackbarText = (renderer: ReactTestRenderer) => {
    const { visible, message, actionLabel } = renderer.root
      .findByProps({ testID: "note-detail-snackbar" })
      .findByType(Snackbar).props;
    return visible ? [message, actionLabel].filter(Boolean).join(" | ") : "";
  };
  const editButton = (renderer: ReactTestRenderer) =>
    renderer.root
      .findAllByType(PressableScale)
      .find((node) => node.props.testID === "note-detail-edit")!;
  const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("keeps a ticked task until the collapse ends, then shows the undo snackbar at the bottom", async () => {
    mockGet.mockResolvedValueOnce(withTask());
    const renderer = await renderScreen();

    await act(async () => checkbox(renderer).props.onPress());
    expect(notesRepository.completeActionItem).toHaveBeenCalledWith("a1");
    expect(renderedText(renderer)).toContain("Call the plumber");

    await advance(600);
    expect(renderedText(renderer)).toContain("Call the plumber");
    expect(snackbarText(renderer)).toContain("Η εργασία ολοκληρώθηκε");
    expect(snackbarText(renderer)).toContain("Αναίρεση");

    await advance(200);
    expect(renderedText(renderer)).not.toContain("Call the plumber");

    const float = renderer.root.findByProps({ testID: "note-detail-snackbar" });
    expect(StyleSheet.flatten(float.props.style)).toMatchObject({
      bottom: 34 + 16,
      left: 16,
      right: 16,
    });
  });

  it("Αναίρεση reopens the task and brings the row back from a fresh read", async () => {
    mockGet.mockResolvedValueOnce(withTask());
    const renderer = await renderScreen();
    await act(async () => checkbox(renderer).props.onPress());
    await advance(800);
    expect(renderedText(renderer)).not.toContain("Call the plumber");

    mockGet.mockResolvedValueOnce(withTask());
    await act(async () => {
      await renderer.root.findByProps({ accessibilityLabel: "Αναίρεση" }).props.onPress();
    });

    expect(notesRepository.reopenActionItem).toHaveBeenCalledWith("a1");
    expect(mockGet).toHaveBeenLastCalledWith("n1");
    expect(renderedText(renderer)).toContain("Call the plumber");
  });

  it("Επεξεργασία does nothing, and reads as disabled, while a task is mid-completion", async () => {
    mockGet.mockResolvedValueOnce(withTask());
    const renderer = await renderScreen();
    await act(async () => checkbox(renderer).props.onPress());

    expect(editButton(renderer).props.accessibilityState).toEqual({ disabled: true });
    await act(async () => editButton(renderer).props.onPress());
    expect(renderedText(renderer)).not.toContain("Αποθήκευση");

    await advance(800);
    expect(editButton(renderer).props.accessibilityState).toBeUndefined();
  });

  it("copy uses the same bottom snackbar, replacing the undo", async () => {
    mockGet.mockResolvedValueOnce(withTask());
    const renderer = await renderScreen();
    await act(async () => checkbox(renderer).props.onPress());
    await advance(800);
    expect(snackbarText(renderer)).toContain("Αναίρεση");

    await act(async () => {
      await renderer.root.findByProps({ accessibilityLabel: "Αντιγραφή" }).props.onPress();
    });
    expect(snackbarText(renderer)).toContain("Αντιγράφηκε");
    expect(snackbarText(renderer)).not.toContain("Αναίρεση");
    expect(renderer.root.findAllByType(Snackbar)).toHaveLength(1);
  });

  it("offers the calendar button only on tasks with a due date", async () => {
    mockGet.mockResolvedValueOnce(
      mkNote({
        action_items: [
          { ...TASK },
          {
            id: "a2",
            text: "Dated",
            due_date: "2026-11-05",
            status: "open",
            calendar_event_id: "cal-1",
          },
        ],
      }),
    );
    const renderer = await renderScreen();

    const calendarOf = (id: string) =>
      renderer.root.find((node) => node.props.task?.id === id && "onToggle" in node.props).props
        .calendar;
    expect(calendarOf("a1")).toBeUndefined();
    expect(calendarOf("a2").inCalendar).toBe(true);
    const buttons = renderer.root
      .findAllByType(PressableScale)
      .filter((node) => node.props.testID === "task-calendar");
    expect(buttons).toHaveLength(1);
    expect(buttons[0].props.accessibilityLabel).toBe("Στο ημερολόγιο");
  });
});

describe("NoteDetailScreen — edit and transcript-edit modes", () => {
  it("edit mode: section labels, no card, Αποθήκευση and Άκυρο; Άκυρο discards", async () => {
    mockGet.mockResolvedValue(mkNote({ people: ["Μαρία"], topics: ["Σπίτι"] }));
    const renderer = await renderScreen();

    await act(async () => {
      renderer.root.findByProps({ testID: "note-detail-edit" }).props.onPress();
    });

    const headers = renderer.root
      .findAll((node) => node.props.accessibilityRole === "header" && typeof node.type !== "string")
      .map((node) => node.props.children);
    expect(headers).toEqual(["Περίληψη", "Εργασίες", "Άτομα", "Θέματα"]);
    expect(renderer.root.findByProps({ testID: "note-detail-save" }).props.variant).toBe("primary");
    expect(renderer.root.findByProps({ accessibilityLabel: "Αφαίρεση Μαρία" })).toBeTruthy();

    await act(async () => {
      renderer.root.findByProps({ label: "Άκυρο" }).props.onPress();
    });
    expect(mockSave).not.toHaveBeenCalled();
    expect(renderedText(renderer)).not.toContain("Αποθήκευση");
  });

  it("transcript-edit: the primary button shows its loading state while regenerating", async () => {
    mockGet.mockResolvedValue(mkNote({ transcript: "old transcript" }));
    let finish!: (value: unknown) => void;
    mockExtractNote.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    mockSave.mockResolvedValue({ removed: [], changed: [] });
    const renderer = await renderScreen();

    await act(async () => {
      renderer.root.findByProps({ testID: "note-detail-transcript" }).props.onPress();
    });
    const regenerate = () => renderer.root.findByProps({ testID: "note-detail-regenerate" });
    expect(regenerate().props.loading).toBe(false);

    await act(async () => regenerate().props.onPress());
    const [, , buttons] = alertSpy.mock.calls[alertSpy.mock.calls.length - 1];
    const confirm = (buttons as { style?: string; onPress?: () => void }[]).find(
      (b) => b.style === "destructive",
    );
    let pending!: Promise<void> | void;
    await act(async () => {
      pending = confirm?.onPress?.();
    });

    expect(regenerate().props.loading).toBe(true);
    expect(renderer.root.findByProps({ label: "Άκυρο" }).props.disabled).toBe(true);

    await act(async () => {
      finish({ summary: "new summary", people: [], topics: [], action_items: [] });
      await pending;
    });
    expect(renderedText(renderer)).toContain("new summary");
  });
});

describe("NoteDetailScreen — star", () => {
  const rowOf = (renderer: ReactTestRenderer, id: string) =>
    renderer.root.find((node) => node.props.task?.id === id && "onStar" in node.props);

  it("stars a task from its row and shows the star with the label suffix", async () => {
    mockGet.mockResolvedValueOnce(
      mkNote({
        action_items: [{ id: "a1", text: "Call the plumber", due_date: null, status: "open" }],
      }),
    );
    const renderer = await renderScreen();
    const starButton = () =>
      renderer.root.findByProps({ testID: "task-star-button", accessibilityRole: "button" });
    expect(starButton().props.accessibilityState).toEqual({ selected: false });

    await act(async () => starButton().props.onPress());

    expect(notesRepository.setStarred).toHaveBeenCalledWith("a1", true);
    expect(starButton().props.accessibilityState).toEqual({ selected: true });
    expect(starButton().props.accessibilityLabel).toBe("Αφαίρεση αστεριού");
    expect(renderer.root.findByProps({ testID: "task-row-body" }).props.accessibilityLabel).toBe(
      "Call the plumber, με αστέρι",
    );
  });

  it("keeps long press for a starred row and offers no move actions", async () => {
    mockGet.mockResolvedValueOnce(
      mkNote({
        action_items: [
          { id: "a1", text: "Call the plumber", due_date: null, status: "open", starred: true },
          { id: "a2", text: "Pay the bill", due_date: null, status: "open", starred: true },
        ],
      }),
    );
    const renderer = await renderScreen();
    for (const body of renderer.root
      .findAllByProps({ testID: "task-row-body" })
      .filter((n) => n.props.onLongPress)) {
      const names = body.props.accessibilityActions.map((a: { name: string }) => a.name);
      expect(names).not.toContain("moveUp");
      expect(names).not.toContain("moveDown");
    }
    expect(
      renderer.root.findAllByProps({ testID: "task-row-body" }).filter((n) => n.props.onLongPress)
        .length,
    ).toBeGreaterThan(0);
    expect(renderer.root.findAllByProps({ testID: "starred-row" })).toHaveLength(0);
  });

  it("reads a stored star from the note", async () => {
    mockGet.mockResolvedValueOnce(
      mkNote({
        action_items: [
          { id: "a1", text: "Call the plumber", due_date: null, status: "open", starred: true },
        ],
      }),
    );
    const renderer = await renderScreen();
    expect(rowOf(renderer, "a1").props.task.starred).toBe(true);
  });
});

// automaticallyAdjustKeyboardInsets is iOS-only: Android alone wraps the
// ScrollView in a padding KeyboardAvoidingView; iOS keeps the bare ScrollView.
describe("NoteDetailScreen — keyboard handling per platform", () => {
  it("Android: the ScrollView sits in a padding KeyboardAvoidingView", async () => {
    const restoreOS = jest.replaceProperty(Platform, "OS", "android").restore;
    try {
      mockGet.mockResolvedValue(mkNote());
      const renderer = await renderScreen();
      const avoiding = renderer.root.findAllByType(KeyboardAvoidingView);
      expect(avoiding).toHaveLength(1);
      expect(avoiding[0].props.behavior).toBe("padding");
      expect(avoiding[0].findAllByType(ScrollView)).toHaveLength(1);
    } finally {
      restoreOS();
    }
  });

  it("iOS: no KeyboardAvoidingView; the ScrollView keeps automaticallyAdjustKeyboardInsets", async () => {
    mockGet.mockResolvedValue(mkNote());
    const renderer = await renderScreen();
    expect(renderer.root.findAllByType(KeyboardAvoidingView)).toHaveLength(0);
    expect(renderer.root.findByType(ScrollView).props.automaticallyAdjustKeyboardInsets).toBe(true);
  });
});

// Spec 002: behaviour the split must keep, locked against the screen before it moved.
describe("NoteDetailScreen — spec 002 behaviour lock", () => {
  const TASK = { id: "a1", text: "Call the plumber", due_date: null, status: "open" };
  const fullNote = () =>
    mkNote({
      summary: "Να πάρω τη Μαρία",
      transcript: "Πρέπει να πάρω τη Μαρία για το σπίτι",
      people: ["Μαρία"],
      topics: ["Σπίτι"],
      action_items: [{ ...TASK }],
    });
  const pressableByTestID = (renderer: ReactTestRenderer, testID: string) =>
    renderer.root.findAllByType(PressableScale).find((node) => node.props.testID === testID)!;
  const snackbarText = (renderer: ReactTestRenderer) => {
    const { visible, message, actionLabel } = renderer.root
      .findByProps({ testID: "note-detail-snackbar" })
      .findByType(Snackbar).props;
    return visible ? [message, actionLabel].filter(Boolean).join(" | ") : "";
  };
  const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

  it("view mode shows the summary, tasks, people, topics, the transcript on demand and six actions", async () => {
    mockGet.mockResolvedValue(fullNote());
    const renderer = await renderScreen();

    const text = renderedText(renderer);
    for (const shown of [
      "Να πάρω τη Μαρία",
      "Εργασίες",
      "Call the plumber",
      "Άτομα",
      "Μαρία",
      "Θέματα",
      "Σπίτι",
    ]) {
      expect(text).toContain(shown);
    }
    expect(text).not.toContain("Πρέπει να πάρω τη Μαρία για το σπίτι");

    await act(async () => {
      renderer.root.findByProps({ accessibilityLabel: "Απομαγνητοφώνηση" }).props.onPress();
    });
    expect(renderedText(renderer)).toContain("Πρέπει να πάρω τη Μαρία για το σπίτι");

    const labels = renderer.root
      .findAllByType(PressableScale)
      .map((node) => node.props.accessibilityLabel);
    expect(labels).toEqual(
      expect.arrayContaining([
        "Αντιγραφή",
        "Κοινοποίηση",
        "Αποστολή σε…",
        "Επεξεργασία",
        "Επεξεργασία κειμένου",
        "Διαγραφή",
      ]),
    );
  });

  it("keeps an expanded transcript expanded after a trip to edit mode and back", async () => {
    mockGet.mockResolvedValue(fullNote());
    const renderer = await renderScreen();
    await act(async () => {
      renderer.root.findByProps({ accessibilityLabel: "Απομαγνητοφώνηση" }).props.onPress();
    });

    await act(async () => {
      renderer.root.findByProps({ testID: "note-detail-edit" }).props.onPress();
    });
    await act(async () => {
      renderer.root.findByProps({ label: "Άκυρο" }).props.onPress();
    });

    expect(renderedText(renderer)).toContain("Πρέπει να πάρω τη Μαρία για το σπίτι");
  });

  it("a failed save keeps what was typed in the draft", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    mockGet.mockResolvedValue(mkNote());
    mockSave.mockRejectedValue(new Error("disk full"));
    const renderer = await renderScreen();

    await act(async () => {
      renderer.root.findByProps({ testID: "note-detail-edit" }).props.onPress();
    });
    await act(async () => {
      renderer.root
        .findByProps({ accessibilityLabel: "Περίληψη" })
        .props.onChangeText("Νέα περίληψη");
    });
    await act(async () => {
      await renderer.root.findByProps({ testID: "note-detail-save" }).props.onPress();
    });

    expect(renderer.root.findByProps({ accessibilityLabel: "Περίληψη" }).props.value).toBe(
      "Νέα περίληψη",
    );
    errorSpy.mockRestore();
  });

  it("Άκυρο throws away what was typed and shows the stored note", async () => {
    mockGet.mockResolvedValue(mkNote({ summary: "Stored summary" }));
    const renderer = await renderScreen();

    await act(async () => {
      renderer.root.findByProps({ testID: "note-detail-edit" }).props.onPress();
    });
    await act(async () => {
      renderer.root
        .findByProps({ accessibilityLabel: "Περίληψη" })
        .props.onChangeText("Νέα περίληψη");
    });
    await act(async () => {
      renderer.root.findByProps({ label: "Άκυρο" }).props.onPress();
    });

    const text = renderedText(renderer);
    expect(mockSave).not.toHaveBeenCalled();
    expect(text).toContain("Stored summary");
    expect(text).not.toContain("Νέα περίληψη");
  });

  it("regenerating updates people and topics and returns to view mode", async () => {
    mockGet.mockResolvedValue(mkNote({ transcript: "old transcript" }));
    mockExtractNote.mockResolvedValue({
      summary: "new summary",
      people: ["Νέο Πρόσωπο"],
      topics: ["new topic"],
      action_items: [],
    });
    mockSave.mockResolvedValue({ removed: [], changed: [] });
    const renderer = await renderScreen();

    await act(async () => {
      renderer.root.findByProps({ testID: "note-detail-transcript" }).props.onPress();
    });
    await act(async () => {
      renderer.root
        .findByProps({ testID: "note-detail-transcript-input" })
        .props.onChangeText("new transcript");
    });
    await act(async () => {
      renderer.root.findByProps({ testID: "note-detail-regenerate" }).props.onPress();
    });
    await confirmRegenerate();

    const text = renderedText(renderer);
    expect(text).toContain("new summary");
    expect(text).toContain("Νέο Πρόσωπο");
    expect(text).toContain("new topic");
    expect(renderer.root.findAllByProps({ testID: "note-detail-regenerate" })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ testID: "note-detail-edit" }).length).toBeGreaterThan(0);
  });

  describe("with fake timers", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    const tickTask = (renderer: ReactTestRenderer) =>
      act(async () =>
        renderer.root.findByProps({ label: "Ολοκλήρωση: Call the plumber" }).props.onPress(),
      );

    it("Επεξεργασία κειμένου does nothing, and reads as disabled, while a task is mid-completion", async () => {
      mockGet.mockResolvedValueOnce(mkNote({ action_items: [{ ...TASK }] }));
      const renderer = await renderScreen();
      await tickTask(renderer);

      const transcriptButton = () => pressableByTestID(renderer, "note-detail-transcript");
      expect(transcriptButton().props.accessibilityState).toEqual({ disabled: true });
      await act(async () => transcriptButton().props.onPress());
      expect(renderer.root.findAllByProps({ testID: "note-detail-transcript-input" })).toHaveLength(
        0,
      );

      await advance(800);
      expect(transcriptButton().props.accessibilityState).toBeUndefined();
    });

    it("a task message replaces the copy message", async () => {
      mockGet.mockResolvedValueOnce(mkNote({ action_items: [{ ...TASK }] }));
      const renderer = await renderScreen();

      await act(async () => {
        await renderer.root.findByProps({ accessibilityLabel: "Αντιγραφή" }).props.onPress();
      });
      expect(snackbarText(renderer)).toContain("Αντιγράφηκε");

      await tickTask(renderer);
      await advance(600);
      expect(snackbarText(renderer)).toContain("Η εργασία ολοκληρώθηκε");
      expect(snackbarText(renderer)).not.toContain("Αντιγράφηκε");
      expect(renderer.root.findAllByType(Snackbar)).toHaveLength(1);
    });

    it("an undo replaced by the copy message can't fire later", async () => {
      mockGet.mockResolvedValueOnce(mkNote({ action_items: [{ ...TASK }] }));
      const renderer = await renderScreen();
      await tickTask(renderer);
      await advance(800);
      expect(snackbarText(renderer)).toContain("Αναίρεση");

      await act(async () => {
        await renderer.root.findByProps({ accessibilityLabel: "Αντιγραφή" }).props.onPress();
      });
      await advance(10000);

      expect(renderer.root.findAllByProps({ accessibilityLabel: "Αναίρεση" })).toHaveLength(0);
      expect(snackbarText(renderer)).not.toContain("Αναίρεση");
      expect(notesRepository.reopenActionItem).not.toHaveBeenCalled();
    });
  });
});

// Spec 003: an edit draft or a regenerate is never built from a note that changes
// underneath it. Each describe starts from the tap sequence in the spec's Context.
describe("NoteDetailScreen — spec 003: no stale drafts", () => {
  const TASK = { id: "a1", text: "Call the plumber", due_date: null, status: "open" };
  const withTask = (overrides: Partial<Note> = {}) =>
    mkNote({ action_items: [{ ...TASK }], ...overrides });
  const pressable = (renderer: ReactTestRenderer, testID: string) =>
    renderer.root.findAllByType(PressableScale).find((node) => node.props.testID === testID)!;
  const press = (renderer: ReactTestRenderer, testID: string) =>
    act(async () => {
      await renderer.root.findByProps({ testID }).props.onPress();
    });
  const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
  const savedDraft = () => mockSave.mock.calls[mockSave.mock.calls.length - 1][0] as Note;
  // Taps «Ενημέρωση» without waiting for the regenerate, which a test may hold.
  const startRegenerate = async (renderer: ReactTestRenderer) => {
    await press(renderer, "note-detail-regenerate");
    const [, , buttons] = alertSpy.mock.calls[alertSpy.mock.calls.length - 1];
    const confirm = (buttons as { style?: string; onPress?: () => Promise<void> }[]).find(
      (b) => b.style === "destructive",
    );
    await act(async () => {
      void confirm?.onPress?.();
    });
  };

  // A notification tap or a note/<id> link: the same NoteDetail, a new id.
  const showNote = (renderer: ReactTestRenderer, id: string) =>
    act(async () => {
      renderer.update(
        React.createElement(NoteDetailScreen, { navigation, route: { params: { id } } } as any),
      );
    });
  const renderNoteA = async () => {
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        React.createElement(NoteDetailScreen, {
          navigation,
          route: { params: { id: "nA" } },
        } as any),
      );
    });
    activeRenderers.push(renderer);
    return renderer;
  };

  beforeEach(() => {
    jest.useFakeTimers();
    mockSave.mockResolvedValue({ removed: [], changed: [] });
  });
  afterEach(() => jest.useRealTimers());

  describe("criterion 1: another note arrives while editing", () => {
    const NOTE_A = mkNote({ id: "nA", summary: "Σημείωση Α", transcript: "Κείμενο Α" });
    const NOTE_B = mkNote({ id: "nB", summary: "Σημείωση Β", transcript: "Κείμενο Β" });
    const savedTexts = () =>
      mockSave.mock.calls.map(([saved]) => [(saved as Note).summary, (saved as Note).transcript]);

    beforeEach(() => {
      mockGet.mockImplementation(async (id: string) => (id === "nA" ? NOTE_A : NOTE_B));
      mockExtractNote.mockResolvedValue({ summary: "Νέα Β", people: [], topics: [] });
    });
    afterEach(() => mockGet.mockReset());

    it("transcript edit for A: B shows in view mode, and B's transcript edit saves B's text", async () => {
      const renderer = await renderNoteA();
      await press(renderer, "note-detail-transcript");
      await act(async () => {
        renderer.root
          .findByProps({ testID: "note-detail-transcript-input" })
          .props.onChangeText("Κείμενο Α, διορθωμένο");
      });

      await showNote(renderer, "nB");
      expect(renderer.root.findAllByProps({ testID: "note-detail-transcript-input" })).toHaveLength(
        0,
      );
      expect(renderedText(renderer)).toContain("Σημείωση Β");
      expect(renderedText(renderer)).not.toContain("Σημείωση Α");

      await press(renderer, "note-detail-transcript");
      expect(
        renderer.root.findByProps({ testID: "note-detail-transcript-input" }).props.value,
      ).toBe("Κείμενο Β");
      await press(renderer, "note-detail-regenerate");
      await confirmRegenerate();

      expect(savedDraft()).toMatchObject({ id: "nB", transcript: "Κείμενο Β" });
      expect(JSON.stringify(savedTexts())).not.toContain("Κείμενο Α");
    });

    it("edit for A: B shows in view mode, and a new edit holds B's fields", async () => {
      const renderer = await renderNoteA();
      await press(renderer, "note-detail-edit");
      await act(async () => {
        renderer.root
          .findByProps({ accessibilityLabel: "Περίληψη" })
          .props.onChangeText("Γραμμένο για το Α");
      });

      await showNote(renderer, "nB");
      expect(renderedText(renderer)).not.toContain("Αποθήκευση");
      expect(renderedText(renderer)).toContain("Σημείωση Β");

      await press(renderer, "note-detail-edit");
      expect(renderer.root.findByProps({ accessibilityLabel: "Περίληψη" }).props.value).toBe(
        "Σημείωση Β",
      );
      await press(renderer, "note-detail-save");
      expect(savedDraft()).toMatchObject({ id: "nB", summary: "Σημείωση Β" });
      expect(JSON.stringify(savedTexts())).not.toContain("Γραμμένο για το Α");
    });

    it("a regenerate for A that lands after the switch saves to A, and B stays on screen", async () => {
      let finishExtract!: (value: unknown) => void;
      mockExtractNote.mockReturnValueOnce(
        new Promise((resolve) => {
          finishExtract = resolve;
        }),
      );
      const renderer = await renderNoteA();
      await press(renderer, "note-detail-transcript");
      await act(async () => {
        renderer.root
          .findByProps({ testID: "note-detail-transcript-input" })
          .props.onChangeText("Κείμενο Α, διορθωμένο");
      });
      await startRegenerate(renderer);

      await showNote(renderer, "nB");
      await act(async () => finishExtract({ summary: "Νέα Α", people: [], topics: [] }));

      expect(savedDraft()).toMatchObject({ id: "nA", transcript: "Κείμενο Α, διορθωμένο" });
      expect(renderedText(renderer)).toContain("Σημείωση Β");
      expect(renderedText(renderer)).not.toContain("Νέα Α");
    });

    it("an edit save for A that lands after the switch saves to A, and B stays on screen", async () => {
      let finishSave!: (value: unknown) => void;
      mockSave.mockReturnValueOnce(
        new Promise((resolve) => {
          finishSave = resolve;
        }),
      );
      const renderer = await renderNoteA();
      await press(renderer, "note-detail-edit");
      await act(async () => {
        renderer.root
          .findByProps({ accessibilityLabel: "Περίληψη" })
          .props.onChangeText("Γραμμένο για το Α");
      });
      await act(async () => {
        void renderer.root.findByProps({ testID: "note-detail-save" }).props.onPress();
      });

      await showNote(renderer, "nB");
      await act(async () => finishSave({ removed: [], changed: [] }));

      expect(savedDraft()).toMatchObject({ id: "nA", summary: "Γραμμένο για το Α" });
      expect(renderedText(renderer)).toContain("Σημείωση Β");
      expect(renderedText(renderer)).not.toContain("Σημείωση Α");
    });
  });

  describe("criteria 2 and 3: a task's undo on offer, then an edit", () => {
    const snackbarText = (renderer: ReactTestRenderer) => {
      const { visible, message, actionLabel } = renderer.root
        .findByProps({ testID: "note-detail-snackbar" })
        .findByType(Snackbar).props;
      return visible ? [message, actionLabel].filter(Boolean).join(" | ") : "";
    };
    // Presses «Αναίρεση» if any is still on screen: today's bug sequence does.
    const pressAnyUndo = async (renderer: ReactTestRenderer) => {
      for (const button of renderer.root.findAllByProps({ accessibilityLabel: "Αναίρεση" })) {
        await act(async () => {
          await button.props.onPress?.();
        });
      }
    };
    const tickAndWait = async (renderer: ReactTestRenderer) => {
      await act(async () =>
        renderer.root.findByProps({ label: "Ολοκλήρωση: Call the plumber" }).props.onPress(),
      );
      await advance(800);
      expect(snackbarText(renderer)).toContain("Αναίρεση");
    };

    beforeEach(() => {
      // The undo's re-read brings the reopened task back, as the database would.
      mockGet.mockResolvedValue(withTask());
      mockExtractNote.mockResolvedValue({ summary: "Νέα περίληψη", people: [], topics: [] });
    });

    it("opening edit takes the undo away, so saving leaves the task done (bug 2)", async () => {
      const renderer = await renderScreen();
      await tickAndWait(renderer);

      await press(renderer, "note-detail-edit");
      expect(snackbarText(renderer)).not.toContain("Αναίρεση");
      await pressAnyUndo(renderer);
      await press(renderer, "note-detail-save");

      expect(notesRepository.reopenActionItem).not.toHaveBeenCalled();
      expect(savedDraft().action_items).toEqual([]);
    });

    it("opening transcript edit takes the undo away, so the regenerate leaves the task done", async () => {
      const renderer = await renderScreen();
      await tickAndWait(renderer);

      await press(renderer, "note-detail-transcript");
      expect(snackbarText(renderer)).not.toContain("Αναίρεση");
      await pressAnyUndo(renderer);
      await startRegenerate(renderer);

      expect(notesRepository.reopenActionItem).not.toHaveBeenCalled();
      expect(savedDraft().action_items).toEqual([]);
      expect(savedDraft().summary).toBe("Νέα περίληψη");
    });

    it("no undo can run while a regenerate is running (bug 3)", async () => {
      let finishExtract!: (value: unknown) => void;
      mockExtractNote.mockReturnValueOnce(
        new Promise((resolve) => {
          finishExtract = resolve;
        }),
      );
      const renderer = await renderScreen();
      await tickAndWait(renderer);

      await press(renderer, "note-detail-transcript");
      await startRegenerate(renderer);
      expect(mockSave).not.toHaveBeenCalled();
      expect(snackbarText(renderer)).not.toContain("Αναίρεση");
      await pressAnyUndo(renderer);
      await act(async () => finishExtract({ summary: "Νέα περίληψη", people: [], topics: [] }));

      expect(notesRepository.reopenActionItem).not.toHaveBeenCalled();
      expect(savedDraft().action_items).toEqual([]);
    });

    it("both edits stay disabled while an undo's reopen is still running (review finding 1)", async () => {
      let finishReopen!: () => void;
      (notesRepository.reopenActionItem as jest.Mock).mockReturnValueOnce(
        new Promise<void>((resolve) => {
          finishReopen = resolve;
        }),
      );
      const renderer = await renderScreen();
      await tickAndWait(renderer);

      await act(async () => {
        void renderer.root.findByProps({ accessibilityLabel: "Αναίρεση" }).props.onPress();
      });
      for (const testID of ["note-detail-edit", "note-detail-transcript"]) {
        expect(pressable(renderer, testID).props.accessibilityState).toEqual({ disabled: true });
      }
      await press(renderer, "note-detail-edit");
      await press(renderer, "note-detail-transcript");
      expect(renderedText(renderer)).not.toContain("Αποθήκευση");
      expect(renderer.root.findAllByProps({ testID: "note-detail-transcript-input" })).toHaveLength(
        0,
      );

      await act(async () => finishReopen());
      expect(renderedText(renderer)).toContain("Call the plumber");
      expect(pressable(renderer, "note-detail-edit").props.accessibilityState).toBeUndefined();
      await press(renderer, "note-detail-edit");
      await press(renderer, "note-detail-save");
      expect(savedDraft().action_items).toEqual([
        expect.objectContaining({ id: "a1", status: "open" }),
      ]);
    });

    it("an undo pressed before opening edit keeps the task open through the save", async () => {
      const renderer = await renderScreen();
      await tickAndWait(renderer);
      await pressAnyUndo(renderer);
      expect(notesRepository.reopenActionItem).toHaveBeenCalledWith("a1");
      expect(renderedText(renderer)).toContain("Call the plumber");

      await press(renderer, "note-detail-edit");
      await press(renderer, "note-detail-save");
      expect(savedDraft().action_items).toEqual([
        expect.objectContaining({ id: "a1", status: "open" }),
      ]);
    });
  });

  describe("review finding 2: an undo's task always comes back into the note", () => {
    const SECOND = { id: "a2", text: "Buy milk", due_date: null, status: "open" };
    const bothTasks = () => mkNote({ action_items: [{ ...TASK }, { ...SECOND }] });
    const undoAfterTick = async (renderer: ReactTestRenderer) => {
      await act(async () =>
        renderer.root.findByProps({ label: "Ολοκλήρωση: Call the plumber" }).props.onPress(),
      );
      await advance(800);
      await act(async () => {
        void renderer.root.findByProps({ accessibilityLabel: "Αναίρεση" }).props.onPress();
      });
    };

    it("a star on another task during the undo's re-read keeps both, and a save keeps both", async () => {
      let finishRead!: (note: Note) => void;
      mockGet.mockReset();
      mockGet.mockResolvedValueOnce(bothTasks()).mockReturnValueOnce(
        new Promise<Note>((resolve) => {
          finishRead = resolve;
        }),
      );
      const renderer = await renderScreen();
      await undoAfterTick(renderer);
      expect(renderedText(renderer)).not.toContain("Call the plumber");

      await act(async () => {
        const [row] = renderer.root.findAll(
          (node) => node.props.task?.id === "a2" && typeof node.props.onStar === "function",
        );
        await row.props.onStar(row.props.task);
      });
      await act(async () => finishRead(bothTasks()));
      expect(renderedText(renderer)).toContain("Call the plumber");

      mockGet.mockResolvedValue(bothTasks());
      await press(renderer, "note-detail-edit");
      await press(renderer, "note-detail-save");
      expect(savedDraft().action_items).toEqual([
        expect.objectContaining({ id: "a1", status: "open" }),
        expect.objectContaining({ id: "a2", starred: true }),
      ]);
    });

    it("a failed re-read reloads the note, so the task is back before any edit", async () => {
      const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
      mockGet.mockReset();
      mockGet
        .mockResolvedValueOnce(withTask())
        .mockRejectedValueOnce(new Error("db busy"))
        .mockResolvedValue(withTask());
      const renderer = await renderScreen();
      await undoAfterTick(renderer);

      expect(renderedText(renderer)).toContain("Call the plumber");
      await press(renderer, "note-detail-edit");
      await press(renderer, "note-detail-save");
      expect(savedDraft().action_items).toEqual([
        expect.objectContaining({ id: "a1", status: "open" }),
      ]);
      errorSpy.mockRestore();
    });

    it("when the reload fails too, the load error shows and nothing can be edited", async () => {
      const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
      mockGet.mockReset();
      mockGet.mockResolvedValueOnce(withTask()).mockRejectedValue(new Error("db busy"));
      const renderer = await renderScreen();
      await undoAfterTick(renderer);

      expect(renderedText(renderer)).toContain("Δεν φορτώθηκε η σημείωση");
      expect(renderer.root.findAllByProps({ testID: "note-detail-edit" })).toHaveLength(0);
      expect(mockSave).not.toHaveBeenCalled();
      errorSpy.mockRestore();
    });
  });

  // Second review: «Αναίρεση» on A, then B arrives before the reopen and its re-read land.
  describe("second review: an undo for A that lands after B", () => {
    const NOTE_B = mkNote({ id: "nB", summary: "Σημείωση Β" });
    const noteA = (actionItems: Note["action_items"] = [{ ...TASK }]) =>
      mkNote({ id: "nA", summary: "Σημείωση Α", action_items: actionItems });
    const undoAThenShowB = async () => {
      let finishReopen!: () => void;
      (notesRepository.reopenActionItem as jest.Mock).mockReturnValueOnce(
        new Promise<void>((resolve) => {
          finishReopen = resolve;
        }),
      );
      const renderer = await renderNoteA();
      await act(async () =>
        renderer.root.findByProps({ label: "Ολοκλήρωση: Call the plumber" }).props.onPress(),
      );
      await advance(800);
      await act(async () => {
        void renderer.root.findByProps({ accessibilityLabel: "Αναίρεση" }).props.onPress();
      });
      await showNote(renderer, "nB");
      expect(renderedText(renderer)).toContain("Σημείωση Β");
      await act(async () => finishReopen());
      return renderer;
    };
    // The first read of A (the load) has the task; a later one (the undo's re-read) is `reread`.
    const readsOfA = (reread: () => Promise<Note>) => {
      let readsA = 0;
      mockGet.mockImplementation(async (id: string) => {
        if (id === "nB") return NOTE_B;
        readsA += 1;
        return readsA === 1 ? noteA() : reread();
      });
    };
    const expectBShownAndSavedWithoutTheTask = async (renderer: ReactTestRenderer) => {
      expect(renderedText(renderer)).toContain("Σημείωση Β");
      expect(renderedText(renderer)).not.toContain("Call the plumber");
      await press(renderer, "note-detail-edit");
      await press(renderer, "note-detail-save");
      expect(savedDraft()).toMatchObject({ id: "nB", action_items: [] });
    };

    afterEach(() => mockGet.mockReset());

    it("A's task doesn't come back into B, and a save of B doesn't carry it", async () => {
      readsOfA(async () => noteA());
      const renderer = await undoAThenShowB();
      expect(notesRepository.reopenActionItem).toHaveBeenCalledWith("a1");
      await expectBShownAndSavedWithoutTheTask(renderer);
    });

    it("a failed re-read of A leaves B shown, not stuck loading", async () => {
      const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
      readsOfA(async () => {
        throw new Error("db busy");
      });
      const renderer = await undoAThenShowB();
      await expectBShownAndSavedWithoutTheTask(renderer);
      errorSpy.mockRestore();
    });

    it("a re-read of A without the task leaves B shown, not stuck loading", async () => {
      readsOfA(async () => noteA([]));
      const renderer = await undoAThenShowB();
      await expectBShownAndSavedWithoutTheTask(renderer);
    });
  });

  describe("criterion 4: edit during a task delete", () => {
    function deferredDelete() {
      let resolve!: (ids: unknown) => void;
      (notesRepository.deleteActionItem as jest.Mock).mockReturnValueOnce(
        new Promise((res) => {
          resolve = res;
        }),
      );
      return { resolve };
    }
    const startDelete = (renderer: ReactTestRenderer) =>
      act(async () => {
        // TaskRow is memoized, so it's found by its props rather than its type.
        const [row] = renderer.root.findAll(
          (node) => node.props.task?.id === "a1" && typeof node.props.onDelete === "function",
        );
        void row.props.onDelete(row.props.task);
      });

    it("disables both edits from the delete until the row is gone, then saves without the task", async () => {
      mockGet.mockResolvedValue(withTask());
      const write = deferredDelete();
      const renderer = await renderScreen();

      await startDelete(renderer);
      for (const testID of ["note-detail-edit", "note-detail-transcript"]) {
        expect(pressable(renderer, testID).props.accessibilityState).toEqual({ disabled: true });
      }
      await press(renderer, "note-detail-edit");
      await press(renderer, "note-detail-transcript");
      expect(renderedText(renderer)).not.toContain("Αποθήκευση");
      expect(renderer.root.findAllByProps({ testID: "note-detail-transcript-input" })).toHaveLength(
        0,
      );

      await act(async () => write.resolve({ calendarEventId: null, notificationId: null }));
      await advance(300);
      expect(renderedText(renderer)).not.toContain("Call the plumber");
      expect(pressable(renderer, "note-detail-edit").props.accessibilityState).toBeUndefined();

      mockGet.mockResolvedValue(mkNote());
      await press(renderer, "note-detail-edit");
      await press(renderer, "note-detail-save");
      expect(savedDraft().action_items).toEqual([]);
    });

    it("a failed delete enables both edits again, with the task still there", async () => {
      jest.spyOn(console, "error").mockImplementationOnce(() => {});
      mockGet.mockResolvedValue(withTask());
      (notesRepository.deleteActionItem as jest.Mock).mockRejectedValueOnce(new Error("locked"));
      const renderer = await renderScreen();

      await startDelete(renderer);
      expect(renderedText(renderer)).toContain("Call the plumber");
      for (const testID of ["note-detail-edit", "note-detail-transcript"]) {
        expect(pressable(renderer, testID).props.accessibilityState).toBeUndefined();
      }
      await press(renderer, "note-detail-edit");
      await press(renderer, "note-detail-save");
      expect(savedDraft().action_items).toEqual([expect.objectContaining({ id: "a1" })]);
    });
  });
});
