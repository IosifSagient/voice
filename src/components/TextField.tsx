import { useState, type Ref } from "react";
import { StyleSheet, TextInput } from "react-native";
import type { StyleProp, TextInputProps, ViewStyle } from "react-native";
import Animated from "react-native-reanimated";
import { colors, field, radii, shadows, spacing, type } from "../config/theme";
import { duration } from "../config/motion";
import { useFocusGlow } from "../lib/useFocusGlow";

type Variant = "light" | "inverse";

type Props = Omit<
  TextInputProps,
  "style" | "placeholderTextColor" | "multiline" | "accessibilityLabel"
> & {
  accessibilityLabel: string;
  // "inverse" is the field for plum screens (Auth).
  variant?: Variant;
  multiline?: boolean;
  // Multi-line only: the field's resting height.
  minHeight?: number;
  // Multi-line only: the tallest it grows before the text scrolls.
  maxHeight?: number;
  // The inner TextInput, for callers that focus it.
  ref?: Ref<TextInput>;
  // The field box, for layout such as flex or margins.
  style?: StyleProp<ViewStyle>;
};

const BORDER_WIDTH = 1;

// DESIGN_SPEC.md section 5 TextField: the same focus look as
// AnimatedSearchInput, through the shared useFocusGlow. The resting border
// matches the `bgCard` ground, so it reads as no border until focus.
const LIGHT_FOCUS_THEME = {
  restColor: colors.bgCard,
  focusColor: colors.accent,
  restShadowOpacity: 0,
  focusShadowOpacity: shadows.floating.shadowOpacity,
};

// On plum a shadow would not show, so focus is the border alone: hairline to
// the inverse text colour.
const INVERSE_FOCUS_THEME = {
  restColor: colors.inverseHairline,
  focusColor: colors.inverseText,
  restShadowOpacity: 0,
  focusShadowOpacity: 0,
};

const FOCUS_THEMES = { light: LIGHT_FOCUS_THEME, inverse: INVERSE_FOCUS_THEME };

export function TextField({
  variant = "light",
  multiline = false,
  minHeight,
  maxHeight,
  ref,
  style,
  onFocus,
  onBlur,
  ...inputProps
}: Props) {
  const [focused, setFocused] = useState(false);
  const glowStyle = useFocusGlow(focused, FOCUS_THEMES[variant], duration.inputFocus);

  const inverse = variant === "inverse";

  return (
    <Animated.View
      style={[
        styles.box,
        multiline ? styles.boxMultiline : styles.boxSingle,
        inverse && styles.boxInverse,
        style,
        glowStyle,
      ]}
    >
      <TextInput
        {...inputProps}
        ref={ref}
        multiline={multiline}
        textAlignVertical={multiline ? "top" : undefined}
        placeholderTextColor={inverse ? colors.inverseMuted : colors.textSecondary}
        style={
          multiline
            ? [
                styles.input,
                inverse && styles.inputInverse,
                styles.inputMultiline,
                { minHeight, maxHeight },
              ]
            : [styles.input, inverse && styles.inputInverse, styles.inputSingle]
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
    backgroundColor: colors.bgCard,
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
  boxInverse: {
    backgroundColor: colors.inverseFill,
  },
  input: {
    fontFamily: type.homeBody.fontFamily,
    fontSize: type.homeBody.fontSize,
    color: colors.text,
    paddingHorizontal: spacing.base,
  },
  inputInverse: {
    color: colors.inverseText,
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
