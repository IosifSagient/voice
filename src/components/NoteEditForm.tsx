import { useState } from "react";
import { Alert, View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { HomeSectionLabel } from "./HomeSectionLabel";
import { PressableScale } from "./PressableScale";
import { TextField } from "./TextField";
import type { Note, ActionItem } from "../types/note";
import { colors, field, spacing, type, radii } from "../config/theme";

type Props = {
  draft: Note;
  onSummaryChange: (s: string) => void;
  onActionItemChange: (i: number, item: ActionItem) => void;
  onActionItemDelete: (i: number) => void;
  onActionItemAdd: () => void;
  onPersonRemove: (i: number) => void;
  onPersonAdd: (p: string) => void;
  onTopicRemove: (i: number) => void;
  onTopicAdd: (t: string) => void;
};

const SUMMARY_MIN_HEIGHT = 72;
const ICON_SIZE = 24;
// DESIGN_SPEC.md section 5 chip: 32 high, its target stretched to 44.
const CHIP_HEIGHT = 32;
const CHIP_HIT_SLOP = (field.height - CHIP_HEIGHT) / 2;
const CHIP_ICON_SIZE = 14;
const CHROME_MAX_FONT_SCALE = 1.3;

// DESIGN_SPEC.md Note detail, edit mode: no card, section labels as on Home.
export function NoteEditForm({
  draft,
  onSummaryChange,
  onActionItemChange,
  onActionItemDelete,
  onActionItemAdd,
  onPersonRemove,
  onPersonAdd,
  onTopicRemove,
  onTopicAdd,
}: Props) {
  const [newPerson, setNewPerson] = useState("");
  const [newTopic, setNewTopic] = useState("");

  const commitPerson = () => {
    const t = newPerson.trim();
    if (t) {
      onPersonAdd(t);
      setNewPerson("");
    }
  };
  const commitTopic = () => {
    const t = newTopic.trim();
    if (t) {
      onTopicAdd(t);
      setNewTopic("");
    }
  };

  const confirmActionItemDelete = (i: number) => {
    Alert.alert("Διαγραφή εργασίας;", undefined, [
      { text: "Άκυρο", style: "cancel" },
      { text: "Διαγραφή", style: "destructive", onPress: () => onActionItemDelete(i) },
    ]);
  };

  const confirmPersonRemove = (i: number) => {
    Alert.alert("Αφαίρεση ατόμου;", undefined, [
      { text: "Άκυρο", style: "cancel" },
      { text: "Διαγραφή", style: "destructive", onPress: () => onPersonRemove(i) },
    ]);
  };

  const confirmTopicRemove = (i: number) => {
    Alert.alert("Αφαίρεση θέματος;", undefined, [
      { text: "Άκυρο", style: "cancel" },
      { text: "Διαγραφή", style: "destructive", onPress: () => onTopicRemove(i) },
    ]);
  };

  return (
    <View>
      {/* Summary */}
      <HomeSectionLabel title="Περίληψη" tone="default" />
      <TextField
        accessibilityLabel="Περίληψη"
        value={draft.summary}
        onChangeText={onSummaryChange}
        multiline
        minHeight={SUMMARY_MIN_HEIGHT}
        placeholder="Περίληψη σημείωσης…"
        style={styles.fieldGap}
      />

      {/* Action items */}
      <HomeSectionLabel title="Εργασίες" tone="default" />
      {draft.action_items.map((item, i) => (
        <View key={i} style={styles.taskRow}>
          <View style={styles.taskFields}>
            <TextField
              accessibilityLabel={`Εργασία ${i + 1}`}
              value={item.text}
              onChangeText={(text) => onActionItemChange(i, { ...item, text })}
              multiline
              minHeight={field.height}
              placeholder="Εργασία…"
            />
            <TextField
              accessibilityLabel={`Προθεσμία εργασίας ${i + 1}`}
              value={item.due_date ?? ""}
              onChangeText={(text) => onActionItemChange(i, { ...item, due_date: text || null })}
              placeholder="Προθεσμία (YYYY-MM-DD, προαιρετικό)"
            />
          </View>
          <PressableScale
            testID={`note-edit-action-delete-${i}`}
            accessibilityRole="button"
            accessibilityLabel="Διαγραφή εργασίας"
            onPress={() => confirmActionItemDelete(i)}
            contentStyle={styles.iconButton}
          >
            <Ionicons name="close-circle" size={ICON_SIZE} color={colors.textSecondary} />
          </PressableScale>
        </View>
      ))}
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Νέα εργασία"
        onPress={onActionItemAdd}
        style={styles.addTaskTarget}
        contentStyle={styles.addTask}
      >
        <Ionicons name="add" size={ICON_SIZE} color={colors.textSecondary} />
        <Text style={styles.addTaskText}>Νέα εργασία</Text>
      </PressableScale>

      {/* People */}
      <HomeSectionLabel title="Άτομα" tone="default" />
      {draft.people.length > 0 && (
        <View style={styles.chips}>
          {draft.people.map((p, i) => (
            <RemovableChip
              key={i}
              testID={`note-edit-person-chip-${i}`}
              label={p}
              onPress={() => confirmPersonRemove(i)}
            />
          ))}
        </View>
      )}
      <View style={styles.addRow}>
        <TextField
          accessibilityLabel="Νέο άτομο"
          value={newPerson}
          onChangeText={setNewPerson}
          placeholder="Προσθήκη ατόμου…"
          onSubmitEditing={commitPerson}
          returnKeyType="done"
          style={styles.addField}
        />
        <AddButton label="Προσθήκη ατόμου" onPress={commitPerson} />
      </View>

      {/* Topics */}
      <HomeSectionLabel title="Θέματα" tone="default" />
      {draft.topics.length > 0 && (
        <View style={styles.chips}>
          {draft.topics.map((t, i) => (
            <RemovableChip
              key={i}
              testID={`note-edit-topic-chip-${i}`}
              label={t}
              onPress={() => confirmTopicRemove(i)}
            />
          ))}
        </View>
      )}
      <View style={styles.addRow}>
        <TextField
          accessibilityLabel="Νέο θέμα"
          value={newTopic}
          onChangeText={setNewTopic}
          placeholder="Προσθήκη θέματος…"
          onSubmitEditing={commitTopic}
          returnKeyType="done"
          style={styles.addField}
        />
        <AddButton label="Προσθήκη θέματος" onPress={commitTopic} />
      </View>
    </View>
  );
}

// The Tag look with a trailing close icon; the whole chip removes. Local to
// this form — same convention as NoteDetailScreen's ActionRow.
function RemovableChip({
  label,
  onPress,
  testID,
}: {
  label: string;
  onPress: () => void;
  testID: string;
}) {
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`Αφαίρεση ${label}`}
      onPress={onPress}
      hitSlop={CHIP_HIT_SLOP}
      style={styles.chipTarget}
      contentStyle={styles.chip}
    >
      <Text style={styles.chipText} maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}>
        {label}
      </Text>
      <Ionicons name="close" size={CHIP_ICON_SIZE} color={colors.textSecondary} />
    </PressableScale>
  );
}

function AddButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      contentStyle={[styles.iconButton, styles.addButton]}
    >
      <Ionicons name="add" size={ICON_SIZE} color={colors.textSecondary} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  fieldGap: {
    marginTop: spacing.xs,
  },
  taskRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  taskFields: {
    flex: 1,
    gap: spacing.sm,
  },
  iconButton: {
    width: field.height,
    height: field.height,
    alignItems: "center",
    justifyContent: "center",
  },
  addButton: {
    borderRadius: radii.field,
    backgroundColor: colors.fill,
  },
  addTaskTarget: {
    alignSelf: "flex-start",
    marginTop: spacing.sm,
  },
  addTask: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    minHeight: field.height,
  },
  addTaskText: {
    ...type.homeBody,
    color: colors.textSecondary,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  // Hugs its text, and may grow to the full width and wrap.
  chipTarget: {
    maxWidth: "100%",
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    minHeight: CHIP_HEIGHT,
    paddingVertical: (CHIP_HEIGHT - type.chip.lineHeight) / 2,
    paddingHorizontal: spacing.md,
    borderRadius: radii.chip,
    backgroundColor: colors.fill,
  },
  chipText: {
    ...type.chip,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  addRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  addField: {
    flex: 1,
  },
});
