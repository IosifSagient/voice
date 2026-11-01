import * as React from "react";
import { Keyboard, Platform } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { useKeyboardVisible } from "../src/lib/useKeyboardVisible";

const originalOS = Platform.OS;
const remove = jest.fn();
const listeners = new Map<string, () => void>();

function render() {
  const seen: boolean[] = [];
  function Probe() {
    seen.push(useKeyboardVisible());
    return null;
  }
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(React.createElement(Probe));
  });
  return { renderer, latest: () => seen[seen.length - 1] };
}

beforeEach(() => {
  remove.mockClear();
  listeners.clear();
  jest.spyOn(Keyboard, "addListener").mockImplementation(((event: string, listener: () => void) => {
    listeners.set(event, listener);
    return { remove };
  }) as never);
});

afterEach(() => {
  Platform.OS = originalOS;
  jest.restoreAllMocks();
});

describe("useKeyboardVisible", () => {
  it.each([
    ["ios", "keyboardWillShow", "keyboardWillHide"],
    ["android", "keyboardDidShow", "keyboardDidHide"],
  ] as const)("on %s listens to %s and %s, and toggles", (os, showEvent, hideEvent) => {
    Platform.OS = os;
    const { renderer, latest } = render();

    expect([...listeners.keys()]).toEqual([showEvent, hideEvent]);
    expect(latest()).toBe(false);

    act(() => listeners.get(showEvent)!());
    expect(latest()).toBe(true);

    act(() => listeners.get(hideEvent)!());
    expect(latest()).toBe(false);

    act(() => renderer.unmount());
  });

  it("removes both listeners on unmount", () => {
    const { renderer } = render();
    expect(remove).not.toHaveBeenCalled();
    act(() => renderer.unmount());
    expect(remove).toHaveBeenCalledTimes(2);
  });
});
