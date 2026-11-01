import * as React from "react";
import { Text } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { PressableScale } from "../src/components/PressableScale";
import { pressScaleTo, spring } from "../src/config/motion";

let mockReducedMotion = false;
jest.mock("../src/lib/useReducedMotionPreference", () => ({
  useReducedMotionPreference: () => mockReducedMotion,
}));

const mockWithTiming = jest.fn((value: number, _config: unknown) => value);
const mockWithSpring = jest.fn((value: number, _config: unknown) => value);
jest.mock("react-native-reanimated", () => ({
  ...jest.requireActual("react-native-reanimated"),
  __esModule: true,
  default: jest.requireActual("react-native-reanimated").default,
  withTiming: (value: number, config: unknown) => mockWithTiming(value, config),
  withSpring: (value: number, config: unknown) => mockWithSpring(value, config),
}));

function render(props: Partial<React.ComponentProps<typeof PressableScale>> = {}) {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(
      React.createElement(PressableScale, {
        ...props,
        children: React.createElement(Text, null, "x"),
      }),
    );
  });
  return renderer;
}

// Pressable is memo-wrapped, so findByType can't match it.
const innerPressable = (renderer: ReactTestRenderer) =>
  renderer.root.findAll(
    (node) => node.type !== PressableScale && typeof node.props.onPressIn === "function",
  )[0];

beforeEach(() => {
  mockReducedMotion = false;
  mockWithTiming.mockClear();
  mockWithSpring.mockClear();
});

describe("PressableScale", () => {
  it("scales to 0.97 on press-in and springs back on release", () => {
    const pressable = innerPressable(render());

    act(() => pressable.props.onPressIn({}));
    expect(pressScaleTo).toBe(0.97);
    expect(mockWithTiming).toHaveBeenCalledWith(0.97, expect.anything());

    act(() => pressable.props.onPressOut({}));
    expect(mockWithSpring).toHaveBeenCalledWith(1, spring.pressScale);
  });

  it("does not scale under reduced motion", () => {
    mockReducedMotion = true;
    const pressable = innerPressable(render());

    act(() => pressable.props.onPressIn({}));
    act(() => pressable.props.onPressOut({}));

    expect(mockWithTiming).not.toHaveBeenCalled();
    expect(mockWithSpring).not.toHaveBeenCalled();
  });

  it("still calls the caller's press handlers under reduced motion", () => {
    mockReducedMotion = true;
    const onPressIn = jest.fn();
    const onPressOut = jest.fn();
    const pressable = innerPressable(render({ onPressIn, onPressOut }));

    act(() => pressable.props.onPressIn({}));
    act(() => pressable.props.onPressOut({}));

    expect(onPressIn).toHaveBeenCalledTimes(1);
    expect(onPressOut).toHaveBeenCalledTimes(1);
  });
});
