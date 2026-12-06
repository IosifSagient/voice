import * as React from "react";
import { act, create } from "react-test-renderer";
import { useAllTasks } from "../src/hooks/useAllTasks";
import { completeTask, reopenTask } from "../src/hooks/taskCompletion";
import { removeReminder } from "../src/services/calendar";
import { cancelReminder } from "../src/services/notifications";
import { notesRepository } from "../src/services/notesRepository";
import type { TaskWithContext } from "../src/types/tasks";

jest.mock("../src/services/notesRepository", () => ({
  notesRepository: {
    getAllOpenTasks: jest.fn(),
    getAllDoneTasks: jest.fn(),
    deleteActionItem: jest.fn(),
    setStarred: jest.fn(),
    reorderStarred: jest.fn(),
  },
}));

jest.mock("../src/services/calendar", () => ({ removeReminder: jest.fn() }));
jest.mock("../src/services/notifications", () => ({ cancelReminder: jest.fn() }));

jest.mock("../src/hooks/taskCompletion", () => ({
  completeTask: jest.fn(),
  reopenTask: jest.fn(),
}));

// Fires on mount like the real hook; navigation behaviour is covered in
// useRefreshOnActive.test.ts.
let mockOnActive: () => void;
jest.mock("../src/hooks/useRefreshOnActive", () => {
  const ReactForMock = require("react");
  return {
    useRefreshOnActive: (callback: () => void) => {
      mockOnActive = callback;
      ReactForMock.useEffect(() => callback(), []);
    },
  };
});

const mockGetOpen = notesRepository.getAllOpenTasks as jest.Mock;
const mockGetDone = notesRepository.getAllDoneTasks as jest.Mock;
const mockCompleteTask = completeTask as jest.Mock;
const mockReopenTask = reopenTask as jest.Mock;
const mockDelete = notesRepository.deleteActionItem as jest.Mock;
const mockSetStarred = notesRepository.setStarred as jest.Mock;
const mockReorder = notesRepository.reorderStarred as jest.Mock;
const mockRemoveReminder = removeReminder as jest.Mock;
const mockCancelReminder = cancelReminder as jest.Mock;

function mkTask(overrides: Partial<TaskWithContext> = {}): TaskWithContext {
  return {
    id: "t1",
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

const ids = (tasks: TaskWithContext[]) => tasks.map((t) => t.id);

async function renderUseAllTasks() {
  let hookResult!: ReturnType<typeof useAllTasks>;
  function TestComponent() {
    hookResult = useAllTasks();
    return null;
  }
  await act(async () => {
    create(React.createElement(TestComponent));
  });
  return { getResult: () => hookResult };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (e: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  jest.resetAllMocks();
  mockGetOpen.mockResolvedValue([]);
  mockGetDone.mockResolvedValue([]);
});

describe("useAllTasks — load", () => {
  it("loads each list once on mount", async () => {
    const open = [mkTask({ id: "o" })];
    const done = [mkTask({ id: "d", status: "done" })];
    mockGetOpen.mockResolvedValue(open);
    mockGetDone.mockResolvedValue(done);

    const { getResult } = await renderUseAllTasks();

    expect(mockGetOpen).toHaveBeenCalledTimes(1);
    expect(mockGetDone).toHaveBeenCalledTimes(1);
    expect(getResult().openTasks).toEqual(open);
    expect(getResult().doneTasks).toEqual(done);
    expect(getResult().loading).toBe(false);
    expect(getResult().error).toBeNull();
  });

  it("refresh loads both lists", async () => {
    const { getResult } = await renderUseAllTasks();

    await act(async () => {
      await getResult().refresh();
    });

    expect(mockGetOpen).toHaveBeenCalledTimes(2);
    expect(mockGetDone).toHaveBeenCalledTimes(2);
  });

  it("reloads when useRefreshOnActive fires", async () => {
    await renderUseAllTasks();

    await act(async () => {
      mockOnActive();
    });

    expect(mockGetOpen).toHaveBeenCalledTimes(2);
  });

  it("is loading on the first load only", async () => {
    const first = deferred<TaskWithContext[]>();
    mockGetOpen.mockReturnValueOnce(first.promise);
    const { getResult } = await renderUseAllTasks();
    expect(getResult().loading).toBe(true);

    await act(async () => {
      first.resolve([]);
    });
    expect(getResult().loading).toBe(false);

    const second = deferred<TaskWithContext[]>();
    mockGetOpen.mockReturnValueOnce(second.promise);
    let pending!: Promise<void>;
    await act(async () => {
      pending = getResult().refresh();
    });
    expect(getResult().loading).toBe(false);

    await act(async () => {
      second.resolve([]);
      await pending;
    });
  });

  it("sets loadedAt on success and leaves it alone on failure", async () => {
    const { getResult } = await renderUseAllTasks();
    const loadedAt = getResult().loadedAt;
    expect(loadedAt).toBeInstanceOf(Date);

    mockGetDone.mockRejectedValueOnce(new Error("boom"));
    await act(async () => {
      await getResult().refresh();
    });

    expect(getResult().loadedAt).toBe(loadedAt);
  });

  it("leaves loadedAt null when the first load fails", async () => {
    mockGetOpen.mockRejectedValueOnce(new Error("boom"));
    const { getResult } = await renderUseAllTasks();
    expect(getResult().loadedAt).toBeNull();
  });

  it("reports a load failure and keeps the lists, then clears it on the next success", async () => {
    const open = [mkTask({ id: "o" })];
    mockGetOpen.mockResolvedValue(open);
    const { getResult } = await renderUseAllTasks();

    mockGetOpen.mockRejectedValueOnce(new Error("boom"));
    await act(async () => {
      await getResult().refresh();
    });
    expect(getResult().error).toBe("boom");
    expect(getResult().loading).toBe(false);
    expect(getResult().openTasks).toEqual(open);

    await act(async () => {
      await getResult().refresh();
    });
    expect(getResult().error).toBeNull();
  });

  it("drops an overtaken load", async () => {
    const { getResult } = await renderUseAllTasks();
    const older = deferred<TaskWithContext[]>();
    const newer = [mkTask({ id: "newer" })];
    mockGetOpen.mockReturnValueOnce(older.promise);
    mockGetOpen.mockResolvedValueOnce(newer);

    await act(async () => {
      const first = getResult().refresh();
      await getResult().refresh();
      older.resolve([mkTask({ id: "older" })]);
      await first;
    });

    expect(getResult().openTasks).toEqual(newer);
  });

  it("drops an overtaken load's failure", async () => {
    const { getResult } = await renderUseAllTasks();
    const older = deferred<TaskWithContext[]>();
    mockGetOpen.mockReturnValueOnce(older.promise);

    await act(async () => {
      const first = getResult().refresh();
      await getResult().refresh();
      older.reject(new Error("stale failure"));
      await first;
    });

    expect(getResult().error).toBeNull();
  });
});

describe("useAllTasks — complete", () => {
  it("adds the row to its created_at DESC, id DESC position and keeps it open, with no reload", async () => {
    const task = mkTask({ id: "m", createdAt: 5, notificationId: "notif-1" });
    mockGetOpen.mockResolvedValue([mkTask({ id: "other" }), task]);
    mockGetDone.mockResolvedValue([
      mkTask({ id: "newer", status: "done", createdAt: 9 }),
      mkTask({ id: "z", status: "done", createdAt: 5 }),
      mkTask({ id: "a", status: "done", createdAt: 5 }),
      mkTask({ id: "older", status: "done", createdAt: 1 }),
    ]);
    mockCompleteTask.mockResolvedValue(true);
    const { getResult } = await renderUseAllTasks();
    let result: boolean | undefined;

    await act(async () => {
      result = await getResult().complete(task);
    });

    expect(result).toBe(true);
    expect(mockCompleteTask).toHaveBeenCalledWith(task);
    expect(ids(getResult().openTasks)).toEqual(["other", "m"]);
    expect(ids(getResult().doneTasks)).toEqual(["newer", "z", "m", "a", "older"]);
    expect(getResult().doneTasks[2]).toEqual({ ...task, status: "done", notificationId: null });
    expect(mockGetOpen).toHaveBeenCalledTimes(1);
    expect(mockGetDone).toHaveBeenCalledTimes(1);
  });

  it("inserts at the end when the row is older than every done row", async () => {
    const task = mkTask({ id: "m", createdAt: 0 });
    mockGetOpen.mockResolvedValue([task]);
    mockGetDone.mockResolvedValue([mkTask({ id: "newer", status: "done", createdAt: 9 })]);
    mockCompleteTask.mockResolvedValue(true);
    const { getResult } = await renderUseAllTasks();

    await act(async () => {
      await getResult().complete(task);
    });

    expect(ids(getResult().doneTasks)).toEqual(["newer", "m"]);
  });

  it("does not duplicate the row when completed twice", async () => {
    const task = mkTask({ id: "m" });
    mockGetOpen.mockResolvedValue([task]);
    mockCompleteTask.mockResolvedValue(true);
    const { getResult } = await renderUseAllTasks();

    await act(async () => {
      await getResult().complete(task);
      await getResult().complete(task);
    });

    expect(ids(getResult().doneTasks)).toEqual(["m"]);
  });

  it("doesn't let a load already in flight put the row back", async () => {
    const task = mkTask({ id: "m" });
    mockGetOpen.mockResolvedValue([task]);
    mockCompleteTask.mockResolvedValue(true);
    const { getResult } = await renderUseAllTasks();
    const inFlight = deferred<TaskWithContext[]>();
    mockGetOpen.mockReturnValueOnce(inFlight.promise);

    await act(async () => {
      const load = getResult().refresh();
      await getResult().complete(task);
      inFlight.resolve([mkTask({ id: "stale" })]);
      await load;
    });

    expect(ids(getResult().openTasks)).toEqual(["m"]);
    expect(ids(getResult().doneTasks)).toEqual(["m"]);
  });

  it("leaves both lists unchanged when the write fails", async () => {
    const task = mkTask({ id: "m" });
    const done = [mkTask({ id: "d", status: "done" })];
    mockGetOpen.mockResolvedValue([task]);
    mockGetDone.mockResolvedValue(done);
    mockCompleteTask.mockResolvedValue(false);
    const { getResult } = await renderUseAllTasks();
    let result: boolean | undefined;

    await act(async () => {
      result = await getResult().complete(task);
    });

    expect(result).toBe(false);
    expect(getResult().openTasks).toEqual([task]);
    expect(getResult().doneTasks).toEqual(done);
    expect(getResult().error).toBeNull();
  });
});

describe("useAllTasks — dismiss", () => {
  it("takes a completed row out of openTasks and leaves it in doneTasks", async () => {
    const task = mkTask({ id: "m" });
    mockGetOpen.mockResolvedValue([mkTask({ id: "other" }), task]);
    mockCompleteTask.mockResolvedValue(true);
    const { getResult } = await renderUseAllTasks();

    await act(async () => {
      await getResult().complete(task);
    });
    act(() => getResult().dismiss("m"));

    expect(ids(getResult().openTasks)).toEqual(["other"]);
    expect(ids(getResult().doneTasks)).toEqual(["m"]);
  });

  it("is harmless when a refresh already removed the row", async () => {
    const { getResult } = await renderUseAllTasks();
    act(() => getResult().dismiss("gone"));
    expect(getResult().openTasks).toEqual([]);
  });
});

describe("useAllTasks — reopen", () => {
  it("refreshes on success", async () => {
    mockReopenTask.mockResolvedValue(true);
    const { getResult } = await renderUseAllTasks();
    let result: boolean | undefined;

    await act(async () => {
      result = await getResult().reopen("t1");
    });

    expect(result).toBe(true);
    expect(mockReopenTask).toHaveBeenCalledWith("t1");
    expect(mockGetOpen).toHaveBeenCalledTimes(2);
  });

  it("does not refresh or set error on failure", async () => {
    mockReopenTask.mockResolvedValue(false);
    const { getResult } = await renderUseAllTasks();
    let result: boolean | undefined;

    await act(async () => {
      result = await getResult().reopen("t1");
    });

    expect(result).toBe(false);
    expect(mockGetOpen).toHaveBeenCalledTimes(1);
    expect(getResult().error).toBeNull();
  });
});

describe("useAllTasks — remove", () => {
  it("deletes the row from whichever list holds it, and cleans up its reminders", async () => {
    const open = mkTask({ id: "open" });
    const done = mkTask({ id: "done", status: "done" });
    mockGetOpen.mockResolvedValue([open]);
    mockGetDone.mockResolvedValue([done]);
    mockDelete.mockResolvedValue({ calendarEventId: "event-1", notificationId: "notif-1" });
    const { getResult } = await renderUseAllTasks();

    let ok!: boolean;
    await act(async () => {
      ok = await getResult().remove(open);
    });

    expect(ok).toBe(true);
    expect(mockDelete).toHaveBeenCalledWith("open");
    expect(mockRemoveReminder).toHaveBeenCalledWith("event-1");
    expect(mockCancelReminder).toHaveBeenCalledWith("notif-1");
    expect(ids(getResult().openTasks)).toEqual(["open"]);

    act(() => getResult().dismiss("open"));
    expect(ids(getResult().openTasks)).toEqual([]);
    expect(ids(getResult().doneTasks)).toEqual(["done"]);

    mockDelete.mockResolvedValue(null);
    await act(async () => {
      await getResult().remove(done);
    });
    expect(ids(getResult().doneTasks)).toEqual(["done"]);
    act(() => getResult().dismiss("done"));
    expect(ids(getResult().doneTasks)).toEqual([]);
  });

  it("skips reminder cleanup when there is nothing to clean up", async () => {
    mockGetOpen.mockResolvedValue([mkTask()]);
    mockDelete.mockResolvedValue({ calendarEventId: null, notificationId: null });
    const { getResult } = await renderUseAllTasks();

    await act(async () => {
      await getResult().remove(mkTask());
    });

    expect(mockRemoveReminder).not.toHaveBeenCalled();
    expect(mockCancelReminder).not.toHaveBeenCalled();
  });

  it("returns false, logs, and leaves the lists unchanged when the delete fails", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const failure = new Error("boom");
    mockGetOpen.mockResolvedValue([mkTask()]);
    mockDelete.mockRejectedValue(failure);
    const { getResult } = await renderUseAllTasks();

    let ok!: boolean;
    await act(async () => {
      ok = await getResult().remove(mkTask());
    });

    expect(ok).toBe(false);
    expect(errorSpy).toHaveBeenCalledWith("[useAllTasks:remove] delete failed", failure);
    expect(ids(getResult().openTasks)).toEqual(["t1"]);
    errorSpy.mockRestore();
  });

  it("returns true when reminder cleanup fails after the delete", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    mockGetOpen.mockResolvedValue([mkTask()]);
    mockDelete.mockResolvedValue({ calendarEventId: "event-1", notificationId: "notif-1" });
    mockRemoveReminder.mockRejectedValue(new Error("calendar"));
    mockCancelReminder.mockRejectedValue(new Error("notification"));
    const { getResult } = await renderUseAllTasks();

    let ok!: boolean;
    await act(async () => {
      ok = await getResult().remove(mkTask());
    });

    expect(ok).toBe(true);
    expect(mockCancelReminder).toHaveBeenCalledWith("notif-1");
    expect(errorSpy).toHaveBeenCalledWith(
      "[useAllTasks:remove] failed to remove calendar reminder",
      expect.any(Error),
    );
    expect(errorSpy).toHaveBeenCalledWith(
      "[useAllTasks:remove] failed to cancel reminder",
      expect.any(Error),
    );
    errorSpy.mockRestore();
  });

  it("doesn't let a load already in flight put the row back", async () => {
    mockGetOpen.mockResolvedValue([mkTask()]);
    mockDelete.mockResolvedValue(null);
    const { getResult } = await renderUseAllTasks();

    const inFlight = deferred<TaskWithContext[]>();
    mockGetOpen.mockReturnValue(inFlight.promise);
    let refreshing!: Promise<void>;
    act(() => {
      refreshing = getResult().refresh();
    });

    await act(async () => {
      await getResult().remove(mkTask());
    });
    await act(async () => {
      inFlight.resolve([mkTask({ id: "stale" })]);
      await refreshing;
    });

    expect(ids(getResult().openTasks)).toEqual(["t1"]);
  });
});

describe("useAllTasks — star", () => {
  it("shows the new star in both lists before the write lands, then resolves true", async () => {
    mockGetOpen.mockResolvedValue([mkTask({ id: "o" }), mkTask({ id: "other" })]);
    mockGetDone.mockResolvedValue([mkTask({ id: "d", status: "done" })]);
    const write = deferred<void>();
    mockSetStarred.mockReturnValue(write.promise);
    const { getResult } = await renderUseAllTasks();

    let pending!: Promise<boolean>;
    act(() => {
      pending = getResult().star(mkTask({ id: "o" }), true);
    });
    expect(mockSetStarred).toHaveBeenCalledWith("o", true);
    expect(getResult().openTasks.map((t) => [t.id, t.starred])).toEqual([
      ["o", true],
      ["other", false],
    ]);

    let ok!: boolean;
    await act(async () => {
      write.resolve();
      ok = await pending;
    });
    expect(ok).toBe(true);
    expect(getResult().openTasks[0].starred).toBe(true);
    expect(mockGetOpen).toHaveBeenCalledTimes(1);
  });

  it("updates a done row too", async () => {
    mockGetDone.mockResolvedValue([mkTask({ id: "d", status: "done", starred: true })]);
    mockSetStarred.mockResolvedValue(undefined);
    const { getResult } = await renderUseAllTasks();

    await act(async () => {
      await getResult().star(mkTask({ id: "d", status: "done", starred: true }), false);
    });
    expect(getResult().doneTasks[0].starred).toBe(false);
  });

  it("puts the old star back, logs and resolves false when the write fails", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    mockGetOpen.mockResolvedValue([mkTask({ id: "o", starred: true })]);
    mockSetStarred.mockRejectedValue(new Error("db"));
    const { getResult } = await renderUseAllTasks();

    let ok!: boolean;
    await act(async () => {
      ok = await getResult().star(mkTask({ id: "o", starred: true }), false);
    });

    expect(ok).toBe(false);
    expect(getResult().openTasks[0].starred).toBe(true);
    expect(errorSpy).toHaveBeenCalledWith("[useAllTasks:star] write failed", expect.any(Error));
    errorSpy.mockRestore();
  });

  it("doesn't let a load already in flight undo the star", async () => {
    mockGetOpen.mockResolvedValue([mkTask()]);
    mockSetStarred.mockResolvedValue(undefined);
    const { getResult } = await renderUseAllTasks();

    const inFlight = deferred<TaskWithContext[]>();
    mockGetOpen.mockReturnValue(inFlight.promise);
    let refreshing!: Promise<void>;
    act(() => {
      refreshing = getResult().refresh();
    });

    await act(async () => {
      await getResult().star(mkTask(), true);
    });
    await act(async () => {
      inFlight.resolve([mkTask({ starred: false })]);
      await refreshing;
    });

    expect(getResult().openTasks[0].starred).toBe(true);
  });

  it("reopen reloads, so an undone starred task comes back starred", async () => {
    mockReopenTask.mockResolvedValue(true);
    const { getResult } = await renderUseAllTasks();
    mockGetOpen.mockResolvedValue([mkTask({ id: "back", starred: true })]);

    await act(async () => {
      await getResult().reopen("back");
    });

    expect(getResult().openTasks).toEqual([mkTask({ id: "back", starred: true })]);
  });
});

describe("useAllTasks — star positions", () => {
  const orders = (tasks: TaskWithContext[]) => tasks.map((t) => [t.id, t.starred, t.sortOrder]);

  it("puts a new star one above the top of the block, before the write lands", async () => {
    mockGetOpen.mockResolvedValue([
      mkTask({ id: "a", starred: true, sortOrder: 3 }),
      mkTask({ id: "b", starred: true, sortOrder: 0 }),
      mkTask({ id: "c", starred: true }),
      mkTask({ id: "x" }),
    ]);
    const write = deferred<void>();
    mockSetStarred.mockReturnValue(write.promise);
    const { getResult } = await renderUseAllTasks();

    let pending!: Promise<boolean>;
    act(() => {
      pending = getResult().star(mkTask({ id: "x" }), true);
    });
    expect(getResult().openTasks.find((t) => t.id === "x")).toMatchObject({
      starred: true,
      sortOrder: -1,
    });

    await act(async () => {
      write.resolve();
      await pending;
    });
    expect(getResult().openTasks.find((t) => t.id === "x")?.sortOrder).toBe(-1);
  });

  it("puts a new star at 0 when no other star has a position", async () => {
    mockGetOpen.mockResolvedValue([mkTask({ id: "a", starred: true }), mkTask({ id: "x" })]);
    mockSetStarred.mockResolvedValue(undefined);
    const { getResult } = await renderUseAllTasks();

    await act(async () => {
      await getResult().star(mkTask({ id: "x" }), true);
    });
    expect(orders(getResult().openTasks)).toEqual([
      ["a", true, null],
      ["x", true, 0],
    ]);
  });

  it("clears the position on unstar", async () => {
    mockGetOpen.mockResolvedValue([mkTask({ id: "a", starred: true, sortOrder: 2 })]);
    mockSetStarred.mockResolvedValue(undefined);
    const { getResult } = await renderUseAllTasks();

    await act(async () => {
      await getResult().star(mkTask({ id: "a", starred: true, sortOrder: 2 }), false);
    });
    expect(orders(getResult().openTasks)).toEqual([["a", false, null]]);
  });

  it("puts back both the star and the old position when the write fails", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    mockGetOpen.mockResolvedValue([mkTask({ id: "a", starred: true, sortOrder: 4 })]);
    mockSetStarred.mockRejectedValue(new Error("db"));
    const { getResult } = await renderUseAllTasks();

    await act(async () => {
      await getResult().star(mkTask({ id: "a", starred: true, sortOrder: 4 }), false);
    });
    expect(orders(getResult().openTasks)).toEqual([["a", true, 4]]);
    errorSpy.mockRestore();
  });
});

describe("useAllTasks — reorderStarred", () => {
  const positions = (tasks: TaskWithContext[]) => tasks.map((t) => [t.id, t.sortOrder]);
  const LOADED = [
    mkTask({ id: "a", starred: true, sortOrder: 0 }),
    mkTask({ id: "b", starred: true, sortOrder: 1 }),
    mkTask({ id: "c", starred: true }),
    mkTask({ id: "plain" }),
  ];

  it("numbers the open starred ids 0..n-1 before the write lands, skipping the rest, then resolves true", async () => {
    mockGetOpen.mockResolvedValue(LOADED);
    const write = deferred<{ updated: string[]; ignored: string[] }>();
    mockReorder.mockReturnValue(write.promise);
    const { getResult } = await renderUseAllTasks();

    let pending!: Promise<boolean>;
    act(() => {
      pending = getResult().reorderStarred(["c", "plain", "a", "b"]);
    });
    expect(mockReorder).toHaveBeenCalledWith(["c", "plain", "a", "b"]);
    expect(positions(getResult().openTasks)).toEqual([
      ["a", 1],
      ["b", 2],
      ["c", 0],
      ["plain", null],
    ]);

    let ok!: boolean;
    await act(async () => {
      write.resolve({ updated: ["c", "a", "b"], ignored: ["plain"] });
      ok = await pending;
    });
    expect(ok).toBe(true);
    expect(mockGetOpen).toHaveBeenCalledTimes(1);
  });

  it("puts the old positions back, logs and resolves false when the write fails", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    mockGetOpen.mockResolvedValue(LOADED);
    mockReorder.mockRejectedValue(new Error("db"));
    const { getResult } = await renderUseAllTasks();

    let ok!: boolean;
    await act(async () => {
      ok = await getResult().reorderStarred(["c", "b", "a"]);
    });

    expect(ok).toBe(false);
    expect(positions(getResult().openTasks)).toEqual(positions(LOADED));
    expect(errorSpy).toHaveBeenCalledWith(
      "[useAllTasks:reorderStarred] write failed",
      expect.any(Error),
    );
    errorSpy.mockRestore();
  });

  it("doesn't let a load already in flight undo the new order", async () => {
    mockGetOpen.mockResolvedValue(LOADED);
    mockReorder.mockResolvedValue({ updated: ["b", "a"], ignored: [] });
    const { getResult } = await renderUseAllTasks();

    const inFlight = deferred<TaskWithContext[]>();
    mockGetOpen.mockReturnValue(inFlight.promise);
    let refreshing!: Promise<void>;
    act(() => {
      refreshing = getResult().refresh();
    });
    await act(async () => {
      await getResult().reorderStarred(["b", "a"]);
    });
    await act(async () => {
      inFlight.resolve(LOADED);
      await refreshing;
    });

    expect(positions(getResult().openTasks).slice(0, 2)).toEqual([
      ["a", 1],
      ["b", 0],
    ]);
  });
});
