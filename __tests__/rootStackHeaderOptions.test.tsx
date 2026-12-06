// App.tsx's root-stack header options, per platform. On Android any
// headerBackground makes native-stack's header translucent and the screen is
// laid out under it, so Android gets an opaque header color instead. iOS keeps
// its headerBackground. The options are fixed when App.tsx loads, so each case
// loads it fresh with Platform.OS already set. Module edges are mocked as in
// MainTabBar.test.tsx, since nothing here renders the App.
import { colors } from "../src/config/theme";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../src/services/authService", () => ({
  getSession: jest.fn(),
  onAuthStateChange: () => () => {},
  signIn: jest.fn(),
  signUp: jest.fn(),
  signOut: jest.fn(),
}));
jest.mock("expo-splash-screen", () => ({
  preventAutoHideAsync: jest.fn(),
  hideAsync: jest.fn(),
}));
jest.mock("@expo-google-fonts/literata", () => ({ useFonts: () => [true] }));
jest.mock("@expo-google-fonts/inter", () => ({}));
jest.mock("expo-local-authentication", () => ({}));
jest.mock("expo-secure-store", () => ({}));
jest.mock("../src/db", () => ({ initDb: jest.fn() }));
jest.mock("../src/services/widgetSync", () => ({
  scheduleWidgetSync: jest.fn(),
  clearWidget: jest.fn(),
}));
jest.mock("../src/services/notifications", () => ({ handleInitialNotification: jest.fn() }));
jest.mock("../src/services/openaiClient", () => ({}));
jest.mock("../src/services/inboundLinks", () => ({
  drainPendingLink: jest.fn(),
  getInitialLinkUrl: jest.fn(),
  subscribeToLinks: jest.fn(),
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

type HeaderOptions = Record<string, unknown>;

function loadHeaderOptions(os: "ios" | "android") {
  let options!: { root: HeaderOptions; record: HeaderOptions };
  jest.isolateModules(() => {
    const { Platform } = require("react-native");
    jest.replaceProperty(Platform, "OS", os);
    const app = require("../App");
    options = { root: app.rootStackOptions, record: app.recordHeaderOptions };
  });
  return options;
}

afterEach(() => jest.restoreAllMocks());

describe("root stack header options", () => {
  it("Android: no headerBackground, an opaque header in each screen's ground color", () => {
    const { root, record } = loadHeaderOptions("android");

    expect(root).not.toHaveProperty("headerBackground");
    expect(root.headerStyle).toEqual({ backgroundColor: colors.bg });
    expect(root.headerShadowVisible).toBe(false);
    expect(root.headerTintColor).toBe(colors.text);
    expect(root.headerBackButtonDisplayMode).toBe("minimal");

    expect(record).not.toHaveProperty("headerBackground");
    expect(record.headerStyle).toEqual({ backgroundColor: colors.inverseBg });
    expect(record.headerTintColor).toBe(colors.inverseText);
    expect(record.headerShadowVisible).toBe(false);
    expect(record.headerBackButtonMenuEnabled).toBe(false);
    expect(record.title).toBe("");
  });

  it("iOS: keeps headerBackground and sets no headerStyle", () => {
    const { root, record } = loadHeaderOptions("ios");

    expect(typeof root.headerBackground).toBe("function");
    expect(root).not.toHaveProperty("headerStyle");
    expect(root.headerBackButtonDisplayMode).toBe("minimal");

    expect(typeof record.headerBackground).toBe("function");
    expect(record).not.toHaveProperty("headerStyle");
    expect(record.headerBackButtonMenuEnabled).toBe(false);
  });
});
