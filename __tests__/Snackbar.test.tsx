import * as React from "react";
import { StyleSheet, Text } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { Snackbar } from "../src/components/Snackbar";
import { colors, type } from "../src/config/theme";

let mockReducedMotion = false;
jest.mock("../src/lib/useReducedMotionPreference", () => ({
  useReducedMotionPreference: () => mockReducedMotion,
}));

type Props = React.ComponentProps<typeof Snackbar>;

const onDismiss = jest.fn();
const base: Props = { visible: true, message: "Μήνυμα", onDismiss };
let renderer: ReactTestRenderer;

function render(props: Partial<Props> = {}) {
  act(() => {
    renderer = create(React.createElement(Snackbar, { ...base, ...props }));
  });
}
const update = (props: Partial<Props>) =>
  act(() => renderer.update(React.createElement(Snackbar, { ...base, ...props })));
// Pressable is memo-wrapped, so findByType can't match it.
const actions = () =>
  renderer.root.findAll(
    (n) => typeof n.props.onPress === "function" && n.props.accessibilityRole === "button",
    {
      deep: false,
    },
  );
const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockReducedMotion = false;
});

afterEach(() => {
  act(() => renderer.unmount());
  jest.useRealTimers();
});

describe("Snackbar — style", () => {
  it("is an ink bar with no margins of its own", () => {
    render();
    const container = StyleSheet.flatten(
      renderer.root.findAll((n) => n.props.style && typeof n.type !== "string")[0].props.style,
    );
    expect(container).toMatchObject({
      backgroundColor: colors.text,
      borderRadius: 16,
      minHeight: 48,
      paddingHorizontal: 16,
    });
    expect(container.marginHorizontal).toBeUndefined();
    expect(container.marginBottom).toBeUndefined();
  });

  it("sets the message in homeMeta, with inverse text", () => {
    render();
    expect(StyleSheet.flatten(renderer.root.findByType(Text).props.style)).toMatchObject({
      fontFamily: type.homeMeta.fontFamily,
      fontSize: type.homeMeta.fontSize,
      color: colors.inverseText,
    });
  });

  it("sets the action in the button token, with a 44pt target", () => {
    render({ actionLabel: "Αναίρεση", onAction: jest.fn() });
    const label = renderer.root.findAllByType(Text)[1];
    expect(StyleSheet.flatten(label.props.style)).toMatchObject({
      fontFamily: type.button.fontFamily,
      fontSize: type.button.fontSize,
      color: colors.inverseText,
    });
    const action = actions()[0].props;
    expect(StyleSheet.flatten(action.style)).toMatchObject({ minHeight: 44, minWidth: 44 });
    expect(action.accessibilityRole).toBe("button");
    expect(action.accessibilityLabel).toBe("Αναίρεση");
  });
});

describe("Snackbar — action", () => {
  it("fires onAction when pressed", () => {
    const onAction = jest.fn();
    render({ actionLabel: "Αναίρεση", onAction });
    act(() => actions()[0].props.onPress());
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it("is disabled while the bar fades out", () => {
    render({ actionLabel: "Αναίρεση", onAction: jest.fn() });
    update({ visible: false, actionLabel: "Αναίρεση", onAction: jest.fn() });
    expect(actions()[0].props.disabled).toBe(true);
  });

  it("shows no action without both a label and a handler", () => {
    render({ actionLabel: "Αναίρεση" });
    expect(actions()).toHaveLength(0);
  });
});

describe("Snackbar — timer", () => {
  it("dismisses after 4000ms by default", () => {
    render();
    advance(3999);
    expect(onDismiss).not.toHaveBeenCalled();
    advance(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("restarts on a new restartKey, with the same message", () => {
    render({ restartKey: 1 });
    advance(3000);
    update({ restartKey: 2 });
    advance(3999);
    expect(onDismiss).not.toHaveBeenCalled();
    advance(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("doesn't restart on a re-render with the same restartKey", () => {
    render({ restartKey: 1 });
    advance(3000);
    update({ restartKey: 1 });
    advance(1000);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("clears its timer on unmount", () => {
    render();
    act(() => renderer.unmount());
    render({ visible: false });
    advance(5000);
    expect(onDismiss).not.toHaveBeenCalled();
  });
});

describe("Snackbar — visibility", () => {
  it("renders nothing until shown, then stays through the 200ms exit", () => {
    render({ visible: false });
    expect(renderer.toJSON()).toBeNull();
    update({ visible: true });
    expect(renderer.toJSON()).not.toBeNull();
    update({ visible: false });
    advance(199);
    expect(renderer.toJSON()).not.toBeNull();
    advance(1);
    expect(renderer.toJSON()).toBeNull();
  });

  it("leaves at once under reduced motion", () => {
    mockReducedMotion = true;
    render();
    update({ visible: false });
    expect(renderer.toJSON()).toBeNull();
  });
});

describe("Snackbar — other call sites", () => {
  it("accepts what NotesList, NoteDetail and Chat pass, and honours durationMs", () => {
    render({ durationMs: 1800, message: "Αντιγράφηκε" });
    expect(renderer.root.findByType(Text).props.children).toBe("Αντιγράφηκε");
    expect(actions()).toHaveLength(0);
    advance(1799);
    expect(onDismiss).not.toHaveBeenCalled();
    advance(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("still restarts for a parent that changes the message", () => {
    render({ durationMs: 1800, message: "Α" });
    advance(1000);
    update({ durationMs: 1800, message: "Β" });
    advance(1799);
    expect(onDismiss).not.toHaveBeenCalled();
    advance(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
