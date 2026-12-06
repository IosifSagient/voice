// The app-level message host in App.tsx (6b): «Η σημείωση αποθηκεύτηκε» /
// «Η σημείωση δεν αποθηκεύτηκε» for a run that finished away from Record,
// reusing Snackbar. Its wait through the lock screen is covered in
// appLockGate.test.tsx, against the real gate.
import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { AccessibilityInfo } from "react-native";
import { SafeAreaProviderCompat } from "@react-navigation/elements";

const mockStateListeners = new Set<() => void>();
let mockRouteName: string | undefined;
let mockKeyboardVisible = false;

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../src/lib/useKeyboardVisible", () => ({
  useKeyboardVisible: () => mockKeyboardVisible,
}));
jest.mock("../src/lib/useReducedMotionPreference", () => ({
  useReducedMotionPreference: () => true,
}));
jest.mock("../src/lib/navigationRef", () => ({
  navigationRef: {
    isReady: () => mockRouteName !== undefined,
    getCurrentRoute: () => ({ name: mockRouteName }),
    addListener: (_event: string, listener: () => void) => {
      mockStateListeners.add(listener);
      return () => mockStateListeners.delete(listener);
    },
  },
}));
jest.mock("../src/services/authService", () => ({
  getSession: jest.fn(),
  onAuthStateChange: () => () => {},
  signIn: jest.fn(),
  signUp: jest.fn(),
  signOut: jest.fn(),
}));
jest.mock("expo-splash-screen", () => ({ preventAutoHideAsync: jest.fn(), hideAsync: jest.fn() }));
jest.mock("@expo-google-fonts/literata", () => ({ useFonts: () => [true] }));
jest.mock("@expo-google-fonts/inter", () => ({}));
jest.mock("expo-local-authentication", () => ({}));
jest.mock("expo-secure-store", () => ({}));
jest.mock("../src/db", () => ({ initDb: jest.fn() }));
jest.mock("../src/services/widgetSync", () => ({
  scheduleWidgetSync: jest.fn(),
  clearWidget: jest.fn(),
}));
jest.mock("../src/services/openaiClient", () => ({}));
jest.mock("../src/services/inboundLinks", () => ({
  drainPendingLink: jest.fn(),
  getInitialLinkUrl: jest.fn(() => Promise.resolve(null)),
  subscribeToLinks: jest.fn(() => () => {}),
}));
jest.mock("../src/hooks/useCalendarSettings", () => ({ useCalendarSettings: () => ({}) }));
jest.mock("../src/hooks/useNotificationSettings", () => ({ useNotificationSettings: () => ({}) }));
jest.mock("../src/screens/NotesListScreen", () => ({ NotesListScreen: () => null }));
jest.mock("../src/screens/RecordScreen", () => ({ RecordScreen: () => null }));
jest.mock("../src/screens/NoteDetailScreen", () => ({ NoteDetailScreen: () => null }));
jest.mock("../src/screens/ChatScreen", () => ({ ChatScreen: () => null }));
jest.mock("../src/screens/HomeScreen", () => ({ HomeScreen: () => null }));
jest.mock("../src/screens/AuthScreen", () => ({ AuthScreen: () => null }));
jest.mock("../src/screens/LockScreen", () => ({ LockScreen: () => null }));
jest.mock("../src/screens/SettingsScreen", () => ({ SettingsScreen: () => null }));
jest.mock("../src/screens/ShareReceiveScreen", () => ({ ShareReceiveScreen: () => null }));

jest.mock("../src/services/transcription", () => ({ transcribe: jest.fn() }));
jest.mock("../src/services/extraction", () => ({ extractNote: jest.fn() }));
jest.mock("../src/services/notesRepository", () => ({
  notesRepository: { create: jest.fn(), get: jest.fn(), setNotificationId: jest.fn() },
}));
jest.mock("../src/services/notifications", () => ({
  handleInitialNotification: jest.fn(),
  getPermissionStatus: jest.fn(),
  ensurePermission: jest.fn(),
  scheduleReminder: jest.fn(),
  cancelReminder: jest.fn(),
}));
jest.mock("../src/services/recordingFiles", () => ({ deleteRecording: jest.fn() }));

import { PipelineMessageHost } from "../App";
import { Snackbar } from "../src/components/Snackbar";
import { PipelineRunProvider } from "../src/hooks/PipelineRunProvider";
import { usePipelineRun, type PipelineRunState } from "../src/hooks/usePipelineRun";
import { floatingBarLayout } from "../src/lib/floatingBar";
import { spacing } from "../src/config/theme";
import { transcribe } from "../src/services/transcription";
import { extractNote } from "../src/services/extraction";
import { notesRepository } from "../src/services/notesRepository";
import { deleteRecording } from "../src/services/recordingFiles";

const mockTranscribe = transcribe as jest.Mock;
const mockExtractNote = extractNote as jest.Mock;
const mockCreate = notesRepository.create as jest.Mock;
const mockGet = notesRepository.get as jest.Mock;
const mockDeleteRecording = deleteRecording as jest.Mock;

const URI = "file://take.m4a";

let record: PipelineRunState;
let renderer: ReactTestRenderer | null;

function Record({ focused }: { focused: boolean }) {
  record = usePipelineRun({ focused, takeOpen: false });
  return null;
}

// Record stays mounted (for the test to drive runs) and reports its focus.
function tree(recordFocused: boolean) {
  return React.createElement(
    PipelineRunProvider,
    null,
    React.createElement(
      SafeAreaProviderCompat,
      null,
      React.createElement(Record, { focused: recordFocused }),
      React.createElement(PipelineMessageHost),
    ),
  );
}

async function render(recordFocused = false) {
  await act(async () => {
    renderer = create(tree(recordFocused));
  });
}

async function setRecordFocused(focused: boolean) {
  await act(async () => {
    renderer!.update(tree(focused));
  });
}

async function navigateTo(name: string) {
  mockRouteName = name;
  await act(async () => {
    mockStateListeners.forEach((listener) => listener());
  });
}

function snackbar() {
  return renderer!.root.findByType(Snackbar);
}

function hostBottom(): number {
  const style = renderer!.root.findByProps({ testID: "pipeline-message" }).props.style;
  return Object.assign({}, ...style).bottom;
}

async function finishSaved() {
  await act(async () => {
    await record.runFromUri(URI);
  });
}

async function finishFailed() {
  mockTranscribe.mockRejectedValueOnce(new Error("network down"));
  await act(async () => {
    await record.runFromUri(URI);
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  renderer = null;
  mockRouteName = undefined;
  mockKeyboardVisible = false;
  mockStateListeners.clear();
  jest.spyOn(console, "error").mockImplementation(() => {});
  jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
  mockTranscribe.mockResolvedValue("a transcript");
  mockExtractNote.mockResolvedValue({ summary: "s", people: [], topics: [], action_items: [] });
  mockCreate.mockResolvedValue("n1");
  mockGet.mockResolvedValue({
    id: "n1",
    timestamp: 0,
    summary: "s",
    people: [],
    topics: [],
    decisions: [],
    action_items: [],
    transcript: "t",
  });
});

afterEach(async () => {
  if (renderer) {
    await act(async () => {
      renderer!.unmount();
    });
  }
  jest.restoreAllMocks();
});

describe("PipelineMessageHost", () => {
  it("renders nothing with no message", async () => {
    await render();
    expect(renderer!.root.findAllByType(Snackbar)).toHaveLength(0);
  });

  it("shows «Η σημείωση αποθηκεύτηκε» above the floating bar, with no action, announced once", async () => {
    await render();
    await finishSaved();

    expect(snackbar().props.visible).toBe(true);
    expect(snackbar().props.message).toBe("Η σημείωση αποθηκεύτηκε");
    expect(snackbar().props.actionLabel).toBeUndefined();
    expect(snackbar().props.durationMs).toBeUndefined();
    expect(hostBottom()).toBe(floatingBarLayout(0).undoBottom);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(1);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
      "Η σημείωση αποθηκεύτηκε",
    );
  });

  it("shows the empty message with no action", async () => {
    mockTranscribe.mockResolvedValueOnce(" ");
    await render();
    await finishSaved();

    expect(snackbar().props.message).toBe("Δεν ακούστηκε τίποτα. Ηχογράφησε ξανά.");
    expect(snackbar().props.actionLabel).toBeUndefined();
  });

  it("never shows while Record is focused, and shows once Record loses focus", async () => {
    await render();
    await finishSaved();
    await setRecordFocused(true);
    expect(snackbar().props.visible).toBe(false);

    await setRecordFocused(false);
    expect(snackbar().props.visible).toBe(true);
  });

  it("shows nothing for a run that finished with Record focused", async () => {
    await render(true);
    await finishSaved();
    await setRecordFocused(false);

    expect(renderer!.root.findAllByType(Snackbar)).toHaveLength(0);
  });

  it("failed: «Η σημείωση δεν αποθηκεύτηκε» with «Δοκίμασε ξανά» for 8000ms; the action retries the same file", async () => {
    await render();
    await finishFailed();

    expect(snackbar().props.visible).toBe(true);
    expect(snackbar().props.message).toBe("Η σημείωση δεν αποθηκεύτηκε");
    expect(snackbar().props.actionLabel).toBe("Δοκίμασε ξανά");
    expect(snackbar().props.durationMs).toBe(8000);

    await act(async () => {
      snackbar().props.onAction();
    });
    for (let i = 0; i < 6; i++) {
      await act(async () => {
        await Promise.resolve();
      });
    }

    expect(mockTranscribe).toHaveBeenNthCalledWith(2, URI);
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(snackbar().props.message).toBe("Η σημείωση αποθηκεύτηκε");
  });

  it("a failed message timing out deletes nothing", async () => {
    await render();
    await finishFailed();

    await act(async () => {
      snackbar().props.onDismiss();
    });

    expect(snackbar().props.visible).toBe(false);
    expect(mockDeleteRecording).not.toHaveBeenCalled();
    expect(record.canRetry).toBe(true);
  });

  it("sits 16 above the safe-area inset on a pushed screen, and above the bar again on a tab", async () => {
    await render();
    await navigateTo("NoteDetail");
    await finishSaved();
    expect(hostBottom()).toBe(0 + spacing.base);

    await navigateTo("NotesList");
    expect(hostBottom()).toBe(floatingBarLayout(0).undoBottom);
  });

  it("waits while the keyboard is open", async () => {
    mockKeyboardVisible = true;
    await render();
    await finishSaved();

    expect(snackbar().props.visible).toBe(false);
    expect(AccessibilityInfo.announceForAccessibility).not.toHaveBeenCalled();
  });
});
