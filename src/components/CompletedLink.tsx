import { StyleSheet, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { PressableScale } from "./PressableScale";
import { colors, spacing, type } from "../config/theme";

type Props = {
  // Home's "Ολοκληρωμένες" when omitted.
  label?: string;
  // Shown after the label when given; NoteDetail's transcript row has none.
  count?: number;
  expanded: boolean;
  onPress: () => void;
};

const MIN_HEIGHT = 52;
const CHEVRON_SIZE = 20;

// DESIGN_SPEC.md section 6: Completed tasks, also NoteDetail's transcript
// disclosure. The hairline stays on the outer target, so it doesn't scale with
// the press.
export function CompletedLink({ label = "Ολοκληρωμένες", count, expanded, onPress }: Props) {
  const hasCount = count !== undefined;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={hasCount ? `${label}, ${count}` : label}
      accessibilityState={{ expanded }}
      onPress={onPress}
      style={styles.target}
      contentStyle={styles.content}
    >
      <Text style={styles.label}>
        {hasCount ? `${label} ` : label}
        {hasCount ? <Text style={styles.count}>{count}</Text> : null}
      </Text>
      <Ionicons
        name={expanded ? "chevron-up" : "chevron-down"}
        size={CHEVRON_SIZE}
        color={colors.textMuted}
      />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  target: {
    marginTop: spacing.xl,
    minHeight: MIN_HEIGHT,
    justifyContent: "center",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  label: {
    ...type.homeBody,
    color: colors.text,
    flexShrink: 1,
  },
  count: {
    color: colors.textMuted,
  },
});
