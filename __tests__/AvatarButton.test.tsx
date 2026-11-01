import * as React from "react";
import { StyleSheet, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { AvatarButton } from "../src/components/AvatarButton";
import { PressableScale } from "../src/components/PressableScale";
import { colors } from "../src/config/theme";

// The real icon loads its font asynchronously, outside act().
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

function render(initial: string | null, onPress = jest.fn()) {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(React.createElement(AvatarButton, { initial, onPress }));
  });
  return { root: renderer.root, onPress };
}

describe("AvatarButton", () => {
  it("exposes the Greek label and button role", () => {
    const button = render("I").root.findByType(PressableScale);
    expect(button.props.accessibilityLabel).toBe("Ρυθμίσεις");
    expect(button.props.accessibilityRole).toBe("button");
  });

  it("is a 44pt fill circle", () => {
    const button = render("I").root.findByType(PressableScale);
    expect(StyleSheet.flatten(button.props.contentStyle)).toMatchObject({
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.fill,
    });
  });

  it("shows the initial in the title style and ink, with no icon", () => {
    const { root } = render("I");
    const text = root.findByType(Text);
    expect(text.props.children).toBe("I");
    expect(text.props.maxFontSizeMultiplier).toBe(1.3);
    expect(StyleSheet.flatten(text.props.style)).toMatchObject({
      fontFamily: "Inter_600SemiBold",
      fontSize: 17,
      lineHeight: 22,
      color: colors.text,
    });
    expect(root.findAllByType(Ionicons)).toHaveLength(0);
  });

  it("falls back to person-outline in ink with no initial", () => {
    const { root } = render(null);
    expect(root.findAllByType(Text)).toHaveLength(0);
    const icon = root.findByType(Ionicons);
    expect(icon.props.name).toBe("person-outline");
    expect(icon.props.color).toBe(colors.text);
  });

  it("calls onPress", () => {
    const { root, onPress } = render("I");
    act(() => root.findByType(PressableScale).props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
