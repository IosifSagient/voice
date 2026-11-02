import { useEffect } from "react";
import { Text, Pressable, StyleSheet } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import type { Note } from "../types/note";
import { colors, spacing, type } from "../config/theme";
import { formatNoteMeta } from "../lib/noteMeta";
import { duration, noteCardEntryTranslateY } from "../config/motion";
import { useReducedMotionPreference } from "../lib/useReducedMotionPreference";

const PRESS_DIM_OPACITY = 0.55;

type Props = {
  note: Note;
  entryDelay: number | null;
  entryToken: number;
  // The same `now` the list grouped by, so the meta line drops the date exactly
  // for the Σήμερα section's rows.
  now: Date;
  onPress: () => void;
  onLongPress: () => void;
};

// Presentational only: entrance (opacity/translateY) and press (opacity dim)
// animations live here. DESIGN_SPEC.md Notes list row: summary over one meta
// line, hairline divider, no card surface.
export function NoteListRow({
  note,
  entryDelay,
  entryToken,
  now,
  onPress,
  onLongPress,
}: Props) {
  const reducedMotion = useReducedMotionPreference();
  const opacity = useSharedValue(entryDelay == null ? 1 : 0);
  const translateY = useSharedValue(
    entryDelay == null ? 0 : noteCardEntryTranslateY,
  );
  const pressDim = useSharedValue(1);

  useEffect(() => {
    if (entryDelay == null) return;
    if (reducedMotion) {
      opacity.value = withTiming(1, { duration: duration.base });
      translateY.value = 0;
      return;
    }
    opacity.value = withDelay(
      entryDelay,
      withTiming(1, { duration: duration.cardEntry }),
    );
    translateY.value = withDelay(
      entryDelay,
      withTiming(0, { duration: duration.cardEntry }),
    );
    // entryToken (not entryDelay) is the intentional replay trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entryToken]);

  const handlePressIn = () => {
    pressDim.value = withTiming(PRESS_DIM_OPACITY, {
      duration: duration.cardPress,
    });
  };
  const handlePressOut = () => {
    pressDim.value = withTiming(1, { duration: duration.cardPress });
  };

  // Entrance opacity and press-dim multiply cleanly: entrance runs 0→1 with
  // dim at 1; press holds opacity at 1 and drives dim 1→0.55.
  const rowStyle = useAnimatedStyle(() => ({
    opacity: opacity.value * pressDim.value,
    transform: [{ translateY: translateY.value }],
  }));

  const meta = formatNoteMeta(note, now);

  return (
    <Animated.View style={rowStyle}>
      <Pressable
        testID="notes-list-row"
        style={styles.row}
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onLongPress={onLongPress}
      >
        <Text style={styles.summary} numberOfLines={2}>
          {note.summary || "—"}
        </Text>
        {meta ? (
          <Text style={styles.meta} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // No leading element, so the text edge is the row edge and the divider
  // spans the gutter-to-gutter width.
  row: {
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  summary: {
    ...type.task,
    color: colors.text,
  },
  meta: {
    ...type.homeMeta,
    color: colors.textMuted,
  },
});
