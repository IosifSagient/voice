import { StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { PressableScale } from "./PressableScale";
import { colors, radii, taskCheckbox } from "../config/theme";

type Props = {
  checked: boolean;
  tone: "default" | "overdue";
  label: string;
  onPress: () => void;
  disabled?: boolean;
};

// DESIGN_SPEC.md section 5: a 22pt circle inside a 44pt touch target.
export function TaskCheckbox({ checked, tone, label, onPress, disabled = false }: Props) {
  return (
    <PressableScale
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      onPress={onPress}
      disabled={disabled}
      style={styles.hitTarget}
      contentStyle={[
        styles.circle,
        tone === "overdue" && styles.circleOverdue,
        checked && styles.circleChecked,
      ]}
    >
      {checked ? (
        <Ionicons name="checkmark" size={taskCheckbox.iconSize} color={colors.white} />
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  hitTarget: {
    width: taskCheckbox.hitTarget,
    height: taskCheckbox.hitTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  circle: {
    width: taskCheckbox.size,
    height: taskCheckbox.size,
    borderRadius: radii.checkbox,
    borderWidth: taskCheckbox.stroke,
    borderColor: colors.checkRing,
    alignItems: "center",
    justifyContent: "center",
  },
  circleOverdue: {
    borderColor: colors.overdue,
  },
  circleChecked: {
    backgroundColor: colors.done,
    borderColor: colors.done,
  },
});
