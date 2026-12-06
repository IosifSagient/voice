import { useEffect } from "react";
import { StyleSheet } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { colors, spacing, radii } from "../config/theme";
import { duration, easing } from "../config/motion";
import { useReducedMotionPreference } from "../lib/useReducedMotionPreference";

// Thinking Indicator (ANIMATION_SPEC.md CHAT): each dot's resting opacity and
// peak scale, and the container's resting opacity.
const DOT_OPACITY_FROM = 0.4;
const DOT_SCALE_TO = 1.4;
const PULSE_OPACITY_FROM = 0.8;

// Presentational only — no services/hooks/db access. Under reduced motion the
// dots are static at full opacity, with no loop; the "Σκέφτεται…" text beside
// them carries the meaning.
function Dot({ delay, reducedMotion }: { delay: number; reducedMotion: boolean }) {
  const progress = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) return;
    progress.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: duration.thinkingDot, easing: easing.standard }),
          withTiming(0, { duration: duration.thinkingDot, easing: easing.standard }),
        ),
        -1,
      ),
    );
  }, [delay, progress, reducedMotion]);

  const style = useAnimatedStyle(() => ({
    opacity: DOT_OPACITY_FROM + progress.value * (1 - DOT_OPACITY_FROM),
    transform: [{ scale: reducedMotion ? 1 : 1 + progress.value * (DOT_SCALE_TO - 1) }],
  }));

  return <Animated.View style={[styles.dot, style]} />;
}

export function ThinkingDots() {
  const reducedMotion = useReducedMotionPreference();
  const pulse = useSharedValue(reducedMotion ? 1 : PULSE_OPACITY_FROM);

  useEffect(() => {
    if (reducedMotion) return;
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: duration.thinkingPulse, easing: easing.standard }),
        withTiming(PULSE_OPACITY_FROM, {
          duration: duration.thinkingPulse,
          easing: easing.standard,
        }),
      ),
      -1,
    );
  }, [pulse, reducedMotion]);

  const containerStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));

  return (
    <Animated.View style={[styles.row, containerStyle]}>
      {[0, 1, 2].map((i) => (
        <Dot key={i} delay={i * duration.thinkingDotStagger} reducedMotion={reducedMotion} />
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: radii.full,
    backgroundColor: colors.textMuted,
  },
});
