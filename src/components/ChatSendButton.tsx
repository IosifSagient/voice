import { StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { PressableScale } from "./PressableScale";
import { colors, field, radii } from "../config/theme";

type Props = {
  enabled: boolean;
  onPress: () => void;
};

const ICON_SIZE = 20;
const DISABLED_OPACITY = 0.4;

// DESIGN_SPEC.md section 6 Chat: a 44pt accent circle beside the composer, at the
// field height and radius. Disabled renders at 0.4 and swaps instantly.
export function ChatSendButton({ enabled, onPress }: Props) {
  return (
    <PressableScale
      testID="chat-send"
      accessibilityRole="button"
      accessibilityLabel="Αποστολή"
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={onPress}
      contentStyle={[styles.circle, !enabled && styles.disabled]}
    >
      <Ionicons name="arrow-up" size={ICON_SIZE} color={colors.white} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  circle: {
    width: field.height,
    height: field.height,
    borderRadius: radii.field,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: {
    opacity: DISABLED_OPACITY,
  },
});
