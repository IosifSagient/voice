import { useEffect, useState } from "react";
import { Text, Pressable, StyleSheet } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { colors, spacing, type, radii, snackbar } from "../config/theme";
import { duration, easing } from "../config/motion";
import { useReducedMotionPreference } from "../lib/useReducedMotionPreference";

type Props = {
  visible: boolean;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss: () => void;
  durationMs?: number;
  // A new value restarts the timer without a remount, so the same message can
  // run again while the snackbar is open.
  restartKey?: string | number;
};

// Fade+settle entrance/exit distance, px. Not sourced from motion.ts — that
// file centralizes duration/easing only; translate distances for a specific
// transition live next to their usage (see ChatBubble's MessageBubble for
// the same convention).
const TRANSLATE_Y = 8;
const MAX_FONT_SCALE = 1.3;

// Position is the caller's job: wrap it in a floated View (DESIGN_SPEC.md
// section 5). It carries no outer margins of its own.
export function Snackbar({
  visible,
  message,
  actionLabel,
  onAction,
  onDismiss,
  durationMs = 4000,
  restartKey,
}: Props) {
  const reducedMotion = useReducedMotionPreference();

  // Restarts whenever visible/message/restartKey changes (a parent keying this
  // component by the pending item's id also gets a fresh effect run here, full
  // duration). Cleared on unmount or re-run so a stale timer never fires against
  // gone state.
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(onDismiss, durationMs);
    return () => clearTimeout(timer);
  }, [visible, message, durationMs, onDismiss, restartKey]);

  // Stays mounted through the exit transition: `visible` flipping false
  // starts the fade/translate-out below, and only once it finishes does
  // `rendered` flip false and this actually stop rendering.
  const [rendered, setRendered] = useState(visible);
  const progress = useSharedValue(visible ? 1 : 0);

  useEffect(() => {
    if (visible) {
      setRendered(true);
      progress.value = reducedMotion
        ? 1
        : withTiming(1, { duration: duration.base, easing: easing.out });
      return;
    }

    if (reducedMotion) {
      progress.value = 0;
      setRendered(false);
      return;
    }
    progress.value = withTiming(0, { duration: duration.base, easing: easing.out });
    const timer = setTimeout(() => setRendered(false), duration.base);
    return () => clearTimeout(timer);
  }, [visible, progress, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * TRANSLATE_Y }],
  }));

  if (!rendered) return null;

  return (
    <Animated.View style={[styles.container, animatedStyle]}>
      <Text style={styles.message} numberOfLines={2} maxFontSizeMultiplier={MAX_FONT_SCALE}>
        {message}
      </Text>
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          onPress={onAction}
          disabled={!visible}
          style={styles.actionBtn}
        >
          <Text style={styles.actionText} maxFontSizeMultiplier={MAX_FONT_SCALE}>
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.text,
    borderRadius: radii.snackbar,
    minHeight: snackbar.minHeight,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.base,
  },
  message: {
    ...type.homeMeta,
    color: colors.inverseText,
    flex: 1,
  },
  actionBtn: {
    minHeight: snackbar.actionTarget,
    minWidth: snackbar.actionTarget,
    justifyContent: "center",
    marginLeft: spacing.md,
  },
  actionText: {
    ...type.button,
    color: colors.inverseText,
  },
});
