import { StyleSheet, Text, View } from "react-native";
import { colors, radii, spacing, type } from "../config/theme";

type Props = {
  overdue: number;
  today: number;
  total: number;
};

const CHROME_MAX_FONT_SCALE = 1.3;
const CHIP_HEIGHT = 32;
const TODAY_DOT_SIZE = 6;

// DESIGN_SPEC.md section 5. Read-only, and one accessibility element.
export function SummaryChips({ overdue, today, total }: Props) {
  const overdueWord = overdue === 1 ? "εκπρόθεσμη" : "εκπρόθεσμες";
  const totalWord = total === 1 ? "εργασία" : "εργασίες";
  const label = [
    overdue > 0 ? `${overdue} ${overdueWord}` : null,
    today > 0 ? `${today} σήμερα` : null,
    total > 0 ? `${total} ${totalWord}` : null,
  ]
    .filter(Boolean)
    .join(", ");

  if (!label) return null;

  return (
    <View accessible accessibilityLabel={label} style={styles.row}>
      {overdue > 0 ? (
        <View testID="chip-overdue" style={[styles.chip, styles.chipOverdue]}>
          <Text
            style={[styles.count, styles.textOverdue]}
            maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}
          >
            {overdue} <Text style={styles.word}>{overdueWord}</Text>
          </Text>
        </View>
      ) : null}
      {today > 0 ? (
        <View testID="chip-today" style={[styles.chip, styles.chipToday]}>
          <View style={styles.todayDot} />
          <Text
            style={[styles.count, styles.textToday]}
            maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}
          >
            {today} <Text style={styles.word}>σήμερα</Text>
          </Text>
        </View>
      ) : null}
      {total > 0 ? (
        <View testID="chip-total" style={[styles.chip, styles.chipTotal]}>
          <Text
            style={[styles.count, styles.textTotal]}
            maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}
          >
            {total} <Text style={styles.word}>{totalWord}</Text>
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: CHIP_HEIGHT,
    borderRadius: radii.chip,
    paddingHorizontal: spacing.md,
  },
  chipOverdue: {
    backgroundColor: colors.overdueFill,
  },
  chipToday: {
    backgroundColor: colors.todayFill,
  },
  chipTotal: {
    backgroundColor: colors.fill,
  },
  count: {
    ...type.chipCount,
  },
  word: {
    fontFamily: type.chip.fontFamily,
  },
  textOverdue: {
    color: colors.overdue,
  },
  textToday: {
    color: colors.todayText,
  },
  textTotal: {
    color: colors.textSecondary,
  },
  todayDot: {
    width: TODAY_DOT_SIZE,
    height: TODAY_DOT_SIZE,
    borderRadius: TODAY_DOT_SIZE / 2,
    backgroundColor: colors.today,
    marginRight: spacing.xs,
  },
});
