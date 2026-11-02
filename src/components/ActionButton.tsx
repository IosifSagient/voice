import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { PressableScale } from "./PressableScale";
import { colors, radii, spacing, type } from "../config/theme";

type Props = {
  label: string;
  variant: "primary" | "secondary";
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  testID?: string;
  // The hit area, for layout such as flex or margins.
  style?: StyleProp<ViewStyle>;
};

const BUTTON_HEIGHT = 50;
const CHROME_MAX_FONT_SCALE = 1.3;
const DISABLED_OPACITY = 0.4;

// DESIGN_SPEC.md section 5 Buttons: primary and secondary. Loading keeps the
// label in layout but invisible, so the spinner over it leaves the size alone.
export function ActionButton({
  label,
  variant,
  onPress,
  loading = false,
  disabled = false,
  testID,
  style,
}: Props) {
  const primary = variant === "primary";
  const blocked = disabled || loading;

  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: blocked, busy: loading }}
      disabled={blocked}
      onPress={onPress}
      style={style}
      contentStyle={[
        styles.button,
        primary ? styles.primary : styles.secondary,
        disabled && styles.disabled,
      ]}
    >
      <Text
        style={[styles.label, primary ? styles.labelPrimary : styles.labelSecondary, loading && styles.hidden]}
        maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}
      >
        {label}
      </Text>
      {loading ? (
        <View style={styles.spinner}>
          <ActivityIndicator
            size="small"
            color={primary ? colors.white : colors.text}
          />
        </View>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: BUTTON_HEIGHT,
    borderRadius: radii.activeTab,
    paddingHorizontal: spacing.xl,
    alignItems: "center",
    justifyContent: "center",
  },
  primary: {
    backgroundColor: colors.text,
  },
  secondary: {
    backgroundColor: colors.fill,
  },
  disabled: {
    opacity: DISABLED_OPACITY,
  },
  label: {
    ...type.button,
    textAlign: "center",
  },
  labelPrimary: {
    color: colors.white,
  },
  labelSecondary: {
    color: colors.text,
  },
  hidden: {
    opacity: 0,
  },
  spinner: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
});
