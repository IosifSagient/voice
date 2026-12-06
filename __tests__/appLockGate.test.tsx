// The real App.tsx gate with the real useAuth, useAppLock, inboundLinks,
// navigationRef, linking config and navigators. Mocked at the edges only:
// Linking, auth storage, biometrics, fonts, and the screens themselves.
//
// Everything is required fresh inside setup() because inboundLinks reads the
// launch URL on load (one JS process per test).
import type { ReactTestRenderer } from "react-test-renderer";

const RECORD = "asklisa-dev://record";
const SESSION = { user: { id: "u1" } };

const mockGetSession = jest.fn();
const mockAuthenticate = jest.fn();
const mockHasHardware = jest.fn();
const mockIsEnrolled = jest.fn();
const mockGetItem = jest.fn();
const mockDrainLog: string[] = [];
let mockAuthListener: ((event: string, session: unknown) => void) | null = null;
// Record's open take and its pipeline run, driven from the tests below.
let mockSetTakeOpen: ((open: boolean) => void) | null = null;
let mockRecordRun: { runFromUri: (uri: string) => Promise<void> } | null = null;
const mockTranscribe = jest.fn();
const mockCreate = jest.fn();
const mockDeleteRecording = jest.fn();

jest.mock("../src/services/authService", () => ({
  getSession: mockGetSession,
  onAuthStateChange: (listener: (event: string, session: unknown) => void) => {
    mockAuthListener = listener;
    return () => {};
  },
  signIn: jest.fn(),
  signUp: jest.fn(),
  signOut: jest.fn(),
}));

jest.mock("expo-local-authentication", () => ({
  hasHardwareAsync: mockHasHardware,
  isEnrolledAsync: mockIsEnrolled,
  authenticateAsync: mockAuthenticate,
}));

jest.mock("expo-secure-store", () => ({
  getItemAsync: mockGetItem,
  setItemAsync: jest.fn(),
}));

jest.mock("expo-splash-screen", () => ({
  preventAutoHideAsync: jest.fn(),
  hideAsync: jest.fn(),
}));

jest.mock("@expo-google-fonts/literata", () => ({ useFonts: () => [true] }));
jest.mock("@expo-google-fonts/inter", () => ({}));
jest.mock("../src/db", () => ({ initDb: jest.fn(() => Promise.resolve()) }));
jest.mock("../src/services/widgetSync", () => ({
  scheduleWidgetSync: jest.fn(),
  clearWidget: jest.fn(),
}));

jest.mock("../src/services/notifications", () => ({
  handleInitialNotification: jest.fn(),
  getPermissionStatus: jest.fn(() => Promise.resolve({ granted: true })),
  ensurePermission: jest.fn(),
  scheduleReminder: jest.fn(),
  cancelReminder: jest.fn(),
}));

jest.mock("../src/services/transcription", () => ({ transcribe: mockTranscribe }));
jest.mock("../src/services/extraction", () => ({
  extractNote: jest.fn(() =>
    Promise.resolve({ summary: "s", people: [], topics: [], action_items: [] }),
  ),
}));
jest.mock("../src/services/notesRepository", () => ({
  notesRepository: {
    create: mockCreate,
    get: jest.fn(() => Promise.resolve(null)),
    setNotificationId: jest.fn(),
  },
}));
jest.mock("../src/services/recordingFiles", () => ({ deleteRecording: mockDeleteRecording }));
jest.mock("../src/lib/useReducedMotionPreference", () => ({
  useReducedMotionPreference: () => true,
}));

jest.mock("../src/hooks/useCalendarSettings", () => ({
  useCalendarSettings: () => ({ loading: false, calendars: [] }),
}));
jest.mock("../src/hooks/useNotificationSettings", () => ({
  useNotificationSettings: () => ({ loading: false }),
}));

// Wraps the real module to observe when the container touches it, and what
// the stack looks like when onReady drains.
jest.mock("../src/services/inboundLinks", () => {
  const actual = jest.requireActual("../src/services/inboundLinks");
  const { navigationRef } = require("../src/lib/navigationRef");
  return {
    ...actual,
    getInitialLinkUrl: jest.fn(actual.getInitialLinkUrl),
    subscribeToLinks: jest.fn(actual.subscribeToLinks),
    drainPendingLink: jest.fn(() => {
      const routes = navigationRef.getRootState().routes.map((r: { name: string }) => r.name);
      mockDrainLog.push(`ready ${routes.join(",")}`);
      actual.drainPendingLink();
    }),
  };
});

function mockScreen(name: string) {
  const { Text } = require("react-native");
  const React = require("react");
  return { [name]: () => React.createElement(Text, null, `screen:${name}`) };
}

jest.mock("../src/screens/NotesListScreen", () => mockScreen("NotesListScreen"));
// The real pipeline hook, so the gate's provider, lock deferral and message
// host are exercised end to end; the recorder is reduced to an open-take flag.
jest.mock("../src/screens/RecordScreen", () => ({
  RecordScreen: () => {
    const React = require("react");
    const { Text } = require("react-native");
    const { useIsFocused } = require("@react-navigation/native");
    const { usePipelineRun } = require("../src/hooks/usePipelineRun");
    const [takeOpen, setTakeOpen] = React.useState(false);
    mockSetTakeOpen = setTakeOpen;
    mockRecordRun = usePipelineRun({ focused: useIsFocused(), takeOpen });
    return React.createElement(Text, null, "screen:RecordScreen");
  },
}));
jest.mock("../src/screens/NoteDetailScreen", () => mockScreen("NoteDetailScreen"));
jest.mock("../src/screens/ChatScreen", () => mockScreen("ChatScreen"));
// Shows its email prop, so App's wiring is visible from here.
jest.mock("../src/screens/HomeScreen", () => {
  const { Text } = require("react-native");
  const React = require("react");
  return {
    HomeScreen: ({ email }: { email?: string }) =>
      React.createElement(Text, null, `screen:HomeScreen email:${email}`),
  };
});
jest.mock("../src/screens/AuthScreen", () => mockScreen("AuthScreen"));
jest.mock("../src/screens/SettingsScreen", () => mockScreen("SettingsScreen"));
jest.mock("../src/screens/ShareReceiveScreen", () => mockScreen("ShareReceiveScreen"));

function setup(initialUrl: string | null = null) {
  jest.resetModules();

  const { Linking, AppState } = require("react-native");
  let emitUrl!: (event: { url: string }) => void;
  jest.spyOn(Linking, "addEventListener").mockImplementation(((_: string, listener: any) => {
    emitUrl = listener;
    return { remove: jest.fn() };
  }) as any);
  jest.spyOn(Linking, "getInitialURL").mockResolvedValue(initialUrl);

  const appStateListeners = new Set<(state: string) => void>();
  AppState.currentState = "active";
  jest.spyOn(AppState, "addEventListener").mockImplementation(((_: string, listener: any) => {
    appStateListeners.add(listener);
    return { remove: () => appStateListeners.delete(listener) };
  }) as any);

  const React = require("react");
  const { act, create } = require("react-test-renderer");
  const inbound = require("../src/services/inboundLinks");
  const { navigationRef } = require("../src/lib/navigationRef");
  const App = require("../App").default;

  let renderer!: ReactTestRenderer;

  const settle = () =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

  return {
    inbound,
    navigationRef,
    settle,
    act,
    routes: (): string[] =>
      navigationRef.getRootState().routes.map((r: { name: string }) => r.name),
    showing: (text: string) =>
      renderer.root.findAll((node) => typeof node.type === "string" && node.children.includes(text))
        .length > 0,
    pressUnlock: async () => {
      const button = renderer.root.find(
        (node) =>
          typeof node.props.onPress === "function" &&
          node.findAll((n) => typeof n.type === "string" && n.children.includes("Ξεκλείδωμα"))
            .length > 0,
      );
      await act(async () => {
        await button.props.onPress();
      });
      await settle();
    },
    mount: async () => {
      await act(async () => {
        renderer = create(React.createElement(App));
      });
      await settle();
    },
    unmount: () =>
      act(async () => {
        renderer?.unmount();
      }),
    emitUrl: (url: string) =>
      act(async () => {
        emitUrl({ url });
      }),
    emitAppState: async (state: string) => {
      AppState.currentState = state;
      await act(async () => {
        [...appStateListeners].forEach((listener) => listener(state));
      });
      await settle();
    },
  };
}

const launchReadSettled = () => new Promise((resolve) => setTimeout(resolve, 0));

let app: ReturnType<typeof setup> | null = null;

// Loads the module tree once, so a cold-cache Babel transform isn't charged to
// whichever test happens to run first.
beforeAll(() => {
  setup();
  jest.restoreAllMocks();
}, 60000);

beforeEach(() => {
  jest.clearAllMocks();
  mockDrainLog.length = 0;
  mockAuthListener = null;
  mockSetTakeOpen = null;
  mockRecordRun = null;
  mockTranscribe.mockResolvedValue("a transcript");
  mockCreate.mockResolvedValue("n1");
  jest.spyOn(console, "log").mockImplementation(() => {});
  mockGetSession.mockResolvedValue({ data: { session: SESSION } });
  mockHasHardware.mockResolvedValue(true);
  mockIsEnrolled.mockResolvedValue(true);
  mockGetItem.mockResolvedValue("true");
  mockAuthenticate.mockResolvedValue({ success: false });
});

afterEach(async () => {
  if (app) await app.unmount();
  app = null;
  jest.restoreAllMocks();
});

describe("App gate — before the lock decision", () => {
  it("while auth is loading: no container, getInitialLinkUrl not called", async () => {
    mockGetSession.mockReturnValue(new Promise(() => {}));
    app = setup(RECORD);
    await launchReadSettled();

    await app.mount();

    expect(app.inbound.getInitialLinkUrl).not.toHaveBeenCalled();
    expect(app.inbound.subscribeToLinks).not.toHaveBeenCalled();
    expect(app.navigationRef.isReady()).toBe(false);
    expect(app.showing("screen:HomeScreen email:undefined")).toBe(false);
    expect(app.showing("screen:AuthScreen")).toBe(false);
    expect(mockAuthenticate).not.toHaveBeenCalled();
  });

  it("auth restored but the setting read pending: still no container", async () => {
    mockGetItem.mockReturnValue(new Promise(() => {}));
    app = setup(RECORD);
    await launchReadSettled();

    await app.mount();

    expect(app.inbound.getInitialLinkUrl).not.toHaveBeenCalled();
    expect(app.navigationRef.isReady()).toBe(false);
    expect(app.showing("screen:HomeScreen email:undefined")).toBe(false);
  });
});

describe("App gate — locked", () => {
  it("shows LockScreen with no container, and a held URL stays held", async () => {
    app = setup();
    await launchReadSettled();

    await app.mount();
    await app.emitUrl(RECORD);

    expect(app.showing("Ξεκλείδωμα")).toBe(true);
    expect(mockAuthenticate).toHaveBeenCalledTimes(1);
    expect(app.inbound.getInitialLinkUrl).not.toHaveBeenCalled();
    expect(app.navigationRef.isReady()).toBe(false);
    expect(mockDrainLog).toEqual([]);
  });

  it("cold launch URL + lock: after unlock, ready Main, then Main,Record", async () => {
    app = setup(RECORD);
    await launchReadSettled();

    await app.mount();
    expect(app.showing("Ξεκλείδωμα")).toBe(true);

    mockAuthenticate.mockResolvedValue({ success: true });
    await app.pressUnlock();

    expect(mockDrainLog).toEqual(["ready Main"]);
    expect(app.routes()).toEqual(["Main", "Record"]);
  });

  it("no replay after that: background and unlock returns to Main only", async () => {
    app = setup(RECORD);
    await launchReadSettled();
    await app.mount();
    mockAuthenticate.mockResolvedValue({ success: true });
    await app.pressUnlock();
    expect(app.routes()).toEqual(["Main", "Record"]);

    mockAuthenticate.mockResolvedValue({ success: false });
    await app.emitAppState("background");
    expect(app.showing("Ξεκλείδωμα")).toBe(true);
    expect(app.navigationRef.isReady()).toBe(false);

    mockAuthenticate.mockResolvedValue({ success: true });
    await app.emitAppState("active");

    expect(app.routes()).toEqual(["Main"]);
    expect(mockGetSession).toHaveBeenCalledTimes(1);
  });

  it("warm link while locked: background, URL, auto-prompt on return, then Main,Record", async () => {
    mockGetItem.mockResolvedValue("true");
    app = setup();
    await launchReadSettled();
    await app.mount();
    mockAuthenticate.mockResolvedValue({ success: true });
    await app.pressUnlock();
    expect(app.routes()).toEqual(["Main"]);
    mockDrainLog.length = 0;
    mockAuthenticate.mockClear();

    await app.emitAppState("background");
    expect(mockAuthenticate).not.toHaveBeenCalled();
    await app.emitUrl(RECORD);
    await app.emitAppState("active");

    expect(mockAuthenticate).toHaveBeenCalledTimes(1);
    expect(mockDrainLog).toEqual(["ready Main"]);
    expect(app.routes()).toEqual(["Main", "Record"]);
  });
});

describe("App gate — not locked", () => {
  it("lock OFF: the container mounts after the decision, and a launch URL pushes", async () => {
    mockGetItem.mockResolvedValue("false");
    app = setup(RECORD);
    await launchReadSettled();

    await app.mount();

    expect(mockAuthenticate).not.toHaveBeenCalled();
    expect(mockDrainLog).toEqual(["ready Main"]);
    expect(app.routes()).toEqual(["Main", "Record"]);
  });

  it("opens on the Tasks tab, with Tasks first and Notes not mounted", async () => {
    mockGetItem.mockResolvedValue("false");
    app = setup();
    await launchReadSettled();

    await app.mount();

    const tabs = app.navigationRef.getRootState().routes[0].state;
    expect(tabs.routes.map((r: { name: string }) => r.name)).toEqual([
      "Tasks",
      "NotesList",
      "Chat",
    ]);
    expect(tabs.index).toBe(0);
    expect(app.showing("screen:HomeScreen email:undefined")).toBe(true);
    expect(app.showing("screen:NotesListScreen")).toBe(false);
  });

  it("passes the session's email to HomeScreen", async () => {
    mockGetItem.mockResolvedValue("false");
    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: "u1", email: "iosif@example.com" } } },
    });
    app = setup();
    await launchReadSettled();

    await app.mount();

    expect(app.showing("screen:HomeScreen email:iosif@example.com")).toBe(true);
  });

  it("signed out: AuthScreen, no prompt, no container", async () => {
    mockGetSession.mockResolvedValue({ data: { session: null } });
    app = setup(RECORD);
    await launchReadSettled();

    await app.mount();

    expect(app.showing("screen:AuthScreen")).toBe(true);
    expect(mockAuthenticate).not.toHaveBeenCalled();
    expect(app.navigationRef.isReady()).toBe(false);
  });
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

// Signed in with the lock on and passed, on Record.
async function unlockedOnRecord() {
  const current = setup();
  await launchReadSettled();
  await current.mount();
  mockAuthenticate.mockResolvedValue({ success: true });
  await current.pressUnlock();
  await current.act(async () => {
    current.navigationRef.navigate("Record");
  });
  await current.settle();
  mockAuthenticate.mockClear();
  return current;
}

describe("App gate — a take open on Record (6b)", () => {
  it("backgrounding with a take open doesn't lock; the next background after it ends does", async () => {
    app = await unlockedOnRecord();
    await app.act(async () => {
      mockSetTakeOpen!(true);
    });

    await app.emitAppState("background");
    expect(app.showing("Ξεκλείδωμα")).toBe(false);
    expect(app.navigationRef.isReady()).toBe(true);
    await app.emitAppState("active");
    expect(mockAuthenticate).not.toHaveBeenCalled();
    expect(app.routes()).toEqual(["Main", "Record"]);
    expect(app.showing("screen:RecordScreen")).toBe(true);

    await app.act(async () => {
      mockSetTakeOpen!(false);
    });
    await app.emitAppState("background");
    expect(app.showing("Ξεκλείδωμα")).toBe(true);
    expect(app.navigationRef.isReady()).toBe(false);
  });
});

describe("App gate — a note run across the lock and sign-out (6b)", () => {
  it("a run that finishes while locked shows «Η σημείωση αποθηκεύτηκε» only after unlock", async () => {
    const stt = deferred<string>();
    mockTranscribe.mockReturnValueOnce(stt.promise);
    app = await unlockedOnRecord();
    await app.act(async () => {
      mockRecordRun!.runFromUri("file://take.m4a");
    });

    mockAuthenticate.mockResolvedValue({ success: false });
    await app.emitAppState("background");
    await app.act(async () => {
      stt.resolve("a transcript");
    });
    await app.settle();

    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(app.showing("Ξεκλείδωμα")).toBe(true);
    expect(app.showing("Η σημείωση αποθηκεύτηκε")).toBe(false);

    mockAuthenticate.mockResolvedValue({ success: true });
    await app.emitAppState("active");

    expect(app.routes()).toEqual(["Main"]);
    expect(app.showing("Η σημείωση αποθηκεύτηκε")).toBe(true);
  });

  it("signing out mid-run saves nothing, deletes the file, and leaves no message for the next sign-in", async () => {
    const stt = deferred<string>();
    mockTranscribe.mockReturnValueOnce(stt.promise);
    app = await unlockedOnRecord();
    await app.act(async () => {
      mockRecordRun!.runFromUri("file://take.m4a");
    });

    await app.act(async () => {
      mockAuthListener!("SIGNED_OUT", null);
    });
    await app.settle();
    expect(app.showing("screen:AuthScreen")).toBe(true);
    expect(mockDeleteRecording).toHaveBeenCalledWith("file://take.m4a");

    await app.act(async () => {
      stt.resolve("a transcript");
    });
    await app.settle();
    expect(mockCreate).not.toHaveBeenCalled();

    await app.act(async () => {
      mockAuthListener!("SIGNED_IN", SESSION);
    });
    await app.settle();
    expect(app.navigationRef.isReady()).toBe(true);
    expect(app.showing("Η σημείωση αποθηκεύτηκε")).toBe(false);
    expect(app.showing("Η σημείωση δεν αποθηκεύτηκε")).toBe(false);
  });
});
