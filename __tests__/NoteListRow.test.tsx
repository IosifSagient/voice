import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { NoteListRow } from "../src/components/NoteListRow";
import type { Note } from "../src/types/note";

// Built from local components, so this holds in any timezone.
const NOW = new Date(2026, 10, 3, 10, 0); // Tuesday 3 November 2026

function mkNote(overrides: Partial<Note> = {}): Note {
  return {
    id: "n1",
    timestamp: new Date(2026, 10, 3, 9, 5).getTime(),
    summary: "Συνάντηση με τη Μαρία",
    people: [],
    topics: [],
    decisions: [],
    action_items: [],
    transcript: "",
    openActionCount: 2,
    ...overrides,
  };
}

function render(overrides: Partial<Note> = {}) {
  const handlers = {
    onPress: jest.fn(),
    onLongPress: jest.fn(),
    onCopy: jest.fn(),
    onShare: jest.fn(),
    onDelete: jest.fn(),
  };
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(
      React.createElement(NoteListRow, {
        note: mkNote(overrides),
        entryDelay: null,
        entryToken: 0,
        now: NOW,
        ...handlers,
      }),
    );
  });
  const row = renderer.root.findByProps({ testID: "notes-list-row" });
  return { row, handlers };
}

describe("NoteListRow — accessibility label", () => {
  it("reads the summary, then the meta line", () => {
    const { row } = render();
    expect(row.props.accessibilityRole).toBe("button");
    expect(row.props.accessibilityLabel).toBe("Συνάντηση με τη Μαρία, 09:05 · 2 εργασίες");
  });

  it("reads the summary alone, with no separator, when the meta line is empty", () => {
    const { row } = render({ timestamp: NaN, openActionCount: 0 });
    expect(row.props.accessibilityLabel).toBe("Συνάντηση με τη Μαρία");
  });
});

describe("NoteListRow — accessibility actions", () => {
  it("offers Αντιγραφή, Κοινοποίηση and Διαγραφή", () => {
    const { row } = render();
    expect(row.props.accessibilityActions.map((a: { label: string }) => a.label)).toEqual([
      "Αντιγραφή",
      "Κοινοποίηση",
      "Διαγραφή",
    ]);
  });

  it.each<[string, "onCopy" | "onShare" | "onDelete"]>([
    ["copy", "onCopy"],
    ["share", "onShare"],
    ["delete", "onDelete"],
  ])("the %s action calls %s and nothing else", (actionName, handler) => {
    const { row, handlers } = render();
    act(() => {
      row.props.onAccessibilityAction({ nativeEvent: { actionName } });
    });
    expect(handlers[handler]).toHaveBeenCalledTimes(1);
    const others = (["onCopy", "onShare", "onDelete", "onPress", "onLongPress"] as const).filter(
      (name) => name !== handler,
    );
    others.forEach((name) => expect(handlers[name]).not.toHaveBeenCalled());
  });
});

describe("NoteListRow — press", () => {
  it("tapping calls onPress, which opens the note", () => {
    const { row, handlers } = render();
    act(() => {
      row.props.onPress();
    });
    expect(handlers.onPress).toHaveBeenCalledTimes(1);
  });

  it("keeps the long-press handler on the notes-list-row element", () => {
    const { row, handlers } = render();
    act(() => {
      row.props.onLongPress();
    });
    expect(handlers.onLongPress).toHaveBeenCalledTimes(1);
  });
});
