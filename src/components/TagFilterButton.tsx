import { Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { PressableScale } from "./PressableScale";
import { colors, field, spacing, type, radii } from "../config/theme";
import type { TagChip } from "../types/tags";

type Props = {
  activeChip: TagChip | null;
  onPress: () => void;
};

const CHROME_MAX_FONT_SCALE = 1.3;
const ICON_SIZE = 14;

// Trigger for TagFilterSheet. Mounted inline in the search band, beside
// AnimatedSearchInput (NotesListScreen's searchRow), and shares its `fill`
// pill shape and height. Purely presentational: the label switches between
// the static "Φίλτρα" prompt and the active chip's own label, and the funnel
// fills to mirror the same state — no ink ground, no shadow.
export function TagFilterButton({ activeChip, onPress }: Props) {
  const active = activeChip !== null;

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={active ? `Φίλτρο: ${activeChip.label}` : "Φίλτρα"}
      onPress={onPress}
      contentStyle={styles.pill}
      testID="tag-filter-button"
    >
      <Ionicons
        testID="tag-filter-button-icon"
        name={active ? "funnel" : "funnel-outline"}
        size={ICON_SIZE}
        color={colors.textSecondary}
      />
      <Text
        testID="tag-filter-button-label"
        style={styles.label}
        numberOfLines={1}
        maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}
      >
        {active ? activeChip.label : "Φίλτρα"}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    minHeight: field.height,
    paddingHorizontal: spacing.md,
    borderRadius: radii.field,
    backgroundColor: colors.fill,
    // Caps how wide a long active chip label can push this — searchRow's
    // search input has flex:1 and shrinks to make room, so without a cap a
    // long label could squeeze the input down to near nothing. numberOfLines
    // 1 on the label below ellipsis-truncates whatever doesn't fit.
    maxWidth: 140,
  },
  label: {
    ...type.chip,
    color: colors.textSecondary,
    flexShrink: 1,
  },
});
