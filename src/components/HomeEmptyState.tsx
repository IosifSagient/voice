import { StyleSheet, Text, View } from "react-native";
import { PressableScale } from "./PressableScale";
import { colors, radii, spacing, type } from "../config/theme";

type Props = {
  title: string;
  hint?: string;
  action?: { label: string; onPress: () => void };
};

const CHROME_MAX_FONT_SCALE = 1.3;
const BUTTON_HEIGHT = 50;

// DESIGN_SPEC.md section 5: Empty state, with section 5's secondary button.
export function HomeEmptyState({ title, hint, action }: Props) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{title}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      {action ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={action.label}
          onPress={action.onPress}
          style={styles.buttonSpacing}
          contentStyle={styles.button}
        >
          <Text style={styles.buttonLabel} maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}>
            {action.label}
          </Text>
        </PressableScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    marginTop: spacing.xl,
    gap: spacing.sm,
  },
  title: {
    ...type.homeBody,
    color: colors.textSecondary,
    textAlign: "center",
  },
  hint: {
    ...type.homeMeta,
    color: colors.textMuted,
    textAlign: "center",
  },
  buttonSpacing: {
    marginTop: spacing.sm,
  },
  button: {
    minHeight: BUTTON_HEIGHT,
    borderRadius: radii.activeTab,
    backgroundColor: colors.fill,
    paddingHorizontal: spacing.xl,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonLabel: {
    ...type.button,
    color: colors.text,
  },
});
