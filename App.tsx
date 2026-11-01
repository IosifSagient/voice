import { useEffect } from "react";
import { StyleSheet, View, ActivityIndicator } from "react-native";
import {
  CommonActions,
  NavigationContainer,
  type LinkingOptions,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import {
  createBottomTabNavigator,
  type BottomTabBarProps,
} from "@react-navigation/bottom-tabs";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { LinearGradient } from "expo-linear-gradient";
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
import { TasksScreen } from "./src/screens/TasksScreen";
import { AuthScreen } from "./src/screens/AuthScreen";
import { LockScreen } from "./src/screens/LockScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";
import { ShareReceiveScreen } from "./src/screens/ShareReceiveScreen";
import { AvatarButton } from "./src/components/AvatarButton";
import { CaptureButton } from "./src/components/CaptureButton";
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
  LINKING_CONFIG,
  LINKING_PREFIXES,
  getLinkingActionFromState,
} from "./src/lib/linking";
import { avatarInitial } from "./src/lib/avatarInitial";
import { floatingBarLayout } from "./src/lib/floatingBar";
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

export type { RootStackParamList, MainTabParamList };

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

const sharedHeaderOptions = {
  headerBackground: () => (
    <LinearGradient
      colors={colors.gradientHeader}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={StyleSheet.absoluteFill}
    />
  ),
  headerTintColor: colors.text,
  headerTitleStyle: {
    fontFamily: "Inter_600SemiBold",
    color: colors.text,
  },
  headerShadowVisible: false,
};

// Root stack only: Main has no title, so iOS would otherwise label the back
// button "Main" on every pushed screen.
const rootStackOptions = {
  ...sharedHeaderOptions,
  headerBackButtonDisplayMode: "minimal" as const,
};

// Record is an inverse (ink) screen, so its header matches the ground below it.
const recordHeaderOptions = {
  headerBackground: () => <View style={styles.recordHeaderBackground} />,
  headerTintColor: colors.inverseText,
  headerTitleStyle: {
    fontFamily: "Inter_600SemiBold",
    color: colors.inverseText,
  },
};

// "Ask Lisa" (NotesList) and the NoteDetail title get the serif display
// treatment; every other header keeps sharedHeaderOptions' Inter title above.
const serifHeaderTitleStyle = {
  fontFamily: type.displaySerif.fontFamily,
  fontSize: type.displaySerif.fontSize,
  color: colors.text,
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
        component={TasksScreen}
        options={({ navigation }) => ({
          title: "Εργασίες",
          headerRight: () => (
            <View style={styles.avatarSlot}>
              <AvatarButton
                initial={avatarInitial(email)}
                onPress={() =>
                  navigation
                    .getParent<NativeStackNavigationProp<RootStackParamList>>()
                    ?.navigate("Settings")
                }
              />
            </View>
          ),
        })}
      />
      <Tab.Screen
        name="NotesList"
        component={NotesListScreen}
        options={{
          title: "Ask Lisa",
          headerTitleStyle: serifHeaderTitleStyle,
        }}
      />
      <Tab.Screen
        name="Chat"
        component={ChatScreen}
        options={{
          title: "Chat",
        }}
      />
    </Tab.Navigator>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({
    Literata_400Regular,
    Literata_500Medium,
    Literata_600SemiBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
  });
  const { session, loading, signOut } = useAuth();
  const { locked, lockDecided, lockAvailable, lockEnabled, unlock, setLockEnabled } =
    useAppLock(!!session, loading);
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

  return (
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
          options={{ title: "Νέα σημείωση", ...recordHeaderOptions }}
        />
        <Stack.Screen
          name="NoteDetail"
          component={NoteDetailScreen}
          options={{ title: "", headerTitleStyle: serifHeaderTitleStyle }}
        />
        <Stack.Screen
          name="ShareReceive"
          component={ShareReceiveScreen}
          options={{ title: "Κοινοποιημένη σημείωση" }}
        />
        <Stack.Screen
          name="Settings"
          options={{ title: "Ρυθμίσεις" }}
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
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: colors.inverseBg,
    alignItems: "center",
    justifyContent: "center",
  },
  tabBarWrapper: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
  },
  avatarSlot: {
    marginRight: spacing.base,
  },
  recordHeaderBackground: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.inverseBg,
  },
});
