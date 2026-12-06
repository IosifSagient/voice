import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { Text, View } from "react-native";
import { ChatBubble } from "../src/components/ChatBubble";
import { colors } from "../src/config/theme";
import { duration } from "../src/config/motion";

let mockReducedMotion = false;
jest.mock("../src/lib/useReducedMotionPreference", () => ({
  useReducedMotionPreference: () => mockReducedMotion,
}));

const mockWithTiming = jest.fn((value: number, _config: unknown) => value);
jest.mock("react-native-reanimated", () => ({
  ...jest.requireActual("react-native-reanimated"),
  __esModule: true,
  default: jest.requireActual("react-native-reanimated").default,
  withTiming: (value: number, config: unknown) => mockWithTiming(value, config),
}));

beforeEach(() => {
  mockReducedMotion = false;
  mockWithTiming.mockClear();
});

function renderBubble(
  role: "user" | "assistant",
  content: string,
  onLongPress?: (text: string) => void,
) {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(React.createElement(ChatBubble, { role, content, onLongPress }));
  });
  return renderer;
}

function flattenStyle(style: unknown): Record<string, unknown> {
  if (Array.isArray(style)) {
    return style.reduce((acc: Record<string, unknown>, s) => ({ ...acc, ...flattenStyle(s) }), {});
  }
  return style && typeof style === "object" ? (style as Record<string, unknown>) : {};
}

// Every rendered Text node's own (string) children, concatenated — used to
// assert on the fully-rendered output regardless of how markdown-display
// splits a message across nested Text/textgroup/paragraph nodes.
function renderedText(renderer: ReactTestRenderer): string {
  return renderer.root
    .findAllByType(Text)
    .map((t: any) => (typeof t.props.children === "string" ? t.props.children : ""))
    .join("");
}

describe("ChatBubble", () => {
  it("renders a user message", () => {
    const renderer = renderBubble("user", "Γεια σου");
    const texts = renderer.root.findAllByType(Text);
    expect(texts.some((t: any) => t.props.children === "Γεια σου")).toBe(true);
  });

  it("renders an assistant message", () => {
    const renderer = renderBubble("assistant", "Πώς μπορώ να βοηθήσω;");
    const texts = renderer.root.findAllByType(Text);
    expect(texts.some((t: any) => t.props.children === "Πώς μπορώ να βοηθήσω;")).toBe(true);
  });

  it("long-press invokes onLongPress with the user message content", () => {
    const onLongPress = jest.fn();
    const renderer = renderBubble("user", "Γεια σου", onLongPress);

    act(() => {
      renderer.root.findByProps({ testID: "chat-bubble-pressable" }).props.onLongPress();
    });

    expect(onLongPress).toHaveBeenCalledWith("Γεια σου");
  });

  it("long-press invokes onLongPress with the assistant message content", () => {
    const onLongPress = jest.fn();
    const renderer = renderBubble("assistant", "Πώς μπορώ να βοηθήσω;", onLongPress);

    act(() => {
      renderer.root.findByProps({ testID: "chat-bubble-pressable" }).props.onLongPress();
    });

    expect(onLongPress).toHaveBeenCalledWith("Πώς μπορώ να βοηθήσω;");
  });

  it("renders assistant **bold**/- list markdown as formatted output, with no literal ** or leading -", () => {
    // Real block-level list syntax (marker at the start of its own line) —
    // "- a - b" inline on one line is not list syntax under CommonMark and
    // would just render as literal dashes, which is not what this asserts.
    const renderer = renderBubble("assistant", "**Άννα** mentioned:\n- γάλα\n- ψωμί");

    const all = renderedText(renderer);
    expect(all).not.toContain("**");
    expect(all).not.toMatch(/^-\s|\n-\s/);
    expect(all).toContain("Άννα");
    expect(all).toContain("γάλα");
    expect(all).toContain("ψωμί");
  });

  it("renders assistant bold text with the named-weight font family and no fontWeight override", () => {
    const renderer = renderBubble("assistant", "**Άννα**");
    const boldNode = renderer.root
      .findAllByType(Text)
      .find((t: any) => t.props.children === "Άννα");
    expect(boldNode).toBeTruthy();

    const style = flattenStyle(boldNode!.props.style);
    expect(style.fontFamily).toBe("Inter_600SemiBold");
    expect(style.fontWeight).toBeUndefined();
  });

  it("puts the user message on a flat fill ground with ink body text", () => {
    const renderer = renderBubble("user", "Γεια σου");
    const grounds = renderer.root
      .findAllByType(View)
      .map((v: any) => flattenStyle(v.props.style))
      .filter((s) => s.backgroundColor !== undefined);
    expect(grounds).toHaveLength(1);
    expect(grounds[0]).toMatchObject({ backgroundColor: colors.fill, borderRadius: 16 });
    expect(grounds[0].shadowOpacity).toBeUndefined();

    const text = renderer.root
      .findAllByType(Text)
      .find((t: any) => t.props.children === "Γεια σου")!;
    expect(flattenStyle(text.props.style)).toMatchObject({
      color: colors.text,
      fontSize: 16,
      lineHeight: 24,
    });
  });

  it("gives the assistant reply no ground, with ink body text", () => {
    const renderer = renderBubble("assistant", "Πώς μπορώ να βοηθήσω;");
    const grounds = renderer.root
      .findAllByType(View)
      .map((v: any) => flattenStyle(v.props.style))
      .filter((s) => s.backgroundColor !== undefined || s.shadowOpacity !== undefined);
    expect(grounds).toHaveLength(0);

    const text = renderer.root
      .findAllByType(Text)
      .find((t: any) => flattenStyle(t.props.style).fontSize !== undefined)!;
    expect(flattenStyle(text.props.style)).toMatchObject({
      color: colors.text,
      fontSize: 16,
      lineHeight: 24,
    });
  });

  it("does not parse markdown in a user message — literal * and ** stay literal", () => {
    const renderer = renderBubble("user", "buy milk * bread **now**");
    const texts = renderer.root.findAllByType(Text);
    expect(texts.some((t: any) => t.props.children === "buy milk * bread **now**")).toBe(true);
  });
});

describe("ChatBubble — accessibility", () => {
  it("reads a user message as «Εσύ: …»", () => {
    const renderer = renderBubble("user", "Τι έχω αύριο;");
    const pressable = renderer.root.findByProps({ testID: "chat-bubble-pressable" });
    expect(pressable.props.accessible).toBe(true);
    expect(pressable.props.accessibilityLabel).toBe("Εσύ: Τι έχω αύριο;");
  });

  it("reads a reply as «Απάντηση: …» with its Markdown stripped", () => {
    const renderer = renderBubble(
      "assistant",
      "**Αύριο:**\n- γιατρός στις 10:00\n- [Άννα](https://x.y)",
    );
    const pressable = renderer.root.findByProps({ testID: "chat-bubble-pressable" });
    expect(pressable.props.accessibilityLabel).toBe("Απάντηση: Αύριο:\nγιατρός στις 10:00\nΆννα");
  });

  it("offers «Αντιγραφή», which copies like long-press", () => {
    const onLongPress = jest.fn();
    const renderer = renderBubble("assistant", "**Άννα**", onLongPress);
    const pressable = renderer.root.findByProps({ testID: "chat-bubble-pressable" });

    expect(pressable.props.accessibilityActions).toEqual([{ name: "copy", label: "Αντιγραφή" }]);
    act(() => {
      pressable.props.onAccessibilityAction({ nativeEvent: { actionName: "copy" } });
    });
    expect(onLongPress).toHaveBeenCalledWith("**Άννα**");

    act(() => {
      pressable.props.onAccessibilityAction({ nativeEvent: { actionName: "activate" } });
    });
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });
});

describe("ChatBubble — appear", () => {
  function renderNew(props: { animateIn?: boolean; onAppear?: () => void }) {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        React.createElement(ChatBubble, { role: "user", content: "Γεια", ...props }),
      );
    });
    return renderer;
  }

  it("slides a new message in on duration.slow and reports it appeared", () => {
    const onAppear = jest.fn();
    renderNew({ animateIn: true, onAppear });
    expect(mockWithTiming).toHaveBeenCalledTimes(1);
    expect(mockWithTiming).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ duration: duration.slow }),
    );
    expect(onAppear).toHaveBeenCalledTimes(1);
  });

  it("shows a new message at rest under reduced motion, still reporting it appeared", () => {
    mockReducedMotion = true;
    const onAppear = jest.fn();
    renderNew({ animateIn: true, onAppear });
    expect(mockWithTiming).not.toHaveBeenCalled();
    expect(onAppear).toHaveBeenCalledTimes(1);
  });

  it("shows a remounted or already-present message at rest", () => {
    const onAppear = jest.fn();
    renderNew({ animateIn: false, onAppear });
    expect(mockWithTiming).not.toHaveBeenCalled();
    expect(onAppear).not.toHaveBeenCalled();
  });

  it("does not replay when a re-render changes animateIn", () => {
    const renderer = renderNew({ animateIn: false });
    act(() => {
      renderer.update(
        React.createElement(ChatBubble, { role: "user", content: "Γεια", animateIn: true }),
      );
    });
    expect(mockWithTiming).not.toHaveBeenCalled();
  });
});
