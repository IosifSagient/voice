import type { ReactNode } from "react";
import {
  Pressable,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { duration, pressScaleTo, spring } from "../config/motion";
import { useReducedMotionPreference } from "../lib/useReducedMotionPreference";

type Props = Omit<PressableProps, "style" | "children"> & {
  // The hit area, which never scales.
  style?: StyleProp<ViewStyle>;
  // The scaled contents.
  contentStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
};

// DESIGN_SPEC.md section 7 press scale, with no scale under reduced motion.
export function PressableScale({
  style,
  contentStyle,
  children,
  onPressIn,
  onPressOut,
  ...pressableProps
}: Props) {
  const reducedMotion = useReducedMotionPreference();
  const scale = useSharedValue(1);

  const handlePressIn = (event: GestureResponderEvent) => {
    if (!reducedMotion) {
      scale.value = withTiming(pressScaleTo, { duration: duration.instant });
    }
    onPressIn?.(event);
  };

  const handlePressOut = (event: GestureResponderEvent) => {
    if (!reducedMotion) {
      scale.value = withSpring(1, spring.pressScale);
    }
    onPressOut?.(event);
  };

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      {...pressableProps}
      style={style}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
    >
      <Animated.View style={[contentStyle, animatedStyle]}>{children}</Animated.View>
    </Pressable>
  );
}
