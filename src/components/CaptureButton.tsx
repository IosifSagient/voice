import { StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { PressableScale } from "./PressableScale";
import { colors, floatingBar, radii, shadows } from "../config/theme";

type Props = {
  onPress: () => void;
  bottom: number;
};

export function CaptureButton({ onPress, bottom }: Props) {
  return (
    <PressableScale
      testID="capture-button"
      accessibilityRole="button"
      accessibilityLabel="Ηχογράφηση"
      onPress={onPress}
      style={[styles.position, { bottom }]}
      contentStyle={styles.circle}
    >
      <Ionicons name="mic" size={floatingBar.captureIconSize} color={colors.white} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  position: {
    position: "absolute",
    right: floatingBar.sideMargin,
  },
  circle: {
    width: floatingBar.captureSize,
    height: floatingBar.captureSize,
    borderRadius: radii.capture,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.floating,
  },
});
