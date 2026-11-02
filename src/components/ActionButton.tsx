import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { PressableScale } from "./PressableScale";
import { colors, radii, spacing, type } from "../config/theme";

type Variant = "primary" | "secondary" | "inversePrimary" | "inverseSecondary";

type Props = {
  label: string;
  variant: Variant;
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

// DESIGN_SPEC.md section 5 Buttons: primary and secondary, plus their inverse
// pair for plum screens. Loading keeps the label in layout but invisible, so
// the spinner over it leaves the size alone.
export function ActionButton({
  label,
  variant,
  onPress,
  loading = false,
  disabled = false,
  testID,
  style,
}: Props) {
  const look = variants[variant];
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
        look.ground,
        disabled && styles.disabled,
      ]}
    >
      <Text
        style={[styles.label, look.label, loading && styles.hidden]}
        maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}
      >
        {label}
      </Text>
      {loading ? (
        <View style={styles.spinner}>
          <ActivityIndicator size="small" color={look.spinner} />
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
    backgroundColor: colors.accent,
  },
  secondary: {
    backgroundColor: colors.fill,
  },
  inversePrimary: {
    backgroundColor: colors.inverseText,
  },
  inverseSecondary: {
    borderWidth: 1,
    borderColor: colors.inverseHairline,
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
  labelInversePrimary: {
    color: colors.inverseBg,
  },
  labelInverseSecondary: {
    color: colors.inverseText,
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

const variants = {
  primary: { ground: styles.primary, label: styles.labelPrimary, spinner: colors.white },
  secondary: { ground: styles.secondary, label: styles.labelSecondary, spinner: colors.text },
  inversePrimary: {
    ground: styles.inversePrimary,
    label: styles.labelInversePrimary,
    spinner: colors.inverseBg,
  },
  inverseSecondary: {
    ground: styles.inverseSecondary,
    label: styles.labelInverseSecondary,
    spinner: colors.inverseText,
  },
} as const;
