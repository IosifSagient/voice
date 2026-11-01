import { StyleSheet, Text } from "react-native";
import { colors, spacing, type } from "../config/theme";

type Props = {
  title: string;
  tone: "overdue" | "default";
};

// DESIGN_SPEC.md section 5: Section label.
export function HomeSectionLabel({ title, tone }: Props) {
  return (
    <Text
      accessibilityRole="header"
      style={[styles.label, tone === "overdue" && styles.labelOverdue]}
    >
      {title}
    </Text>
  );
}

const styles = StyleSheet.create({
  label: {
    ...type.section,
    color: colors.textSecondary,
    marginTop: spacing.xl,
    marginBottom: spacing.xs,
  },
  labelOverdue: {
    color: colors.overdue,
  },
});
