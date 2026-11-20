import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Platform, StyleSheet, View, ActivityIndicator } from "react-native";
import {
  CommonActions,
  NavigationContainer,
  type LinkingOptions,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { SafeAreaProviderCompat } from "@react-navigation/elements";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  createBottomTabNavigator,
  type BottomTabBarProps,
} from "@react-navigation/bottom-tabs";
import * as SplashScreen from "expo-splash-screen";
import {
  useFonts,
  Literata_400Regular,
  Literata_500Medium,
  Literata_600SemiBold,
} from "@expo-google-fonts/literata";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";
// Registers the foreground notification handler at module scope (R5) —
// importing this once, here, before anything else runs is enough.
import "./src/services/notifications";
// Registers the app's only 'url' listener and launch-URL read at module scope,
// same timing rationale as notifications.ts above.
import "./src/services/inboundLinks";

// Keep the native splash up until the custom fonts below are loaded, so
// there's no flash of system-font text before Literata/Inter swap in.
SplashScreen.preventAutoHideAsync();

import { NotesListScreen } from "./src/screens/NotesListScreen";
import { RecordScreen } from "./src/screens/RecordScreen";
import { NoteDetailScreen } from "./src/screens/NoteDetailScreen";
import { ChatScreen } from "./src/screens/ChatScreen";
import { HomeScreen } from "./src/screens/HomeScreen";
import { AuthScreen } from "./src/screens/AuthScreen";
import { LockScreen } from "./src/screens/LockScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";
import { ShareReceiveScreen } from "./src/screens/ShareReceiveScreen";
import { CaptureButton } from "./src/components/CaptureButton";
import { Snackbar } from "./src/components/Snackbar";
import {
  FloatingTabBar,
  type FloatingTab,
} from "./src/components/FloatingTabBar";
import { colors, floatingBar, spacing, type } from "./src/config/theme";
import { initDb } from "./src/db";
import { useAuth } from "./src/hooks/useAuth";
import { useAppLock } from "./src/hooks/useAppLock";
import { useCalendarSettings } from "./src/hooks/useCalendarSettings";
import { useNotificationSettings } from "./src/hooks/useNotificationSettings";
import { useWidgetSync } from "./src/hooks/useWidgetSync";
import {
  PipelineRunProvider,
  usePipelineMessage,
  usePipelineShell,
} from "./src/hooks/PipelineRunProvider";
import {
  LINKING_CONFIG,
  LINKING_PREFIXES,
  getLinkingActionFromState,
} from "./src/lib/linking";
import { floatingBarLayout, useFloatingBarLayout } from "./src/lib/floatingBar";
import { navigationRef } from "./src/lib/navigationRef";
import { useKeyboardVisible } from "./src/lib/useKeyboardVisible";
import { handleInitialNotification } from "./src/services/notifications";
import {
  drainPendingLink,
  getInitialLinkUrl,
  subscribeToLinks,
} from "./src/services/inboundLinks";
import type {
  RootStackParamList,
  MainTabParamList,
} from "./src/types/navigation";
import type { PipelineMessage } from "./src/types/pipeline";

export type { RootStackParamList, MainTabParamList };

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

const sharedHeaderOptions = {
  headerBackground: () => <View style={styles.headerBackground} />,
  headerTintColor: colors.text,
  headerTitleStyle: {
    fontFamily: "Inter_600SemiBold",
    color: colors.text,
  },
  headerShadowVisible: false,
};

// Android, root stack only: any headerBackground makes native-stack's header
// translucent, and Android then lays the screen out from y=0, under the header
// and the status bar. A header color keeps it opaque. The tabs' JS header is
// unaffected and keeps sharedHeaderOptions; iOS keeps the objects below.
const { headerBackground: _translucentOnAndroid, ...opaqueHeaderOptions } =
  sharedHeaderOptions;
const isAndroid = Platform.OS === "android";

// Root stack only: Main has no title, so iOS would otherwise label the back
// button "Main" on every pushed screen.
export const rootStackOptions = isAndroid
  ? {
      ...opaqueHeaderOptions,
      headerStyle: { backgroundColor: colors.bg },
      headerBackButtonDisplayMode: "minimal" as const,
    }
  : {
      ...sharedHeaderOptions,
      headerBackButtonDisplayMode: "minimal" as const,
    };

// Record is an inverse (ink) screen, so its header matches the ground below it.
// Its title lives in the screen body, so the header's is empty.
export const recordHeaderOptions = isAndroid
  ? {
      title: "",
      headerStyle: { backgroundColor: colors.inverseBg },
      headerTintColor: colors.inverseText,
      headerShadowVisible: false,
      headerBackButtonMenuEnabled: false,
    }
  : {
      title: "",
      headerBackground: () => <View style={styles.recordHeaderBackground} />,
      headerTintColor: colors.inverseText,
      headerShadowVisible: false,
      // The long-press back menu would pop Record past its unsaved-take guard.
      headerBackButtonMenuEnabled: false,
    };

const linking: LinkingOptions<RootStackParamList> = {
  prefixes: LINKING_PREFIXES,
  config: LINKING_CONFIG,
  getActionFromState: getLinkingActionFromState,
  getInitialURL: getInitialLinkUrl,
  subscribe: subscribeToLinks,
};

const TAB_META: Record<
  keyof MainTabParamList,
  Pick<FloatingTab, "label" | "icon">
> = {
  Tasks: { label: "Εργασίες", icon: "checkmark-done-outline" },
  NotesList: { label: "Σημειώσεις", icon: "document-text-outline" },
  Chat: { label: "Chat", icon: "chatbubble-outline" },
};

// The only navigation-aware piece of the bar. It lives inside Main, so pushed
// root-stack screens cover it with no focus logic of its own. Press handling
// matches the default BottomTabBar.
export function MainTabBar({ state, navigation, insets }: BottomTabBarProps) {
  const keyboardVisible = useKeyboardVisible();
  if (keyboardVisible) return null;

  const { barBottom } = floatingBarLayout(insets.bottom);
  const activeKey = state.routes[state.index].key;

  const handleSelect = (key: string) => {
    const route = state.routes.find((r) => r.key === key);
    if (!route) return;
    const event = navigation.emit({
      type: "tabPress",
      target: key,
      canPreventDefault: true,
    });
    if (key !== activeKey && !event.defaultPrevented) {
      navigation.dispatch({
        ...CommonActions.navigate(route.name, route.params),
        target: state.key,
      });
    }
  };

  const handleLongPress = (key: string) => {
    navigation.emit({ type: "tabLongPress", target: key });
  };

  return (
    // Tall enough to contain its absolute children, so they stay inside its
    // touch bounds; box-none lets the gaps between them reach the list below.
    <View
      pointerEvents="box-none"
      style={[styles.tabBarWrapper, { height: barBottom + floatingBar.barHeight }]}
    >
      <FloatingTabBar
        tabs={state.routes.map((route) => ({
          key: route.key,
          ...TAB_META[route.name as keyof MainTabParamList],
        }))}
        activeKey={activeKey}
        onSelect={handleSelect}
        onLongPress={handleLongPress}
        bottom={barBottom}
      />
      <CaptureButton
        onPress={() => navigation.navigate("Record")}
        bottom={barBottom}
      />
    </View>
  );
}

function renderTabBar(props: BottomTabBarProps) {
  return <MainTabBar {...props} />;
}

function MainTabs({ email }: { email?: string }) {
  return (
    <Tab.Navigator
      initialRouteName="Tasks"
      tabBar={renderTabBar}
      screenOptions={sharedHeaderOptions}
    >
      <Tab.Screen
        name="Tasks"
        options={{ title: "Εργασίες", headerShown: false }}
      >
        {(props) => <HomeScreen {...props} email={email} />}
      </Tab.Screen>
      <Tab.Screen
        name="NotesList"
        component={NotesListScreen}
        options={{
          title: "Σημειώσεις",
          headerTitleStyle: type.title,
        }}
      />
      <Tab.Screen
        name="Chat"
        component={ChatScreen}
        options={{
          title: "Chat",
          headerTitleStyle: type.title,
        }}
      />
    </Tab.Navigator>
  );
}

const PIPELINE_MESSAGES: Record<PipelineMessage["kind"], string> = {
  saved: "Η σημείωση αποθηκεύτηκε",
  failed: "Η σημείωση δεν αποθηκεύτηκε",
  empty: "Δεν ακούστηκε τίποτα. Ηχογράφησε ξανά.",
};
const FAILED_MESSAGE_MS = 8000;

function currentRouteName(): string | undefined {
  return navigationRef.isReady() ? navigationRef.getCurrentRoute()?.name : undefined;
}

// The app-level message for a note run that finished away from Record
// (DESIGN_SPEC.md "App-level messages"). It renders only in the unlocked
// branch, so it waits through the lock screen; it also waits while Record is
// focused (Record shows its own state) and while the keyboard is open.
export function PipelineMessageHost() {
  const { message, recordFocused, dismissMessage, retryFromMessage } = usePipelineMessage();
  const keyboardVisible = useKeyboardVisible();
  const { undoBottom } = useFloatingBarLayout();
  const insets = useSafeAreaInsets();
  const [routeName, setRouteName] = useState(currentRouteName);

  useEffect(
    () => navigationRef.addListener("state", () => setRouteName(currentRouteName())),
    [],
  );

  // Kept through the exit fade, after the message itself is cleared.
  const lastMessage = useRef(message);
  if (message) lastMessage.current = message;
  const shown = lastMessage.current;
  const visible = message !== null && !recordFocused && !keyboardVisible;

  const announcedKey = useRef<number | null>(null);
  useEffect(() => {
    if (!visible || !message || announcedKey.current === message.key) return;
    announcedKey.current = message.key;
    AccessibilityInfo.announceForAccessibility(PIPELINE_MESSAGES[message.kind]);
  }, [visible, message]);

  if (!shown) return null;

  // Above the floating bar where it shows; elsewhere 16 above the safe-area
  // inset, as on NoteDetail. Before the container is ready it starts on Main.
  const tabsVisible =
    routeName === undefined || routeName === "Main" || routeName in TAB_META;
  const failed = shown.kind === "failed";

  return (
    <View
      testID="pipeline-message"
      pointerEvents="box-none"
      style={[
        styles.messageFloat,
        { bottom: tabsVisible ? undoBottom : insets.bottom + spacing.base },
      ]}
    >
      <Snackbar
        visible={visible}
        message={PIPELINE_MESSAGES[shown.kind]}
        actionLabel={failed ? "Δοκίμασε ξανά" : undefined}
        onAction={failed ? retryFromMessage : undefined}
        onDismiss={dismissMessage}
        durationMs={failed ? FAILED_MESSAGE_MS : undefined}
        restartKey={shown.key}
      />
    </View>
  );
}

// Above every branch below, so a note run outlives Record, the lock screen
// and the signed-out screen. The gesture root wraps everything, so any screen's
// gesture (Home's starred drag) can recognise touches.
export default function App() {
  return (
    <GestureHandlerRootView style={styles.gestureRoot}>
      <PipelineRunProvider>
        <AppRoot />
      </PipelineRunProvider>
    </GestureHandlerRootView>
  );
}

function AppRoot() {
  const [fontsLoaded] = useFonts({
    Literata_400Regular,
    Literata_500Medium,
    Literata_600SemiBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
  });
  const { session, loading, signOut } = useAuth();
  const { takeOpen, cancelForSignOut } = usePipelineShell();
  // An open take defers the background lock (DESIGN_SPEC.md section 6, Record).
  const { locked, lockDecided, lockAvailable, lockEnabled, unlock, setLockEnabled } =
    useAppLock(!!session, loading, takeOpen);
  useWidgetSync(!!session);
  const {
    loading: calendarLoading,
    permissionGranted: calendarPermissionGranted,
    canAskAgain: calendarCanAskAgain,
    calendars,
    selectedId: selectedCalendarId,
    rePickNeeded: calendarRePickNeeded,
    requestPermission: onRequestCalendarPermission,
    selectCalendar: onSelectCalendar,
  } = useCalendarSettings();
  const {
    loading: notificationLoading,
    permissionGranted: notificationPermissionGranted,
    canAskAgain: notificationCanAskAgain,
    requestPermission: onRequestNotificationPermission,
  } = useNotificationSettings();

  useEffect(() => {
    initDb().catch(console.error);
  }, []);

  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync();
  }, [fontsLoaded]);

  // Signing out cancels a run: it writes nothing more and leaves no message.
  useEffect(() => {
    if (!loading && !session) cancelForSignOut();
  }, [loading, session, cancelForSignOut]);

  // Keep the native splash covering the screen until fonts are ready —
  // avoids any flash of system-font text.
  if (!fontsLoaded) return null;

  // Nothing below renders until the lock decision is final: a container that
  // mounted first would drain a held deep link, then unmount when the lock engaged.
  if (loading || !lockDecided) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator
          size="large"
          color={colors.inverseText}
        />
      </View>
    );
  }

  if (!session) {
    return (
      <AuthScreen />
    );
  }

  if (locked) {
    return (
      <LockScreen onUnlock={unlock} />
    );
  }

  // One safe-area provider for the navigators and the message host: the
  // navigators' own SafeAreaProviderCompat reuses it.
  return (
    <SafeAreaProviderCompat>
      <NavigationContainer
        ref={navigationRef}
        linking={linking}
        onReady={() => {
          handleInitialNotification();
          drainPendingLink();
        }}
      >
        <Stack.Navigator screenOptions={rootStackOptions}>
          <Stack.Screen
            name="Main"
            options={{ headerShown: false }}
          >
            {() => <MainTabs email={session.user.email} />}
          </Stack.Screen>
          <Stack.Screen
            name="Record"
            component={RecordScreen}
            options={recordHeaderOptions}
          />
          <Stack.Screen
            name="NoteDetail"
            component={NoteDetailScreen}
            options={{ title: "", headerTitleStyle: type.title }}
          />
          <Stack.Screen
            name="ShareReceive"
            component={ShareReceiveScreen}
            options={{ title: "Κοινοποιημένη σημείωση" }}
          />
          <Stack.Screen
            name="Settings"
            options={{ title: "Ρυθμίσεις", headerTitleStyle: type.title }}
          >
            {() => (
              <SettingsScreen
                lockAvailable={lockAvailable}
                lockEnabled={lockEnabled}
                onSetLockEnabled={setLockEnabled}
                onSignOut={signOut}
                calendarLoading={calendarLoading}
                calendarPermissionGranted={calendarPermissionGranted}
                calendarCanAskAgain={calendarCanAskAgain}
                calendars={calendars}
                selectedCalendarId={selectedCalendarId}
                calendarRePickNeeded={calendarRePickNeeded}
                onRequestCalendarPermission={onRequestCalendarPermission}
                onSelectCalendar={onSelectCalendar}
                notificationLoading={notificationLoading}
                notificationPermissionGranted={notificationPermissionGranted}
                notificationCanAskAgain={notificationCanAskAgain}
                onRequestNotificationPermission={onRequestNotificationPermission}
              />
            )}
          </Stack.Screen>
        </Stack.Navigator>
      </NavigationContainer>
      <PipelineMessageHost />
    </SafeAreaProviderCompat>
  );
}

const styles = StyleSheet.create({
  gestureRoot: {
    flex: 1,
  },
  splash: {
    flex: 1,
    backgroundColor: colors.inverseBg,
    alignItems: "center",
    justifyContent: "center",
  },
  messageFloat: {
    position: "absolute",
    left: floatingBar.sideMargin,
    right: floatingBar.sideMargin,
  },
  tabBarWrapper: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
  },
  headerBackground: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.bg,
  },
  recordHeaderBackground: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.inverseBg,
  },
});
