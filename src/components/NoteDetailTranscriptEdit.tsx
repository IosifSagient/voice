import { StyleSheet, Text, View } from "react-native";
import { ActionButton } from "./ActionButton";
import { HomeSectionLabel } from "./HomeSectionLabel";
import { TextField } from "./TextField";
import { colors, spacing, type } from "../config/theme";

const TRANSCRIPT_MIN_HEIGHT = 220;

type Props = {
  value: string;
  onChangeText: (text: string) => void;
  regenerating: boolean;
  onRegenerate: () => void;
  onCancel: () => void;
};

// NoteDetail's transcript-edit mode (DESIGN_SPEC.md Note detail). Άκυρο is
// disabled while regenerating, since it can't stop the save already running.
export function NoteDetailTranscriptEdit({
  value,
  onChangeText,
  regenerating,
  onRegenerate,
  onCancel,
}: Props) {
  return (
    <>
      <HomeSectionLabel title="Επεξεργασία απομαγνητοφώνησης" tone="default" />
      <TextField
        testID="note-detail-transcript-input"
        accessibilityLabel="Απομαγνητοφώνηση"
        value={value}
        onChangeText={onChangeText}
        multiline
        minHeight={TRANSCRIPT_MIN_HEIGHT}
        placeholder="Κείμενο απομαγνητοφώνησης…"
        style={styles.field}
      />
      <Text style={styles.warning}>
        Θα ενημερωθούν μόνο η περίληψη και οι ετικέτες. Οι εργασίες παραμένουν όπως είναι.
      </Text>
      <View style={styles.actions}>
        <ActionButton
          testID="note-detail-regenerate"
          label="Ενημέρωση περίληψης"
          variant="primary"
          loading={regenerating}
          onPress={onRegenerate}
        />
        <ActionButton
          label="Άκυρο"
          variant="secondary"
          disabled={regenerating}
          onPress={onCancel}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  field: {
    marginTop: spacing.xs,
  },
  warning: {
    ...type.homeMeta,
    color: colors.textMuted,
    marginTop: spacing.md,
  },
  actions: {
    marginTop: spacing.xl,
    gap: spacing.sm,
  },
});
