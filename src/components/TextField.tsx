import { useState } from "react";
import { StyleSheet, TextInput } from "react-native";
import type { StyleProp, TextInputProps, ViewStyle } from "react-native";
import Animated from "react-native-reanimated";
import { colors, field, radii, shadows, spacing, type } from "../config/theme";
import { duration } from "../config/motion";
import { useFocusGlow } from "../lib/useFocusGlow";

type Props = Omit<
  TextInputProps,
  "style" | "placeholderTextColor" | "multiline" | "accessibilityLabel"
> & {
  accessibilityLabel: string;
  multiline?: boolean;
  // Multi-line only: the field's resting height.
  minHeight?: number;
  // The field box, for layout such as flex or margins.
  style?: StyleProp<ViewStyle>;
};

const BORDER_WIDTH = 1;

// DESIGN_SPEC.md section 5 TextField: the same focus look as
// AnimatedSearchInput, through the shared useFocusGlow. The resting border
// matches the `fill` ground, so it reads as no border until focus.
const FOCUS_THEME = {
  restColor: colors.fill,
  focusColor: colors.text,
  restShadowOpacity: 0,
  focusShadowOpacity: shadows.floating.shadowOpacity,
};

export function TextField({
  multiline = false,
  minHeight,
  style,
  onFocus,
  onBlur,
  ...inputProps
}: Props) {
  const [focused, setFocused] = useState(false);
  const glowStyle = useFocusGlow(focused, FOCUS_THEME, duration.inputFocus);

  return (
    <Animated.View
      style={[
        styles.box,
        multiline ? styles.boxMultiline : styles.boxSingle,
        style,
        glowStyle,
      ]}
    >
      <TextInput
        {...inputProps}
        multiline={multiline}
        textAlignVertical={multiline ? "top" : undefined}
        placeholderTextColor={colors.textSecondary}
        style={
          multiline
            ? [styles.input, styles.inputMultiline, { minHeight }]
            : [styles.input, styles.inputSingle]
        }
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: colors.fill,
    borderWidth: BORDER_WIDTH,
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 0 },
  },
  boxSingle: {
    borderRadius: radii.field,
  },
  boxMultiline: {
    borderRadius: radii.fieldMultiline,
  },
  input: {
    fontFamily: type.homeBody.fontFamily,
    fontSize: type.homeBody.fontSize,
    color: colors.text,
    paddingHorizontal: spacing.base,
  },
  // No lineHeight: on a single-line iOS TextInput it pushes the text off centre.
  inputSingle: {
    minHeight: field.height - 2 * BORDER_WIDTH,
    paddingVertical: 0,
  },
  inputMultiline: {
    lineHeight: type.homeBody.lineHeight,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
});
