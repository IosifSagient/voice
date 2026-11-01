import { StyleSheet, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { PressableScale } from "./PressableScale";
import { avatar, colors, radii, type } from "../config/theme";

type Props = {
  initial: string | null;
  onPress: () => void;
};

const CHROME_MAX_FONT_SCALE = 1.3;

export function AvatarButton({ initial, onPress }: Props) {
  return (
    <PressableScale
      testID="avatar-button"
      accessibilityRole="button"
      accessibilityLabel="Ρυθμίσεις"
      onPress={onPress}
      contentStyle={styles.circle}
    >
      {initial ? (
        <Text style={styles.initial} maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}>
          {initial}
        </Text>
      ) : (
        <Ionicons name="person-outline" size={avatar.iconSize} color={colors.text} />
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  circle: {
    width: avatar.size,
    height: avatar.size,
    borderRadius: radii.avatar,
    backgroundColor: colors.fill,
    alignItems: "center",
    justifyContent: "center",
  },
  // DESIGN_SPEC.md `title` (Inter_600SemiBold 17/22). `type` has no title token
  // yet: headline is its current name, with a 24 line height.
  initial: {
    ...type.headline,
    lineHeight: 22,
    color: colors.text,
  },
});
