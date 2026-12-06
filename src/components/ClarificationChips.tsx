import { useEffect } from "react";
import { View, Text, StyleSheet } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { colors, field, radii, spacing, type } from "../config/theme";
import { duration, easing } from "../config/motion";
import { formatShortDueDate } from "../lib/dateFormat";
import { useReducedMotionPreference } from "../lib/useReducedMotionPreference";
import type { LiteralMatchCandidate } from "../types/agent";
import { PressableScale } from "./PressableScale";

type Props = {
  candidates: LiteralMatchCandidate[];
  onSelect: (candidate: LiteralMatchCandidate) => void;
  onNone: () => void;
  onRetry: () => void;
};

const CHIP_HEIGHT = 32;
const CHROME_MAX_FONT_SCALE = 1.3;
// Clarification Rows Appear (ANIMATION_SPEC.md CHAT): translateY start, px.
const ENTRY_OFFSET = 8;

// Presentational only — fed entirely by props, no services/hooks/db access.
// DESIGN_SPEC.md section 6 Chat: candidates arrive ranked by db/fts.js's
// searchNotesLiteral, but all of them get equal emphasis here.
export function ClarificationChips({ candidates, onSelect, onNone, onRetry }: Props) {
  const now = new Date();

  return (
    <View style={styles.container}>
      {candidates.map((candidate, index) => (
        <ClarificationRow
          key={candidate.noteId}
          candidate={candidate}
          date={formatShortDueDate(candidate.date, now)}
          index={index}
          onSelect={onSelect}
        />
      ))}

      <View style={styles.actionsRow}>
        <ActionChip testID="clarification-none" label="Κανένα από αυτά" onPress={onNone} />
        <ActionChip testID="clarification-retry" label="Δοκίμασε αλλιώς" onPress={onRetry} />
      </View>
    </View>
  );
}

// Clarification Rows Appear (ANIMATION_SPEC.md CHAT): a staggered fade and
// rise, none under reduced motion. The press scale comes from PressableScale.
function ClarificationRow({
  candidate,
  date,
  index,
  onSelect,
}: {
  candidate: LiteralMatchCandidate;
  date: string;
  index: number;
  onSelect: (candidate: LiteralMatchCandidate) => void;
}) {
  const reducedMotion = useReducedMotionPreference();
  const entry = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) return;
    entry.value = withDelay(
      index * duration.clarificationStagger,
      withTiming(1, { duration: duration.medium, easing: easing.out }),
    );
  }, [index, entry, reducedMotion]);

  const entryStyle = useAnimatedStyle(() => ({
    opacity: entry.value,
    transform: [{ translateY: (1 - entry.value) * ENTRY_OFFSET }],
  }));

  const { snippet, matchOffset, matchLength, summary } = candidate;
  const meta = `${date} · ${summary}`;

  return (
    <Animated.View style={entryStyle}>
      <PressableScale
        testID={`clarification-candidate-${candidate.noteId}`}
        accessibilityRole="button"
        accessibilityLabel={`${snippet}, ${meta}`}
        onPress={() => onSelect(candidate)}
        style={styles.row}
        contentStyle={styles.rowContent}
      >
        <Text style={styles.snippet}>
          {snippet.slice(0, matchOffset)}
          <Text style={styles.match}>{snippet.slice(matchOffset, matchOffset + matchLength)}</Text>
          {snippet.slice(matchOffset + matchLength)}
        </Text>
        <Text style={styles.meta}>{meta}</Text>
      </PressableScale>
    </Animated.View>
  );
}

// A `fill` chip like Tag, but pressable: Tag stays display-only.
function ActionChip({
  testID,
  label,
  onPress,
}: {
  testID: string;
  label: string;
  onPress: () => void;
}) {
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.chipTarget}
      contentStyle={styles.chip}
    >
      <Text style={styles.chipText} maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}>
        {label}
      </Text>
    </PressableScale>
  );
}

// DESIGN_SPEC.md section 6 Chat: hairline rows with no card, and section 5
// chips stretched to a 44 target.
const styles = StyleSheet.create({
  container: {
    marginTop: spacing.xs,
  },
  row: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowContent: {
    paddingVertical: spacing.md,
  },
  snippet: {
    ...type.homeBody,
    color: colors.text,
  },
  // Weight only: the match stays in the snippet's ink, with no colour of its own.
  match: {
    fontFamily: "Inter_600SemiBold",
    color: colors.text,
  },
  meta: {
    ...type.homeMeta,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
  actionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: spacing.sm,
    paddingTop: spacing.xs,
  },
  chipTarget: {
    minHeight: field.height,
    justifyContent: "center",
  },
  chip: {
    minHeight: CHIP_HEIGHT,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    borderRadius: radii.chip,
    backgroundColor: colors.fill,
  },
  chipText: {
    ...type.chip,
    color: colors.textSecondary,
  },
});
