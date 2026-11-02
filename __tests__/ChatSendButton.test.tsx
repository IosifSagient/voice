import * as React from "react";
import { StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { ChatSendButton } from "../src/components/ChatSendButton";
import { PressableScale } from "../src/components/PressableScale";
import { colors } from "../src/config/theme";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

function render(enabled: boolean) {
  const onPress = jest.fn();
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(React.createElement(ChatSendButton, { enabled, onPress }));
  });
  const root = renderer.root;
  const button = root.findByType(PressableScale);
  // The host view Pressable renders, whose click runs through Pressability, so
  // a disabled press is dropped the same way it is on device.
  const host = root.findAll(
    (node) => typeof node.type === "string" && typeof node.props.onClick === "function",
  )[0];
  return {
    root,
    button,
    host,
    onPress,
    content: StyleSheet.flatten(button.props.contentStyle),
  };
}

describe("ChatSendButton", () => {
  it("is a button labelled «Αποστολή» for VoiceOver", () => {
    const { button } = render(true);
    expect(button.props.accessibilityRole).toBe("button");
    expect(button.props.accessibilityLabel).toBe("Αποστολή");
    expect(button.props.accessibilityState).toEqual({ disabled: false });
  });

  it("is a 44pt accent circle with a white arrow-up icon and no dimming", () => {
    const { root, content } = render(true);
    expect(content).toMatchObject({
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.accent,
    });
    expect(content.opacity).toBeUndefined();
    const icon = root.findByType(Ionicons);
    expect(icon.props.name).toBe("arrow-up");
    expect(icon.props.color).toBe(colors.white);
  });

  it("calls onPress when enabled", () => {
    const { host, onPress } = render(true);
    act(() => host.props.onClick({ nativeEvent: {} }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("disabled: blocks the press, dims to 0.4 and reads as disabled", () => {
    const { button, host, onPress, content } = render(false);
    expect(button.props.disabled).toBe(true);
    expect(button.props.accessibilityState).toEqual({ disabled: true });
    expect(content.opacity).toBe(0.4);
    act(() => host.props.onClick({ nativeEvent: {} }));
    expect(onPress).not.toHaveBeenCalled();
  });
});
