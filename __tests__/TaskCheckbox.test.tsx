import * as React from "react";
import { StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { PressableScale } from "../src/components/PressableScale";
import { TaskCheckbox } from "../src/components/TaskCheckbox";
import { colors } from "../src/config/theme";

// The real icon loads its font asynchronously, outside act().
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

function render(overrides: Partial<React.ComponentProps<typeof TaskCheckbox>> = {}) {
  const onPress = jest.fn();
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(
      React.createElement(TaskCheckbox, {
        checked: false,
        tone: "default",
        label: "Ολοκλήρωση: Κλήση",
        onPress,
        ...overrides,
      }),
    );
  });
  const pressable = renderer.root.findByType(PressableScale);
  return { renderer, pressable, onPress, circle: StyleSheet.flatten(pressable.props.contentStyle) };
}

describe("TaskCheckbox", () => {
  it("has the checkbox role, its label, and the checked state", () => {
    const open = render().pressable.props;
    expect(open.accessibilityRole).toBe("checkbox");
    expect(open.accessibilityLabel).toBe("Ολοκλήρωση: Κλήση");
    expect(open.accessibilityState.checked).toBe(false);
    expect(render({ checked: true }).pressable.props.accessibilityState.checked).toBe(true);
  });

  it("is a 22pt circle with a 1.5 stroke in a 44pt target", () => {
    const { pressable, circle } = render();
    expect(StyleSheet.flatten(pressable.props.style)).toMatchObject({ width: 44, height: 44 });
    expect(circle).toMatchObject({ width: 22, height: 22, borderRadius: 11, borderWidth: 1.5 });
  });

  it("open: checkRing stroke, no fill, no check", () => {
    const { renderer, circle } = render();
    expect(circle.borderColor).toBe(colors.checkRing);
    expect(circle.backgroundColor).toBeUndefined();
    expect(renderer.root.findAllByType(Ionicons)).toHaveLength(0);
  });

  it("overdue: overdue stroke", () => {
    expect(render({ tone: "overdue" }).circle.borderColor).toBe(colors.overdue);
  });

  it("done: done fill and a white check, even when overdue-toned", () => {
    const { renderer, circle } = render({ checked: true, tone: "overdue" });
    expect(circle.backgroundColor).toBe(colors.done);
    expect(circle.borderColor).toBe(colors.done);
    expect(renderer.root.findByType(Ionicons).props.color).toBe(colors.white);
  });

  it("calls onPress, and passes disabled through", () => {
    const { pressable, onPress } = render();
    act(() => pressable.props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
    const disabled = render({ disabled: true }).pressable.props;
    expect(disabled.disabled).toBe(true);
    expect(disabled.accessibilityState.disabled).toBe(true);
  });
});
