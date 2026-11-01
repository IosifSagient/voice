import { StyleSheet, Text, View } from "react-native";
import { AvatarButton } from "./AvatarButton";
import { SummaryChips } from "./SummaryChips";
import { avatar, colors, spacing, type } from "../config/theme";

type Props = {
  weekday: string;
  date: string;
  avatarInitial: string | null;
  onAvatarPress: () => void;
  overdueCount: number;
  todayCount: number;
  totalCount: number;
};

const DATE_MAX_FONT_SCALE = 1.3;
const WEEKDAY_MAX_FONT_SCALE = 1.2;
const WEEKDAY_MIN_FONT_SCALE = 0.8;

export function HomeHeader({
  weekday,
  date,
  avatarInitial,
  onAvatarPress,
  overdueCount,
  todayCount,
  totalCount,
}: Props) {
  return (
    <View style={styles.container}>
      <View style={styles.dateRow}>
        {/* The avatar stays outside this element, or VoiceOver couldn't reach it. */}
        <View
          accessible
          accessibilityRole="header"
          accessibilityLabel={`${weekday}, ${date}`}
          style={styles.dateText}
        >
          <Text style={styles.date} maxFontSizeMultiplier={DATE_MAX_FONT_SCALE}>
            {date}
          </Text>
          <Text
            style={styles.weekday}
            maxFontSizeMultiplier={WEEKDAY_MAX_FONT_SCALE}
            minimumFontScale={WEEKDAY_MIN_FONT_SCALE}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {weekday}
          </Text>
        </View>
        <View style={styles.avatar}>
          <AvatarButton initial={avatarInitial} onPress={onAvatarPress} />
        </View>
      </View>
      <View style={styles.chips}>
        <SummaryChips overdue={overdueCount} today={todayCount} total={totalCount} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: spacing.base,
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.md,
  },
  dateText: {
    flex: 1,
  },
  date: {
    ...type.homeBody,
    color: colors.textMuted,
    marginBottom: spacing.xs,
  },
  weekday: {
    ...type.display,
    color: colors.text,
  },
  // Centers the avatar on the weekday's line.
  avatar: {
    marginBottom: (type.display.lineHeight - avatar.size) / 2,
  },
  chips: {
    marginTop: spacing.base,
  },
});
