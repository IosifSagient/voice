import * as React from "react";
import { ActivityIndicator, StyleSheet, Text } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { ActionButton } from "../src/components/ActionButton";
import { PressableScale } from "../src/components/PressableScale";
import { colors } from "../src/config/theme";

function render(props: Partial<React.ComponentProps<typeof ActionButton>> = {}) {
  const onPress = jest.fn();
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(
      React.createElement(ActionButton, {
        label: "Αποθήκευση",
        variant: "primary",
        onPress,
        ...props,
      }),
    );
  });
  const root = renderer.root;
  const button = root.findByType(PressableScale);
  return {
    root,
    button,
    onPress,
    content: StyleSheet.flatten(button.props.contentStyle),
    label: StyleSheet.flatten(root.findByType(Text).props.style),
  };
}

describe("ActionButton", () => {
  it("is a button with its label for VoiceOver", () => {
    const { button } = render();
    expect(button.props.accessibilityRole).toBe("button");
    expect(button.props.accessibilityLabel).toBe("Αποθήκευση");
    expect(button.props.accessibilityState).toEqual({ disabled: false, busy: false });
  });

  it("primary: accent ground, white label in the button style, 50 high, radius 25", () => {
    const { content, label } = render();
    expect(content).toMatchObject({
      backgroundColor: colors.accent,
      minHeight: 50,
      borderRadius: 25,
    });
    expect(label).toMatchObject({
      fontFamily: "Inter_600SemiBold",
      fontSize: 16,
      color: colors.white,
    });
  });

  it("secondary: fill ground, ink label", () => {
    const { content, label } = render({ variant: "secondary" });
    expect(content).toMatchObject({
      backgroundColor: colors.fill,
      minHeight: 50,
      borderRadius: 25,
    });
    expect(label.color).toBe(colors.text);
  });

  it("calls onPress", () => {
    const { button, onPress } = render();
    button.props.onPress();
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("disabled blocks the press and dims to 0.4", () => {
    const { button, content } = render({ disabled: true });
    expect(button.props.disabled).toBe(true);
    expect(button.props.accessibilityState).toEqual({ disabled: true, busy: false });
    expect(content.opacity).toBe(0.4);
  });

  it("loading: the spinner replaces the label, which keeps its space, and blocks the press", () => {
    const idle = render();
    const loading = render({ loading: true });

    expect(idle.root.findAllByType(ActivityIndicator)).toHaveLength(0);
    expect(loading.root.findAllByType(ActivityIndicator)).toHaveLength(1);
    expect(loading.label.opacity).toBe(0);
    expect(idle.label.opacity).toBeUndefined();
    // Same box: the label stays in layout under the spinner.
    expect(loading.content).toEqual(idle.content);
    expect(loading.root.findByType(Text).props.children).toBe("Αποθήκευση");
    expect(loading.button.props.disabled).toBe(true);
    expect(loading.button.props.accessibilityLabel).toBe("Αποθήκευση");
    expect(loading.button.props.accessibilityState).toEqual({ disabled: true, busy: true });
  });

  it("primary marks the action in accent, not the text colour", () => {
    const { content } = render();
    expect(content.backgroundColor).toBe(colors.accent);
    expect(content.backgroundColor).not.toBe(colors.text);
  });
});

describe("ActionButton — inverse variants", () => {
  it("inversePrimary: paper ground, ink label in the button style, 50 high, radius 25", () => {
    const { content, label } = render({ variant: "inversePrimary" });
    expect(content).toMatchObject({
      backgroundColor: colors.inverseText,
      minHeight: 50,
      borderRadius: 25,
    });
    expect(content.borderWidth).toBeUndefined();
    expect(label).toMatchObject({
      fontFamily: "Inter_600SemiBold",
      fontSize: 16,
      color: colors.inverseBg,
    });
  });

  it("inverseSecondary: no fill, inverseHairline border, paper label, 50 high, radius 25", () => {
    const { content, label } = render({ variant: "inverseSecondary" });
    expect(content.backgroundColor).toBeUndefined();
    expect(content).toMatchObject({
      borderWidth: 1,
      borderColor: colors.inverseHairline,
      minHeight: 50,
      borderRadius: 25,
    });
    expect(label).toMatchObject({
      fontFamily: "Inter_600SemiBold",
      fontSize: 16,
      color: colors.inverseText,
    });
  });

  it.each(["inversePrimary", "inverseSecondary"] as const)(
    "%s: disabled blocks the press and dims to 0.4",
    (variant) => {
      const { button, content } = render({ variant, disabled: true });
      expect(button.props.disabled).toBe(true);
      expect(button.props.accessibilityState).toEqual({ disabled: true, busy: false });
      expect(content.opacity).toBe(0.4);
    },
  );

  it.each([
    ["inversePrimary", colors.inverseBg],
    ["inverseSecondary", colors.inverseText],
  ] as const)(
    "%s: loading shows a spinner over the kept label and blocks the press",
    (variant, spinner) => {
      const idle = render({ variant });
      const loading = render({ variant, loading: true });

      const indicators = loading.root.findAllByType(ActivityIndicator);
      expect(indicators).toHaveLength(1);
      expect(indicators[0].props.color).toBe(spinner);
      expect(loading.label.opacity).toBe(0);
      expect(loading.content).toEqual(idle.content);
      expect(loading.button.props.disabled).toBe(true);
      expect(loading.button.props.accessibilityState).toEqual({ disabled: true, busy: true });
    },
  );
});
