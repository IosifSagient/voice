import * as React from "react";
import { StyleSheet, Text } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { NoteCard } from "../src/components/NoteCard";
import { FollowUpRow } from "../src/components/FollowUpRow";
import { PressableScale } from "../src/components/PressableScale";
import { colors, radii, type } from "../src/config/theme";
import type { Note } from "../src/types/note";

// The real icon loads its font asynchronously, outside act().
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

const NOW = new Date(2026, 10, 3, 10, 0); // Tuesday 3 November 2026

function mkNote(overrides: Partial<Note> = {}): Note {
  return {
    id: "n1",
    timestamp: 0,
    transcript: "Να πάρω τον Νίκο τηλέφωνο αύριο.",
    summary: "Τηλέφωνο στον Νίκο.",
    people: ["Νίκος"],
    topics: [],
    decisions: [],
    action_items: [
      {
        id: "a1",
        text: "Τηλέφωνο στον Νίκο",
        due_date: "2026-11-04",
        due_time: "10:00",
        all_day: false,
      },
      { id: "a2", text: "Προσφορά στην Ελένη", due_date: "2026-11-06" },
    ],
    ...overrides,
  };
}

function render(note: Note = mkNote()) {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(
      React.createElement(NoteCard, { note, now: NOW, onToggleCalendar: jest.fn() }),
    );
  });
  return renderer;
}

function textNode(renderer: ReactTestRenderer, value: string) {
  return renderer.root.findAllByType(Text).find((node) => node.props.children === value);
}

function pressTextOwner(renderer: ReactTestRenderer, value: string) {
  let node = textNode(renderer, value)!.parent;
  while (node && typeof node.props.onPress !== "function") node = node.parent;
  act(() => {
    node!.props.onPress();
  });
}

describe("NoteCard — B2 result panel (Record 5b)", () => {
  it("is a bgCard panel with the radius-16 card token and no shadow", () => {
    const card = StyleSheet.flatten(render().root.findByProps({ testID: "note-card" }).props.style);

    expect(card.backgroundColor).toBe(colors.bgCard);
    expect(card.borderRadius).toBe(radii.card);
    expect(card.borderRadius).toBe(16);
    expect(card.shadowColor).toBeUndefined();
    expect(card.shadowOpacity).toBeUndefined();
    expect(card.elevation).toBeUndefined();
  });

  it("sets the summary in body 16/24 and ink", () => {
    const summary = textNode(render(), "Τηλέφωνο στον Νίκο.");
    expect(StyleSheet.flatten(summary!.props.style)).toMatchObject({
      fontFamily: type.homeBody.fontFamily,
      fontSize: 16,
      lineHeight: 24,
      color: colors.text,
    });
  });

  it("labels the tasks «Εργασίες» in sentence case, never «Ενέργειες» or uppercase", () => {
    const renderer = render();
    const label = textNode(renderer, "Εργασίες");

    expect(label).toBeDefined();
    const style = StyleSheet.flatten(label!.props.style);
    expect(style.textTransform).toBeUndefined();
    expect(style.letterSpacing).toBeUndefined();
    expect(style.color).toBe(colors.textSecondary);
    expect(textNode(renderer, "Ενέργειες")).toBeUndefined();
  });

  it("renders a row per task with a hairline divider only between rows", () => {
    const renderer = render();

    expect(renderer.root.findAllByType(FollowUpRow)).toHaveLength(2);
    const dividers = renderer.root.findAll(
      (node) =>
        typeof node.type === "string" &&
        StyleSheet.flatten(node.props.style)?.height === StyleSheet.hairlineWidth &&
        StyleSheet.flatten(node.props.style)?.marginTop === undefined,
    );
    expect(dividers).toHaveLength(1);
    expect(StyleSheet.flatten(dividers[0].props.style).backgroundColor).toBe(colors.border);
  });

  it("toggles the transcript open and closed", () => {
    const renderer = render();
    const transcript = "Να πάρω τον Νίκο τηλέφωνο αύριο.";

    expect(textNode(renderer, transcript)).toBeUndefined();
    pressTextOwner(renderer, "Εμφάνιση απομαγνητοφώνησης");
    expect(textNode(renderer, transcript)).toBeDefined();

    pressTextOwner(renderer, "Απόκρυψη απομαγνητοφώνησης");
    expect(textNode(renderer, transcript)).toBeUndefined();
  });

  it("sets the transcript toggle without glyphs, in textSecondary", () => {
    const toggle = textNode(render(), "Εμφάνιση απομαγνητοφώνησης");
    expect(StyleSheet.flatten(toggle!.props.style)).toMatchObject({
      fontFamily: type.button.fontFamily,
      color: colors.textSecondary,
    });
  });
});

describe("NoteCard — accessibility and press feedback (Record 5c)", () => {
  function renderOpen(onOpen = jest.fn()) {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        React.createElement(NoteCard, {
          note: mkNote(),
          now: NOW,
          onToggleCalendar: jest.fn(),
          onOpen,
        }),
      );
    });
    return { renderer, onOpen };
  }

  function hostOpen(renderer: ReactTestRenderer) {
    return renderer.root.findAll(
      (n) => typeof n.type === "string" && n.props.testID === "note-card-open",
    )[0];
  }

  it("makes the summary area the open-note button, «Άνοιγμα σημείωσης» plus the summary", () => {
    const { renderer, onOpen } = renderOpen();
    const open = hostOpen(renderer);

    expect(open.props.accessible).toBe(true);
    expect(open.props.accessibilityRole).toBe("button");
    expect(open.props.accessibilityLabel).toBe("Άνοιγμα σημείωσης, Τηλέφωνο στον Νίκο.");
    act(() => {
      open.props.onAccessibilityAction({ nativeEvent: { actionName: "activate" } });
    });
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("keeps the chips and the transcript toggle outside the open-note element", () => {
    const { renderer } = renderOpen();
    const open = hostOpen(renderer);

    expect(open.findAll((n) => n.props.testID === "followup-calendar")).toHaveLength(0);
    expect(open.findAll((n) => n.props.testID === "note-card-transcript-toggle")).toHaveLength(0);
    const chips = renderer.root.findAll(
      (n) => n.type === PressableScale && n.props.testID === "followup-calendar",
    );
    expect(chips).toHaveLength(2);
    for (const chip of chips) expect(chip.props.accessibilityRole).toBe("button");
  });

  it("puts the transcript toggle on PressableScale with its expanded state and a 44pt target", () => {
    const renderer = render();
    const toggle = () =>
      renderer.root.findAll(
        (n) => n.type === PressableScale && n.props.testID === "note-card-transcript-toggle",
      )[0];

    expect(toggle().props.accessibilityRole).toBe("button");
    expect(toggle().props.accessibilityState).toEqual({ expanded: false });
    expect(StyleSheet.flatten(toggle().props.style).minHeight).toBe(44);
    act(() => {
      toggle().props.onPress();
    });
    expect(toggle().props.accessibilityState).toEqual({ expanded: true });
  });

  it("caps the transcript toggle's text at 1.3 and leaves the summary unlimited", () => {
    const renderer = render();
    expect(textNode(renderer, "Εμφάνιση απομαγνητοφώνησης")!.props.maxFontSizeMultiplier).toBe(1.3);
    expect(textNode(renderer, "Τηλέφωνο στον Νίκο.")!.props.maxFontSizeMultiplier).toBeUndefined();
  });
});
