import * as React from "react";
import { Alert, RefreshControl, SectionList, StyleSheet, Text } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { AvatarButton } from "../src/components/AvatarButton";
import { CompletedLink } from "../src/components/CompletedLink";
import { HomeSectionLabel } from "../src/components/HomeSectionLabel";
import { DraggableStarredRow } from "../src/components/DraggableStarredRow";
import { Snackbar } from "../src/components/Snackbar";
import { StarredTaskBlock } from "../src/components/StarredTaskBlock";
import { SummaryChips } from "../src/components/SummaryChips";
import { PressableScale } from "../src/components/PressableScale";
import { TaskCheckbox } from "../src/components/TaskCheckbox";
import { HomeScreen } from "../src/screens/HomeScreen";
import type { TaskWithContext } from "../src/types/tasks";

// The real icon loads its font asynchronously, outside act().
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(async () => {}),
  ImpactFeedbackStyle: { Light: "light" },
}));

jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }),
}));

const mockHook = {
  openTasks: [] as TaskWithContext[],
  doneTasks: [] as TaskWithContext[],
  loadedAt: null as Date | null,
  loading: false,
  error: null as string | null,
  refresh: jest.fn(async () => {}),
  complete: jest.fn(async () => true),
  reopen: jest.fn(async () => true),
  remove: jest.fn(async () => true),
  dismiss: jest.fn(),
  star: jest.fn(async () => true),
  reorderStarred: jest.fn(async (_ids: string[]) => true),
};
jest.mock("../src/hooks/useAllTasks", () => ({ useAllTasks: () => mockHook }));

const NOW = new Date(2026, 10, 3, 10, 0); // Tuesday 3 November 2026

function mkTask(
  id: string,
  dueDate: string | null,
  overrides: Partial<TaskWithContext> = {},
): TaskWithContext {
  return {
    id,
    noteId: `note-${id}`,
    text: `Task ${id}`,
    dueDate,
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

const parentNavigate = jest.fn();
const navigation = { navigate: jest.fn(), getParent: () => ({ navigate: parentNavigate }) } as any;

let active: ReactTestRenderer | null = null;

async function render(email?: string) {
  await act(async () => {
    active = create(React.createElement(HomeScreen, { navigation, route: {} as any, email }));
  });
  return active!;
}

const allText = (renderer: ReactTestRenderer) =>
  renderer.root
    .findAllByType(Text)
    .flatMap((node) => React.Children.toArray(node.props.children))
    .filter((child) => typeof child === "string")
    .join(" | ");

// TaskRow is memo-wrapped, so findAllByType can't match it.
const rows = (renderer: ReactTestRenderer) =>
  renderer.root.findAll((n) => typeof n.props.onOpen === "function" && n.props.task !== undefined, {
    deep: false,
  });

const rowIds = (renderer: ReactTestRenderer) => rows(renderer).map((row) => row.props.task.id);

const rowOf = (renderer: ReactTestRenderer, id: string) =>
  rows(renderer).find((row) => row.props.task.id === id)!;

const pressButton = async (renderer: ReactTestRenderer, label: string) => {
  const button = renderer.root.findAll(
    (n) => n.props.accessibilityLabel === label && typeof n.props.onPress === "function",
  )[0];
  await act(async () => button.props.onPress());
};

beforeEach(() => {
  jest.clearAllMocks();
  mockHook.openTasks = [];
  mockHook.doneTasks = [];
  mockHook.loadedAt = NOW;
  mockHook.loading = false;
  mockHook.error = null;
});

afterEach(async () => {
  await act(async () => active?.unmount());
  active = null;
});

describe("HomeScreen — header", () => {
  it("shows the weekday and date from loadedAt, as one header", async () => {
    const renderer = await render();
    const text = allText(renderer);
    expect(text).toContain("Τρίτη");
    expect(text).toContain("3 Νοεμβρίου");
    const header = renderer.root.findAll(
      (n) =>
        n.props.accessibilityRole === "header" &&
        n.props.accessibilityLabel === "Τρίτη, 3 Νοεμβρίου",
    );
    expect(header.length).toBeGreaterThan(0);
  });

  it("before the first load it still shows a date, with an empty list and no empty state", async () => {
    mockHook.loadedAt = null;
    mockHook.loading = true;
    const renderer = await render();
    expect(rows(renderer)).toHaveLength(0);
    expect(allText(renderer)).not.toContain("Ακόμα δεν υπάρχουν");
    expect(renderer.root.findAllByType(AvatarButton)).toHaveLength(1);
  });

  it("shows the email's initial, and the avatar opens Settings on the parent stack", async () => {
    const renderer = await render("iosif@example.com");
    const avatar = renderer.root.findByType(AvatarButton);
    expect(avatar.props.initial).toBe("I");
    await act(async () => avatar.props.onPress());
    expect(parentNavigate).toHaveBeenCalledWith("Settings");
  });

  it("falls back with no email", async () => {
    const renderer = await render();
    expect(renderer.root.findByType(AvatarButton).props.initial).toBeNull();
  });
});

describe("HomeScreen — sections", () => {
  beforeEach(() => {
    mockHook.openTasks = [
      mkTask("late", "2026-11-01"),
      mkTask("today", "2026-11-03"),
      mkTask("tomorrow", "2026-11-04"),
      mkTask("thu", "2026-11-05"),
      mkTask("far", "2026-12-20"),
      mkTask("none", null),
    ];
  });

  it("renders sections in order with their titles and tones", async () => {
    const renderer = await render();
    // Read from the list's data: SectionList only draws its first batch here.
    const sections = renderer.root.findByType(SectionList).props.sections as {
      title: string;
      tone: string;
      data: TaskWithContext[];
    }[];
    expect(sections.map((s) => [s.title, s.tone])).toEqual([
      ["Εκπρόθεσμες", "overdue"],
      ["Σήμερα", "default"],
      ["Αύριο", "default"],
      ["Πέμπτη 5 Νοεμβρίου", "default"],
      ["Αργότερα", "default"],
      ["Χωρίς ημερομηνία", "default"],
    ]);
    expect(sections.flatMap((s) => s.data.map((t) => t.id))).toEqual([
      "late",
      "today",
      "tomorrow",
      "thu",
      "far",
      "none",
    ]);
    expect(renderer.root.findAllByType(HomeSectionLabel)[0].props.title).toBe("Εκπρόθεσμες");
  });

  it("marks section labels as headers", async () => {
    const renderer = await render();
    const label = renderer.root.findAllByType(HomeSectionLabel)[0].findByType(Text);
    expect(label.props.accessibilityRole).toBe("header");
  });

  it("turns sticky headers off and clears the floating bar", async () => {
    const renderer = await render();
    const list = renderer.root.findByType(SectionList).props;
    expect(list.stickySectionHeadersEnabled).toBe(false);
    expect(list.scrollIndicatorInsets).toEqual({ bottom: 112 });
    expect(list.contentContainerStyle).toEqual(
      expect.arrayContaining([expect.objectContaining({ paddingBottom: 112 })]),
    );
  });

  it("feeds the chips overdue, today and total counts", async () => {
    const renderer = await render();
    expect(renderer.root.findByType(SummaryChips).props).toEqual({
      overdue: 1,
      today: 1,
      total: 6,
    });
  });

  it("keeps the paper strip at the top inset, outside the list", async () => {
    const renderer = await render();
    const strips = renderer.root.findAll(
      (n) =>
        typeof n.type === "string" &&
        [n.props.style].flat().some((s: { height?: number } | undefined) => s?.height === 59),
    );
    expect(strips.length).toBe(1);
  });

  it("gives rows a stable key: the task's id", async () => {
    const renderer = await render();
    const list = renderer.root.findByType(SectionList).props;
    expect(list.keyExtractor(mkTask("abc", null))).toBe("abc");
  });
});

describe("HomeScreen — row wiring", () => {
  it("open checkbox completes, content opens the note, delete removes", async () => {
    const task = mkTask("t", "2026-11-03");
    mockHook.openTasks = [task];
    const renderer = await render();
    const row = rowOf(renderer, "t");

    await act(async () => row.props.onToggle(task));
    expect(mockHook.complete).toHaveBeenCalledWith(task);
    expect(mockHook.reopen).not.toHaveBeenCalled();

    await act(async () => row.props.onOpen(task));
    expect(navigation.navigate).toHaveBeenCalledWith("NoteDetail", { id: "note-t" });

    await act(async () => row.props.onDelete(task));
    expect(mockHook.remove).toHaveBeenCalledWith(task);
  });
});

describe("HomeScreen — Completed", () => {
  const done = () => mkTask("d", "2026-11-01", { status: "done" });

  it("is hidden with no done tasks", async () => {
    mockHook.openTasks = [mkTask("t", "2026-11-03")];
    const renderer = await render();
    expect(renderer.root.findAllByType(CompletedLink)).toHaveLength(0);
  });

  it("is collapsed by default, after the open sections, showing the count", async () => {
    mockHook.openTasks = [mkTask("t", "2026-11-03")];
    mockHook.doneTasks = [done(), mkTask("e", null, { status: "done" })];
    const renderer = await render();

    const link = renderer.root.findByType(CompletedLink);
    expect(link.props).toMatchObject({ count: 2, expanded: false });
    expect(rowIds(renderer)).toEqual(["t"]);
    const sections = renderer.root.findByType(SectionList).props.sections;
    expect(sections[sections.length - 1].key).toBe("completed");
  });

  it("expands in place to the done rows and collapses again, with no navigation", async () => {
    mockHook.doneTasks = [done()];
    const renderer = await render();

    await act(async () => renderer.root.findByType(CompletedLink).props.onPress());
    expect(renderer.root.findByType(CompletedLink).props.expanded).toBe(true);
    expect(rowIds(renderer)).toEqual(["d"]);

    await act(async () => renderer.root.findByType(CompletedLink).props.onPress());
    expect(rowIds(renderer)).toEqual([]);
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it("the row is a 52pt button with expanded state", async () => {
    mockHook.doneTasks = [done()];
    const renderer = await render();
    const pressable = renderer.root.findAll(
      (n) =>
        n.props.accessibilityLabel === "Ολοκληρωμένες, 1" && n.props.accessibilityRole === "button",
    )[0];
    expect(pressable.props.accessibilityState).toEqual({ expanded: false });
    expect([pressable.props.style].flat()[0]).toMatchObject({ minHeight: 52 });
  });

  it("a done checkbox reopens, and a done row opens its note", async () => {
    const task = done();
    mockHook.doneTasks = [task];
    const renderer = await render();
    await act(async () => renderer.root.findByType(CompletedLink).props.onPress());

    await act(async () => renderer.root.findByType(TaskCheckbox).props.onPress());
    expect(mockHook.reopen).toHaveBeenCalledWith("d");
    expect(mockHook.complete).not.toHaveBeenCalled();

    await act(async () => rowOf(renderer, "d").props.onOpen(task));
    expect(navigation.navigate).toHaveBeenCalledWith("NoteDetail", { id: "note-d" });
  });
});

describe("HomeScreen — completion", () => {
  const open = () => mkTask("t", "2026-11-03");
  const doneCopy = () => mkTask("t", "2026-11-03", { status: "done", notificationId: null });
  const finish = () => act(async () => jest.advanceTimersByTime(800));

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("passes the row its phase", async () => {
    mockHook.openTasks = [open()];
    const renderer = await render();
    expect(rowOf(renderer, "t").props.phase).toBe("idle");

    await act(async () => rowOf(renderer, "t").props.onToggle(open()));
    expect(rowOf(renderer, "t").props.phase).toBe("filling");
  });

  it("hides a completing task from Ολοκληρωμένες and its count, then shows it once", async () => {
    mockHook.openTasks = [open()];
    mockHook.doneTasks = [mkTask("other", null, { status: "done" })];
    const renderer = await render();
    await act(async () => renderer.root.findByType(CompletedLink).props.onPress());

    mockHook.doneTasks = [doneCopy(), ...mockHook.doneTasks];
    await act(async () => rowOf(renderer, "t").props.onToggle(open()));
    expect(renderer.root.findByType(CompletedLink).props.count).toBe(1);
    expect(rowIds(renderer).filter((id) => id === "t")).toHaveLength(1);

    await finish();
    expect(mockHook.dismiss).toHaveBeenCalledWith("t");
    mockHook.openTasks = [];
    await act(async () =>
      renderer.update(React.createElement(HomeScreen, { navigation, route: {} as any })),
    );
    expect(renderer.root.findByType(CompletedLink).props.count).toBe(2);
    expect(rowIds(renderer).filter((id) => id === "t")).toHaveLength(1);
  });

  it("hides the Completed link when its only row is still completing", async () => {
    mockHook.openTasks = [open()];
    mockHook.doneTasks = [doneCopy()];
    const renderer = await render();
    expect(renderer.root.findByType(CompletedLink).props.count).toBe(1);

    await act(async () => rowOf(renderer, "t").props.onToggle(open()));
    expect(renderer.root.findAllByType(CompletedLink)).toHaveLength(0);
  });

  it("chips keep following openTasks during the hold", async () => {
    mockHook.openTasks = [open()];
    const renderer = await render();
    await act(async () => rowOf(renderer, "t").props.onToggle(open()));
    expect(renderer.root.findByType(SummaryChips).props.total).toBe(1);
  });

  it("floats the snackbar at undoBottom, above the bar and capture button", async () => {
    mockHook.openTasks = [open()];
    const renderer = await render();
    await act(async () => rowOf(renderer, "t").props.onToggle(open()));
    await finish();

    const float = renderer.root.findAll((n) => n.props.testID === "home-snackbar")[0];
    expect(StyleSheet.flatten(float.props.style)).toMatchObject({
      position: "absolute",
      bottom: 104,
      left: 16,
      right: 16,
    });
    expect(float.props.pointerEvents).toBe("box-none");
    const snackbar = float.findByType(Snackbar).props;
    expect(snackbar).toMatchObject({
      visible: true,
      message: "Η εργασία ολοκληρώθηκε",
      actionLabel: "Αναίρεση",
    });

    await act(async () => snackbar.onAction());
    expect(mockHook.reopen).toHaveBeenCalledWith("t");
  });
});

describe("HomeScreen — states", () => {
  it("no tasks at all", async () => {
    const text = allText(await render());
    expect(text).toContain("Ακόμα δεν υπάρχουν εργασίες");
    expect(text).toContain("Πάτα το μικρόφωνο και πες τι έχεις να κάνεις.");
  });

  it("no open tasks, some done: its message, with Completed still there", async () => {
    mockHook.doneTasks = [mkTask("d", null, { status: "done" })];
    const renderer = await render();
    const text = allText(renderer);
    expect(text).toContain("Δεν έχεις ανοιχτές εργασίες");
    expect(text).toContain("Οι ολοκληρωμένες είναι πιο κάτω.");
    expect(text).not.toContain("Ακόμα δεν υπάρχουν");
    expect(renderer.root.findAllByType(CompletedLink)).toHaveLength(1);
  });

  it("open tasks show no message", async () => {
    mockHook.openTasks = [mkTask("t", null)];
    const text = allText(await render());
    expect(text).not.toContain("Ακόμα δεν υπάρχουν");
    expect(text).not.toContain("Δεν έχεις ανοιχτές");
    expect(text).not.toContain("Δεν φορτώθηκαν");
  });

  it("load failure with nothing loaded: its message, and retry refreshes", async () => {
    mockHook.loadedAt = null;
    mockHook.error = "boom";
    const renderer = await render();
    const text = allText(renderer);
    expect(text).toContain("Δεν φορτώθηκαν οι εργασίες");
    expect(text).toContain("Δοκίμασε ξανά");
    expect(text).not.toContain("boom");
    expect(text).not.toContain("Ακόμα δεν υπάρχουν");

    await pressButton(renderer, "Δοκίμασε ξανά");
    expect(mockHook.refresh).toHaveBeenCalledTimes(1);
  });

  it("refresh failure with a list showing keeps the list silently", async () => {
    mockHook.openTasks = [mkTask("t", "2026-11-03")];
    mockHook.error = "boom";
    const renderer = await render();
    expect(rowIds(renderer)).toEqual(["t"]);
    expect(allText(renderer)).not.toContain("Δεν φορτώθηκαν");
  });
});

describe("HomeScreen — pull to refresh", () => {
  it("awaits refresh, then stops refreshing", async () => {
    let finish!: () => void;
    mockHook.refresh.mockImplementationOnce(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );
    mockHook.openTasks = [mkTask("t", null)];
    const renderer = await render();
    const control = () => renderer.root.findByType(RefreshControl).props;

    expect(control().refreshing).toBe(false);
    act(() => {
      control().onRefresh();
    });
    expect(mockHook.refresh).toHaveBeenCalledTimes(1);
    expect(control().refreshing).toBe(true);

    await act(async () => finish());
    expect(control().refreshing).toBe(false);
  });
});

describe("HomeScreen — starred", () => {
  const sectionsOf = (renderer: ReactTestRenderer) =>
    renderer.root.findByType(SectionList).props.sections as {
      key: string;
      title: string;
      tone: string;
      data: TaskWithContext[];
    }[];

  beforeEach(() => {
    mockHook.openTasks = [
      mkTask("late", "2026-11-01", { starred: true }),
      mkTask("late-plain", "2026-10-30"),
      mkTask("today", "2026-11-03", { starred: true }),
      mkTask("none", null),
    ];
  });

  it("puts «Με αστέρι» above Εκπρόθεσμες, its tasks only there", async () => {
    const renderer = await render();
    // The block is the list header now, so the sections no longer include it.
    expect(sectionsOf(renderer).map((s) => [s.key, s.title, s.data.map((t) => t.id)])).toEqual([
      ["overdue", "Εκπρόθεσμες", ["late-plain"]],
      ["undated", "Χωρίς ημερομηνία", ["none"]],
    ]);
    const block = renderer.root.findByProps({ testID: "starred-block" });
    expect(block.findAllByType(DraggableStarredRow).map((row) => row.props.task.id)).toEqual([
      "late",
      "today",
    ]);
    expect(renderer.root.findAllByType(HomeSectionLabel)[0].props).toEqual({
      title: "Με αστέρι",
      tone: "default",
    });
  });

  it("counts starred tasks in the chips", async () => {
    const renderer = await render();
    expect(renderer.root.findByType(SummaryChips).props).toEqual({
      overdue: 2,
      today: 1,
      total: 4,
    });
  });

  it("is absent when nothing is starred", async () => {
    mockHook.openTasks = [mkTask("late", "2026-11-01")];
    const renderer = await render();
    expect(sectionsOf(renderer).map((s) => s.key)).toEqual(["overdue"]);
  });

  it("gives every row onStar, which toggles the star through useAllTasks", async () => {
    const renderer = await render();
    const row = rowOf(renderer, "late");
    await act(async () => row.props.onStar(row.props.task));
    expect(mockHook.star).toHaveBeenCalledWith(mockHook.openTasks[0], false);

    await act(async () => rowOf(renderer, "none").props.onStar(mockHook.openTasks[3]));
    expect(mockHook.star).toHaveBeenLastCalledWith(mockHook.openTasks[3], true);
  });

  it("the row's star button toggles the star through useAllTasks", async () => {
    const renderer = await render();
    const button = rowOf(renderer, "none").findByProps({
      testID: "task-star-button",
      accessibilityRole: "button",
    });
    expect(button.props.accessibilityState).toEqual({ selected: false });
    await act(async () => button.props.onPress());
    expect(mockHook.star).toHaveBeenLastCalledWith(mockHook.openTasks[3], true);
  });

  it("shows «Το αστέρι δεν αποθηκεύτηκε» when the write fails", async () => {
    mockHook.star.mockResolvedValueOnce(false);
    const renderer = await render();
    await act(async () => rowOf(renderer, "none").props.onStar(mockHook.openTasks[3]));
    const snackbar = renderer.root.findByType(Snackbar).props;
    expect([snackbar.visible, snackbar.message]).toEqual([true, "Το αστέρι δεν αποθηκεύτηκε"]);
  });
});

describe("HomeScreen — starred drag", () => {
  beforeEach(() => {
    mockHook.openTasks = [
      mkTask("late", "2026-11-01", { starred: true }),
      mkTask("today", "2026-11-03", { starred: true }),
      mkTask("plain", "2026-11-03"),
    ];
  });

  // The row body (TaskRow's PressableScale), which carries the long press and the actions.
  const bodyOf = (renderer: ReactTestRenderer, id: string) =>
    renderer.root
      .findAllByType(PressableScale)
      .find(
        (n) =>
          n.props.accessibilityRole === "button" &&
          n.props.accessibilityLabel?.startsWith(`Task ${id}`),
      )!;
  const actionNames = (renderer: ReactTestRenderer, id: string) =>
    bodyOf(renderer, id).props.accessibilityActions.map((a: { name: string }) => a.name);
  const dragRow = (renderer: ReactTestRenderer, id: string) =>
    renderer.root.findAllByType(DraggableStarredRow).find((row) => row.props.task.id === id)!;
  const list = (renderer: ReactTestRenderer) => renderer.root.findByType(SectionList).props;

  it("draws the block in the list header, above the first section, with its label first", async () => {
    const renderer = await render();
    const header = list(renderer).ListHeaderComponent as React.ReactElement<{
      children: React.ReactNode;
    }>;
    const inHeader = React.Children.toArray(header.props.children) as React.ReactElement[];
    expect(inHeader.filter((child) => child.type === StarredTaskBlock)).toHaveLength(1);
    expect(renderer.root.findAllByType(HomeSectionLabel).map((l) => l.props.title)).toEqual([
      "Με αστέρι",
      "Σήμερα",
    ]);
  });

  it("draws no block and no label when nothing is starred", async () => {
    mockHook.openTasks = [mkTask("plain", "2026-11-03")];
    const renderer = await render();
    expect(renderer.root.findAllByProps({ testID: "starred-block" })).toHaveLength(0);
    expect(renderer.root.findAllByType(HomeSectionLabel).map((l) => l.props.title)).toEqual([
      "Σήμερα",
    ]);
  });

  it("keeps Completed as the last section, with the list window unchanged", async () => {
    mockHook.doneTasks = [mkTask("d", null, { status: "done" })];
    const renderer = await render();
    const props = list(renderer);
    expect(props.sections.map((s: { key: string }) => s.key)).toEqual(["today", "completed"]);
    expect([props.initialNumToRender, props.maxToRenderPerBatch, props.windowSize]).toEqual([
      12, 8, 7,
    ]);
    expect(typeof props.extraData).toBe("function");
  });

  it("gives starred rows move actions at the right edges and no long press; other rows keep theirs", async () => {
    const renderer = await render();
    expect(actionNames(renderer, "late")).toEqual(["star", "moveDown", "delete"]);
    expect(actionNames(renderer, "today")).toEqual(["star", "moveUp", "delete"]);
    expect(bodyOf(renderer, "late").props.onLongPress).toBeUndefined();

    expect(actionNames(renderer, "plain")).toEqual(["star", "delete"]);
    expect(typeof bodyOf(renderer, "plain").props.onLongPress).toBe("function");
  });

  it("«Μετακίνηση κάτω» and «Μετακίνηση πάνω» write the new order", async () => {
    const renderer = await render();
    await act(async () =>
      bodyOf(renderer, "late").props.onAccessibilityAction({
        nativeEvent: { actionName: "moveDown" },
      }),
    );
    expect(mockHook.reorderStarred).toHaveBeenLastCalledWith(["today", "late"]);

    await act(async () =>
      bodyOf(renderer, "today").props.onAccessibilityAction({
        nativeEvent: { actionName: "moveUp" },
      }),
    );
    expect(mockHook.reorderStarred).toHaveBeenCalledTimes(2);
    expect(mockHook.reorderStarred).toHaveBeenLastCalledWith(["today", "late"]);
  });

  it("a drop writes the moved order, and a drop in place writes nothing", async () => {
    const renderer = await render();
    await act(async () => dragRow(renderer, "late").props.onDrop(0, 0));
    expect(mockHook.reorderStarred).not.toHaveBeenCalled();

    await act(async () => dragRow(renderer, "late").props.onDrop(0, 1));
    expect(mockHook.reorderStarred).toHaveBeenCalledWith(["today", "late"]);
  });

  it("shows «Η σειρά δεν αποθηκεύτηκε» when the write fails", async () => {
    mockHook.reorderStarred.mockResolvedValueOnce(false);
    const renderer = await render();
    await act(async () => dragRow(renderer, "today").props.onDrop(1, 0));
    const snackbar = renderer.root.findByType(Snackbar).props;
    expect([snackbar.visible, snackbar.message]).toEqual([true, "Η σειρά δεν αποθηκεύτηκε"]);
  });

  it("holds the list still from the lift until the drop, with a haptic on the lift", async () => {
    const haptic = jest.requireMock("expo-haptics").impactAsync as jest.Mock;
    const renderer = await render();
    expect(list(renderer).scrollEnabled).toBe(true);

    await act(async () => dragRow(renderer, "late").props.onLift(0));
    expect(list(renderer).scrollEnabled).toBe(false);
    expect(haptic).toHaveBeenCalledWith("light");
    expect(dragRow(renderer, "today").props.enabled).toBe(false);

    await act(async () => dragRow(renderer, "late").props.onDrop(0, 0));
    expect(list(renderer).scrollEnabled).toBe(true);
    expect(dragRow(renderer, "today").props.enabled).toBe(true);
  });

  it("a lifted row released in place asks «Διαγραφή εργασίας;», and Διαγραφή deletes it", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const renderer = await render();
    await act(async () => dragRow(renderer, "late").props.onLift(0));
    await act(async () => dragRow(renderer, "late").props.onReleaseInPlace(mockHook.openTasks[0]));

    expect(list(renderer).scrollEnabled).toBe(true);
    expect(alertSpy.mock.calls[0][0]).toBe("Διαγραφή εργασίας;");
    const buttons = alertSpy.mock.calls[0][2] as { style?: string; onPress?: () => void }[];
    await act(async () => buttons.find((b) => b.style === "destructive")!.onPress!());
    expect(mockHook.remove).toHaveBeenCalledWith(mockHook.openTasks[0]);
    alertSpy.mockRestore();
  });
});

describe("HomeScreen — list window", () => {
  it("narrows the SectionList window so a long completed list mounts in small batches", async () => {
    const renderer = await render();
    const list = renderer.root.findByType(SectionList).props;
    expect([list.initialNumToRender, list.maxToRenderPerBatch, list.windowSize]).toEqual([
      12, 8, 7,
    ]);
  });
});
