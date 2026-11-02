import { useState } from "react";
import { TextInput, StyleSheet } from "react-native";
import Animated from "react-native-reanimated";
import type { TextInputProps } from "react-native";
import { colors, field, radii, shadows, spacing, type } from "../config/theme";
import { duration } from "../config/motion";
import { useFocusGlow } from "../lib/useFocusGlow";

type Props = Pick<
  TextInputProps,
  "value" | "onChangeText" | "placeholder" | "returnKeyType"
>;

const BORDER_WIDTH = 1;

// ANIMATION_SPEC.md NOTES > Search bar focus: accent border + soft shadow, 200ms.
// The animation itself lives in useFocusGlow (src/lib), shared with
// TextField — this component only supplies the values. The resting
// border matches the `bgCard` ground, so it reads as no border until focus.
const FOCUS_THEME = {
  restColor: colors.bgCard,
  focusColor: colors.accent,
  restShadowOpacity: 0,
  focusShadowOpacity: shadows.floating.shadowOpacity,
};

export function AnimatedSearchInput({ value, onChangeText, placeholder, returnKeyType }: Props) {
  const [focused, setFocused] = useState(false);
  const wrapperStyle = useFocusGlow(focused, FOCUS_THEME, duration.searchFocus);

  return (
    <Animated.View style={[styles.wrapper, wrapperStyle]}>
      <TextInput
        style={styles.input}
        accessibilityLabel="Αναζήτηση σημειώσεων"
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        clearButtonMode="while-editing"
        returnKeyType={returnKeyType}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: colors.bgCard,
    borderRadius: radii.field,
    borderWidth: BORDER_WIDTH,
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 0 },
  },
  // No lineHeight: on a single-line iOS TextInput it pushes the text off centre.
  input: {
    fontFamily: type.homeBody.fontFamily,
    fontSize: type.homeBody.fontSize,
    color: colors.text,
    minHeight: field.height - 2 * BORDER_WIDTH,
    paddingVertical: 0,
    paddingHorizontal: spacing.base,
  },
});
