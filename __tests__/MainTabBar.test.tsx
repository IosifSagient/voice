// The real adapter from App.tsx. Its module edges are mocked as in
// appLockGate.test.tsx, since nothing here needs the App gate itself.
import * as React from "react";
import { Text } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { NavigationContainer, createNavigationContainerRef } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { MainTabBar } from "../App";
import { CaptureButton } from "../src/components/CaptureButton";
import { FloatingTabBar } from "../src/components/FloatingTabBar";
import { PressableScale } from "../src/components/PressableScale";

// The real icon loads its font asynchronously, outside act().
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

let mockKeyboardVisible = false;
jest.mock("../src/lib/useKeyboardVisible", () => ({
  useKeyboardVisible: () => mockKeyboardVisible,
}));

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
// App.tsx's PipelineRunProvider reaches the OpenAI proxy client, which creates
// the Supabase client at import.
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
jest.mock("../src/screens/ShareReceiveScreen", () => ({ ShareReceiveScreen: () => null }));

const STATE = {
  key: "tabs-key",
  index: 0,
  routes: [
    { key: "notes-key", name: "NotesList" },
    { key: "tasks-key", name: "Tasks" },
    { key: "chat-key", name: "Chat" },
  ],
};

function render({ defaultPrevented = false } = {}) {
  const navigation = {
    emit: jest.fn(() => ({ defaultPrevented })),
    dispatch: jest.fn(),
    navigate: jest.fn(),
  };
  const props = {
    state: STATE,
    navigation,
    descriptors: {},
    insets: { top: 0, right: 0, bottom: 34, left: 0 },
  } as unknown as React.ComponentProps<typeof MainTabBar>;
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(React.createElement(MainTabBar, props));
  });
  return { renderer, navigation };
}

const bar = (renderer: ReactTestRenderer) => renderer.root.findByType(FloatingTabBar);

beforeEach(() => {
  mockKeyboardVisible = false;
});

describe("MainTabBar", () => {
  it("maps routes to the spec's labels and icons, keeping the state's order", () => {
    const { renderer } = render();
    expect(bar(renderer).props.tabs).toEqual([
      { key: "notes-key", label: "Σημειώσεις", icon: "document-text-outline" },
      { key: "tasks-key", label: "Εργασίες", icon: "checkmark-done-outline" },
      { key: "chat-key", label: "Chat", icon: "chatbubble-outline" },
    ]);
    expect(bar(renderer).props.activeKey).toBe("notes-key");
    expect(bar(renderer).props.bottom).toBe(34);
  });

  it("selecting another tab emits tabPress, then navigates within the tabs", () => {
    const { renderer, navigation } = render();

    act(() => bar(renderer).props.onSelect("chat-key"));

    expect(navigation.emit).toHaveBeenCalledWith({
      type: "tabPress",
      target: "chat-key",
      canPreventDefault: true,
    });
    expect(navigation.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "NAVIGATE",
        payload: expect.objectContaining({ name: "Chat" }),
        target: "tabs-key",
      }),
    );
  });

  it("respects defaultPrevented", () => {
    const { renderer, navigation } = render({ defaultPrevented: true });
    act(() => bar(renderer).props.onSelect("chat-key"));
    expect(navigation.emit).toHaveBeenCalledTimes(1);
    expect(navigation.dispatch).not.toHaveBeenCalled();
  });

  it("re-tapping the active tab emits but does not navigate", () => {
    const { renderer, navigation } = render();
    act(() => bar(renderer).props.onSelect("notes-key"));
    expect(navigation.emit).toHaveBeenCalledTimes(1);
    expect(navigation.dispatch).not.toHaveBeenCalled();
  });

  it("long press emits tabLongPress", () => {
    const { renderer, navigation } = render();
    act(() => bar(renderer).props.onLongPress("tasks-key"));
    expect(navigation.emit).toHaveBeenCalledWith({ type: "tabLongPress", target: "tasks-key" });
  });

  it("capture navigates to Record", () => {
    const { renderer, navigation } = render();
    act(() => renderer.root.findByType(CaptureButton).props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith("Record");
  });

  it("renders nothing while the keyboard is visible", () => {
    mockKeyboardVisible = true;
    const { renderer } = render();
    expect(renderer.toJSON()).toBeNull();
  });
});

describe("MainTabBar in real navigators", () => {
  it("capture bubbles to the root stack, keeping the tab, and a tab press switches tabs", async () => {
    const ref = createNavigationContainerRef<Record<string, undefined>>();
    const Stack = createNativeStackNavigator();
    const Tab = createBottomTabNavigator();
    const Blank = () => React.createElement(Text, null, "screen");
    // The navigators' generated prop types are too strict for createElement here.
    const h = React.createElement as (...args: any[]) => React.ReactElement;
    const Tabs = () =>
      h(
        Tab.Navigator,
        { tabBar: (props: React.ComponentProps<typeof MainTabBar>) => h(MainTabBar, props) },
        h(Tab.Screen, { name: "NotesList", component: Blank }),
        h(Tab.Screen, { name: "Tasks", component: Blank }),
      );

    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        h(
          NavigationContainer,
          { ref },
          h(
            Stack.Navigator,
            null,
            h(Stack.Screen, { name: "Main", component: Tabs }),
            h(Stack.Screen, { name: "Record", component: Blank }),
          ),
        ),
      );
    });

    const pressTab = renderer.root
      .findAllByType(PressableScale)
      .find((node) => node.props.accessibilityLabel === "Εργασίες")!;
    await act(async () => pressTab.props.onPress());
    await act(async () => renderer.root.findByType(CaptureButton).props.onPress());

    const root = ref.getRootState();
    expect(root.routes.map((route) => route.name)).toEqual(["Main", "Record"]);
    const tabs = root.routes[0].state!;
    expect(tabs.routes[tabs.index!].name).toBe("Tasks");

    await act(async () => renderer.unmount());
  });
});
