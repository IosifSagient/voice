import { StyleSheet, View } from "react-native";
import { ActionButton } from "./ActionButton";
import { NoteEditForm } from "./NoteEditForm";
import {
  addActionItem,
  addPerson,
  addTopic,
  removeActionItem,
  removePerson,
  removeTopic,
  replaceActionItem,
  setSummary,
} from "../lib/noteDraft";
import type { Note } from "../types/note";
import { spacing } from "../config/theme";

type Props = {
  draft: Note;
  // Applies one update to the draft held by the caller.
  onChange: (updater: (draft: Note) => Note) => void;
  onSave: () => void;
  onCancel: () => void;
};

// NoteDetail's edit mode (DESIGN_SPEC.md Note detail, edit mode): no card, and
// the buttons stacked so the labels fit at the largest Dynamic Type.
export function NoteDetailEdit({ draft, onChange, onSave, onCancel }: Props) {
  return (
    <>
      <NoteEditForm
        draft={draft}
        onSummaryChange={(s) => onChange((d) => setSummary(d, s))}
        onActionItemChange={(i, item) => onChange((d) => replaceActionItem(d, i, item))}
        onActionItemDelete={(i) => onChange((d) => removeActionItem(d, i))}
        onActionItemAdd={() => onChange(addActionItem)}
        onPersonRemove={(i) => onChange((d) => removePerson(d, i))}
        onPersonAdd={(p) => onChange((d) => addPerson(d, p))}
        onTopicRemove={(i) => onChange((d) => removeTopic(d, i))}
        onTopicAdd={(t) => onChange((d) => addTopic(d, t))}
      />
      <View style={styles.actions}>
        <ActionButton
          testID="note-detail-save"
          label="Αποθήκευση"
          variant="primary"
          onPress={onSave}
        />
        <ActionButton label="Άκυρο" variant="secondary" onPress={onCancel} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  actions: {
    marginTop: spacing.xl,
    gap: spacing.sm,
  },
});
