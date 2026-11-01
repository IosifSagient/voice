import * as React from "react";
import { Alert, StyleSheet, Text } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { PressableScale } from "../src/components/PressableScale";
import { TaskCheckbox } from "../src/components/TaskCheckbox";
import { TaskRow } from "../src/components/TaskRow";
import type { TaskPhase } from "../src/config/motion";
import { colors } from "../src/config/theme";
import type { TaskWithContext } from "../src/types/tasks";

// The real icon loads its font asynchronously, outside act().
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

let mockReducedMotion = false;
jest.mock("../src/lib/useReducedMotionPreference", () => ({
  useReducedMotionPreference: () => mockReducedMotion,
}));

const mockUpdaters = new Map<object, () => Record<string, any>>();
const mockWithTiming = jest.fn((value: number, _config: unknown) => value);
jest.mock("react-native-reanimated", () => ({
  ...jest.requireActual("react-native-reanimated"),
  __esModule: true,
  default: jest.requireActual("react-native-reanimated").default,
  withTiming: (value: number, config: unknown) => mockWithTiming(value, config),
  useAnimatedStyle: (updater: () => Record<string, any>) => {
    const style = {};
    mockUpdaters.set(style, updater);
    return style;
  },
}));

beforeEach(() => {
  mockReducedMotion = false;
  mockWithTiming.mockClear();
});

const NOW = new Date(2026, 10, 3, 10, 0); // Tuesday 3 November 2026

function mkTask(overrides: Partial<TaskWithContext> = {}): TaskWithContext {
  return {
    id: "t1",
    noteId: "n1",
    text: "Να πάρω τον γιατρό",
    dueDate: null,
    dueTime: null,
    allDay: true,
    status: "open",
    calendarEventId: null,
    notificationId: null,
    createdAt: 0,
    noteSummary: "Never shown",
    notePeople: [],
    ...overrides,
  };
}

function render(overrides: Partial<TaskWithContext> = {}) {
  const task = mkTask(overrides);
  const handlers = { onOpen: jest.fn(), onToggle: jest.fn(), onDelete: jest.fn() };
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(React.createElement(TaskRow, { task, now: NOW, ...handlers }));
  });
  const content = renderer.root
    .findAllByType(PressableScale)
    .find((node) => node.props.accessibilityRole === "button")!;
  return { renderer, task, content, ...handlers };
}

const allText = (renderer: ReactTestRenderer) => {
  const collect = (node: unknown): string[] => {
    if (node == null) return [];
    if (typeof node === "string") return [node];
    if (Array.isArray(node)) return node.flatMap(collect);
    return collect((node as { children?: unknown }).children);
  };
  return collect(renderer.toJSON()).join("");
};

const flat = (style: unknown) => StyleSheet.flatten(style as never) as Record<string, unknown>;

describe("TaskRow — structure", () => {
  it("keeps the checkbox and content as siblings, never nested", () => {
    const { renderer, content } = render();
    expect(content.findAllByType(TaskCheckbox)).toHaveLength(0);
    expect(renderer.root.findByType(TaskCheckbox).findAll((n) => n === content)).toHaveLength(0);
  });

  it("draws the divider on the content, so it starts at the text edge", () => {
    const { content } = render();
    expect(flat(content.props.style).borderBottomWidth).toBe(StyleSheet.hairlineWidth);
  });

  it("limits the title to 2 lines", () => {
    const { renderer } = render();
    const title = renderer.root.findAllByType(Text)[0];
    expect(title.props.children).toBe("Να πάρω τον γιατρό");
    expect(title.props.numberOfLines).toBe(2);
    expect(flat(title.props.style).color).toBe(colors.text);
  });
});

describe("TaskRow — meta", () => {
  it.each<[string, Partial<TaskWithContext>, string]>([
    ["all parts", { dueDate: "2026-11-03", notePeople: ["Μαρία"], dueTime: "14:30", allDay: false }, "Σήμερα · Μαρία · 14:30"],
    ["date only", { dueDate: "2026-11-05" }, "5 Νοε"],
    ["person only", { notePeople: ["Μαρία"] }, "Μαρία"],
    ["person and time", { notePeople: ["Μαρία"], dueTime: "09:00", allDay: false }, "Μαρία · 09:00"],
  ])("%s", (_name, overrides, meta) => {
    const { renderer, task } = render(overrides);
    expect(allText(renderer)).toBe(`${task.text}${meta}`);
  });

  it("omits the line when nothing applies, and never uses the summary", () => {
    const { renderer, task, content } = render();
    expect(allText(renderer)).toBe(task.text);
    expect(content.props.accessibilityLabel).toBe(task.text);
  });

  it("colours only the date when overdue, and rings the checkbox", () => {
    const { renderer } = render({ dueDate: "2026-11-01", notePeople: ["Μαρία"] });
    expect(flat(renderer.root.findByProps({ testID: "task-meta-date" }).props.style).color).toBe(colors.overdue);
    expect(renderer.root.findByType(TaskCheckbox).props.tone).toBe("overdue");
  });

  it("shows no overdue colour or dot on a future date", () => {
    const { renderer } = render({ dueDate: "2026-11-05" });
    expect(flat(renderer.root.findByProps({ testID: "task-meta-date" }).props.style)?.color).toBeUndefined();
    expect(renderer.root.findByType(TaskCheckbox).props.tone).toBe("default");
    expect(renderer.root.findAllByProps({ testID: "task-today-dot" })).toHaveLength(0);
  });

  it("shows the today dot only for tasks due today", () => {
    const { renderer } = render({ dueDate: "2026-11-03" });
    const dot = renderer.root.findByProps({ testID: "task-today-dot" });
    expect(flat(dot.props.style)).toMatchObject({ width: 6, height: 6, backgroundColor: colors.today });
    expect(renderer.root.findByType(TaskCheckbox).props.tone).toBe("default");
  });

  it("includes the meta in the content's accessibility label", () => {
    const { content, task } = render({ dueDate: "2026-11-03", notePeople: ["Μαρία"] });
    expect(content.props.accessibilityLabel).toBe(`${task.text}, Σήμερα · Μαρία`);
  });
});

describe("TaskRow — done", () => {
  it("is checked, with faint text and no overdue or today marks", () => {
    const { renderer } = render({ status: "done", dueDate: "2026-11-01" });
    const checkbox = renderer.root.findByType(TaskCheckbox).props;
    expect(checkbox.checked).toBe(true);
    expect(checkbox.tone).toBe("default");
    expect(flat(renderer.root.findAllByType(Text)[0].props.style).color).toBe(colors.faint);
    expect(flat(renderer.root.findByProps({ testID: "task-meta-date" }).props.style)?.color).toBeUndefined();

    const today = render({ status: "done", dueDate: "2026-11-03" }).renderer;
    expect(today.root.findAllByProps({ testID: "task-today-dot" })).toHaveLength(0);
  });

  it("labels the checkbox with the title, not the completion phrase", () => {
    const open = render().renderer.root.findByType(TaskCheckbox).props;
    expect(open.label).toBe("Ολοκλήρωση: Να πάρω τον γιατρό");
    const done = render({ status: "done" }).renderer.root.findByType(TaskCheckbox).props;
    expect(done.label).toBe("Να πάρω τον γιατρό");
  });
});

describe("TaskRow — actions", () => {
  let alertSpy: jest.SpyInstance;
  beforeEach(() => {
    alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  });
  afterEach(() => alertSpy.mockRestore());

  const confirmButtons = () =>
    alertSpy.mock.calls[0][2] as { text: string; style: string; onPress?: () => void }[];

  it("tap opens the task, checkbox toggles it", () => {
    const { renderer, content, task, onOpen, onToggle } = render();
    act(() => content.props.onPress());
    expect(onOpen).toHaveBeenCalledWith(task);
    act(() => renderer.root.findByType(TaskCheckbox).props.onPress());
    expect(onToggle).toHaveBeenCalledWith(task);
  });

  it("long press asks «Διαγραφή εργασίας;» and only the destructive button deletes", () => {
    const { content, task, onDelete } = render();
    act(() => content.props.onLongPress());

    expect(alertSpy.mock.calls[0][0]).toBe("Διαγραφή εργασίας;");
    expect(confirmButtons().map((b) => [b.text, b.style])).toEqual([
      ["Άκυρο", "cancel"],
      ["Διαγραφή", "destructive"],
    ]);
    expect(onDelete).not.toHaveBeenCalled();
    act(() => confirmButtons()[1].onPress!());
    expect(onDelete).toHaveBeenCalledWith(task);
  });

  it("offers Διαγραφή as an accessibility action, with the same confirmation", () => {
    const { content, task, onDelete } = render();
    expect(content.props.accessibilityActions).toEqual([{ name: "delete", label: "Διαγραφή" }]);

    act(() => content.props.onAccessibilityAction({ nativeEvent: { actionName: "other" } }));
    expect(alertSpy).not.toHaveBeenCalled();

    act(() => content.props.onAccessibilityAction({ nativeEvent: { actionName: "delete" } }));
    expect(alertSpy.mock.calls[0][0]).toBe("Διαγραφή εργασίας;");
    act(() => confirmButtons()[1].onPress!());
    expect(onDelete).toHaveBeenCalledWith(task);
  });
});

describe("TaskRow — phase", () => {
  function renderPhase(status: TaskWithContext["status"] = "open") {
    const task = mkTask({ status });
    const base = { task, now: NOW, onOpen: jest.fn(), onToggle: jest.fn(), onDelete: jest.fn() };
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(React.createElement(TaskRow, base));
    });
    const setPhase = (phase: TaskPhase) =>
      act(() => renderer.update(React.createElement(TaskRow, { ...base, phase })));
    const wrapper = () => renderer.root.findAll((n) => n.props.testID === "task-row-collapse")[0];
    const collapse = () => {
      const style = [wrapper().props.style].flat().find((s: object) => mockUpdaters.has(s));
      return mockUpdaters.get(style)!();
    };
    const layout = () => {
      const row = renderer.root.findAll(
        (n) => typeof n.type === "string" && typeof n.props.onLayout === "function",
      )[0];
      act(() => row.props.onLayout({ nativeEvent: { layout: { height: 60 } } }));
    };
    const checkbox = () => renderer.root.findByType(TaskCheckbox).props;
    return { renderer, setPhase, wrapper, collapse, layout, checkbox };
  }

  it.each<[TaskPhase, boolean, boolean]>([
    ["idle", false, false],
    ["filling", true, false],
    ["holding", true, true],
    ["collapsing", true, true],
    ["reversing", false, false],
    ["undoing", false, false],
    ["deleting", false, false],
  ])("an open row in %s: checked %s, check %s", (phase, checked, showCheck) => {
    const { setPhase, checkbox } = renderPhase();
    setPhase(phase);
    expect(checkbox().checked).toBe(checked);
    expect(checkbox().showCheck).toBe(showCheck);
  });

  it("a done row empties while reopening, and stays checked when idle or deleting", () => {
    const { setPhase, checkbox } = renderPhase("done");
    expect(checkbox().checked).toBe(true);
    setPhase("reopening");
    expect(checkbox().checked).toBe(false);
    setPhase("idle");
    expect(checkbox().checked).toBe(true);
    setPhase("deleting");
    expect(checkbox().checked).toBe(true);
  });

  it("rests at auto height, unclipped, so the checkbox target isn't cut off", () => {
    const { collapse, wrapper } = renderPhase();
    expect(collapse()).toMatchObject({ height: "auto", opacity: 1 });
    expect(StyleSheet.flatten(wrapper().props.style).overflow).toBeUndefined();
    expect(mockWithTiming).not.toHaveBeenCalled();
  });

  it("collapsing: height and opacity to 0 over 200ms, clipped, with no scale", () => {
    const { setPhase, collapse, wrapper, layout } = renderPhase();
    layout();
    setPhase("collapsing");
    expect(mockWithTiming).toHaveBeenCalledWith(0, expect.objectContaining({ duration: 200 }));
    expect(collapse()).toEqual({ height: 0, opacity: 0, transform: [{ scale: 1 }] });
    expect(StyleSheet.flatten(wrapper().props.style).overflow).toBe("hidden");
  });

  it("deleting: 300ms, and scales to 0.95", () => {
    const { setPhase, collapse, layout } = renderPhase();
    layout();
    setPhase("deleting");
    expect(mockWithTiming).toHaveBeenCalledWith(0, expect.objectContaining({ duration: 300 }));
    expect(collapse()).toEqual({ height: 0, opacity: 0, transform: [{ scale: 0.95 }] });
  });

  it("comes back to auto height when an undo interrupts the collapse", () => {
    const { setPhase, collapse, layout } = renderPhase();
    layout();
    setPhase("collapsing");
    setPhase("undoing");
    expect(mockWithTiming).toHaveBeenLastCalledWith(1, expect.anything());
    expect(collapse()).toMatchObject({ height: "auto", opacity: 1 });
  });

  it("is instant under reduced motion", () => {
    mockReducedMotion = true;
    const { setPhase, collapse, layout } = renderPhase();
    layout();
    setPhase("deleting");
    expect(collapse()).toMatchObject({ height: 0, opacity: 0 });
    expect(mockWithTiming).not.toHaveBeenCalled();
  });

  it("keeps the accessible checkbox and content as siblings in every phase", () => {
    const { renderer, setPhase } = renderPhase();
    setPhase("collapsing");
    const content = renderer.root
      .findAllByType(PressableScale)
      .find((node) => node.props.accessibilityRole === "button")!;
    expect(content.findAllByType(TaskCheckbox)).toHaveLength(0);
    expect(content.props.accessibilityActions).toEqual([{ name: "delete", label: "Διαγραφή" }]);
    expect(renderer.root.findByType(TaskCheckbox).props.label).toBe("Ολοκλήρωση: Να πάρω τον γιατρό");
  });

  it("stays memoised: unchanged props don't re-render it", () => {
    const task = mkTask();
    const base = { task, now: NOW, onOpen: jest.fn(), onToggle: jest.fn(), onDelete: jest.fn() };
    const formatSpy = jest.spyOn(jest.requireActual("../src/lib/taskMeta"), "formatTaskMeta");
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(React.createElement(TaskRow, { ...base, phase: "idle" }));
    });
    const before = formatSpy.mock.calls.length;
    act(() => renderer.update(React.createElement(TaskRow, { ...base, phase: "idle" })));
    expect(formatSpy.mock.calls.length).toBe(before);
    formatSpy.mockRestore();
  });
});
