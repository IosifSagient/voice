import * as React from "react";
import { AccessibilityInfo } from "react-native";
import * as Haptics from "expo-haptics";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { Snackbar } from "../src/components/Snackbar";
import { useHomeCompletion } from "../src/hooks/useHomeCompletion";
import type { TaskWithContext } from "../src/types/tasks";

jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(async () => {}),
  ImpactFeedbackStyle: { Light: "light" },
}));

let mockReducedMotion = false;
jest.mock("../src/lib/useReducedMotionPreference", () => ({
  useReducedMotionPreference: () => mockReducedMotion,
}));

const DONE = "Η εργασία ολοκληρώθηκε";

function mkTask(id: string, overrides: Partial<TaskWithContext> = {}): TaskWithContext {
  return {
    id,
    noteId: `n-${id}`,
    text: `Task ${id}`,
    dueDate: null,
    dueTime: null,
    allDay: true,
    status: "open",
    calendarEventId: null,
    notificationId: null,
    createdAt: 0,
    starred: false,
    sortOrder: null,
    noteSummary: "",
    notePeople: [],
    ...overrides,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

const actions = {
  complete: jest.fn<Promise<boolean>, [TaskWithContext]>(),
  reopen: jest.fn<Promise<boolean>, [string]>(),
  remove: jest.fn<Promise<boolean>, [TaskWithContext]>(),
  dismiss: jest.fn<void, [string]>(),
  star: jest.fn<Promise<boolean>, [TaskWithContext, boolean]>(),
  reorderStarred: jest.fn<Promise<boolean>, [string[]]>(),
};

const haptic = Haptics.impactAsync as jest.Mock;
let announce: jest.SpyInstance;
let hook!: ReturnType<typeof useHomeCompletion>;
let renderer: ReactTestRenderer | null = null;

function Harness() {
  hook = useHomeCompletion(actions);
  return null;
}

function mount() {
  act(() => {
    renderer = create(React.createElement(Harness));
  });
}

const flush = () => act(async () => {});
const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const tap = (task: TaskWithContext) => act(async () => hook.onToggle(task));
const pressUndo = () => act(async () => void hook.undo());

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockReducedMotion = false;
  announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
  actions.complete.mockResolvedValue(true);
  actions.reopen.mockResolvedValue(true);
  actions.remove.mockResolvedValue(true);
  mount();
});

afterEach(async () => {
  await act(async () => renderer?.unmount());
  renderer = null;
  announce.mockRestore();
  jest.useRealTimers();
});

describe("completion timeline", () => {
  it("runs fill, check, hold, collapse, dismiss at the spec's times", async () => {
    const task = mkTask("a");
    await tap(task);
    expect(hook.phaseOf("a")).toBe("filling");
    expect(haptic).toHaveBeenCalledTimes(1);
    expect(haptic).toHaveBeenCalledWith("light");
    expect(actions.complete).toHaveBeenCalledWith(task);

    await advance(199);
    expect(hook.phaseOf("a")).toBe("filling");
    await advance(1);
    expect(hook.phaseOf("a")).toBe("holding");

    await advance(399);
    expect(hook.phaseOf("a")).toBe("holding");
    expect(hook.snackbar.visible).toBe(false);
    expect(announce).not.toHaveBeenCalled();

    await advance(1); // 600
    expect(hook.phaseOf("a")).toBe("collapsing");
    expect(hook.snackbar).toMatchObject({ visible: true, message: DONE, actionLabel: "Αναίρεση" });
    expect(announce).toHaveBeenCalledWith(DONE);
    expect(actions.dismiss).not.toHaveBeenCalled();

    await advance(199);
    expect(actions.dismiss).not.toHaveBeenCalled();
    await advance(1); // 800
    expect(actions.dismiss).toHaveBeenCalledTimes(1);
    expect(actions.dismiss).toHaveBeenCalledWith("a");
    expect(hook.phaseOf("a")).toBe("idle");
    expect(hook.snackbar.visible).toBe(true);
  });

  it("a slow write holds the collapse until it resolves", async () => {
    const write = deferred<boolean>();
    actions.complete.mockReturnValue(write.promise);
    await tap(mkTask("a"));

    await advance(2000);
    expect(hook.phaseOf("a")).toBe("holding");
    expect(hook.snackbar.visible).toBe(false);
    expect(actions.dismiss).not.toHaveBeenCalled();

    await act(async () => write.resolve(true));
    expect(hook.phaseOf("a")).toBe("collapsing");
    expect(hook.snackbar.message).toBe(DONE);

    await advance(199);
    expect(actions.dismiss).not.toHaveBeenCalled();
    await advance(1);
    expect(actions.dismiss).toHaveBeenCalledWith("a");
  });

  it("a write that fails reverses the ring, shows the copy, and never dismisses", async () => {
    actions.complete.mockResolvedValue(false);
    await tap(mkTask("a"));

    expect(hook.phaseOf("a")).toBe("reversing");
    expect(hook.snackbar).toMatchObject({
      visible: true,
      message: "Η εργασία δεν ολοκληρώθηκε",
      actionLabel: undefined,
    });
    await advance(199);
    expect(hook.phaseOf("a")).toBe("reversing");
    await advance(1);
    expect(hook.phaseOf("a")).toBe("idle");

    await advance(2000);
    expect(actions.dismiss).not.toHaveBeenCalled();
    expect(announce).not.toHaveBeenCalled();
    expect(hook.isCompleting("a")).toBe(false);
  });

  it("can be tried again straight after a failure", async () => {
    actions.complete.mockResolvedValueOnce(false);
    await tap(mkTask("a"));
    await tap(mkTask("a"));
    expect(actions.complete).toHaveBeenCalledTimes(2);
    expect(hook.phaseOf("a")).toBe("filling");
    await advance(200);
    expect(hook.phaseOf("a")).toBe("holding");
  });

  it("ignores a second tap on a row that's already completing", async () => {
    const task = mkTask("a");
    await act(async () => {
      hook.onToggle(task);
      hook.onToggle(task);
    });
    await advance(100);
    await tap(task);
    await advance(600);
    await tap(task);

    expect(actions.complete).toHaveBeenCalledTimes(1);
    expect(haptic).toHaveBeenCalledTimes(1);
  });

  it("reports completing rows, so they're hidden from the done list", async () => {
    await tap(mkTask("a"));
    expect(hook.isCompleting("a")).toBe(true);
    await advance(600);
    expect(hook.isCompleting("a")).toBe(true);
    await advance(200);
    expect(hook.isCompleting("a")).toBe(false);
  });
});

describe("snackbar", () => {
  it("a second completion replaces it with a new key, and only the latest is undoable", async () => {
    await tap(mkTask("a"));
    await advance(700);
    const firstKey = hook.snackbar.key;

    await tap(mkTask("b"));
    await advance(600);
    expect(hook.snackbar.key).toBeGreaterThan(firstKey);

    await advance(200);
    await pressUndo();
    expect(actions.reopen).toHaveBeenCalledTimes(1);
    expect(actions.reopen).toHaveBeenCalledWith("b");
  });

  it("the second completion gets a full 4000ms on the real Snackbar", async () => {
    function WithSnackbar() {
      hook = useHomeCompletion(actions);
      return React.createElement(Snackbar, {
        visible: hook.snackbar.visible,
        message: hook.snackbar.message,
        actionLabel: hook.snackbar.actionLabel,
        onAction: hook.undo,
        onDismiss: hook.dismissSnackbar,
        restartKey: hook.snackbar.key,
      });
    }
    await act(async () => renderer?.unmount());
    act(() => {
      renderer = create(React.createElement(WithSnackbar));
    });

    await tap(mkTask("a"));
    await advance(600); // a's snackbar appears
    await advance(3000);
    await tap(mkTask("b"));
    await advance(600); // b's replaces it at 3600 of a's 4000
    await advance(3999);
    expect(hook.snackbar.visible).toBe(true);
    await advance(1);
    expect(hook.snackbar.visible).toBe(false);

    await pressUndo();
    expect(actions.reopen).not.toHaveBeenCalled();
  });

  it("while b holds, the visible snackbar still undoes a, and b carries on", async () => {
    await tap(mkTask("a"));
    await advance(800);
    await tap(mkTask("b"));
    await advance(300);

    await pressUndo();
    expect(actions.reopen).toHaveBeenCalledWith("a");
    expect(hook.phaseOf("b")).toBe("holding");

    await advance(500);
    expect(actions.dismiss).toHaveBeenCalledWith("b");
  });
});

describe("undo", () => {
  it("at 0–600: cancels the hold, waits for the write, reopens, never dismisses", async () => {
    const write = deferred<boolean>();
    actions.complete.mockReturnValue(write.promise);
    await tap(mkTask("a"));
    await advance(300);

    await pressUndo();
    expect(hook.phaseOf("a")).toBe("undoing");
    expect(actions.reopen).not.toHaveBeenCalled();

    await act(async () => write.resolve(true));
    expect(actions.reopen).toHaveBeenCalledWith("a");
    await advance(2000);
    expect(actions.dismiss).not.toHaveBeenCalled();
    expect(hook.snackbar.visible).toBe(false);
    expect(hook.phaseOf("a")).toBe("idle");
  });

  it("at 600–800: cancels the pending dismiss and reopens", async () => {
    await tap(mkTask("a"));
    await advance(700);
    expect(hook.phaseOf("a")).toBe("collapsing");

    await pressUndo();
    expect(actions.reopen).toHaveBeenCalledWith("a");
    await advance(2000);
    expect(actions.dismiss).not.toHaveBeenCalled();
    expect(hook.phaseOf("a")).toBe("idle");
    expect(announce).toHaveBeenCalledWith("Η ολοκλήρωση αναιρέθηκε");
  });

  it("after dismiss: reopens and closes the snackbar", async () => {
    await tap(mkTask("a"));
    await advance(800);
    expect(actions.dismiss).toHaveBeenCalledTimes(1);

    await pressUndo();
    expect(actions.reopen).toHaveBeenCalledWith("a");
    expect(hook.snackbar.visible).toBe(false);
    expect(announce).toHaveBeenLastCalledWith("Η ολοκλήρωση αναιρέθηκε");
  });

  it("hides the row from the done list until the reopen lands", async () => {
    const reopen = deferred<boolean>();
    actions.reopen.mockReturnValue(reopen.promise);
    await tap(mkTask("a"));
    await advance(800);

    await pressUndo();
    expect(hook.isCompleting("a")).toBe(true);
    await act(async () => reopen.resolve(true));
    expect(hook.isCompleting("a")).toBe(false);
  });

  it("failure: shows the copy, no announcement, and an open row still leaves", async () => {
    actions.reopen.mockResolvedValue(false);
    await tap(mkTask("a"));
    await advance(700);

    await pressUndo();
    expect(hook.snackbar).toMatchObject({ visible: true, message: "Η αναίρεση απέτυχε" });
    expect(hook.snackbar.actionLabel).toBeUndefined();
    expect(actions.dismiss).toHaveBeenCalledWith("a");
    expect(announce).not.toHaveBeenCalledWith("Η ολοκλήρωση αναιρέθηκε");
  });

  it("a second press does nothing once the first has run", async () => {
    await tap(mkTask("a"));
    await advance(800);
    await pressUndo();
    await pressUndo();
    expect(actions.reopen).toHaveBeenCalledTimes(1);
  });

  it("a snackbar that timed out can't undo", async () => {
    await tap(mkTask("a"));
    await advance(800);
    act(() => hook.dismissSnackbar());
    await pressUndo();
    expect(actions.reopen).not.toHaveBeenCalled();
  });

  it("the task can be completed again after an undo", async () => {
    await tap(mkTask("a"));
    await advance(800);
    await pressUndo();
    await tap(mkTask("a"));
    expect(actions.complete).toHaveBeenCalledTimes(2);
    expect(hook.phaseOf("a")).toBe("filling");
  });
});

describe("reopen from Ολοκληρωμένες", () => {
  const done = mkTask("d", { status: "done" });

  it("reverses with no hold, no haptic and no completion", async () => {
    const reopen = deferred<boolean>();
    actions.reopen.mockReturnValue(reopen.promise);
    await tap(done);
    expect(hook.phaseOf("d")).toBe("reopening");
    expect(hook.isCompleting("d")).toBe(false);
    expect(actions.reopen).toHaveBeenCalledWith("d");
    expect(actions.complete).not.toHaveBeenCalled();
    expect(haptic).not.toHaveBeenCalled();

    await tap(done);
    expect(actions.reopen).toHaveBeenCalledTimes(1);

    await act(async () => reopen.resolve(true));
    expect(hook.phaseOf("d")).toBe("idle");
    expect(hook.snackbar.visible).toBe(false);
  });

  it("failure: the copy, and the row goes back to idle", async () => {
    actions.reopen.mockResolvedValue(false);
    await tap(done);
    expect(hook.snackbar).toMatchObject({ visible: true, message: "Η αναίρεση απέτυχε" });
    expect(hook.phaseOf("d")).toBe("idle");
  });

  it("takes down that task's undo snackbar", async () => {
    await tap(mkTask("d"));
    await advance(800);
    await tap(done);
    expect(hook.snackbar.visible).toBe(false);
    await pressUndo();
    expect(actions.reopen).toHaveBeenCalledTimes(1);
  });
});

describe("delete", () => {
  it("success: writes, collapses over 300ms, then dismisses", async () => {
    const task = mkTask("a");
    const write = deferred<boolean>();
    actions.remove.mockReturnValue(write.promise);
    await act(async () => void hook.onDelete(task));
    expect(actions.remove).toHaveBeenCalledWith(task);
    expect(hook.phaseOf("a")).toBe("idle");

    await act(async () => write.resolve(true));
    expect(hook.phaseOf("a")).toBe("deleting");
    await advance(299);
    expect(actions.dismiss).not.toHaveBeenCalled();
    await advance(1);
    expect(actions.dismiss).toHaveBeenCalledWith("a");
    expect(hook.phaseOf("a")).toBe("idle");
    expect(haptic).not.toHaveBeenCalled();
  });

  it("failure: the copy, the row stays", async () => {
    actions.remove.mockResolvedValue(false);
    await act(async () => void hook.onDelete(mkTask("a")));
    await advance(1000);
    expect(hook.snackbar).toMatchObject({ visible: true, message: "Η διαγραφή απέτυχε" });
    expect(hook.phaseOf("a")).toBe("idle");
    expect(actions.dismiss).not.toHaveBeenCalled();
  });

  it("ignores a repeated delete", async () => {
    const write = deferred<boolean>();
    actions.remove.mockReturnValue(write.promise);
    await act(async () => void hook.onDelete(mkTask("a")));
    await act(async () => void hook.onDelete(mkTask("a")));
    expect(actions.remove).toHaveBeenCalledTimes(1);
  });

  it("confirmed mid-completion: takes over, with no undo snackbar", async () => {
    await tap(mkTask("a"));
    await advance(300);
    await act(async () => void hook.onDelete(mkTask("a")));
    expect(hook.phaseOf("a")).toBe("deleting");

    await advance(300);
    expect(hook.snackbar.visible).toBe(false);
    expect(actions.dismiss).toHaveBeenCalledTimes(1);
  });

  it("takes down that task's undo snackbar", async () => {
    await tap(mkTask("a"));
    await advance(800);
    await act(async () => void hook.onDelete(mkTask("a", { status: "done" })));
    expect(hook.snackbar.visible).toBe(false);
    await pressUndo();
    expect(actions.reopen).not.toHaveBeenCalled();
  });
});

describe("isAnyTaskBusy", () => {
  it("is false with nothing running", () => {
    expect(hook.isAnyTaskBusy).toBe(false);
  });

  it("is true through a completion until its row is dismissed", async () => {
    await tap(mkTask("a"));
    expect(hook.isAnyTaskBusy).toBe(true);
    await advance(799);
    expect(hook.isAnyTaskBusy).toBe(true);
    await advance(1);
    expect(actions.dismiss).toHaveBeenCalledWith("a");
    expect(hook.isAnyTaskBusy).toBe(false);
  });

  it("is true while an undo waits on its reopen, after the row was dismissed", async () => {
    const reopenWrite = deferred<boolean>();
    actions.reopen.mockReturnValue(reopenWrite.promise);
    await tap(mkTask("a"));
    await advance(800);
    expect(hook.isAnyTaskBusy).toBe(false);

    await pressUndo();
    expect(hook.isAnyTaskBusy).toBe(true);
    await act(async () => reopenWrite.resolve(true));
    expect(hook.isAnyTaskBusy).toBe(false);
  });

  it("is true from the delete call until the row is dismissed", async () => {
    const write = deferred<boolean>();
    actions.remove.mockReturnValue(write.promise);
    await act(async () => void hook.onDelete(mkTask("a")));
    expect(hook.isAnyTaskBusy).toBe(true);

    await act(async () => write.resolve(true));
    await advance(299);
    expect(hook.isAnyTaskBusy).toBe(true);
    await advance(1);
    expect(actions.dismiss).toHaveBeenCalledWith("a");
    expect(hook.isAnyTaskBusy).toBe(false);
  });

  it("is true while a delete waits on a mid-completion write", async () => {
    const completion = deferred<boolean>();
    actions.complete.mockReturnValue(completion.promise);
    await tap(mkTask("a"));
    await act(async () => void hook.onDelete(mkTask("a")));
    expect(actions.remove).not.toHaveBeenCalled();
    expect(hook.isAnyTaskBusy).toBe(true);

    await act(async () => completion.resolve(true));
    expect(hook.isAnyTaskBusy).toBe(true);
    await advance(300);
    expect(hook.isAnyTaskBusy).toBe(false);
  });

  it("is false again after a failed delete", async () => {
    actions.remove.mockResolvedValue(false);
    await act(async () => void hook.onDelete(mkTask("a")));
    expect(hook.isAnyTaskBusy).toBe(false);
    expect(actions.dismiss).not.toHaveBeenCalled();
  });

  it("a repeated delete changes nothing", async () => {
    const write = deferred<boolean>();
    actions.remove.mockReturnValue(write.promise);
    await act(async () => void hook.onDelete(mkTask("a")));
    await act(async () => void hook.onDelete(mkTask("a")));
    expect(hook.isAnyTaskBusy).toBe(true);

    await act(async () => write.resolve(true));
    await advance(300);
    expect(hook.isAnyTaskBusy).toBe(false);
  });
});

// React's scheduler also uses setTimeout, always with a delay of 0.
const visualDelays = (spy: jest.SpyInstance) =>
  spy.mock.calls.map(([, ms]) => ms).filter((ms) => ms > 0);

describe("reduced motion", () => {
  beforeEach(async () => {
    await act(async () => renderer?.unmount());
    mockReducedMotion = true;
    mount();
  });

  it("the row leaves and the snackbar appears when the write resolves; the haptic still fires", async () => {
    const write = deferred<boolean>();
    actions.complete.mockReturnValue(write.promise);
    const timers = jest.spyOn(globalThis, "setTimeout");
    await tap(mkTask("a"));
    expect(haptic).toHaveBeenCalledTimes(1);
    expect(hook.phaseOf("a")).toBe("holding");
    expect(hook.snackbar.visible).toBe(false);

    await act(async () => write.resolve(true));
    expect(actions.dismiss).toHaveBeenCalledWith("a");
    expect(hook.phaseOf("a")).toBe("idle");
    expect(hook.snackbar).toMatchObject({ visible: true, message: DONE });
    expect(announce).toHaveBeenCalledWith(DONE);
    expect(visualDelays(timers)).toEqual([]);
    timers.mockRestore();
  });

  it("a failed write returns to idle at once", async () => {
    actions.complete.mockResolvedValue(false);
    await tap(mkTask("a"));
    expect(hook.phaseOf("a")).toBe("idle");
    expect(hook.snackbar.message).toBe("Η εργασία δεν ολοκληρώθηκε");
  });

  it("delete dismisses when the write resolves", async () => {
    const timers = jest.spyOn(globalThis, "setTimeout");
    await act(async () => void hook.onDelete(mkTask("a")));
    expect(actions.dismiss).toHaveBeenCalledWith("a");
    expect(visualDelays(timers)).toEqual([]);
    timers.mockRestore();
  });

  it("isAnyTaskBusy is false once the delete write resolves", async () => {
    const write = deferred<boolean>();
    actions.remove.mockReturnValue(write.promise);
    await act(async () => void hook.onDelete(mkTask("a")));
    expect(hook.isAnyTaskBusy).toBe(true);
    await act(async () => write.resolve(true));
    expect(actions.dismiss).toHaveBeenCalledWith("a");
    expect(hook.isAnyTaskBusy).toBe(false);
  });
});

describe("unmount", () => {
  it("clears every timer, and a write landing later does nothing", async () => {
    const write = deferred<boolean>();
    actions.complete.mockReturnValueOnce(write.promise);
    await tap(mkTask("a"));
    await tap(mkTask("b"));

    await act(async () => renderer?.unmount());
    renderer = null;

    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    await act(async () => write.resolve(true));
    await act(async () => jest.advanceTimersByTime(5000));
    expect(actions.dismiss).not.toHaveBeenCalled();
    expect(announce).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});

it("logs a haptic failure and carries on", async () => {
  const failure = new Error("no engine");
  haptic.mockRejectedValueOnce(failure);
  const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
  await tap(mkTask("a"));
  await flush();
  expect(errorSpy).toHaveBeenCalledWith(
    "[useHomeCompletion:startCompletion] haptic failed",
    failure,
  );
  expect(hook.phaseOf("a")).toBe("filling");
  errorSpy.mockRestore();
});

describe("star", () => {
  const press = (task: TaskWithContext) => act(async () => hook.onStar(task));

  beforeEach(() => actions.star.mockResolvedValue(true));

  it("toggles to the opposite star with a light haptic, and no snackbar on success", async () => {
    await press(mkTask("a"));
    expect(actions.star).toHaveBeenCalledWith(mkTask("a"), true);
    expect(haptic).toHaveBeenCalledTimes(1);
    expect(haptic).toHaveBeenCalledWith("light");

    await press(mkTask("b", { starred: true }));
    expect(actions.star).toHaveBeenLastCalledWith(mkTask("b", { starred: true }), false);
    expect(hook.snackbar.visible).toBe(false);
  });

  it("shows «Το αστέρι δεν αποθηκεύτηκε», with no undo, when the write fails", async () => {
    actions.star.mockResolvedValue(false);
    await press(mkTask("a"));
    expect(hook.snackbar).toMatchObject({
      visible: true,
      message: "Το αστέρι δεν αποθηκεύτηκε",
      actionLabel: undefined,
    });
  });

  it("is ignored while the row is completing, and works again once it's done", async () => {
    const task = mkTask("a");
    await tap(task);
    await press(task);
    expect(actions.star).not.toHaveBeenCalled();
    expect(haptic).toHaveBeenCalledTimes(1);

    await advance(800);
    await press(task);
    expect(actions.star).toHaveBeenCalledTimes(1);
  });

  it("is ignored while the row is being deleted", async () => {
    const write = deferred<boolean>();
    actions.remove.mockReturnValue(write.promise);
    const task = mkTask("a");
    act(() => void hook.onDelete(task));
    await press(task);
    expect(actions.star).not.toHaveBeenCalled();
    await act(async () => write.resolve(true));
  });

  it("works on a row whose failed completion is reversing", async () => {
    actions.complete.mockResolvedValue(false);
    const task = mkTask("a");
    await tap(task);
    expect(hook.phaseOf("a")).toBe("reversing");
    await press(task);
    expect(actions.star).toHaveBeenCalledWith(task, true);
  });
});

describe("onReorderStarred", () => {
  const reorder = (ids: string[], from: number, to: number) =>
    act(async () => hook.onReorderStarred(ids, from, to));

  it("writes the block's new order", async () => {
    actions.reorderStarred.mockResolvedValue(true);
    await reorder(["a", "b", "c"], 2, 0);
    expect(actions.reorderStarred).toHaveBeenCalledWith(["c", "a", "b"]);
    expect(hook.snackbar.visible).toBe(false);
  });

  it("writes nothing when the row lands where it started", async () => {
    await reorder(["a", "b", "c"], 1, 1);
    expect(actions.reorderStarred).not.toHaveBeenCalled();
  });

  it("shows «Η σειρά δεν αποθηκεύτηκε» when the write fails", async () => {
    actions.reorderStarred.mockResolvedValue(false);
    await reorder(["a", "b"], 0, 1);
    expect(actions.reorderStarred).toHaveBeenCalledWith(["b", "a"]);
    expect([hook.snackbar.visible, hook.snackbar.message, hook.snackbar.actionLabel]).toEqual([
      true,
      "Η σειρά δεν αποθηκεύτηκε",
      undefined,
    ]);
  });
});

describe("onDragLift", () => {
  it("fires a light haptic", () => {
    act(() => hook.onDragLift());
    expect(haptic).toHaveBeenCalledWith("light");
  });
});
