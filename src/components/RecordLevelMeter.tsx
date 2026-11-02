import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { colors, radii, recordButton } from "../config/theme";
import { duration, easing } from "../config/motion";

const TRACK_HEIGHT = 4;

type Props = {
  // The input level, 0 (silence) to 1 (full scale).
  level: number;
  // A take paused by the system: the track alone.
  paused: boolean;
  reducedMotion: boolean;
};

// Record's level bar (DESIGN_SPEC.md section 6, Record): one thin track the
// hero's width, filled to the input level. Each new level eases in over one
// poll (ANIMATION_SPEC.md RECORD > Recording State). Under reduced motion and
// while paused it is the still track, with no fill. Decorative: VoiceOver
// skips it.
export function RecordLevelMeter({ level, paused, reducedMotion }: Props) {
  const still = paused || reducedMotion;
  const target = still ? 0 : level;
  const fill = useSharedValue(target);

  useEffect(() => {
    fill.value = still
      ? target
      : withTiming(target, { duration: duration.instant, easing: easing.out });
  }, [target, still, fill]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));

  return (
    <View
      testID="record-level-meter"
      style={styles.track}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View testID="record-level-fill" style={[styles.fill, fillStyle]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: recordButton.innerSize,
    height: TRACK_HEIGHT,
    borderRadius: radii.full,
    backgroundColor: colors.inverseHairline,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: radii.full,
    backgroundColor: colors.inverseText,
  },
});
