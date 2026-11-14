import { Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, taskCheckbox } from "../config/theme";

type Props = {
  starred: boolean;
  // «Προσθήκη αστεριού» or «Αφαίρεση αστεριού», shared with the row's star action.
  label: string;
  onPress: () => void;
};

const ICON_SIZE = 18;

// DESIGN_SPEC.md section 5, Star: a 44pt target with an 18pt icon. No press
// scale or toggle animation (ANIMATION_SPEC.md TASKS, Star Toggle).
export function StarButton({ starred, label, onPress }: Props) {
  return (
    <Pressable
      testID="task-star-button"
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: starred }}
      onPress={onPress}
      style={styles.target}
    >
      <Ionicons
        name={starred ? "star" : "star-outline"}
        size={ICON_SIZE}
        color={starred ? colors.accent : colors.textMuted}
      />
    </Pressable>
  );
}

// Overhangs the gutter so the icon, not the target, sits on the text's right edge.
export const STAR_TARGET_OVERHANG = (taskCheckbox.hitTarget - ICON_SIZE) / 2;

const styles = StyleSheet.create({
  target: {
    width: taskCheckbox.hitTarget,
    height: taskCheckbox.hitTarget,
    alignItems: "center",
    justifyContent: "center",
  },
});
