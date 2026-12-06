import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { Text } from "react-native";
import { ClarificationChips } from "../src/components/ClarificationChips";
import { PressableScale } from "../src/components/PressableScale";
import { colors } from "../src/config/theme";
import { duration } from "../src/config/motion";
import type { LiteralMatchCandidate } from "../src/types/agent";

let mockReducedMotion = false;
jest.mock("../src/lib/useReducedMotionPreference", () => ({
  useReducedMotionPreference: () => mockReducedMotion,
}));

const mockWithTiming = jest.fn((value: number, _config: unknown) => value);
const mockWithDelay = jest.fn((_delay: number, animation: number) => animation);
jest.mock("react-native-reanimated", () => ({
  ...jest.requireActual("react-native-reanimated"),
  __esModule: true,
  default: jest.requireActual("react-native-reanimated").default,
  withTiming: (value: number, config: unknown) => mockWithTiming(value, config),
  withDelay: (delay: number, animation: number) => mockWithDelay(delay, animation),
}));

function mkCandidate(overrides: Partial<LiteralMatchCandidate> = {}): LiteralMatchCandidate {
  return {
    noteId: "n1",
    date: "2026-01-01",
    summary: "κάτι σχετικό",
    field: "transcript",
    snippet: "abcHITxyz",
    matchOffset: 3,
    matchLength: 3,
    confidence: "whole_word",
    ...overrides,
  };
}

function flattenStyle(style: unknown): Record<string, unknown> {
  if (Array.isArray(style)) {
    return style.reduce((acc: Record<string, unknown>, s) => ({ ...acc, ...flattenStyle(s) }), {});
  }
  return style && typeof style === "object" ? (style as Record<string, unknown>) : {};
}

function resolveStyle(styleProp: unknown): Record<string, unknown> {
  return flattenStyle(
    typeof styleProp === "function"
      ? (styleProp as (s: { pressed: boolean }) => unknown)({ pressed: false })
      : styleProp,
  );
}

function renderChips(
  candidates: LiteralMatchCandidate[],
  handlers: Partial<{ onSelect: jest.Mock; onNone: jest.Mock; onRetry: jest.Mock }> = {},
) {
  const onSelect = handlers.onSelect ?? jest.fn();
  const onNone = handlers.onNone ?? jest.fn();
  const onRetry = handlers.onRetry ?? jest.fn();
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(
      React.createElement(ClarificationChips, { candidates, onSelect, onNone, onRetry }),
    );
  });
  return { renderer, onSelect, onNone, onRetry };
}

describe("ClarificationChips — highlight segmentation", () => {
  it("splits the snippet into separate before/highlight/after text runs at matchOffset/matchLength", () => {
    const { renderer } = renderChips([
      mkCandidate({ snippet: "abcHITxyz", matchOffset: 3, matchLength: 3 }),
    ]);

    const card = renderer.root.findByProps({ testID: "clarification-candidate-n1" });
    const texts = card.findAllByType(Text);

    // The highlighted span is its own Text node containing exactly the
    // matched substring — proves the split happens at matchOffset/matchLength,
    // not just that the full snippet text is present somewhere.
    const highlightNode = texts.find((t: any) => t.props.children === "HIT");
    expect(highlightNode).toBeDefined();

    // The surrounding text is NOT bundled into the highlighted run.
    expect(texts.some((t: any) => t.props.children === "abcHITxyz")).toBe(false);
  });

  it("keeps the highlighted run in the snippet's ink, with no colour of its own", () => {
    const { renderer } = renderChips([
      mkCandidate({ snippet: "abcHITxyz", matchOffset: 3, matchLength: 3 }),
    ]);
    const card = renderer.root.findByProps({ testID: "clarification-candidate-n1" });
    const highlightNode = card.findAllByType(Text).find((t: any) => t.props.children === "HIT")!;

    expect(resolveStyle(highlightNode.props.style).color).toBe(colors.text);
  });
});

describe("ClarificationChips — equal emphasis", () => {
  it("gives every candidate the same look: no dimming, no card, no accent border", () => {
    const { renderer } = renderChips([
      mkCandidate({ noteId: "n1", confidence: "whole_word" }),
      mkCandidate({ noteId: "n2", confidence: "word_prefix" }),
      mkCandidate({ noteId: "n3", confidence: "mid_word" }),
    ]);

    const rows = ["n1", "n2", "n3"].map((id) =>
      renderer.root.findByProps({ testID: `clarification-candidate-${id}` }),
    );
    for (const row of rows) {
      // The row, its scaled contents and every node inside it.
      const styles = [row, ...row.findAll((n: any) => n.props.style !== undefined)].map((n: any) =>
        resolveStyle(n.props.style),
      );
      for (const style of styles) {
        expect(style.opacity).toBeUndefined();
        expect(style.backgroundColor).toBeUndefined();
        expect(style.borderColor).toBeUndefined();
        expect(style.borderWidth).toBeUndefined();
      }
      // A hairline divider is the only edge.
      expect(resolveStyle(row.props.style).borderBottomColor).toBe(colors.border);
    }

    const snippetStyles = rows.map((row) => resolveStyle(row.findAllByType(Text)[0].props.style));
    for (const style of snippetStyles) {
      expect(style).toMatchObject({ color: colors.text, fontSize: 16, lineHeight: 24 });
    }
  });

  it("sets the match in Inter_600SemiBold, in the same ink as the snippet", () => {
    const { renderer } = renderChips([
      mkCandidate({ snippet: "abcHITxyz", matchOffset: 3, matchLength: 3 }),
    ]);
    const row = renderer.root.findByProps({ testID: "clarification-candidate-n1" });
    const match = row.findAllByType(Text).find((t: any) => t.props.children === "HIT")!;

    const style = resolveStyle(match.props.style);
    expect(style.fontFamily).toBe("Inter_600SemiBold");
    expect(style.color).toBe(colors.text);
    expect(style.fontWeight).toBeUndefined();
  });

  it("shows the date as a short Greek date, with the year only outside this year", () => {
    const thisYear = new Date().getFullYear();
    const { renderer } = renderChips([
      mkCandidate({ noteId: "n1", date: `${thisYear}-11-01`, summary: "Ψώνια" }),
      mkCandidate({ noteId: "n2", date: `${thisYear - 1}-03-05`, summary: "Γιατρός" }),
    ]);

    const metaOf = (id: string) =>
      renderer.root
        .findByProps({ testID: `clarification-candidate-${id}` })
        .findAllByType(Text)
        .map((t: any) => t.props.children)
        .find((c: unknown) => typeof c === "string" && c.includes(" · "));

    expect(metaOf("n1")).toBe("1 Νοε · Ψώνια");
    expect(metaOf("n2")).toBe(`5 Μαρ ${thisYear - 1} · Γιατρός`);
  });

  it("puts the meta line in muted 13/18", () => {
    const { renderer } = renderChips([mkCandidate({ summary: "Ψώνια" })]);
    const meta = renderer.root
      .findByProps({ testID: "clarification-candidate-n1" })
      .findAllByType(Text)
      .find((t: any) => typeof t.props.children === "string" && t.props.children.includes(" · "))!;
    expect(resolveStyle(meta.props.style)).toMatchObject({
      color: colors.textMuted,
      fontSize: 13,
      lineHeight: 18,
    });
  });
});

describe("ClarificationChips — accessibility", () => {
  it("makes each candidate a button labelled with its snippet and meta", () => {
    const thisYear = new Date().getFullYear();
    const { renderer } = renderChips([
      mkCandidate({ snippet: "πάρε γάλα", date: `${thisYear}-11-01`, summary: "Ψώνια" }),
    ]);
    const row = renderer.root.findByProps({ testID: "clarification-candidate-n1" });
    expect(row.props.accessibilityRole).toBe("button");
    expect(row.props.accessibilityLabel).toBe("πάρε γάλα, 1 Νοε · Ψώνια");
  });

  it.each([
    ["clarification-none", "Κανένα από αυτά"],
    ["clarification-retry", "Δοκίμασε αλλιώς"],
  ])(
    "makes %s a 32-high fill chip in ink2, with a 44 target and the button role",
    (testID, label) => {
      const { renderer } = renderChips([mkCandidate()]);
      const chip = renderer.root
        .findAllByType(PressableScale)
        .find((n) => n.props.testID === testID)!;

      expect(chip.props.accessibilityRole).toBe("button");
      expect(chip.props.accessibilityLabel).toBe(label);
      expect(resolveStyle(chip.props.style).minHeight).toBe(44);
      expect(resolveStyle(chip.props.contentStyle)).toMatchObject({
        minHeight: 32,
        backgroundColor: colors.fill,
        borderRadius: 16,
      });

      const text = chip.findAllByType(Text).find((t: any) => t.props.children === label)!;
      expect(resolveStyle(text.props.style)).toMatchObject({
        color: colors.textSecondary,
        fontSize: 13,
      });
    },
  );
});

describe("ClarificationChips — entry motion", () => {
  beforeEach(() => {
    mockReducedMotion = false;
    mockWithTiming.mockClear();
    mockWithDelay.mockClear();
  });

  it("fades the rows in on duration.medium, 100 apart", () => {
    renderChips([mkCandidate({ noteId: "n1" }), mkCandidate({ noteId: "n2" })]);
    expect(mockWithDelay.mock.calls.map(([delay]) => delay)).toEqual([0, 100]);
    expect(mockWithTiming).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ duration: duration.medium }),
    );
  });

  it("shows the rows at rest under reduced motion", () => {
    mockReducedMotion = true;
    renderChips([mkCandidate({ noteId: "n1" }), mkCandidate({ noteId: "n2" })]);
    expect(mockWithDelay).not.toHaveBeenCalled();
    expect(mockWithTiming).not.toHaveBeenCalled();
  });
});

describe("ClarificationChips — actions", () => {
  it("calls onSelect with the tapped candidate", () => {
    const candidate = mkCandidate({ noteId: "n1" });
    const { renderer, onSelect } = renderChips([candidate]);

    act(() => {
      renderer.root.findByProps({ testID: "clarification-candidate-n1" }).props.onPress();
    });

    expect(onSelect).toHaveBeenCalledWith(candidate);
  });

  it('calls onNone from the "Κανένα από αυτά" action', () => {
    const { renderer, onNone } = renderChips([mkCandidate()]);

    act(() => {
      renderer.root.findByProps({ testID: "clarification-none" }).props.onPress();
    });

    expect(onNone).toHaveBeenCalledTimes(1);
  });

  it('calls onRetry from the "Δοκίμασε αλλιώς" action', () => {
    const { renderer, onRetry } = renderChips([mkCandidate()]);

    act(() => {
      renderer.root.findByProps({ testID: "clarification-retry" }).props.onPress();
    });

    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
