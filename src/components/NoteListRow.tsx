import { useEffect } from "react";
import { Text, StyleSheet } from "react-native";
import type { AccessibilityActionEvent } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { PressableScale } from "./PressableScale";
import type { Note } from "../types/note";
import { colors, spacing, type } from "../config/theme";
import { formatNoteMeta } from "../lib/noteMeta";
import { duration, easing, noteCardEntryTranslateY } from "../config/motion";
import { useReducedMotionPreference } from "../lib/useReducedMotionPreference";

type Props = {
  note: Note;
  entryDelay: number | null;
  entryToken: number;
  // The same `now` the list grouped by, so the meta line drops the date exactly
  // for the Σήμερα section's rows.
  now: Date;
  onPress: () => void;
  onLongPress: () => void;
  // VoiceOver actions: the same handlers the long-press menu runs.
  onCopy: () => void;
  onShare: () => void;
  onDelete: () => void;
};

const ACCESSIBILITY_ACTIONS = [
  { name: "copy", label: "Αντιγραφή" },
  { name: "share", label: "Κοινοποίηση" },
  { name: "delete", label: "Διαγραφή" },
];

// Presentational only. DESIGN_SPEC.md Notes list row: summary over one meta
// line, hairline divider, no card surface. The entrance (opacity/translateY)
// runs on the outer view and the press scale on PressableScale's own inner
// view, so the two transforms never share a style.
export function NoteListRow({
  note,
  entryDelay,
  entryToken,
  now,
  onPress,
  onLongPress,
  onCopy,
  onShare,
  onDelete,
}: Props) {
  const reducedMotion = useReducedMotionPreference();
  const opacity = useSharedValue(entryDelay == null ? 1 : 0);
  const translateY = useSharedValue(
    entryDelay == null ? 0 : noteCardEntryTranslateY,
  );

  useEffect(() => {
    if (entryDelay == null) return;
    if (reducedMotion) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    const timing = { duration: duration.cardEntry, easing: easing.out };
    opacity.value = withDelay(entryDelay, withTiming(1, timing));
    translateY.value = withDelay(entryDelay, withTiming(0, timing));
    // entryToken (not entryDelay) is the intentional replay trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entryToken]);

  const entryStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  const summary = note.summary || "—";
  const meta = formatNoteMeta(note, now);

  const handleAccessibilityAction = (event: AccessibilityActionEvent) => {
    switch (event.nativeEvent.actionName) {
      case "copy":
        onCopy();
        break;
      case "share":
        onShare();
        break;
      case "delete":
        onDelete();
        break;
    }
  };

  return (
    <Animated.View style={entryStyle}>
      <PressableScale
        testID="notes-list-row"
        accessibilityRole="button"
        accessibilityLabel={meta ? `${summary}, ${meta}` : summary}
        accessibilityActions={ACCESSIBILITY_ACTIONS}
        onAccessibilityAction={handleAccessibilityAction}
        onPress={onPress}
        onLongPress={onLongPress}
        style={styles.row}
        contentStyle={styles.content}
      >
        <Text style={styles.summary} numberOfLines={2}>
          {summary}
        </Text>
        {meta ? (
          <Text style={styles.meta} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // No leading element, so the text edge is the row edge and the divider
  // spans the gutter-to-gutter width. It sits on the unscaled hit area.
  row: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  content: {
    paddingVertical: spacing.md,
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
