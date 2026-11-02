import * as React from "react";
import { ScrollView, StyleSheet, Text } from "react-native";
import { StatusBar } from "expo-status-bar";
import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";
import { LockScreen } from "../src/screens/LockScreen";
import { ActionButton } from "../src/components/ActionButton";
import { colors } from "../src/config/theme";

jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }),
}));

function textOf(node: ReactTestInstance | string): string {
  if (typeof node === "string") return node;
  return node.children.map(textOf).join("");
}

function render(onUnlock = jest.fn()) {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(React.createElement(LockScreen, { onUnlock }));
  });
  const root = renderer.root;
  const texts = () => root.findAllByType(Text).map(textOf);
  const textNode = (content: string) => {
    const found = root.findAllByType(Text).find((node) => textOf(node) === content);
    if (!found) throw new Error(`no text ${content}`);
    return found;
  };
  return { root, onUnlock, texts, textNode, button: () => root.findByType(ActionButton) };
}

describe("LockScreen", () => {
  it("titles the screen «Ask Lisa» in Literata and paper, as a one-line header", () => {
    const title = render().textNode("Ask Lisa");
    expect(title.props.accessibilityRole).toBe("header");
    expect(title.props.numberOfLines).toBe(1);
    expect(title.props.maxFontSizeMultiplier).toBe(1.2);
    expect(StyleSheet.flatten(title.props.style)).toMatchObject({
      fontFamily: "Literata_400Regular",
      fontSize: 28,
      color: colors.inverseText,
    });
  });

  it("says why in homeBody and inverseMuted", () => {
    const subtitle = render().textNode("Η εφαρμογή είναι κλειδωμένη.");
    expect(StyleSheet.flatten(subtitle.props.style)).toMatchObject({
      fontFamily: "Inter_400Regular",
      fontSize: 16,
      color: colors.inverseMuted,
    });
  });

  it("has no lock icon", () => {
    const { Ionicons } = require("@expo/vector-icons");
    expect(render().root.findAllByType(Ionicons)).toHaveLength(0);
  });

  it("unlocks with an inverse primary «Ξεκλείδωμα» button, once per press", () => {
    const { button, onUnlock } = render();
    expect(button().props).toMatchObject({
      variant: "inversePrimary",
      label: "Ξεκλείδωμα",
    });
    expect(onUnlock).not.toHaveBeenCalled();
    act(() => button().props.onPress());
    expect(onUnlock).toHaveBeenCalledTimes(1);
  });

  it("is the only button", () => {
    expect(render().root.findAllByType(ActionButton)).toHaveLength(1);
  });

  it("has a light status bar on an ink ground", () => {
    const { root } = render();
    expect(root.findByType(StatusBar).props.style).toBe("light");
    const ground = root.findAll(
      (node) => StyleSheet.flatten(node.props.style)?.backgroundColor === colors.inverseBg,
    );
    expect(ground.length).toBeGreaterThan(0);
  });

  it("scrolls, centred while it fits, inside the 24 gutter and the safe-area insets", () => {
    const scroll = render().root.findByType(ScrollView);
    expect(StyleSheet.flatten(scroll.props.contentContainerStyle)).toMatchObject({
      flexGrow: 1,
      justifyContent: "center",
      paddingHorizontal: 24,
      paddingTop: 59 + 24,
      paddingBottom: 34 + 24,
    });
  });

  it("uses Ask Lisa and the informal singular: no VoiceNote, no formal forms", () => {
    const all = render().texts().join(" | ");
    expect(all).not.toMatch(/VoiceNote/i);
    expect(all).not.toMatch(/Ξεκλειδώστε|Χρησιμοποιήστε/);
  });
});
