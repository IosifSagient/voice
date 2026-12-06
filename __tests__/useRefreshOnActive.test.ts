import * as React from "react";
import { AppState } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { useRefreshOnActive } from "../src/hooks/useRefreshOnActive";

// Holds the registered focus callback so a test can fire focus at will. Runs it
// once on mount too, as React Navigation does for an already-focused screen.
let mockFocus: () => void;
jest.mock("@react-navigation/native", () => {
  const ReactForMock = require("react");
  return {
    useFocusEffect: (effect: () => void) => {
      mockFocus = effect;
      ReactForMock.useEffect(() => effect(), [effect]);
    },
  };
});

const remove = jest.fn();
let emitAppState: (state: string) => void;

function render(callback: () => void) {
  function TestComponent({ cb }: { cb: () => void }) {
    useRefreshOnActive(cb);
    return null;
  }
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(React.createElement(TestComponent, { cb: callback }));
  });
  return {
    update: (cb: () => void) =>
      act(() => {
        renderer.update(React.createElement(TestComponent, { cb }));
      }),
    unmount: () =>
      act(() => {
        renderer.unmount();
      }),
  };
}

beforeEach(() => {
  remove.mockClear();
  jest.spyOn(AppState, "addEventListener").mockImplementation(((
    _type: string,
    listener: (s: string) => void,
  ) => {
    emitAppState = listener;
    return { remove };
  }) as never);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("useRefreshOnActive", () => {
  it("fires once on mount, through focus", () => {
    const callback = jest.fn();
    render(callback);
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("fires on each later focus", () => {
    const callback = jest.fn();
    render(callback);
    act(() => mockFocus());
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it("fires on background → active", () => {
    const callback = jest.fn();
    render(callback);
    callback.mockClear();

    act(() => {
      emitAppState("inactive");
      emitAppState("background");
      emitAppState("active");
    });

    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("does not fire on inactive → active (Face ID, Notification Center)", () => {
    const callback = jest.fn();
    render(callback);
    callback.mockClear();

    act(() => {
      emitAppState("inactive");
      emitAppState("active");
    });

    expect(callback).not.toHaveBeenCalled();
  });

  it("fires once per background, not on a later inactive → active", () => {
    const callback = jest.fn();
    render(callback);
    callback.mockClear();

    act(() => {
      emitAppState("background");
      emitAppState("active");
      emitAppState("inactive");
      emitAppState("active");
    });

    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("uses the latest callback for both triggers, without re-firing when it changes", () => {
    const first = jest.fn();
    const second = jest.fn();
    const { update } = render(first);
    first.mockClear();

    update(second);
    expect(second).not.toHaveBeenCalled();

    act(() => mockFocus());
    expect(second).toHaveBeenCalledTimes(1);

    act(() => {
      emitAppState("background");
      emitAppState("active");
    });
    expect(second).toHaveBeenCalledTimes(2);
    expect(first).not.toHaveBeenCalled();
  });

  it("removes the listener on unmount", () => {
    const { unmount } = render(jest.fn());
    expect(remove).not.toHaveBeenCalled();
    unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
