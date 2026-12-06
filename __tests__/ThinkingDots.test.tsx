import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { ThinkingDots } from "../src/components/ThinkingDots";
import { duration } from "../src/config/motion";

let mockReducedMotion = false;
jest.mock("../src/lib/useReducedMotionPreference", () => ({
  useReducedMotionPreference: () => mockReducedMotion,
}));

const mockWithRepeat = jest.fn((animation: number, _reps: number) => animation);
const mockWithTiming = jest.fn((value: number, _config: unknown) => value);
jest.mock("react-native-reanimated", () => ({
  ...jest.requireActual("react-native-reanimated"),
  __esModule: true,
  default: jest.requireActual("react-native-reanimated").default,
  withRepeat: (animation: number, reps: number) => mockWithRepeat(animation, reps),
  withTiming: (value: number, config: unknown) => mockWithTiming(value, config),
  withSequence: (first: number) => first,
  withDelay: (_delay: number, animation: number) => animation,
}));

let renderer: ReactTestRenderer | undefined;

function render() {
  act(() => {
    renderer = create(React.createElement(ThinkingDots));
  });
}

beforeEach(() => {
  mockReducedMotion = false;
  mockWithRepeat.mockClear();
  mockWithTiming.mockClear();
});

afterEach(() => {
  act(() => renderer?.unmount());
  renderer = undefined;
});

describe("ThinkingDots", () => {
  it("loops the three dots and the container pulse on the motion tokens", () => {
    render();
    // Three dots plus the container.
    expect(mockWithRepeat).toHaveBeenCalledTimes(4);
    expect(mockWithRepeat.mock.calls.every(([, reps]) => reps === -1)).toBe(true);
    expect(mockWithTiming).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ duration: duration.thinkingDot }),
    );
    expect(mockWithTiming).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ duration: duration.thinkingPulse }),
    );
  });

  it("stays static under reduced motion: no loop, no pulse", () => {
    mockReducedMotion = true;
    render();
    expect(mockWithRepeat).not.toHaveBeenCalled();
    expect(mockWithTiming).not.toHaveBeenCalled();
  });
});
