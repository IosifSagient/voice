import { StyleSheet, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { PressableScale } from "./PressableScale";
import { colors, spacing, type } from "../config/theme";

type Props = {
  count: number;
  expanded: boolean;
  onPress: () => void;
};

const MIN_HEIGHT = 52;
const CHEVRON_SIZE = 20;

// DESIGN_SPEC.md section 6: Completed tasks. The hairline stays on the outer
// target, so it doesn't scale with the press.
export function CompletedLink({ count, expanded, onPress }: Props) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Ολοκληρωμένες, ${count}`}
      accessibilityState={{ expanded }}
      onPress={onPress}
      style={styles.target}
      contentStyle={styles.content}
    >
      <Text style={styles.label}>
        Ολοκληρωμένες <Text style={styles.count}>{count}</Text>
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
