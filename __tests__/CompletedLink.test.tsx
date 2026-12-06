import * as React from "react";
import { StyleSheet, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { CompletedLink } from "../src/components/CompletedLink";
import { PressableScale } from "../src/components/PressableScale";
import { colors } from "../src/config/theme";

// The real icon loads its font asynchronously, outside act().
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

function render(count: number, expanded: boolean, onPress = jest.fn()) {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(React.createElement(CompletedLink, { count, expanded, onPress }));
  });
  return { root: renderer.root, onPress };
}

describe("CompletedLink", () => {
  it("shows the label in ink and the count in muted", () => {
    const { root } = render(8, false);
    const [label, count] = root.findAllByType(Text);
    expect(StyleSheet.flatten(label.props.style).color).toBe(colors.text);
    expect(label.props.children[0]).toBe("Ολοκληρωμένες ");
    expect(count.props.children).toBe(8);
    expect(StyleSheet.flatten(count.props.style).color).toBe(colors.textMuted);
  });

  it("shows chevron-down collapsed and chevron-up expanded, at 20 in muted", () => {
    const collapsed = render(1, false).root.findByType(Ionicons).props;
    expect(collapsed).toMatchObject({ name: "chevron-down", size: 20, color: colors.textMuted });
    expect(render(1, true).root.findByType(Ionicons).props.name).toBe("chevron-up");
  });

  it("is a button with expanded state and the count in its label", () => {
    const collapsed = render(8, false).root.findByType(PressableScale).props;
    expect(collapsed.accessibilityRole).toBe("button");
    expect(collapsed.accessibilityLabel).toBe("Ολοκληρωμένες, 8");
    expect(collapsed.accessibilityState).toEqual({ expanded: false });
    expect(render(8, true).root.findByType(PressableScale).props.accessibilityState).toEqual({
      expanded: true,
    });
  });

  it("is at least 52 high, 24 below the rows, with a hairline along its top", () => {
    const target = StyleSheet.flatten(render(1, false).root.findByType(PressableScale).props.style);
    expect(target).toMatchObject({
      minHeight: 52,
      marginTop: 24,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    });
  });

  it("spreads the label and chevron across the full width", () => {
    const content = StyleSheet.flatten(
      render(1, false).root.findByType(PressableScale).props.contentStyle,
    );
    expect(content).toMatchObject({ flexDirection: "row", justifyContent: "space-between" });
  });

  it("calls onPress", () => {
    const { root, onPress } = render(1, false);
    act(() => root.findByType(PressableScale).props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
