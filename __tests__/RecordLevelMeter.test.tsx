// Record's level bar (6c): follows the level while recording, the still
// track while paused or under reduced motion, and hidden from VoiceOver.
import * as React from "react";
import { StyleSheet } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { RecordLevelMeter } from "../src/components/RecordLevelMeter";
import { duration, easing } from "../src/config/motion";

// Pass-through spy, so a test can see whether the fill animates, as the 5c
// Record tests do: the test renderer only shows a shared value's first width.
const mockWithTiming = jest.fn();
jest.mock("react-native-reanimated", () => {
  const actual = jest.requireActual("react-native-reanimated");
  return {
    ...actual,
    __esModule: true,
    default: actual.default,
    withTiming: (value: number, config: unknown) => {
      mockWithTiming(value, config);
      return actual.withTiming(value, config);
    },
  };
});

type Props = React.ComponentProps<typeof RecordLevelMeter>;

let renderer: ReactTestRenderer;

async function render(props: Props) {
  await act(async () => {
    renderer = create(React.createElement(RecordLevelMeter, props));
  });
}

async function update(props: Props) {
  await act(async () => {
    renderer.update(React.createElement(RecordLevelMeter, props));
  });
}

function fillWidth() {
  const fill = renderer.root.findAll(
    (node) => node.props.testID === "record-level-fill" && typeof node.type === "string",
  )[0];
  return StyleSheet.flatten(fill.props.style).width;
}

beforeEach(() => {
  mockWithTiming.mockClear();
});

afterEach(async () => {
  await act(async () => {
    renderer.unmount();
  });
});

describe("RecordLevelMeter", () => {
  it("eases each new level in over one poll", async () => {
    await render({ level: 0, paused: false, reducedMotion: false });
    mockWithTiming.mockClear();

    await update({ level: 0.6, paused: false, reducedMotion: false });
    expect(mockWithTiming).toHaveBeenCalledTimes(1);
    expect(mockWithTiming).toHaveBeenCalledWith(0.6, {
      duration: duration.instant,
      easing: easing.out,
    });
  });

  it("starts filled to the level it mounts with", async () => {
    await render({ level: 0.6, paused: false, reducedMotion: false });
    expect(fillWidth()).toBe("60%");
  });

  it("shows the track alone while paused, with no animation", async () => {
    await render({ level: 0.8, paused: true, reducedMotion: false });
    expect(fillWidth()).toBe("0%");

    await update({ level: 0.4, paused: true, reducedMotion: false });
    expect(mockWithTiming).not.toHaveBeenCalled();
  });

  it("goes still at once when the take pauses", async () => {
    await render({ level: 0.8, paused: false, reducedMotion: false });
    mockWithTiming.mockClear();

    await update({ level: 0.8, paused: true, reducedMotion: false });
    expect(mockWithTiming).not.toHaveBeenCalled();
  });

  it("stays still under reduced motion, whatever the level", async () => {
    await render({ level: 0.3, paused: false, reducedMotion: true });
    await update({ level: 0.9, paused: false, reducedMotion: true });

    expect(mockWithTiming).not.toHaveBeenCalled();
    expect(fillWidth()).toBe("0%");
  });

  it("is hidden from VoiceOver", async () => {
    await render({ level: 0.5, paused: false, reducedMotion: false });
    const track = renderer.root.findByProps({ testID: "record-level-meter" });
    expect(track.props.accessibilityElementsHidden).toBe(true);
    expect(track.props.importantForAccessibility).toBe("no-hide-descendants");
  });
});
