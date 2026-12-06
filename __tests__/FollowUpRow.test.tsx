import * as React from "react";
import { StyleSheet, Text } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { FollowUpRow } from "../src/components/FollowUpRow";
import { PressableScale } from "../src/components/PressableScale";
import { colors, type } from "../src/config/theme";
import { noteTasks } from "../src/lib/noteTasks";
import type { ActionItem, Note } from "../src/types/note";

// The real icon loads its font asynchronously, outside act().
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

const NOW = new Date(2026, 10, 3, 10, 0); // Tuesday 3 November 2026

function mkItem(overrides: Partial<ActionItem> = {}): ActionItem {
  return { id: "a1", text: "Προσφορά στην Ελένη", due_date: "2026-11-06", ...overrides };
}

function taskFor(item: ActionItem) {
  const note: Note = {
    id: "n1",
    timestamp: 0,
    transcript: "",
    summary: "",
    people: [],
    topics: [],
    decisions: [],
    action_items: [item],
  };
  return noteTasks(note)[0];
}

// Record passes only onToggleCalendar: NoteCard's complete/delete props are unwired there.
function render(
  item: ActionItem = mkItem(),
  onToggleCalendar: (() => void) | undefined = jest.fn(),
) {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(
      React.createElement(FollowUpRow, { item, task: taskFor(item), now: NOW, onToggleCalendar }),
    );
  });
  return renderer;
}

function allText(renderer: ReactTestRenderer): string {
  return renderer.root
    .findAllByType(Text)
    .flatMap((node) => React.Children.toArray(node.props.children))
    .filter((child): child is string => typeof child === "string")
    .join("|");
}

function dateText(renderer: ReactTestRenderer) {
  return renderer.root.findByProps({ testID: "followup-date" }).props.children;
}

describe("FollowUpRow — TaskRow look (Record 5b)", () => {
  it("sets the task text in TaskRow's token and ink", () => {
    const renderer = render();
    const text = renderer.root
      .findAllByType(Text)
      .find((n) => n.props.children === "Προσφορά στην Ελένη");
    expect(StyleSheet.flatten(text!.props.style)).toMatchObject({
      fontFamily: type.task.fontFamily,
      fontSize: type.task.fontSize,
      lineHeight: type.task.lineHeight,
      color: colors.text,
    });
  });

  it("shows Home's short date, never the raw ISO date", () => {
    const renderer = render();
    expect(dateText(renderer)).toBe("6 Νοε");
    expect(allText(renderer)).not.toContain("2026-11-06");
  });

  it("uses TaskRow's relative labels and adds the year only outside the current one", () => {
    expect(dateText(render(mkItem({ due_date: "2026-11-04" })))).toBe("Αύριο");
    expect(dateText(render(mkItem({ due_date: "2026-11-03" })))).toBe("Σήμερα");
    expect(dateText(render(mkItem({ due_date: "2027-01-05" })))).toBe("5 Ιαν 2027");
  });

  it("shows the time after the date for a timed task", () => {
    const renderer = render(mkItem({ due_date: "2026-11-04", due_time: "10:00", all_day: false }));
    expect(allText(renderer)).toContain("10:00");
  });

  it("sets the meta line in the 13/18 meta token and textMuted, as TaskRow does", () => {
    const renderer = render();
    const meta = renderer.root.findByProps({ testID: "followup-date" }).parent!;
    expect(StyleSheet.flatten(meta.props.style)).toMatchObject({
      fontSize: 13,
      lineHeight: 18,
      color: colors.textMuted,
    });
  });

  it("colours an overdue date and dots a due-today one, as TaskRow does", () => {
    const overdue = render(mkItem({ due_date: "2026-11-01" }));
    const date = overdue.root.findByProps({ testID: "followup-date" });
    expect(StyleSheet.flatten(date.props.style)?.color).toBe(colors.overdue);

    const today = render(mkItem({ due_date: "2026-11-03" }));
    expect(today.root.findAllByProps({ testID: "followup-today-dot" }).length).toBeGreaterThan(0);
    expect(render().root.findAllByProps({ testID: "followup-today-dot" })).toHaveLength(0);
  });

  it("reads «Προσθήκη στο ημερολόγιο» off the calendar and «Στο ημερολόγιο» on it", () => {
    expect(allText(render())).toContain("Προσθήκη στο ημερολόγιο");
    const on = render(mkItem({ calendar_event_id: "ev1" }));
    expect(allText(on)).toContain("Στο ημερολόγιο");
    expect(allText(on)).not.toContain("Προσθήκη");
  });

  it("draws the chip as a fill chip in the chip type, with no ✓ glyph", () => {
    for (const item of [mkItem(), mkItem({ calendar_event_id: "ev1" })]) {
      const renderer = render(item);
      expect(allText(renderer)).not.toContain("✓");
      const chip = renderer.root.findByProps({ testID: "followup-calendar" });
      const ground = StyleSheet.flatten(chip.props.contentStyle);
      expect(ground.backgroundColor).toBe(colors.fill);
      const label = chip.findByType(Text);
      expect(StyleSheet.flatten(label.props.style)).toMatchObject({
        fontFamily: type.chip.fontFamily,
        color: colors.textSecondary,
      });
    }
  });

  it("calls onToggleCalendar when the chip is tapped", () => {
    const onToggle = jest.fn();
    const renderer = render(mkItem(), onToggle);
    act(() => {
      renderer.root.findByProps({ testID: "followup-calendar" }).props.onPress();
    });
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("renders no checkbox and no long-press with Record's props", () => {
    const renderer = render();
    // The only press target is the calendar chip: no checkbox beside the text.
    const pressTargets = renderer.root.findAll(
      (node) => typeof node.type !== "string" && typeof node.props.onPress === "function",
      { deep: false },
    );
    expect(pressTargets.map((node) => node.props.testID)).toEqual(["followup-calendar"]);
    expect(
      renderer.root.findAll((node) => typeof node.props.onLongPress === "function"),
    ).toHaveLength(0);
    // Nothing is drawn beside the text: the row's only child is the text column.
    const row = renderer.root.findAll(
      (node) =>
        typeof node.type === "string" &&
        StyleSheet.flatten(node.props.style)?.flexDirection === "row",
    )[0];
    // Pressable's test-only PressabilityDebugView is not drawn.
    const drawn = row.children.filter(
      (child) =>
        typeof child !== "string" &&
        (child.type as { name?: string }).name !== "PressabilityDebugView",
    ) as (typeof row)[];
    expect(drawn).toHaveLength(1);
    expect(drawn[0].findAllByType(Text)[0].props.children).toBe("Προσφορά στην Ελένη");
  });

  it("shows no chip without a due date", () => {
    const renderer = render(mkItem({ due_date: null }));
    expect(renderer.root.findAllByProps({ testID: "followup-calendar" })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ testID: "followup-date" })).toHaveLength(0);
  });
});

describe("FollowUpRow — accessibility and press feedback (Record 5c)", () => {
  function chipOf(renderer: ReactTestRenderer) {
    return renderer.root.findAll(
      (n) => n.type === PressableScale && n.props.testID === "followup-calendar",
    )[0];
  }

  it("puts the chip on PressableScale as a button labelled with its text, then the task", () => {
    const off = chipOf(render());
    expect(off.props.accessibilityRole).toBe("button");
    expect(off.props.accessibilityLabel).toBe("Προσθήκη στο ημερολόγιο, Προσφορά στην Ελένη");
    expect(off.props.accessibilityState).toEqual({ selected: false });

    const on = chipOf(render(mkItem({ calendar_event_id: "ev1" })));
    expect(on.props.accessibilityLabel).toBe("Στο ημερολόγιο, Προσφορά στην Ελένη");
    expect(on.props.accessibilityState).toEqual({ selected: true });
  });

  it("stretches the 32 chip to a 44pt target", () => {
    const chip = chipOf(render());
    expect(StyleSheet.flatten(chip.props.contentStyle).minHeight).toBe(32);
    expect(32 + 2 * chip.props.hitSlop).toBe(44);
  });

  it("is not one VoiceOver element: the row's container is not accessible", () => {
    const renderer = render();
    const row = renderer.root.findAll(
      (n) => typeof n.type !== "string" && "onLongPress" in n.props,
      { deep: false },
    )[0];
    expect(row.props.accessible).toBe(false);
  });

  it("draws the open ring in checkRing, matching TaskCheckbox", () => {
    const item = mkItem();
    const onComplete = jest.fn();
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        React.createElement(FollowUpRow, { item, task: taskFor(item), now: NOW, onComplete }),
      );
    });
    const [ring] = renderer.root.findAll(
      (node) => node.props.onPress === onComplete && node.props.style,
    );
    expect(StyleSheet.flatten(ring.props.style).borderColor).toBe(colors.checkRing);
  });
});
