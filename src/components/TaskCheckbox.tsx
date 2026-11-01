import { useEffect, useRef } from "react";
import { StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { PressableScale } from "./PressableScale";
import { duration, easing, spring } from "../config/motion";
import { colors, radii, taskCheckbox } from "../config/theme";
import { useReducedMotionPreference } from "../lib/useReducedMotionPreference";

type Props = {
  checked: boolean;
  // Lets the caller hold the check back while the ring fills. Follows `checked`
  // when omitted.
  showCheck?: boolean;
  tone: "default" | "overdue";
  label: string;
  onPress: () => void;
  disabled?: boolean;
};

// DESIGN_SPEC.md section 5: a 22pt circle inside a 44pt touch target.
// ANIMATION_SPEC.md TASKS > Checkbox Toggle. Props drive every change, and a
// checkbox that mounts already checked doesn't animate.
export function TaskCheckbox({
  checked,
  showCheck = checked,
  tone,
  label,
  onPress,
  disabled = false,
}: Props) {
  const reducedMotion = useReducedMotionPreference();
  const fill = useSharedValue(checked ? 1 : 0);
  const checkScale = useSharedValue(showCheck ? 1 : 0);
  const checkOpacity = useSharedValue(showCheck ? 1 : 0);
  const previous = useRef({ checked, showCheck });

  useEffect(() => {
    if (previous.current.checked === checked) return;
    previous.current.checked = checked;
    const target = checked ? 1 : 0;
    fill.value = reducedMotion
      ? target
      : withTiming(target, {
          duration: checked ? duration.completionFill : duration.checkboxUnfill,
          easing: easing.out,
        });
  }, [checked, reducedMotion, fill]);

  useEffect(() => {
    if (previous.current.showCheck === showCheck) return;
    previous.current.showCheck = showCheck;
    if (showCheck) {
      checkOpacity.value = 1;
      if (reducedMotion) {
        checkScale.value = 1;
      } else {
        checkScale.value = 0;
        checkScale.value = withSpring(1, spring.checkPop);
      }
    } else {
      checkOpacity.value = reducedMotion
        ? 0
        : withTiming(0, { duration: duration.checkboxCheckmarkFadeOut, easing: easing.out });
    }
  }, [showCheck, reducedMotion, checkOpacity, checkScale]);

  const fillStyle = useAnimatedStyle(() => ({ transform: [{ scale: fill.value }] }));
  const checkStyle = useAnimatedStyle(() => ({
    opacity: checkOpacity.value,
    transform: [{ scale: checkScale.value }],
  }));

  return (
    <PressableScale
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      onPress={onPress}
      disabled={disabled}
      style={styles.hitTarget}
      contentStyle={[styles.circle, tone === "overdue" && styles.circleOverdue]}
    >
      <Animated.View testID="task-checkbox-fill" style={[styles.fill, fillStyle]} />
      <Animated.View testID="task-checkbox-check" style={checkStyle}>
        <Ionicons name="checkmark" size={taskCheckbox.iconSize} color={colors.white} />
      </Animated.View>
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
  // Overhangs the padding box by the stroke, so a full fill covers the ring.
  fill: {
    position: "absolute",
    top: -taskCheckbox.stroke,
    left: -taskCheckbox.stroke,
    width: taskCheckbox.size,
    height: taskCheckbox.size,
    borderRadius: radii.checkbox,
    backgroundColor: colors.done,
  },
});
