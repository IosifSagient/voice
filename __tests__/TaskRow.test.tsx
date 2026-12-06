import * as React from "react";
import { ActionSheetIOS, Alert, Platform, StyleSheet, Text } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { Ionicons } from "@expo/vector-icons";
import { PressableScale } from "../src/components/PressableScale";
import { StarButton } from "../src/components/StarButton";
import { TaskCheckbox } from "../src/components/TaskCheckbox";
import { TaskRow } from "../src/components/TaskRow";
import { colors } from "../src/config/theme";
import type { TaskPhase, TaskWithContext } from "../src/types/tasks";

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
    starred: false,
    sortOrder: null,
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

  it("draws the divider on the content wrapper, so it starts at the text edge", () => {
    const { renderer, content } = render();
    const wrapper = renderer.root.findByProps({ testID: "task-row-content" });
    expect(flat(wrapper.props.style).borderBottomWidth).toBe(StyleSheet.hairlineWidth);
    expect(flat(content.props.style).borderBottomWidth).toBeUndefined();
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
    [
      "all parts",
      { dueDate: "2026-11-03", notePeople: ["Μαρία"], dueTime: "14:30", allDay: false },
      "Σήμερα · Μαρία · 14:30",
    ],
    ["date only", { dueDate: "2026-11-05" }, "5 Νοε"],
    ["person only", { notePeople: ["Μαρία"] }, "Μαρία"],
    [
      "person and time",
      { notePeople: ["Μαρία"], dueTime: "09:00", allDay: false },
      "Μαρία · 09:00",
    ],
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
    expect(flat(renderer.root.findByProps({ testID: "task-meta-date" }).props.style).color).toBe(
      colors.overdue,
    );
    expect(renderer.root.findByType(TaskCheckbox).props.tone).toBe("overdue");
  });

  it("shows no overdue colour or dot on a future date", () => {
    const { renderer } = render({ dueDate: "2026-11-05" });
    expect(
      flat(renderer.root.findByProps({ testID: "task-meta-date" }).props.style)?.color,
    ).toBeUndefined();
    expect(renderer.root.findByType(TaskCheckbox).props.tone).toBe("default");
    expect(renderer.root.findAllByProps({ testID: "task-today-dot" })).toHaveLength(0);
  });

  it("shows the today dot only for tasks due today", () => {
    const { renderer } = render({ dueDate: "2026-11-03" });
    const dot = renderer.root.findByProps({ testID: "task-today-dot" });
    expect(flat(dot.props.style)).toMatchObject({
      width: 6,
      height: 6,
      backgroundColor: colors.today,
    });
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
    expect(
      flat(renderer.root.findByProps({ testID: "task-meta-date" }).props.style)?.color,
    ).toBeUndefined();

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
    expect(renderer.root.findByType(TaskCheckbox).props.label).toBe(
      "Ολοκλήρωση: Να πάρω τον γιατρό",
    );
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

describe("TaskRow — calendar accessory", () => {
  function renderWithCalendar(inCalendar: boolean) {
    const onToggleCalendar = jest.fn();
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        React.createElement(TaskRow, {
          task: mkTask({ dueDate: "2026-11-05" }),
          now: NOW,
          onToggle: jest.fn(),
          onDelete: jest.fn(),
          calendar: { inCalendar, onToggle: onToggleCalendar },
        }),
      );
    });
    return { renderer, onToggleCalendar };
  }

  const chipText = (renderer: ReactTestRenderer) =>
    renderer.root
      .findByProps({ testID: "task-calendar" })
      .findAllByType(Text)
      .map((t) => t.props.children)
      .join("");

  it("shows a calendar-outline chip reading «Προσθήκη στο ημερολόγιο» when not in the calendar", () => {
    const { renderer, onToggleCalendar } = renderWithCalendar(false);
    const chip = renderer.root.findByProps({ testID: "task-calendar" });
    expect(chip.props.accessibilityRole).toBe("button");
    expect(chip.props.accessibilityLabel).toBe("Προσθήκη στο ημερολόγιο");
    expect(chip.props.accessibilityState).toEqual({ selected: false });
    expect(chipText(renderer)).toBe("Προσθήκη στο ημερολόγιο");
    const icon = chip.findByProps({ name: "calendar-outline" });
    expect(icon.props).toMatchObject({ size: 14, color: colors.textSecondary });
    act(() => chip.props.onPress());
    expect(onToggleCalendar).toHaveBeenCalledTimes(1);
  });

  it("shows a filled calendar chip reading «Στο ημερολόγιο», selected, when in the calendar", () => {
    const { renderer } = renderWithCalendar(true);
    const chip = renderer.root.findByProps({ testID: "task-calendar" });
    expect(chip.props.accessibilityLabel).toBe("Στο ημερολόγιο");
    expect(chip.props.accessibilityState).toEqual({ selected: true });
    expect(chipText(renderer)).toBe("Στο ημερολόγιο");
    expect(chip.findAllByProps({ name: "calendar" }).length).toBeGreaterThan(0);
  });

  it("is a fill chip in chip text, 32 high with a 44 target, capped at 1.3", () => {
    const { renderer } = renderWithCalendar(false);
    const chip = renderer.root.findByProps({ testID: "task-calendar" });
    expect(chip.props.hitSlop).toBe(6);
    expect(flat(chip.props.contentStyle)).toMatchObject({
      minHeight: 32,
      borderRadius: 16,
      backgroundColor: colors.fill,
    });
    const label = chip.findAllByType(Text)[0];
    expect(flat(label.props.style)).toMatchObject({ fontSize: 13, color: colors.textSecondary });
    expect(label.props.maxFontSizeMultiplier).toBe(1.3);
    expect(label.props.numberOfLines).toBeUndefined();
  });

  it("sits under the meta line inside the row body, above the divider", () => {
    const { renderer } = renderWithCalendar(false);
    const body = renderer.root.findByProps({ testID: "task-row-body" });
    const wrapper = renderer.root.findByProps({ testID: "task-row-content" });
    expect(flat(wrapper.props.style).borderBottomWidth).toBe(StyleSheet.hairlineWidth);
    expect(wrapper.findAll((n) => n === body)).toHaveLength(1);
    expect(body.findAllByProps({ testID: "task-calendar" }).length).toBeGreaterThan(0);
    const texts = body.findAllByType(Text).map((t) => t.props.children);
    expect(texts.indexOf("Προσθήκη στο ημερολόγιο")).toBeGreaterThan(
      texts.indexOf("Να πάρω τον γιατρό"),
    );
  });

  it("offers «Αφαίρεση από το ημερολόγιο» as the row action when in the calendar", () => {
    const { renderer } = renderWithCalendar(true);
    expect(
      renderer.root.findByProps({ testID: "task-row-body" }).props.accessibilityActions,
    ).toEqual([
      { name: "delete", label: "Διαγραφή" },
      { name: "calendar", label: "Αφαίρεση από το ημερολόγιο" },
    ]);
  });

  it("adds a calendar accessibility action after Διαγραφή that calls onToggle", () => {
    const { renderer, onToggleCalendar } = renderWithCalendar(false);
    const body = renderer.root.findByProps({ testID: "task-row-body" });
    expect(body.props.accessibilityActions).toEqual([
      { name: "delete", label: "Διαγραφή" },
      { name: "calendar", label: "Προσθήκη στο ημερολόγιο" },
    ]);
    act(() => body.props.onAccessibilityAction({ nativeEvent: { actionName: "calendar" } }));
    expect(onToggleCalendar).toHaveBeenCalledTimes(1);
  });

  it("is absent when the prop isn't passed, leaving only Διαγραφή", () => {
    const { renderer, content } = render();
    expect(renderer.root.findAllByProps({ testID: "task-calendar" })).toHaveLength(0);
    expect(content.props.accessibilityActions).toEqual([{ name: "delete", label: "Διαγραφή" }]);
  });
});

describe("TaskRow — without onOpen", () => {
  function renderWithoutOpen() {
    const handlers = { onToggle: jest.fn(), onDelete: jest.fn() };
    const task = mkTask({ dueDate: "2026-11-05" });
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(React.createElement(TaskRow, { task, now: NOW, ...handlers }));
    });
    return { renderer, task, ...handlers };
  }

  it("gives the body no button role, no press handler and no scale", () => {
    const { renderer } = renderWithoutOpen();
    const body = renderer.root.findByProps({ testID: "task-row-body" });
    expect(body.props.accessibilityRole).toBeUndefined();
    expect(body.props.onPress).toBeUndefined();
    expect(body.findAllByType(PressableScale)).toHaveLength(0);
    expect(body.props.accessibilityLabel).toBe("Να πάρω τον γιατρό, 5 Νοε");
  });

  it("still toggles from the checkbox", () => {
    const { renderer, task, onToggle } = renderWithoutOpen();
    act(() => renderer.root.findByType(TaskCheckbox).props.onPress());
    expect(onToggle).toHaveBeenCalledWith(task);
  });

  it("still deletes from long press, after the confirmation", () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const { renderer, task, onDelete } = renderWithoutOpen();
    act(() => renderer.root.findByProps({ testID: "task-row-body" }).props.onLongPress());
    expect(alertSpy).toHaveBeenCalledWith("Διαγραφή εργασίας;", undefined, expect.any(Array));
    const [, , buttons] = alertSpy.mock.calls[0] as [
      string,
      undefined,
      { style?: string; onPress?: () => void }[],
    ];
    act(() => buttons.find((b) => b.style === "destructive")!.onPress!());
    expect(onDelete).toHaveBeenCalledWith(task);
    alertSpy.mockRestore();
  });
});

describe("TaskRow — star", () => {
  let alertSpy: jest.SpyInstance;
  let sheetSpy: jest.SpyInstance;
  beforeEach(() => {
    alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    sheetSpy = jest
      .spyOn(ActionSheetIOS, "showActionSheetWithOptions")
      .mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  function renderStar(overrides: Partial<TaskWithContext> = {}, withOpen = true, withStar = true) {
    const task = mkTask(overrides);
    const handlers = {
      ...(withOpen ? { onOpen: jest.fn() } : {}),
      onToggle: jest.fn(),
      onDelete: jest.fn(),
      ...(withStar ? { onStar: jest.fn() } : {}),
    };
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(React.createElement(TaskRow, { task, now: NOW, ...handlers }));
    });
    const body = withOpen
      ? renderer.root
          .findAllByType(PressableScale)
          .find((node) => node.props.accessibilityRole === "button")!
      : renderer.root.findByProps({ testID: "task-row-body" });
    const buttons = () => renderer.root.findAllByType(StarButton);
    return { renderer, task, body, buttons, onStar: handlers.onStar, onDelete: handlers.onDelete };
  }

  const pressable = (button: { findByProps: (p: object) => { props: Record<string, any> } }) =>
    button.findByProps({ testID: "task-star-button" });

  it("shows the star button on an open row with onStar, with or without onOpen", () => {
    expect(renderStar().buttons()).toHaveLength(1);
    expect(renderStar({}, false).buttons()).toHaveLength(1);
  });

  it("shows no star button on a done row, starred or not", () => {
    expect(renderStar({ status: "done", starred: true }).buttons()).toHaveLength(0);
    expect(renderStar({ status: "done" }).buttons()).toHaveLength(0);
  });

  it("shows no star button without onStar", () => {
    expect(renderStar({ starred: true }, true, false).buttons()).toHaveLength(0);
  });

  it("no longer draws the inline star after the title", () => {
    const { renderer } = renderStar({ starred: true });
    expect(renderer.root.findAllByProps({ testID: "task-star" })).toHaveLength(0);
  });

  it("unstarred: outline star in textMuted, «Προσθήκη αστεριού», not selected", () => {
    const { buttons } = renderStar();
    const button = pressable(buttons()[0]);
    expect(button.props.accessibilityRole).toBe("button");
    expect(button.props.accessibilityLabel).toBe("Προσθήκη αστεριού");
    expect(button.props.accessibilityState).toEqual({ selected: false });
    expect(buttons()[0].findByType(Ionicons).props).toMatchObject({
      name: "star-outline",
      color: colors.textMuted,
    });
  });

  it("starred: filled star in accent, «Αφαίρεση αστεριού», selected", () => {
    const { buttons } = renderStar({ starred: true });
    const button = pressable(buttons()[0]);
    expect(button.props.accessibilityLabel).toBe("Αφαίρεση αστεριού");
    expect(button.props.accessibilityState).toEqual({ selected: true });
    expect(buttons()[0].findByType(Ionicons).props).toMatchObject({
      name: "star",
      color: colors.accent,
    });
  });

  it("has a 44pt target and an 18pt icon", () => {
    const { buttons } = renderStar();
    expect(flat(pressable(buttons()[0]).props.style)).toMatchObject({ width: 44, height: 44 });
    expect(buttons()[0].findByType(Ionicons).props.size).toBe(18);
  });

  it("tapping it calls onStar with the task, and nothing else", () => {
    const { buttons, task, onStar, onDelete } = renderStar({ starred: true });
    act(() => pressable(buttons()[0]).props.onPress());
    expect(onStar).toHaveBeenCalledTimes(1);
    expect(onStar).toHaveBeenCalledWith(task);
    expect(onDelete).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it("is a sibling of the body, never inside it, and sits inside the divider wrapper", () => {
    for (const withOpen of [true, false]) {
      const { renderer, body, buttons } = renderStar({}, withOpen);
      expect(body.findAllByType(StarButton)).toHaveLength(0);
      const wrapper = renderer.root.findByProps({ testID: "task-row-content" });
      expect(wrapper.findAllByType(StarButton)).toHaveLength(1);
      expect(buttons()[0].findAll((n) => n === body)).toHaveLength(0);
    }
  });

  it("adds «, με αστέρι» to the row label, before the meta", () => {
    const { body } = renderStar({ starred: true, dueDate: "2026-11-05" });
    expect(body.props.accessibilityLabel).toBe("Να πάρω τον γιατρό, με αστέρι, 5 Νοε");
  });

  it("adds no suffix on an unstarred row", () => {
    const { body } = renderStar();
    expect(body.props.accessibilityLabel).toBe("Να πάρω τον γιατρό");
  });

  it.each<[string, Partial<TaskWithContext>, boolean]>([
    ["open, with onOpen", {}, true],
    ["open, starred, with onOpen", { starred: true }, true],
    ["open, without onOpen (NoteDetail)", {}, false],
    ["done", { status: "done", starred: true }, true],
  ])("long press on %s goes straight to the delete confirmation", (_name, overrides, withOpen) => {
    const { body, task, onStar, onDelete } = renderStar(overrides, withOpen);
    act(() => body.props.onLongPress());

    expect(sheetSpy).not.toHaveBeenCalled();
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(alertSpy.mock.calls[0][0]).toBe("Διαγραφή εργασίας;");
    const confirm = alertSpy.mock.calls[0][2] as {
      text: string;
      style?: string;
      onPress?: () => void;
    }[];
    expect(confirm.map((b) => [b.text, b.style])).toEqual([
      ["Άκυρο", "cancel"],
      ["Διαγραφή", "destructive"],
    ]);
    act(() => confirm[1].onPress!());
    expect(onDelete).toHaveBeenCalledWith(task);
    expect(onStar).not.toHaveBeenCalled();
  });

  it("long press shows the confirmation, not a menu, on Android too", () => {
    jest.replaceProperty(Platform, "OS", "android");
    const { body } = renderStar();
    act(() => body.props.onLongPress());
    expect(alertSpy.mock.calls[0][0]).toBe("Διαγραφή εργασίας;");
  });

  it("orders the accessibility actions star, delete, calendar, and star calls onStar", () => {
    const task = mkTask({ dueDate: "2026-11-05" });
    const onStar = jest.fn();
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        React.createElement(TaskRow, {
          task,
          now: NOW,
          onToggle: jest.fn(),
          onDelete: jest.fn(),
          onStar,
          calendar: { inCalendar: false, onToggle: jest.fn() },
        }),
      );
    });
    const body = renderer.root.findByProps({ testID: "task-row-body" });
    expect(body.props.accessibilityActions).toEqual([
      { name: "star", label: "Προσθήκη αστεριού" },
      { name: "delete", label: "Διαγραφή" },
      { name: "calendar", label: "Προσθήκη στο ημερολόγιο" },
    ]);

    act(() => body.props.onAccessibilityAction({ nativeEvent: { actionName: "star" } }));
    expect(onStar).toHaveBeenCalledWith(task);
    expect(alertSpy).not.toHaveBeenCalled();
    expect(sheetSpy).not.toHaveBeenCalled();
  });

  it("labels the star action «Αφαίρεση αστεριού» on a starred row", () => {
    const { body } = renderStar({ starred: true });
    expect(body.props.accessibilityActions[0]).toEqual({
      name: "star",
      label: "Αφαίρεση αστεριού",
    });
  });

  it("a done row has no star action and no suffix", () => {
    const { body } = renderStar({ status: "done", starred: true });
    expect(body.props.accessibilityLabel).toBe("Να πάρω τον γιατρό");
    expect(body.props.accessibilityActions).toEqual([{ name: "delete", label: "Διαγραφή" }]);
  });
});

describe("TaskRow — move actions and long press", () => {
  function renderMove(props: Partial<React.ComponentProps<typeof TaskRow>> = {}) {
    const task = mkTask({ starred: true });
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        React.createElement(TaskRow, {
          task,
          now: NOW,
          onOpen: jest.fn(),
          onToggle: jest.fn(),
          onDelete: jest.fn(),
          onStar: jest.fn(),
          ...props,
        }),
      );
    });
    return renderer.root
      .findAllByType(PressableScale)
      .find((node) => node.props.accessibilityRole === "button")!;
  }

  it("offers «Μετακίνηση πάνω» and «Μετακίνηση κάτω» after the star action, and each calls its handler", () => {
    const up = jest.fn();
    const down = jest.fn();
    const body = renderMove({ move: { up, down } });
    expect(body.props.accessibilityActions).toEqual([
      { name: "star", label: "Αφαίρεση αστεριού" },
      { name: "moveUp", label: "Μετακίνηση πάνω" },
      { name: "moveDown", label: "Μετακίνηση κάτω" },
      { name: "delete", label: "Διαγραφή" },
    ]);
    act(() => body.props.onAccessibilityAction({ nativeEvent: { actionName: "moveUp" } }));
    expect(up).toHaveBeenCalledTimes(1);
    act(() => body.props.onAccessibilityAction({ nativeEvent: { actionName: "moveDown" } }));
    expect(down).toHaveBeenCalledTimes(1);
  });

  it("leaves out a move the row can't make", () => {
    const names = (body: ReturnType<typeof renderMove>) =>
      body.props.accessibilityActions.map((a: { name: string }) => a.name);
    expect(names(renderMove({ move: { down: jest.fn() } }))).toEqual([
      "star",
      "moveDown",
      "delete",
    ]);
    expect(names(renderMove({ move: { up: jest.fn() } }))).toEqual(["star", "moveUp", "delete"]);
    expect(names(renderMove())).toEqual(["star", "delete"]);
  });

  it("has no long press when a parent gesture owns it, and keeps the delete action", () => {
    const body = renderMove({ longPress: false });
    expect(body.props.onLongPress).toBeUndefined();
    expect(body.props.accessibilityActions.map((a: { name: string }) => a.name)).toContain(
      "delete",
    );
  });

  it("keeps the long press by default", () => {
    expect(typeof renderMove().props.onLongPress).toBe("function");
  });
});
