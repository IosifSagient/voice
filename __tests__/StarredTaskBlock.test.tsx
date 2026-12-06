import * as React from "react";
import { Alert } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { State } from "react-native-gesture-handler";
import { fireGestureHandler, getByGestureTestId } from "react-native-gesture-handler/jest-utils";
import { HomeSectionLabel } from "../src/components/HomeSectionLabel";
import { StarredTaskBlock } from "../src/components/StarredTaskBlock";
import type { TaskWithContext } from "../src/types/tasks";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

// Reduced motion keeps the drop free of timing animations, so the drop
// callback runs straight from the gesture's end.
jest.mock("../src/lib/useReducedMotionPreference", () => ({
  useReducedMotionPreference: () => true,
}));

const NOW = new Date(2026, 10, 3, 10, 0);

function mkTask(id: string): TaskWithContext {
  return {
    id,
    noteId: `note-${id}`,
    text: `Task ${id}`,
    dueDate: null,
    dueTime: null,
    allDay: true,
    status: "open",
    calendarEventId: null,
    notificationId: null,
    createdAt: 0,
    starred: true,
    sortOrder: null,
    noteSummary: "",
    notePeople: [],
  };
}

const TASKS = [mkTask("a"), mkTask("b"), mkTask("c")];

function renderBlock(tasks = TASKS) {
  const props = {
    tasks,
    now: NOW,
    phaseOf: () => "idle" as const,
    onOpen: jest.fn(),
    onToggle: jest.fn(),
    onDelete: jest.fn(),
    onStar: jest.fn(),
    onReorder: jest.fn(),
    onLift: jest.fn(),
    onDragActiveChange: jest.fn(),
  };
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(React.createElement(StarredTaskBlock, props));
  });
  // Every row measures 50pt high.
  for (const row of renderer.root.findAllByProps({ testID: "starred-row" })) {
    if (typeof row.props.onLayout === "function") {
      act(() => row.props.onLayout({ nativeEvent: { layout: { height: 50 } } }));
    }
  }
  return { renderer, props };
}

// The gesture's runOnJS calls land asynchronously under Jest, so wait for them.
const drag = (id: string, events: object[]) =>
  act(async () => {
    fireGestureHandler(getByGestureTestId(`starred-drag-${id}`), events);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
});
afterEach(() => alertSpy.mockRestore());

describe("StarredTaskBlock", () => {
  it("renders the «Με αστέρι» label and a row per task, and nothing for no tasks", () => {
    const { renderer } = renderBlock();
    expect(renderer.root.findByType(HomeSectionLabel).props).toEqual({
      title: "Με αστέρι",
      tone: "default",
    });
    expect(renderer.toJSON()).not.toBeNull();
    expect(renderBlock([]).renderer.toJSON()).toBeNull();
  });

  it("a lift and a move past the next row's middle reorders the block", async () => {
    const { props } = renderBlock();
    await drag("a", [
      { state: State.BEGAN, translationY: 0 },
      { state: State.ACTIVE, translationY: 0 },
      { translationY: 60 },
      { state: State.END, translationY: 60 },
    ]);
    expect(props.onLift).toHaveBeenCalledTimes(1);
    expect(props.onDragActiveChange.mock.calls).toEqual([[true], [false]]);
    expect(props.onReorder).toHaveBeenCalledWith(["a", "b", "c"], 0, 1);
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it("a move that crosses no neighbour's middle writes nothing", async () => {
    const { props } = renderBlock();
    await drag("b", [
      { state: State.BEGAN, translationY: 0 },
      { state: State.ACTIVE, translationY: 0 },
      { state: State.END, translationY: 20 },
    ]);
    expect(props.onReorder).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it("a lift released in place asks «Διαγραφή εργασίας;», and Διαγραφή deletes the task", async () => {
    const { props } = renderBlock();
    await drag("c", [
      { state: State.BEGAN, translationY: 0 },
      { state: State.ACTIVE, translationY: 0 },
      { state: State.END, translationX: 3, translationY: 4 },
    ]);
    expect(props.onReorder).not.toHaveBeenCalled();
    expect(alertSpy.mock.calls[0][0]).toBe("Διαγραφή εργασίας;");
    const buttons = alertSpy.mock.calls[0][2] as { style?: string; onPress?: () => void }[];
    act(() => buttons.find((b) => b.style === "destructive")!.onPress!());
    expect(props.onDelete).toHaveBeenCalledWith(TASKS[2]);
    expect(props.onDragActiveChange.mock.calls).toEqual([[true], [false]]);
  });

  it("a cancelled drag ends without a write or a confirmation", async () => {
    const { props } = renderBlock();
    await drag("a", [
      { state: State.BEGAN, translationY: 0 },
      { state: State.ACTIVE, translationY: 0 },
      { state: State.CANCELLED, translationY: 80 },
    ]);
    expect(props.onReorder).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
    expect(props.onDragActiveChange.mock.calls).toEqual([[true], [false]]);
  });
});
