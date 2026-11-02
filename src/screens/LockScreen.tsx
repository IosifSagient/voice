import { ScrollView, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProviderCompat } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ActionButton } from "../components/ActionButton";
import { colors, spacing, type } from "../config/theme";

type Props = {
  onUnlock: () => void;
};

const TITLE_MAX_FONT_SCALE = 1.2;

// The lock branch renders above the unlocked branch's safe-area provider
// (App.tsx), so it brings its own, as Auth does. Compat is the provider the
// navigators use: with no native metrics (a test run) it falls back to empty
// insets instead of rendering nothing.
export function LockScreen({ onUnlock }: Props) {
  return (
    <SafeAreaProviderCompat>
      <LockContent onUnlock={onUnlock} />
    </SafeAreaProviderCompat>
  );
}

// DESIGN_SPEC.md section 6, Lock: an inverse screen on Auth's shell, with no
// icon. Presentational: useAppLock decides when to auto-prompt, since
// mounting here can happen while the app is backgrounded.
function LockContent({ onUnlock }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + spacing.xl,
            paddingBottom: insets.bottom + spacing.xl,
          },
        ]}
      >
        <Text
          style={styles.title}
          accessibilityRole="header"
          numberOfLines={1}
          maxFontSizeMultiplier={TITLE_MAX_FONT_SCALE}
        >
          Ask Lisa
        </Text>
        <Text style={styles.subtitle}>Η εφαρμογή είναι κλειδωμένη.</Text>
        <ActionButton
          variant="inversePrimary"
          label="Ξεκλείδωμα"
          onPress={onUnlock}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.inverseBg,
  },
  // Centred while it fits, scrolls when it doesn't.
  content: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: spacing.xl,
  },
  title: {
    ...type.displaySmall,
    color: colors.inverseText,
  },
  subtitle: {
    ...type.homeBody,
    color: colors.inverseMuted,
    marginTop: spacing.sm,
    marginBottom: spacing.xl,
  },
});
