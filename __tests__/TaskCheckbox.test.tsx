import * as React from "react";
import { StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { PressableScale } from "../src/components/PressableScale";
import { TaskCheckbox } from "../src/components/TaskCheckbox";
import { duration, spring } from "../src/config/motion";
import { colors } from "../src/config/theme";

// The real icon loads its font asynchronously, outside act().
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

let mockReducedMotion = false;
jest.mock("../src/lib/useReducedMotionPreference", () => ({
  useReducedMotionPreference: () => mockReducedMotion,
}));

// Each style object maps back to its updater, so a test can read current values.
const mockUpdaters = new Map<object, () => Record<string, any>>();
const mockWithTiming = jest.fn((value: number, _config: unknown) => value);
const mockWithSpring = jest.fn((value: number, _config: unknown) => value);
jest.mock("react-native-reanimated", () => ({
  ...jest.requireActual("react-native-reanimated"),
  __esModule: true,
  default: jest.requireActual("react-native-reanimated").default,
  withTiming: (value: number, config: unknown) => mockWithTiming(value, config),
  withSpring: (value: number, config: unknown) => mockWithSpring(value, config),
  useAnimatedStyle: (updater: () => Record<string, any>) => {
    const style = {};
    mockUpdaters.set(style, updater);
    return style;
  },
}));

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

const animated = (renderer: ReactTestRenderer, testID: string) => {
  const node = renderer.root.findAll((n) => n.props.testID === testID)[0];
  const style = [node.props.style].flat().find((s: object) => mockUpdaters.has(s));
  return mockUpdaters.get(style)!();
};
const fillScale = (renderer: ReactTestRenderer) =>
  animated(renderer, "task-checkbox-fill").transform[0].scale;
const check = (renderer: ReactTestRenderer) => {
  const { opacity, transform } = animated(renderer, "task-checkbox-check");
  return { opacity, scale: transform[0].scale };
};

const rerender = (
  renderer: ReactTestRenderer,
  props: Partial<React.ComponentProps<typeof TaskCheckbox>>,
) =>
  act(() => {
    renderer.update(
      React.createElement(TaskCheckbox, {
        checked: false,
        tone: "default",
        label: "x",
        onPress: () => {},
        ...props,
      }),
    );
  });

beforeEach(() => {
  mockReducedMotion = false;
  mockWithTiming.mockClear();
  mockWithSpring.mockClear();
});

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
    expect(fillScale(renderer)).toBe(0);
    expect(check(renderer).opacity).toBe(0);
  });

  it("overdue: overdue stroke", () => {
    expect(render({ tone: "overdue" }).circle.borderColor).toBe(colors.overdue);
  });

  it("done: done fill and a white check, even when overdue-toned", () => {
    const { renderer } = render({ checked: true, tone: "overdue" });
    const fill = renderer.root.findAll((n) => n.props.testID === "task-checkbox-fill")[0];
    expect(StyleSheet.flatten(fill.props.style).backgroundColor).toBe(colors.done);
    expect(fillScale(renderer)).toBe(1);
    expect(check(renderer)).toEqual({ opacity: 1, scale: 1 });
    expect(renderer.root.findByType(Ionicons).props.color).toBe(colors.white);
  });

  it("doesn't animate on mount", () => {
    render({ checked: true });
    expect(mockWithTiming).not.toHaveBeenCalled();
    expect(mockWithSpring).not.toHaveBeenCalled();
  });

  it("fills over 200ms with the check held back, then springs the check in", () => {
    const { renderer } = render();

    rerender(renderer, { checked: true, showCheck: false });
    expect(mockWithTiming).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ duration: duration.completionFill }),
    );
    expect(duration.completionFill).toBe(200);
    expect(mockWithSpring).not.toHaveBeenCalled();
    expect(fillScale(renderer)).toBe(1);
    expect(check(renderer).opacity).toBe(0);

    rerender(renderer, { checked: true, showCheck: true });
    expect(mockWithSpring).toHaveBeenCalledWith(1, spring.checkPop);
    expect(check(renderer)).toEqual({ opacity: 1, scale: 1 });
  });

  it("reverses: the fill shrinks over 200ms and the check fades over 150ms", () => {
    const { renderer } = render({ checked: true });

    rerender(renderer, { checked: false });
    expect(mockWithTiming).toHaveBeenCalledWith(0, expect.objectContaining({ duration: 200 }));
    expect(mockWithTiming).toHaveBeenCalledWith(0, expect.objectContaining({ duration: 150 }));
    expect(fillScale(renderer)).toBe(0);
    expect(check(renderer).opacity).toBe(0);
  });

  it("is instant both ways under reduced motion", () => {
    mockReducedMotion = true;
    const { renderer } = render();

    rerender(renderer, { checked: true });
    expect(fillScale(renderer)).toBe(1);
    expect(check(renderer)).toEqual({ opacity: 1, scale: 1 });

    rerender(renderer, { checked: false });
    expect(fillScale(renderer)).toBe(0);
    expect(check(renderer).opacity).toBe(0);

    expect(mockWithTiming).not.toHaveBeenCalled();
    expect(mockWithSpring).not.toHaveBeenCalled();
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
