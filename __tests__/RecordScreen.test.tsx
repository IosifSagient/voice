import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { RecordScreen } from "../src/screens/RecordScreen";
import { PipelineRunProvider } from "../src/hooks/PipelineRunProvider";
import { useRecorder } from "../src/hooks/useRecorder";
import { transcribe } from "../src/services/transcription";
import { extractNote } from "../src/services/extraction";
import { notesRepository } from "../src/services/notesRepository";
import { getPermissionStatus } from "../src/services/notifications";
import type { Note } from "../src/types/note";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  AppState,
  Linking,
  Platform,
  StyleSheet,
  Text,
} from "react-native";
import { deleteRecording } from "../src/services/recordingFiles";
import { PressableScale } from "../src/components/PressableScale";
import { NoteCard } from "../src/components/NoteCard";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { useIsFocused } from "@react-navigation/native";
import { colors, type } from "../src/config/theme";
import { RecordLevelMeter } from "../src/components/RecordLevelMeter";
import { MAX_TAKE_MS, TAKE_WARNING_MS } from "../src/config/recording";

jest.mock("../src/hooks/useRecorder", () => ({
  useRecorder: jest.fn(),
}));

jest.mock("../src/services/transcription", () => ({
  transcribe: jest.fn(),
}));

jest.mock("../src/services/extraction", () => ({
  extractNote: jest.fn(),
}));

jest.mock("../src/services/notesRepository", () => ({
  notesRepository: {
    create: jest.fn(),
    get: jest.fn(),
    setNotificationId: jest.fn(),
  },
}));

jest.mock("../src/services/notifications", () => ({
  getPermissionStatus: jest.fn(),
  ensurePermission: jest.fn(),
  scheduleReminder: jest.fn(),
  cancelReminder: jest.fn(),
}));

jest.mock("../src/services/calendar", () => ({
  ensurePermission: jest.fn(),
  addReminder: jest.fn(),
  removeReminder: jest.fn(),
}));

jest.mock("@react-navigation/elements", () => {
  const actual = jest.requireActual("@react-navigation/elements");
  return {
    ...actual,
    useHeaderHeight: () => 0,
  };
});

// Pass-through spies, so the reduced-motion tests can see whether the morph,
// icon and timer animate.
const mockWithSpring = jest.fn();
const mockWithTiming = jest.fn();
jest.mock("react-native-reanimated", () => {
  const actual = jest.requireActual("react-native-reanimated");
  return {
    ...actual,
    __esModule: true,
    default: actual.default,
    withSpring: (value: number, config: unknown) => {
      mockWithSpring(value, config);
      return actual.withSpring(value, config);
    },
    withTiming: (value: number, config: unknown) => {
      mockWithTiming(value, config);
      return actual.withTiming(value, config);
    },
  };
});

let mockReducedMotion = false;
jest.mock("../src/lib/useReducedMotionPreference", () => ({
  useReducedMotionPreference: () => mockReducedMotion,
}));

// RecordScreen renders outside a navigator here; focus is set per test.
jest.mock("@react-navigation/native", () => {
  const actual = jest.requireActual("@react-navigation/native");
  return {
    ...actual,
    useIsFocused: jest.fn(() => true),
    usePreventRemove: (prevent: boolean, callback: (e: unknown) => void) =>
      mockUsePreventRemove(prevent, callback),
  };
});

// The latest guard RecordScreen registered, so a test can attempt a leave the
// way native-stack would: blocked into the callback, or dispatched.
const mockUsePreventRemove = jest.fn();

// For the tests that run the real useRecorder against a fake recorder.
const mockAudioRecorder = {
  uri: "file://take.m4a" as string | null,
  prepareToRecordAsync: jest.fn(() => Promise.resolve()),
  record: jest.fn(),
  stop: jest.fn(() => Promise.resolve()),
  pause: jest.fn(),
};
let mockAudioStatus = { isRecording: false, durationMillis: 0 };
jest.mock("expo-audio", () => ({
  useAudioRecorder: () => mockAudioRecorder,
  useAudioRecorderState: () => mockAudioStatus,
  RecordingPresets: { HIGH_QUALITY: {} },
  setAudioModeAsync: () => Promise.resolve(),
  getRecordingPermissionsAsync: () => Promise.resolve({ status: "granted", canAskAgain: true }),
  requestRecordingPermissionsAsync: () => Promise.resolve({ status: "granted", canAskAgain: true }),
}));

jest.mock("../src/services/recordingFiles", () => ({
  deleteRecording: jest.fn(),
}));

const mockUseIsFocused = useIsFocused as jest.Mock;
const mockUseRecorder = useRecorder as jest.Mock;
const mockTranscribe = transcribe as jest.Mock;
const mockExtractNote = extractNote as jest.Mock;
const mockCreate = notesRepository.create as jest.Mock;
const mockGet = notesRepository.get as jest.Mock;
const mockGetPermissionStatus = getPermissionStatus as jest.Mock;

const mockStart = jest.fn();
const mockStop = jest.fn();
const mockRequestPermission = jest.fn();

function setRecorderState(overrides: Partial<ReturnType<typeof useRecorder>> = {}) {
  mockUseRecorder.mockReturnValue({
    isRecording: false,
    elapsed: 0,
    elapsedMs: 0,
    level: 0,
    uri: null,
    permissionGranted: true,
    canAskAgain: true,
    start: mockStart,
    stop: mockStop,
    requestPermission: mockRequestPermission,
    ...overrides,
  });
}

function mkNote(overrides: Partial<Note> = {}): Note {
  return {
    id: "n1",
    timestamp: 0,
    transcript: "t",
    summary: "A note",
    people: [],
    topics: [],
    decisions: [],
    action_items: [],
    ...overrides,
  };
}

const navigation = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() } as any;
const route = { params: undefined } as any;

// RecordScreen reads the app-level run, which App.tsx provides.
function recordElement() {
  return React.createElement(
    PipelineRunProvider,
    null,
    React.createElement(RecordScreen, { navigation, route }),
  );
}

let activeRenderers: ReactTestRenderer[] = [];

async function renderScreen() {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(recordElement());
  });
  activeRenderers.push(renderer);
  return renderer;
}

async function flushMicrotasks(times = 4) {
  for (let i = 0; i < times; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

function stopButton(renderer: ReactTestRenderer) {
  return renderer.root.findByProps({ accessibilityLabel: "Διακοπή ηχογράφησης" });
}

afterEach(async () => {
  await act(async () => {
    activeRenderers.forEach((r) => r.unmount());
  });
  activeRenderers = [];
});

beforeEach(() => {
  jest.clearAllMocks();
  mockUseIsFocused.mockReturnValue(true);
  mockGetPermissionStatus.mockResolvedValue({ granted: true });
  setRecorderState();
});

describe("RecordScreen — tap-through to the finished note", () => {
  it("tapping the finished card navigates to NoteDetail with the note id", async () => {
    setRecorderState({ isRecording: true, uri: "file://rec.m4a" });
    mockStop.mockResolvedValue("file://rec.m4a");
    mockTranscribe.mockResolvedValue("a transcript");
    mockExtractNote.mockResolvedValue({ summary: "S", people: [], topics: [], action_items: [] });
    mockCreate.mockResolvedValue("n42");
    mockGet.mockResolvedValue(mkNote({ id: "n42", summary: "S" }));

    const renderer = await renderScreen();

    await act(async () => {
      stopButton(renderer).props.onPress();
    });
    await flushMicrotasks();

    const card = renderer.root.findByProps({ testID: "record-note-card" });
    await act(async () => {
      card.props.onPress();
    });

    expect(navigation.navigate).toHaveBeenCalledWith("NoteDetail", { id: "n42" });
  });

  it("does not navigate and shows no card before phase is done", async () => {
    setRecorderState({ isRecording: true, uri: "file://rec.m4a" });
    mockStop.mockResolvedValue("file://rec.m4a");
    let resolveTranscribe!: (v: string) => void;
    mockTranscribe.mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          resolveTranscribe = resolve;
        }),
    );

    const renderer = await renderScreen();

    await act(async () => {
      stopButton(renderer).props.onPress();
    });
    await flushMicrotasks();

    expect(renderer.root.findAllByProps({ testID: "record-note-card" })).toHaveLength(0);
    expect(navigation.navigate).not.toHaveBeenCalled();

    // Let the pending transcription resolve so the pipeline (and any
    // outstanding act()) settles cleanly before unmount.
    mockExtractNote.mockResolvedValue({ summary: "S", people: [], topics: [], action_items: [] });
    mockCreate.mockResolvedValue("n42");
    mockGet.mockResolvedValue(mkNote({ id: "n42" }));
    await act(async () => {
      resolveTranscribe("t");
    });
    await flushMicrotasks();
  });
});

describe("RecordScreen — inputs disabled while the pipeline is running", () => {
  it("disables the record button while transcribing, and does not start a new run on tap", async () => {
    setRecorderState({ isRecording: true, uri: "file://rec.m4a" });
    mockStop.mockResolvedValue("file://rec.m4a");
    let resolveTranscribe!: (v: string) => void;
    mockTranscribe.mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          resolveTranscribe = resolve;
        }),
    );

    const renderer = await renderScreen();

    await act(async () => {
      stopButton(renderer).props.onPress();
    });
    await flushMicrotasks();

    // Recorder state moved back to idle (recording already stopped) —
    // matches the real useRecorder transition once stop() resolves.
    setRecorderState({ isRecording: false, uri: "file://rec.m4a" });
    await act(async () => {
      renderer.update(recordElement());
    });

    const button = renderer.root.findByProps({ accessibilityLabel: "Έναρξη ηχογράφησης" });
    expect(button.props.disabled).toBe(true);

    const startCallsBefore = mockStart.mock.calls.length;
    await act(async () => {
      button.props.onPress();
    });
    expect(mockStart).toHaveBeenCalledTimes(startCallsBefore);

    // Text-entry toggle is not offered while a run is in flight either.
    expect(
      renderer.root.findAllByProps({ accessibilityLabel: "Γράψε σημείωση με πληκτρολόγιο" }),
    ).toHaveLength(0);

    mockExtractNote.mockResolvedValue({ summary: "S", people: [], topics: [], action_items: [] });
    mockCreate.mockResolvedValue("n42");
    mockGet.mockResolvedValue(mkNote({ id: "n42" }));
    await act(async () => {
      resolveTranscribe("t");
    });
    await flushMicrotasks();
  });

  it("re-enables the record button once the pipeline finishes (done)", async () => {
    setRecorderState({ isRecording: true, uri: "file://rec.m4a" });
    mockStop.mockResolvedValue("file://rec.m4a");
    mockTranscribe.mockResolvedValue("a transcript");
    mockExtractNote.mockResolvedValue({ summary: "S", people: [], topics: [], action_items: [] });
    mockCreate.mockResolvedValue("n42");
    mockGet.mockResolvedValue(mkNote({ id: "n42" }));

    const renderer = await renderScreen();
    await act(async () => {
      stopButton(renderer).props.onPress();
    });
    await flushMicrotasks();

    setRecorderState({ isRecording: false, uri: "file://rec.m4a" });
    await act(async () => {
      renderer.update(recordElement());
    });

    const button = renderer.root.findByProps({ accessibilityLabel: "Έναρξη ηχογράφησης" });
    expect(button.props.disabled).toBe(false);
  });

  it("re-enables the record button on a pipeline error", async () => {
    setRecorderState({ isRecording: true, uri: "file://rec.m4a" });
    mockStop.mockResolvedValue("file://rec.m4a");
    mockTranscribe.mockResolvedValue("a transcript");
    mockExtractNote.mockRejectedValue(new Error("boom"));

    const renderer = await renderScreen();
    await act(async () => {
      stopButton(renderer).props.onPress();
    });
    await flushMicrotasks();

    setRecorderState({ isRecording: false, uri: "file://rec.m4a" });
    await act(async () => {
      renderer.update(recordElement());
    });

    const button = renderer.root.findByProps({ accessibilityLabel: "Έναρξη ηχογράφησης" });
    expect(button.props.disabled).toBe(false);
  });
});

describe("RecordScreen — microphone permission denied (#4)", () => {
  it("disables the record button and offers to grant access when the OS can still be asked", async () => {
    setRecorderState({ permissionGranted: false, canAskAgain: true });

    const renderer = await renderScreen();

    const button = renderer.root.findByProps({ accessibilityLabel: "Έναρξη ηχογράφησης" });
    expect(button.props.disabled).toBe(true);

    const action = renderer.root.findByProps({ accessibilityLabel: "Παραχώρηση πρόσβασης" });
    await act(async () => {
      action.props.onPress();
    });
    expect(mockRequestPermission).toHaveBeenCalledTimes(1);
  });

  it("offers to open Settings instead once the OS permission is permanently determined", async () => {
    setRecorderState({ permissionGranted: false, canAskAgain: false });

    const renderer = await renderScreen();

    const button = renderer.root.findByProps({ accessibilityLabel: "Έναρξη ηχογράφησης" });
    expect(button.props.disabled).toBe(true);

    const action = renderer.root.findByProps({ accessibilityLabel: "Άνοιγμα Ρυθμίσεων iPhone" });
    await act(async () => {
      action.props.onPress();
    });
    expect(mockRequestPermission).not.toHaveBeenCalled();
  });

  it("does not disable the button once permission is granted", async () => {
    setRecorderState({ permissionGranted: true, canAskAgain: true });

    const renderer = await renderScreen();

    const button = renderer.root.findByProps({ accessibilityLabel: "Έναρξη ηχογράφησης" });
    expect(button.props.disabled).toBe(false);
    expect(
      renderer.root.findAllByProps({ accessibilityLabel: "Παραχώρηση πρόσβασης" }),
    ).toHaveLength(0);
  });

  it("shows the start-error message when start() throws", async () => {
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
    mockStart.mockRejectedValueOnce(new Error("prepare failed"));

    const renderer = await renderScreen();

    const button = renderer.root.findByProps({ accessibilityLabel: "Έναρξη ηχογράφησης" });
    await act(async () => {
      await button.props.onPress();
    });

    expect(
      renderer.root.findAll((node) =>
        node.children.includes("Δεν ήταν δυνατή η έναρξη της ηχογράφησης."),
      ).length,
    ).toBeGreaterThan(0);
    consoleError.mockRestore();
  });
});

describe("RecordScreen — empty transcript (#3)", () => {
  it('shows a "nothing captured" state and does not create a note when transcription returns whitespace', async () => {
    setRecorderState({ isRecording: true, uri: "file://rec.m4a" });
    mockStop.mockResolvedValue("file://rec.m4a");
    mockTranscribe.mockResolvedValue("   ");

    const renderer = await renderScreen();

    await act(async () => {
      stopButton(renderer).props.onPress();
    });
    await flushMicrotasks();

    expect(mockExtractNote).not.toHaveBeenCalled();
    expect(mockCreate).not.toHaveBeenCalled();

    // Recorder state moved back to idle (recording already stopped) — same
    // real-useRecorder-transition rule the "inputs disabled" tests above follow.
    setRecorderState({ isRecording: false, uri: "file://rec.m4a" });
    await act(async () => {
      renderer.update(recordElement());
    });

    expect(
      renderer.root.findByProps({ children: "Δεν ακούστηκε τίποτα. Ηχογράφησε ξανά." }),
    ).toBeTruthy();
  });
});

describe("RecordScreen — transcription failure retry (#2)", () => {
  it("preserves the recording uri and offers a retry that re-runs against the SAME file", async () => {
    setRecorderState({ isRecording: true, uri: "file://rec.m4a" });
    mockStop.mockResolvedValue("file://rec.m4a");
    mockTranscribe.mockRejectedValueOnce(new Error("network down"));

    const renderer = await renderScreen();

    await act(async () => {
      stopButton(renderer).props.onPress();
    });
    await flushMicrotasks();

    expect(mockTranscribe).toHaveBeenCalledTimes(1);
    const retryBtn = renderer.root.findByProps({ testID: "record-retry" });

    mockTranscribe.mockResolvedValueOnce("a transcript");
    mockExtractNote.mockResolvedValue({ summary: "S", people: [], topics: [], action_items: [] });
    mockCreate.mockResolvedValue("n42");
    mockGet.mockResolvedValue(mkNote({ id: "n42" }));

    await act(async () => {
      retryBtn.props.onPress();
    });
    await flushMicrotasks();

    expect(mockTranscribe).toHaveBeenCalledTimes(2);
    expect(mockTranscribe).toHaveBeenNthCalledWith(2, "file://rec.m4a");
    expect(mockCreate).toHaveBeenCalledWith(
      { summary: "S", people: [], topics: [], action_items: [] },
      "a transcript",
    );
  });

  it("offers a retry for an extraction failure that re-extracts without re-transcribing", async () => {
    setRecorderState({ isRecording: true, uri: "file://rec.m4a" });
    mockStop.mockResolvedValue("file://rec.m4a");
    mockTranscribe.mockResolvedValue("a transcript");
    mockExtractNote.mockRejectedValueOnce(new Error("boom"));
    mockCreate.mockResolvedValue("n1");
    mockGet.mockResolvedValue(mkNote());

    const renderer = await renderScreen();

    await act(async () => {
      stopButton(renderer).props.onPress();
    });
    await flushMicrotasks();

    const retryButton = renderer.root.findByProps({ testID: "record-retry" });
    await act(async () => {
      await retryButton.props.onPress();
    });
    await flushMicrotasks();

    expect(mockTranscribe).toHaveBeenCalledTimes(1);
    expect(mockExtractNote).toHaveBeenNthCalledWith(2, "a transcript");
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(renderer.root.findAllByProps({ testID: "record-note-card" }).length).toBeGreaterThan(0);
  });
});

describe("RecordScreen — B2 static screen (5a)", () => {
  function fillColor(renderer: ReactTestRenderer) {
    const fill = renderer.root.findByProps({ testID: "record-button-fill" });
    return StyleSheet.flatten(fill.props.style).backgroundColor;
  }

  it("renders a plain inverseBg ground with no gradient", async () => {
    const renderer = await renderScreen();

    expect(renderer.root.findAllByType(LinearGradient)).toHaveLength(0);
    const ground = renderer.root.findByProps({ testID: "record-ground" });
    expect(StyleSheet.flatten(ground.props.style).backgroundColor).toBe(colors.inverseBg);
  });

  it("titles the body «Νέα σημείωση» as a header in displaySmall on ink", async () => {
    const renderer = await renderScreen();

    const title = renderer.root
      .findAllByType(Text)
      .find((node) => node.props.children === "Νέα σημείωση");
    expect(title).toBeDefined();
    expect(title!.props.accessibilityRole).toBe("header");
    expect(StyleSheet.flatten(title!.props.style)).toMatchObject({
      fontFamily: type.displaySmall.fontFamily,
      fontSize: 28,
      lineHeight: 34,
      color: colors.inverseText,
    });
  });

  it("renders a light status bar while focused", async () => {
    const renderer = await renderScreen();

    const bars = renderer.root.findAllByType(StatusBar);
    expect(bars).toHaveLength(1);
    expect(bars[0].props.style).toBe("light");
  });

  it("renders no status bar of its own while a screen is pushed on top", async () => {
    mockUseIsFocused.mockReturnValue(false);
    const renderer = await renderScreen();

    expect(renderer.root.findAllByType(StatusBar)).toHaveLength(0);
  });

  it("fills the hero button paper when idle and inverseRecording while recording", async () => {
    const idle = await renderScreen();
    expect(fillColor(idle)).toBe(colors.inverseText);

    setRecorderState({ isRecording: true, uri: "file://rec.m4a" });
    const recording = await renderScreen();
    expect(fillColor(recording)).toBe(colors.inverseRecording);
  });

  it("renders no background glow behind the button", async () => {
    const renderer = await renderScreen();

    const glows = renderer.root.findAll(
      (node) =>
        typeof node.type === "function" &&
        (node.type as { name?: string }).name === "RecordBackgroundGlow",
    );
    expect(glows).toHaveLength(0);
  });
});

describe("RecordScreen — interaction, accessibility, motion and copy (5c)", () => {
  let announce: jest.SpyInstance;
  let sendEvent: jest.SpyInstance;
  let consoleError: jest.SpyInstance;

  beforeEach(() => {
    mockReducedMotion = false;
    mockWithSpring.mockClear();
    mockWithTiming.mockClear();
    announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
    sendEvent = jest
      .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
      .mockImplementation(() => {});
    consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    announce.mockRestore();
    sendEvent.mockRestore();
    consoleError.mockRestore();
  });

  // Refs need a host instance for the focus move.
  async function renderWithNodes() {
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(recordElement(), {
        createNodeMock: () => ({}),
      });
    });
    activeRenderers.push(renderer);
    return renderer;
  }

  async function rerender(renderer: ReactTestRenderer) {
    await act(async () => {
      renderer.update(recordElement());
    });
  }

  function statusText(renderer: ReactTestRenderer): string {
    return renderer.root
      .findByProps({ testID: "record-status" })
      .findAllByType(Text)
      .flatMap((node) => React.Children.toArray(node.props.children))
      .filter((child): child is string => typeof child === "string")
      .join("");
  }

  function allStrings(renderer: ReactTestRenderer): string[] {
    return renderer.root
      .findAllByType(Text)
      .flatMap((node) => React.Children.toArray(node.props.children))
      .filter((child): child is string => typeof child === "string");
  }

  function announced(): string[] {
    return announce.mock.calls.map((call) => call[0]);
  }

  // Stops a recording and leaves the recorder idle, as useRecorder does.
  async function stopRecording(renderer: ReactTestRenderer) {
    await act(async () => {
      stopButton(renderer).props.onPress();
    });
    await flushMicrotasks();
    setRecorderState({ isRecording: false, uri: "file://rec.m4a" });
    await rerender(renderer);
  }

  it("renders no pulse rings and no recording arc", async () => {
    const named = (renderer: ReactTestRenderer) =>
      renderer.root.findAll((node) => {
        const name =
          typeof node.type === "function" ? (node.type as { name?: string }).name : undefined;
        return name === "PulseRings" || name === "RotatingRing" || name === "Ring";
      });
    expect(named(await renderScreen())).toHaveLength(0);
    setRecorderState({ isRecording: true, uri: "file://rec.m4a" });
    expect(named(await renderScreen())).toHaveLength(0);
  });

  it("reads «Πάτα για ηχογράφηση» while idle", async () => {
    expect(statusText(await renderScreen())).toBe("Πάτα για ηχογράφηση");
  });

  it("reads «Ηχογράφηση 0:07» while recording, in tabular digits beside an inverseRecording dot", async () => {
    setRecorderState({ isRecording: true, elapsed: 7, uri: "file://rec.m4a" });
    const renderer = await renderScreen();

    expect(statusText(renderer)).toBe("Ηχογράφηση 0:07");
    const timer = renderer.root
      .findByProps({ testID: "record-status" })
      .findAllByType(Text)
      .find((node) => React.Children.toArray(node.props.children).includes("0:07"))!;
    const style = StyleSheet.flatten(timer.props.style);
    expect(style.fontVariant).toEqual(["tabular-nums"]);
    expect(style.color).toBe(colors.inverseText);
    expect(timer.props.maxFontSizeMultiplier).toBe(1.3);
    const dot = renderer.root
      .findByProps({ testID: "record-status" })
      .findAll(
        (node) => StyleSheet.flatten(node.props.style)?.backgroundColor === colors.inverseRecording,
      );
    expect(dot.length).toBeGreaterThan(0);
  });

  it("reads «Μεταγραφή…» then «Οργάνωση σημείωσης…», with a spinner and a busy, dimmed hero", async () => {
    setRecorderState({ isRecording: true, uri: "file://rec.m4a" });
    mockStop.mockResolvedValue("file://rec.m4a");
    let resolveTranscribe!: (v: string) => void;
    mockTranscribe.mockImplementation(
      () =>
        new Promise<string>((r) => {
          resolveTranscribe = r;
        }),
    );
    let resolveExtract!: (v: unknown) => void;
    mockExtractNote.mockImplementation(
      () =>
        new Promise((r) => {
          resolveExtract = r;
        }),
    );

    const renderer = await renderScreen();
    await stopRecording(renderer);

    expect(statusText(renderer)).toBe("Μεταγραφή…");
    const status = renderer.root.findByProps({ testID: "record-status" });
    const spinner = status.findByType(ActivityIndicator);
    expect(spinner.props.color).toBe(colors.inverseText);
    const hero = renderer.root.findByProps({ testID: "record-button" });
    expect(hero.props.accessibilityState).toEqual({ disabled: true, busy: true });
    expect(StyleSheet.flatten(hero.props.contentStyle).opacity).toBe(0.4);
    expect(renderer.root.findAllByProps({ testID: "record-text-toggle" })).toHaveLength(0);

    await act(async () => {
      resolveTranscribe("a transcript");
    });
    await flushMicrotasks();
    expect(statusText(renderer)).toBe("Οργάνωση σημείωσης…");
    expect(renderer.root.findByProps({ testID: "record-button" }).props.accessibilityState).toEqual(
      {
        disabled: true,
        busy: true,
      },
    );

    mockCreate.mockResolvedValue("n42");
    mockGet.mockResolvedValue(mkNote({ id: "n42" }));
    await act(async () => {
      resolveExtract({ summary: "S", people: [], topics: [], action_items: [] });
    });
    await flushMicrotasks();
  });

  it("shows one empty message, and no «Δεν καταγράφηκε ομιλία»", async () => {
    setRecorderState({ isRecording: true, uri: "file://rec.m4a" });
    mockStop.mockResolvedValue("file://rec.m4a");
    mockTranscribe.mockResolvedValue("   ");

    const renderer = await renderScreen();
    await stopRecording(renderer);

    expect(statusText(renderer)).toBe("Δεν ακούστηκε τίποτα. Ηχογράφησε ξανά.");
    const strings = allStrings(renderer);
    expect(strings.filter((s) => s === "Δεν ακούστηκε τίποτα. Ηχογράφησε ξανά.")).toHaveLength(1);
    expect(strings).not.toContain("Δεν καταγράφηκε ομιλία");
  });

  it("shows the fixed error copy and «Δοκίμασε ξανά», never «Σφάλμα» or the raw message, and logs the raw error", async () => {
    setRecorderState({ isRecording: true, uri: "file://rec.m4a" });
    mockStop.mockResolvedValue("file://rec.m4a");
    mockTranscribe.mockRejectedValueOnce(new Error("network down"));

    const renderer = await renderScreen();
    await stopRecording(renderer);

    expect(statusText(renderer)).toBe("Κάτι πήγε στραβά, δοκίμασε ξανά.");
    const strings = allStrings(renderer);
    expect(strings).not.toContain("Σφάλμα");
    expect(strings.join("|")).not.toContain("network down");
    expect(renderer.root.findByProps({ testID: "record-retry" }).props.label).toBe("Δοκίμασε ξανά");
    expect(consoleError).toHaveBeenCalledWith(
      expect.stringContaining("[RecordScreen:"),
      "network down",
    );
  });

  it("says «Ρυθμίσεις iPhone» in the denied-permission explanation", async () => {
    setRecorderState({ permissionGranted: false, canAskAgain: false });
    expect(statusText(await renderScreen())).toBe(
      "Η πρόσβαση στο μικρόφωνο έχει απορριφθεί. Ενεργοποίησέ την από τις Ρυθμίσεις iPhone.",
    );
  });

  it("announces nothing on mount or a re-render, even when it mounts mid-recording", async () => {
    const renderer = await renderScreen();
    await rerender(renderer);
    setRecorderState({ isRecording: true, elapsed: 3, uri: "file://rec.m4a" });
    const recording = await renderScreen();
    await rerender(recording);
    expect(announce).not.toHaveBeenCalled();
  });

  it("announces «Ηχογράφηση» once when recording starts, and never the ticking timer", async () => {
    const renderer = await renderScreen();
    setRecorderState({ isRecording: true, elapsed: 0, uri: "file://rec.m4a" });
    await rerender(renderer);
    for (const elapsed of [1, 2, 3]) {
      setRecorderState({ isRecording: true, elapsed, uri: "file://rec.m4a" });
      await rerender(renderer);
    }
    expect(announced()).toEqual(["Ηχογράφηση"]);
  });

  it("announces each pipeline state once, through to «Η σημείωση αποθηκεύτηκε»", async () => {
    setRecorderState({ isRecording: true, uri: "file://rec.m4a" });
    mockStop.mockResolvedValue("file://rec.m4a");
    let resolveTranscribe!: (v: string) => void;
    mockTranscribe.mockImplementation(
      () =>
        new Promise<string>((r) => {
          resolveTranscribe = r;
        }),
    );
    let resolveExtract!: (v: unknown) => void;
    mockExtractNote.mockImplementation(
      () =>
        new Promise((r) => {
          resolveExtract = r;
        }),
    );
    mockCreate.mockResolvedValue("n42");
    mockGet.mockResolvedValue(mkNote({ id: "n42", summary: "S" }));

    const renderer = await renderScreen();
    await stopRecording(renderer);
    expect(announced()).toEqual(["Μεταγραφή"]);

    await act(async () => {
      resolveTranscribe("a transcript");
    });
    await flushMicrotasks();
    await act(async () => {
      resolveExtract({ summary: "S", people: [], topics: [], action_items: [] });
    });
    await flushMicrotasks();
    await rerender(renderer);

    expect(announced()).toEqual(["Μεταγραφή", "Οργάνωση σημείωσης", "Η σημείωση αποθηκεύτηκε"]);
  });

  it("announces the error and the empty status text once each", async () => {
    setRecorderState({ isRecording: true, uri: "file://rec.m4a" });
    mockStop.mockResolvedValue("file://rec.m4a");
    mockTranscribe.mockRejectedValueOnce(new Error("network down"));
    const failing = await renderScreen();
    await stopRecording(failing);
    await rerender(failing);
    expect(announced().filter((m) => m === "Κάτι πήγε στραβά, δοκίμασε ξανά.")).toHaveLength(1);

    announce.mockClear();
    setRecorderState({ isRecording: true, uri: "file://rec.m4a" });
    mockTranscribe.mockResolvedValue("  ");
    const empty = await renderScreen();
    await stopRecording(empty);
    await rerender(empty);
    expect(announced().filter((m) => m === "Δεν ακούστηκε τίποτα. Ηχογράφησε ξανά.")).toHaveLength(
      1,
    );
  });

  it("moves VoiceOver focus to the card's open-note element once after a save", async () => {
    setRecorderState({ isRecording: true, uri: "file://rec.m4a" });
    mockStop.mockResolvedValue("file://rec.m4a");
    mockTranscribe.mockResolvedValue("a transcript");
    mockExtractNote.mockResolvedValue({ summary: "S", people: [], topics: [], action_items: [] });
    mockCreate.mockResolvedValue("n42");
    mockGet.mockResolvedValue(mkNote({ id: "n42", summary: "S" }));

    const renderer = await renderWithNodes();
    await stopRecording(renderer);
    await rerender(renderer);

    const focusCalls = sendEvent.mock.calls.filter((call) => call[1] === "focus");
    expect(focusCalls).toHaveLength(1);
  });

  it("puts the hero and the text toggle on PressableScale, the toggle keeping its full label", async () => {
    const renderer = await renderScreen();
    const hero = renderer.root.findByProps({ testID: "record-button" });
    expect(hero.type).toBe(PressableScale);
    expect(hero.props.accessibilityRole).toBe("button");
    expect(hero.props.accessibilityState).toEqual({ disabled: false, busy: false });

    const toggle = renderer.root.findByProps({ testID: "record-text-toggle" });
    expect(toggle.type).toBe(PressableScale);
    expect(toggle.props.accessibilityLabel).toBe("Γράψε σημείωση με πληκτρολόγιο");
    // No pressed-opacity style functions left on either.
    expect(typeof hero.props.style).not.toBe("function");
    expect(typeof toggle.props.style).not.toBe("function");
  });

  it("labels the text-mode input «Κείμενο σημείωσης»", async () => {
    const renderer = await renderScreen();
    await act(async () => {
      renderer.root.findByProps({ testID: "record-text-toggle" }).props.onPress();
    });
    expect(
      renderer.root.findAllByProps({ accessibilityLabel: "Κείμενο σημείωσης" }).length,
    ).toBeGreaterThan(0);
  });

  it("keeps the result card un-grouped: the card is no VoiceOver element of its own, NoteCard's open-note element is", async () => {
    setRecorderState({ isRecording: true, uri: "file://rec.m4a" });
    mockStop.mockResolvedValue("file://rec.m4a");
    mockTranscribe.mockResolvedValue("a transcript");
    mockExtractNote.mockResolvedValue({ summary: "S", people: [], topics: [], action_items: [] });
    mockCreate.mockResolvedValue("n42");
    mockGet.mockResolvedValue(mkNote({ id: "n42", summary: "S" }));

    const renderer = await renderScreen();
    await stopRecording(renderer);

    const card = renderer.root.findByProps({ testID: "record-note-card" });
    expect(card.type).toBe(PressableScale);
    expect(card.props.accessible).toBe(false);
    expect(card.findByType(NoteCard).props.onOpen).toEqual(expect.any(Function));
    const open = renderer.root.findAll(
      (n) => typeof n.type === "string" && n.props.testID === "note-card-open",
    );
    expect(open[0].props.accessibilityLabel).toBe("Άνοιγμα σημείωσης, S");
  });

  describe("reduced motion", () => {
    it("morphs and crossfades with animation normally", async () => {
      setRecorderState({ isRecording: true, uri: "file://rec.m4a" });
      await renderScreen();
      expect(mockWithSpring).toHaveBeenCalled();
      expect(mockWithTiming).toHaveBeenCalled();
    });

    it("skips the morph spring, icon crossfade and timer entry", async () => {
      mockReducedMotion = true;
      setRecorderState({ isRecording: true, elapsed: 7, uri: "file://rec.m4a" });
      const renderer = await renderScreen();
      setRecorderState({ isRecording: false, uri: "file://rec.m4a" });
      await rerender(renderer);
      setRecorderState({ isRecording: true, elapsed: 0, uri: "file://rec.m4a" });
      await rerender(renderer);

      expect(mockWithSpring).not.toHaveBeenCalled();
      expect(mockWithTiming).not.toHaveBeenCalled();
    });
  });
});

describe("RecordScreen — recorder safety (6a)", () => {
  const mockResume = jest.fn();
  const mockDiscard = jest.fn();
  const mockDeleteRecording = deleteRecording as jest.Mock;
  const actualUseRecorder = jest.requireActual("../src/hooks/useRecorder").useRecorder;
  let alert: jest.SpyInstance;
  let announce: jest.SpyInstance;

  type AlertButton = { text: string; style?: string; onPress?: () => unknown };

  beforeEach(() => {
    navigation.dispatch = jest.fn();
    mockResume.mockReset();
    mockDiscard.mockReset().mockResolvedValue(undefined);
    mockAudioRecorder.uri = "file://take.m4a";
    mockAudioRecorder.stop.mockReset().mockImplementation(() => Promise.resolve());
    mockAudioStatus = { isRecording: false, durationMillis: 0 };
    alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
  });

  afterEach(() => {
    alert.mockRestore();
    announce.mockRestore();
  });

  function recorder(overrides: Record<string, unknown> = {}) {
    setRecorderState({ resume: mockResume, discard: mockDiscard, ...overrides } as never);
  }

  async function rerender(renderer: ReactTestRenderer) {
    await act(async () => {
      renderer.update(recordElement());
    });
  }

  function hero(renderer: ReactTestRenderer) {
    return renderer.root.findByProps({ testID: "record-button" });
  }

  function statusText(renderer: ReactTestRenderer): string {
    return renderer.root
      .findByProps({ testID: "record-status" })
      .findAllByType(Text)
      .flatMap((node) => React.Children.toArray(node.props.children))
      .filter((child): child is string => typeof child === "string")
      .join("");
  }

  function guard() {
    const calls = mockUsePreventRemove.mock.calls;
    const [prevent, callback] = calls[calls.length - 1];
    return { prevent: prevent as boolean, callback: callback as (e: unknown) => void };
  }

  // What native-stack does with a back tap or swipe.
  async function attemptLeave(action: object) {
    const { prevent, callback } = guard();
    await act(async () => {
      if (prevent) callback({ data: { action } });
      else navigation.dispatch(action);
    });
  }

  function alertButton(text: string): AlertButton {
    const buttons = alert.mock.calls[alert.mock.calls.length - 1][2] as AlertButton[];
    return buttons.find((b) => b.text === text)!;
  }

  async function press(button: AlertButton) {
    await act(async () => {
      await button.onPress?.();
    });
  }

  it("runs one pipeline for a double-tapped stop", async () => {
    recorder({ isRecording: true });
    mockStop.mockResolvedValue("file://rec.m4a");
    mockTranscribe.mockResolvedValue("a transcript");
    mockExtractNote.mockResolvedValue({ summary: "S", people: [], topics: [], action_items: [] });
    mockCreate.mockResolvedValue("n42");
    mockGet.mockResolvedValue(mkNote({ id: "n42" }));

    const renderer = await renderScreen();
    await act(async () => {
      const button = stopButton(renderer);
      button.props.onPress();
      button.props.onPress();
    });
    await flushMicrotasks();

    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(mockTranscribe).toHaveBeenCalledTimes(1);
    expect(mockTranscribe).toHaveBeenCalledWith("file://rec.m4a");
  });

  it("disables the hero from the stop tap until the take reaches the pipeline", async () => {
    recorder({ isRecording: true });
    let finishStop!: (uri: string) => void;
    mockStop.mockImplementation(
      () =>
        new Promise<string>((r) => {
          finishStop = r;
        }),
    );

    const renderer = await renderScreen();
    await act(async () => {
      stopButton(renderer).props.onPress();
    });
    recorder({ isRecording: false });
    await rerender(renderer);

    expect(hero(renderer).props.disabled).toBe(true);
    expect(hero(renderer).props.accessibilityState).toEqual({ disabled: true, busy: true });
    expect(statusText(renderer)).toBe("Μεταγραφή…");
    expect(mockTranscribe).not.toHaveBeenCalled();

    mockTranscribe.mockResolvedValue("   ");
    await act(async () => {
      finishStop("file://rec.m4a");
    });
    await flushMicrotasks();
    expect(mockTranscribe).toHaveBeenCalledWith("file://rec.m4a");
  });

  it("never runs the pipeline without a file: logs, and shows the error status", async () => {
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
    recorder({ isRecording: true, uri: "file://render-time.m4a" });
    mockStop.mockResolvedValue(null);

    const renderer = await renderScreen();
    await act(async () => {
      stopButton(renderer).props.onPress();
    });
    recorder({ isRecording: false, uri: "file://render-time.m4a" });
    await rerender(renderer);
    await flushMicrotasks();

    expect(mockTranscribe).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalledWith(
      "[RecordScreen:handleStop] no recording file after stop",
    );
    expect(statusText(renderer)).toBe("Κάτι πήγε στραβά, δοκίμασε ξανά.");
    consoleError.mockRestore();
  });

  function texts(node: ReturnType<ReactTestRenderer["root"]["findByProps"]>): string {
    return node
      .findAllByType(Text)
      .flatMap((n) => React.Children.toArray(n.props.children))
      .filter((child): child is string => typeof child === "string")
      .join("");
  }

  it("shows a system pause as «Η ηχογράφηση διακόπηκε · 0:20» with the keep hint, no dot", async () => {
    recorder({ paused: true, elapsed: 20 });
    const renderer = await renderScreen();
    const status = renderer.root.findByProps({ testID: "record-status" });

    const hint = renderer.root
      .findAllByType(Text)
      .find((n) => n.props.testID === "record-paused-hint")!;
    expect(hint.props.children).toBe("Πάτα το κουμπί για να κρατήσεις όσα είπες.");
    expect(StyleSheet.flatten(hint.props.style)).toMatchObject({
      fontSize: 13,
      lineHeight: 18,
      color: colors.inverseMuted,
    });
    expect(statusText(renderer)).toBe(
      "Η ηχογράφηση διακόπηκε · 0:20" + "Πάτα το κουμπί για να κρατήσεις όσα είπες.",
    );
    const timer = status
      .findAllByType(Text)
      .find((n) => React.Children.toArray(n.props.children).includes("0:20"))!;
    expect(StyleSheet.flatten(timer.props.style)).toMatchObject({
      color: colors.inverseText,
      fontVariant: ["tabular-nums"],
    });
    expect(renderer.root.findAllByProps({ testID: "record-dot" })).toHaveLength(0);
    expect(texts(renderer.root)).not.toContain("Σε παύση");
    expect(renderer.root.findAllByProps({ testID: "record-text-toggle" })).toHaveLength(0);
  });

  it("offers no «Συνέχεια»: the take can only be kept or discarded", async () => {
    recorder({ paused: true, elapsed: 20 });
    const renderer = await renderScreen();

    expect(texts(renderer.root)).not.toContain("Συνέχεια");
    expect(renderer.root.findAllByProps({ label: "Συνέχεια" })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ testID: "record-resume" })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ testID: "record-discard" }).length).toBeGreaterThan(0);
  });

  it("keeps the hero red while paused, labelled «Αποθήκευση ηχογράφησης»", async () => {
    recorder({ paused: true, elapsed: 20 });
    const renderer = await renderScreen();

    expect(hero(renderer).props.accessibilityLabel).toBe("Αποθήκευση ηχογράφησης");
    const fill = renderer.root.findByProps({ testID: "record-button-fill" });
    expect(StyleSheet.flatten(fill.props.style).backgroundColor).toBe(colors.inverseRecording);

    recorder({ isRecording: true, elapsed: 20 });
    await rerender(renderer);
    expect(hero(renderer).props.accessibilityLabel).toBe("Διακοπή ηχογράφησης");
  });

  it("announces «Η ηχογράφηση διακόπηκε» once when entering the pause", async () => {
    recorder({ isRecording: true, elapsed: 20 });
    const renderer = await renderScreen();
    recorder({ paused: true, elapsed: 20 });
    await rerender(renderer);
    await rerender(renderer);

    expect(announce.mock.calls.map((c) => c[0])).toEqual(["Η ηχογράφηση διακόπηκε"]);
  });

  it("keeps the take from a pause: the hero stops it and runs the pipeline with the file from stop()", async () => {
    recorder({ paused: true, elapsed: 20, uri: "file://render-time.m4a" });
    mockStop.mockResolvedValue("file://kept.m4a");
    mockTranscribe.mockResolvedValue("   ");
    const renderer = await renderScreen();

    await act(async () => {
      hero(renderer).props.onPress();
    });
    await flushMicrotasks();

    expect(mockStart).not.toHaveBeenCalled();
    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(mockTranscribe).toHaveBeenCalledTimes(1);
    expect(mockTranscribe).toHaveBeenCalledWith("file://kept.m4a");
    expect(mockResume).not.toHaveBeenCalled();
  });

  it("offers «Απόρριψη» only while a take is open, as a 44pt text button", async () => {
    expect((await renderScreen()).root.findAllByProps({ testID: "record-discard" })).toHaveLength(
      0,
    );

    for (const state of [{ isRecording: true }, { paused: true, elapsed: 3 }]) {
      recorder(state);
      const renderer = await renderScreen();
      const discard = renderer.root.findByProps({ testID: "record-discard" });
      expect(discard.type).toBe(PressableScale);
      expect(discard.props.accessibilityRole).toBe("button");
      expect(discard.props.accessibilityLabel).toBe("Απόρριψη");
      expect(StyleSheet.flatten(discard.props.style).minHeight).toBe(44);
      const label = discard.findByType(Text);
      expect(StyleSheet.flatten(label.props.style)).toMatchObject({
        fontFamily: "Inter_600SemiBold",
        fontSize: 16,
        color: colors.inverseMuted,
      });
    }
  });

  it("asks before discarding, and only «Απόρριψη» discards", async () => {
    recorder({ isRecording: true });
    const renderer = await renderScreen();

    await act(async () => {
      renderer.root.findByProps({ testID: "record-discard" }).props.onPress();
    });
    expect(alert).toHaveBeenCalledWith(
      "Απόρριψη ηχογράφησης;",
      "Η ηχογράφηση θα χαθεί.",
      expect.any(Array),
    );
    expect(alertButton("Άκυρο").style).toBe("cancel");
    expect(alertButton("Απόρριψη").style).toBe("destructive");

    await press(alertButton("Άκυρο"));
    expect(mockDiscard).not.toHaveBeenCalled();
    await press(alertButton("Απόρριψη"));
    expect(mockDiscard).toHaveBeenCalledTimes(1);
    expect(navigation.dispatch).not.toHaveBeenCalled();
  });

  it("guards leaving only while a take is recording or paused", async () => {
    recorder({ isRecording: false, paused: false });
    await renderScreen();
    expect(guard().prevent).toBe(false);
    recorder({ isRecording: true });
    await renderScreen();
    expect(guard().prevent).toBe(true);
    recorder({ paused: true, elapsed: 5 });
    await renderScreen();
    expect(guard().prevent).toBe(true);
  });

  it("asks on back or swipe; «Άκυρο» stays, «Απόρριψη» discards and then leaves", async () => {
    recorder({ isRecording: true });
    let finishDiscard!: () => void;
    mockDiscard.mockImplementation(
      () =>
        new Promise<void>((r) => {
          finishDiscard = r;
        }),
    );
    await renderScreen();
    const back = { type: "GO_BACK" };

    await attemptLeave(back);
    expect(alert).toHaveBeenCalledWith(
      "Απόρριψη ηχογράφησης;",
      "Η ηχογράφηση θα χαθεί.",
      expect.any(Array),
    );
    await press(alertButton("Άκυρο"));
    expect(navigation.dispatch).not.toHaveBeenCalled();

    let pending!: Promise<unknown>;
    act(() => {
      pending = Promise.resolve(alertButton("Απόρριψη").onPress?.());
    });
    expect(navigation.dispatch).not.toHaveBeenCalled();
    await act(async () => {
      finishDiscard();
      await pending;
    });
    expect(navigation.dispatch).toHaveBeenCalledWith(back);
  });

  describe("with the real recorder", () => {
    beforeEach(() => {
      mockUseRecorder.mockImplementation(actualUseRecorder);
    });

    async function startRecording(renderer: ReactTestRenderer) {
      await act(async () => {
        await hero(renderer).props.onPress();
      });
      mockAudioStatus = { isRecording: true, durationMillis: 4000 };
      await rerender(renderer);
    }

    it("leaves with no question once stop has handed the take off", async () => {
      mockAudioRecorder.stop.mockImplementation(() => new Promise<void>(() => {}));
      const renderer = await renderScreen();
      await startRecording(renderer);
      expect(guard().prevent).toBe(true);

      await act(async () => {
        hero(renderer).props.onPress();
      });
      const back = { type: "GO_BACK" };
      await attemptLeave(back);

      expect(guard().prevent).toBe(false);
      expect(alert).not.toHaveBeenCalled();
      expect(navigation.dispatch).toHaveBeenCalledWith(back);
      expect(renderer.root.findAllByProps({ testID: "record-discard" })).toHaveLength(0);
    });

    it("discards on leave in order: stop, delete the file, then the blocked action", async () => {
      const order: string[] = [];
      mockAudioRecorder.stop.mockImplementation(async () => {
        order.push("stop");
      });
      mockDeleteRecording.mockImplementation((uri: string) => {
        order.push(`deleteRecording ${uri}`);
      });
      (navigation.dispatch as jest.Mock).mockImplementation(() => {
        order.push("dispatch");
      });
      const renderer = await renderScreen();
      await startRecording(renderer);

      await attemptLeave({ type: "GO_BACK" });
      await press(alertButton("Απόρριψη"));

      expect(order).toEqual(["stop", "deleteRecording file://take.m4a", "dispatch"]);
      expect(mockTranscribe).not.toHaveBeenCalled();
    });
  });
});

describe("RecordScreen — processing survives leaving Record (6b)", () => {
  let consoleError: jest.SpyInstance;

  beforeEach(() => {
    consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleError.mockRestore();
  });

  // Record mounted or not under one provider, as App.tsx keeps the run above it.
  function withRecord(shown: boolean) {
    return React.createElement(
      PipelineRunProvider,
      null,
      shown ? React.createElement(RecordScreen, { navigation, route }) : null,
    );
  }

  async function mount() {
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(withRecord(true));
    });
    activeRenderers.push(renderer);
    return renderer;
  }

  async function show(renderer: ReactTestRenderer, shown: boolean) {
    await act(async () => {
      renderer.update(withRecord(shown));
    });
  }

  function statusText(renderer: ReactTestRenderer): string {
    return renderer.root
      .findByProps({ testID: "record-status" })
      .findAllByType(Text)
      .flatMap((node) => React.Children.toArray(node.props.children))
      .filter((child): child is string => typeof child === "string")
      .join("");
  }

  function hero(renderer: ReactTestRenderer) {
    return renderer.root.findByProps({ testID: "record-button" });
  }

  // Stops the take and leaves Record before the pipeline finishes.
  async function stopAndLeave(renderer: ReactTestRenderer) {
    await act(async () => {
      stopButton(renderer).props.onPress();
    });
    await flushMicrotasks();
    setRecorderState();
    await show(renderer, false);
  }

  function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (err: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  }

  beforeEach(() => {
    setRecorderState({ isRecording: true });
    mockStop.mockResolvedValue("file://rec.m4a");
    mockCreate.mockResolvedValue("n1");
    mockGet.mockResolvedValue(mkNote());
    mockExtractNote.mockResolvedValue({ summary: "s", people: [], topics: [], action_items: [] });
  });

  it("reopening Record mid-run shows that run's processing status with the hero disabled", async () => {
    const stt = deferred<string>();
    mockTranscribe.mockReturnValueOnce(stt.promise);
    const renderer = await mount();
    await stopAndLeave(renderer);

    await show(renderer, true);

    expect(statusText(renderer)).toBe("Μεταγραφή…");
    expect(hero(renderer).props.disabled).toBe(true);
    expect(hero(renderer).props.accessibilityState).toEqual({ disabled: true, busy: true });
    await act(async () => {
      stt.resolve("a transcript");
    });
    await flushMicrotasks();
  });

  it("leaving mid-run doesn't cancel it, and Record reopens idle after the save", async () => {
    const stt = deferred<string>();
    mockTranscribe.mockReturnValueOnce(stt.promise);
    const renderer = await mount();
    await stopAndLeave(renderer);

    await act(async () => {
      stt.resolve("a transcript");
    });
    await flushMicrotasks();
    expect(mockCreate).toHaveBeenCalledTimes(1);

    await show(renderer, true);
    expect(statusText(renderer)).toBe("Πάτα για ηχογράφηση");
    expect(renderer.root.findAllByProps({ testID: "record-note-card" })).toHaveLength(0);
    expect(hero(renderer).props.disabled).toBe(false);
  });

  it("a run that failed after leaving reopens Record on the error with «Δοκίμασε ξανά»", async () => {
    const stt = deferred<string>();
    mockTranscribe.mockReturnValueOnce(stt.promise);
    const renderer = await mount();
    await stopAndLeave(renderer);

    await act(async () => {
      stt.reject(new Error("network down"));
    });
    await flushMicrotasks();

    await show(renderer, true);
    expect(statusText(renderer)).toBe("Κάτι πήγε στραβά, δοκίμασε ξανά.");
    const retryButton = renderer.root.findByProps({ testID: "record-retry" });

    mockTranscribe.mockResolvedValueOnce("a transcript");
    await act(async () => {
      await retryButton.props.onPress();
    });
    await flushMicrotasks();

    expect(mockTranscribe).toHaveBeenNthCalledWith(2, "file://rec.m4a");
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(statusText(renderer)).toBe("Έτοιμο");
  });

  it("a native stop that throws shows the error status, logs, and runs no pipeline", async () => {
    const failure = new Error("native stop failed");
    mockStop.mockRejectedValue(failure);
    const renderer = await mount();

    await act(async () => {
      stopButton(renderer).props.onPress();
    });
    setRecorderState();
    await show(renderer, true);
    await flushMicrotasks();

    expect(consoleError).toHaveBeenCalledWith(
      "[RecordScreen:handleStop] failed to stop recording",
      failure,
    );
    expect(statusText(renderer)).toBe("Κάτι πήγε στραβά, δοκίμασε ξανά.");
    expect(mockTranscribe).not.toHaveBeenCalled();
    expect(hero(renderer).props.disabled).toBe(false);
  });
});

describe("RecordScreen — recorder limits and feedback (6c)", () => {
  const mockDiscard = jest.fn();
  const mockDeleteRecording = deleteRecording as jest.Mock;
  const actualUseRecorder = jest.requireActual("../src/hooks/useRecorder").useRecorder;
  let alert: jest.SpyInstance;
  let announce: jest.SpyInstance;
  // React Native's AppState mock has a jest.fn() here, not the string the
  // real module holds; auto-stop reads it.
  const appState = AppState as unknown as { currentState: unknown };
  const mockedCurrentState = appState.currentState;

  type AlertButton = { text: string; style?: string; onPress?: () => unknown };

  beforeEach(() => {
    appState.currentState = "active";
    navigation.dispatch = jest.fn();
    mockDiscard.mockReset().mockResolvedValue(undefined);
    mockAudioRecorder.uri = "file://take.m4a";
    mockAudioRecorder.stop.mockReset().mockImplementation(() => Promise.resolve());
    mockAudioStatus = { isRecording: false, durationMillis: 0 };
    mockStop.mockResolvedValue("file://rec.m4a");
    mockTranscribe.mockResolvedValue("a transcript");
    mockExtractNote.mockResolvedValue({ summary: "S", people: [], topics: [], action_items: [] });
    mockCreate.mockResolvedValue("n1");
    mockGet.mockResolvedValue(mkNote());
    alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
  });

  afterEach(() => {
    appState.currentState = mockedCurrentState;
    alert.mockRestore();
    announce.mockRestore();
  });

  // A take at `ms`, recording unless paused.
  function take(ms: number, { paused = false, level = 0 } = {}) {
    setRecorderState({
      isRecording: !paused,
      paused,
      elapsed: Math.floor(ms / 1000),
      elapsedMs: ms,
      level,
      discard: mockDiscard,
    } as never);
  }

  async function rerender(renderer: ReactTestRenderer) {
    await act(async () => {
      renderer.update(recordElement());
    });
  }

  async function at(
    renderer: ReactTestRenderer,
    ms: number,
    options?: { paused?: boolean; level?: number },
  ) {
    take(ms, options);
    await rerender(renderer);
  }

  function countdown(renderer: ReactTestRenderer) {
    return renderer.root.findAll(
      (node) => node.props.testID === "record-countdown" && node.type === Text,
    );
  }

  function countdownText(renderer: ReactTestRenderer): string {
    return React.Children.toArray(countdown(renderer)[0].props.children).join("");
  }

  function announced(message: string) {
    return announce.mock.calls.filter(([m]) => m === message).length;
  }

  function alertButton(text: string): AlertButton {
    const buttons = alert.mock.calls[alert.mock.calls.length - 1][2] as AlertButton[];
    return buttons.find((b) => b.text === text)!;
  }

  describe("countdown", () => {
    it("starts at 2:30, not before: «Απομένουν 0:30», then counts down", async () => {
      take(TAKE_WARNING_MS - 1);
      const renderer = await renderScreen();
      expect(countdown(renderer)).toHaveLength(0);

      await at(renderer, TAKE_WARNING_MS);
      expect(countdownText(renderer)).toBe("Απομένουν 0:30");

      await at(renderer, TAKE_WARNING_MS + 1000);
      expect(countdownText(renderer)).toBe("Απομένουν 0:29");
    });

    it("is a second line in inverseText with tabular digits", async () => {
      take(TAKE_WARNING_MS + 5000);
      const renderer = await renderScreen();
      const style = StyleSheet.flatten(countdown(renderer)[0].props.style);
      expect(style.color).toBe(colors.inverseText);
      expect(style.fontVariant).toEqual(["tabular-nums"]);
      expect(renderer.root.findAllByProps({ testID: "record-paused-hint" })).toHaveLength(0);
    });

    it("is not shown while paused: the keep hint is", async () => {
      take(TAKE_WARNING_MS + 10000, { paused: true });
      const renderer = await renderScreen();
      expect(countdown(renderer)).toHaveLength(0);
      expect(renderer.root.findAllByProps({ testID: "record-paused-hint" }).length).toBeGreaterThan(
        0,
      );
    });

    it("is announced once per take: not on a re-render, not after a pause", async () => {
      take(TAKE_WARNING_MS - 1000);
      const renderer = await renderScreen();
      expect(announced("Απομένουν 30 δευτερόλεπτα")).toBe(0);

      await at(renderer, TAKE_WARNING_MS);
      await at(renderer, TAKE_WARNING_MS + 100);
      await at(renderer, TAKE_WARNING_MS + 5000, { paused: true });
      await at(renderer, TAKE_WARNING_MS + 5100);
      expect(announced("Απομένουν 30 δευτερόλεπτα")).toBe(1);
    });

    it("is announced again on the next take", async () => {
      take(TAKE_WARNING_MS);
      const renderer = await renderScreen();
      expect(announced("Απομένουν 30 δευτερόλεπτα")).toBe(1);

      setRecorderState();
      await rerender(renderer);
      await at(renderer, TAKE_WARNING_MS);
      expect(announced("Απομένουν 30 δευτερόλεπτα")).toBe(2);
    });
  });

  describe("auto-stop at 3:00", () => {
    it("stops at 3:00, not before, and hands the file to the pipeline once", async () => {
      take(MAX_TAKE_MS - 1);
      const renderer = await renderScreen();
      expect(mockStop).not.toHaveBeenCalled();

      await at(renderer, MAX_TAKE_MS);
      await flushMicrotasks();

      expect(mockStop).toHaveBeenCalledTimes(1);
      expect(mockTranscribe).toHaveBeenCalledTimes(1);
      expect(mockTranscribe).toHaveBeenCalledWith("file://rec.m4a");
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });

    it("a stop tap in the same tick still stops once and runs one pipeline", async () => {
      take(MAX_TAKE_MS - 50);
      const renderer = await renderScreen();

      await act(async () => {
        take(MAX_TAKE_MS);
        renderer.update(recordElement());
        stopButton(renderer).props.onPress();
      });
      await flushMicrotasks();

      expect(mockStop).toHaveBeenCalledTimes(1);
      expect(mockTranscribe).toHaveBeenCalledTimes(1);
    });

    it("never stops a paused take, even past 3:00", async () => {
      take(MAX_TAKE_MS + 20000, { paused: true });
      const renderer = await renderScreen();
      await at(renderer, MAX_TAKE_MS + 30000, { paused: true });
      await flushMicrotasks();

      expect(mockStop).not.toHaveBeenCalled();
    });

    it("never stops while the app is not active", async () => {
      appState.currentState = "background";
      take(MAX_TAKE_MS - 100);
      const renderer = await renderScreen();
      await at(renderer, MAX_TAKE_MS);
      await flushMicrotasks();

      expect(mockStop).not.toHaveBeenCalled();
    });

    // As the real recorder does (6a): the take reads as handed off as soon as
    // stop begins.
    function stopHandsOff(result: Promise<string>) {
      mockStop.mockImplementation(() => {
        setRecorderState({ discard: mockDiscard } as never);
        return result;
      });
    }

    it("announces the limit once, instead of «Μεταγραφή»", async () => {
      let finishStop!: (uri: string) => void;
      stopHandsOff(
        new Promise<string>((r) => {
          finishStop = r;
        }),
      );
      take(MAX_TAKE_MS - 100);
      const renderer = await renderScreen();
      await at(renderer, MAX_TAKE_MS);

      expect(announced("Έφτασες το όριο των τριών λεπτών. Μεταγραφή")).toBe(1);
      expect(announced("Μεταγραφή")).toBe(0);
      await act(async () => {
        finishStop("file://rec.m4a");
      });
      await flushMicrotasks();
      expect(announced("Έφτασες το όριο των τριών λεπτών. Μεταγραφή")).toBe(1);
    });

    it("a manual stop still announces «Μεταγραφή», also after an earlier auto-stopped take", async () => {
      stopHandsOff(Promise.resolve("file://rec.m4a"));
      take(MAX_TAKE_MS);
      const renderer = await renderScreen();
      await flushMicrotasks();
      expect(announced("Έφτασες το όριο των τριών λεπτών. Μεταγραφή")).toBe(1);

      await act(async () => {
        await renderer.root.findByProps({ testID: "record-button" }).props.onPress();
      });
      await at(renderer, 5000);
      let finishStop!: (uri: string) => void;
      stopHandsOff(
        new Promise<string>((r) => {
          finishStop = r;
        }),
      );
      await act(async () => {
        stopButton(renderer).props.onPress();
      });

      expect(announced("Μεταγραφή")).toBe(1);
      expect(announced("Έφτασες το όριο των τριών λεπτών. Μεταγραφή")).toBe(1);
      await act(async () => {
        finishStop("file://rec.m4a");
      });
      await flushMicrotasks();
    });

    it("a discard question open at 3:00: the save wins, and «Απόρριψη» just leaves", async () => {
      mockUseRecorder.mockImplementation(actualUseRecorder);
      const renderer = await renderScreen();
      await act(async () => {
        await renderer.root.findByProps({ testID: "record-button" }).props.onPress();
      });
      mockAudioStatus = { isRecording: true, durationMillis: MAX_TAKE_MS - 1000 };
      await rerender(renderer);

      const calls = mockUsePreventRemove.mock.calls;
      const [prevent, callback] = calls[calls.length - 1];
      expect(prevent).toBe(true);
      const back = { type: "GO_BACK" };
      await act(async () => {
        callback({ data: { action: back } });
      });
      expect(alert).toHaveBeenCalledTimes(1);

      mockAudioStatus = { isRecording: true, durationMillis: MAX_TAKE_MS };
      await rerender(renderer);
      await flushMicrotasks();
      expect(mockAudioRecorder.stop).toHaveBeenCalledTimes(1);
      expect(mockTranscribe).toHaveBeenCalledWith("file://take.m4a");

      await act(async () => {
        await alertButton("Απόρριψη").onPress?.();
      });
      await flushMicrotasks();

      expect(navigation.dispatch).toHaveBeenCalledWith(back);
      expect(mockAudioRecorder.stop).toHaveBeenCalledTimes(1);
      expect(mockCreate).toHaveBeenCalledTimes(1);
      // The file goes only after its save, never because of the discard.
      expect(mockDeleteRecording).toHaveBeenCalledTimes(1);
      expect(mockDeleteRecording.mock.invocationCallOrder[0]).toBeGreaterThan(
        mockCreate.mock.invocationCallOrder[0],
      );
    });
  });

  describe("level meter", () => {
    it("shows only while a take is open, with the recorder's level", async () => {
      const renderer = await renderScreen();
      expect(renderer.root.findAllByType(RecordLevelMeter)).toHaveLength(0);

      await at(renderer, 4000, { level: 0.42 });
      const meter = renderer.root.findByType(RecordLevelMeter);
      expect(meter.props.level).toBe(0.42);
      expect(meter.props.paused).toBe(false);
    });

    it("is the still track while paused", async () => {
      take(9000, { paused: true });
      const renderer = await renderScreen();
      expect(renderer.root.findByType(RecordLevelMeter).props.paused).toBe(true);
    });

    it("follows the reduced-motion preference", async () => {
      mockReducedMotion = true;
      take(4000, { level: 0.5 });
      const renderer = await renderScreen();
      expect(renderer.root.findByType(RecordLevelMeter).props.reducedMotion).toBe(true);
      mockReducedMotion = false;
    });
  });
});

// Android has no «Ρυθμίσεις iPhone»: the open-settings button names it plainly.
describe("RecordScreen — open-settings label on Android", () => {
  it("reads «Άνοιγμα Ρυθμίσεων» and opens the system settings", async () => {
    const restoreOS = jest.replaceProperty(Platform, "OS", "android").restore;
    const openSettings = jest.spyOn(Linking, "openSettings").mockResolvedValue();
    openSettings.mockClear();
    try {
      setRecorderState({ permissionGranted: false, canAskAgain: false });
      const renderer = await renderScreen();

      expect(
        renderer.root.findAllByProps({ accessibilityLabel: "Άνοιγμα Ρυθμίσεων iPhone" }),
      ).toHaveLength(0);
      const action = renderer.root.findByProps({ testID: "record-permission-action" });
      expect(action.props.label).toBe("Άνοιγμα Ρυθμίσεων");
      await act(async () => {
        action.props.onPress();
      });
      expect(openSettings).toHaveBeenCalledTimes(1);
      expect(mockRequestPermission).not.toHaveBeenCalled();
    } finally {
      openSettings.mockRestore();
      restoreOS();
    }
  });

  it("words the denied-permission explanation without iPhone", async () => {
    const restoreOS = jest.replaceProperty(Platform, "OS", "android").restore;
    try {
      setRecorderState({ permissionGranted: false, canAskAgain: false });
      const renderer = await renderScreen();
      const status = renderer.root
        .findByProps({ testID: "record-status" })
        .findAllByType(Text)
        .flatMap((node) => React.Children.toArray(node.props.children))
        .filter((child): child is string => typeof child === "string")
        .join("");
      expect(status).toBe(
        "Η πρόσβαση στο μικρόφωνο έχει απορριφθεί. Ενεργοποίησέ την από τις Ρυθμίσεις.",
      );
    } finally {
      restoreOS();
    }
  });
});
