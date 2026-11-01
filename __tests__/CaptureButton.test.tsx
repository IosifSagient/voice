import * as React from "react";
import { StyleSheet } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { CaptureButton } from "../src/components/CaptureButton";
import { PressableScale } from "../src/components/PressableScale";

// The real icon loads its font asynchronously, outside act().
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

function render(onPress = jest.fn()) {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(React.createElement(CaptureButton, { onPress, bottom: 34 }));
  });
  return { button: renderer.root.findByType(PressableScale), onPress };
}

describe("CaptureButton", () => {
  it("exposes the Greek label and button role", () => {
    const { button } = render();
    expect(button.props.accessibilityLabel).toBe("Ηχογράφηση");
    expect(button.props.accessibilityRole).toBe("button");
  });

  it("calls onPress", () => {
    const { button, onPress } = render();
    act(() => button.props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("sits 16 from the right at the given bottom", () => {
    const { button } = render();
    expect(StyleSheet.flatten(button.props.style)).toMatchObject({ right: 16, bottom: 34 });
  });
});
