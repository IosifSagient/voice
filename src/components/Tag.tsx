import { Text, Pressable, StyleSheet } from "react-native";
import { colors, radii, spacing, type } from "../config/theme";

type Props = {
  label: string;
  // Kept for callers; person and topic chips look the same (DESIGN_SPEC.md
  // section 1: color only for meaning). NoteDetail groups them under labels.
  variant: "person" | "topic";
  onPress?: () => void;
  selected?: boolean;
};

const CHIP_HEIGHT = 32;
const CHROME_MAX_FONT_SCALE = 1.3;

// Display-only by default (NoteDetail's and NoteCard's call sites pass neither
// prop and must stay non-interactive). Becomes a pressable, selectable chip when
// a caller supplies onPress, but nothing currently does — the notes-list
// filter that once used this selectable mode (NoteTagFilterBar) was replaced
// by TagFilterSheet/TagFilterButton (increment 3), which don't use Tag.
export function Tag({ label, onPress, selected }: Props) {
  const text = (
    <Text
      style={[styles.base, selected && styles.selected]}
      maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}
    >
      {label}
    </Text>
  );

  if (!onPress) return text;

  return (
    <Pressable onPress={onPress} style={({ pressed }) => pressed && styles.pressed}>
      {text}
    </Pressable>
  );
}

// DESIGN_SPEC.md section 5 chip: `fill` ground, 32 high, radius 16, 12 across.
const styles = StyleSheet.create({
  base: {
    ...type.chip,
    color: colors.textSecondary,
    backgroundColor: colors.fill,
    minHeight: CHIP_HEIGHT,
    paddingVertical: (CHIP_HEIGHT - type.chip.lineHeight) / 2,
    paddingHorizontal: spacing.md,
    borderRadius: radii.chip,
    overflow: "hidden",
  },
  selected: {
    color: colors.white,
    backgroundColor: colors.accent,
  },
  pressed: {
    opacity: 0.7,
  },
});
