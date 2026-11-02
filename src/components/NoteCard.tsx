import { useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import type { Note } from "../types/note";
import { FollowUpRow } from "./FollowUpRow";
import { HomeSectionLabel } from "./HomeSectionLabel";
import { Tag } from "./Tag";
import { colors, spacing, type, radii } from "../config/theme";
import { noteTasks } from "../lib/noteTasks";

type Props = {
  note: Note;
  onToggleCalendar?: (itemId: string, currentEventId: string | null) => void;
  onCompleteActionItem?: (itemId: string) => void;
  onDeleteActionItem?: (itemId: string) => void;
  onCopy?: () => void;
  onShare?: () => void;
  onSendToUser?: () => void;
  // For the tasks' date labels; defaults to the render time.
  now?: Date;
};

// DESIGN_SPEC.md section 6, Record: a light panel on the ink ground.
export function NoteCard({ note, onToggleCalendar, onCompleteActionItem, onDeleteActionItem, onCopy, onShare, onSendToUser, now = new Date() }: Props) {
  const [showTranscript, setShowTranscript] = useState(false);
  const tasks = new Map(noteTasks(note).map((task) => [task.id, task]));

  return (
    <View testID="note-card" style={styles.card}>
      {note.summary ? (
        <Text style={styles.summary}>{note.summary}</Text>
      ) : null}

      {note.action_items.length > 0 && (
        <View>
          <HomeSectionLabel title="Εργασίες" tone="default" />
          {note.action_items.map((item, i) => (
            <View key={item.id ?? i}>
              {i > 0 ? <View style={styles.rowDivider} /> : null}
              <FollowUpRow
                item={item}
                task={item.id ? tasks.get(item.id) : undefined}
                now={now}
                onToggleCalendar={
                  onToggleCalendar && item.id
                    ? () => onToggleCalendar(item.id!, item.calendar_event_id ?? null)
                    : undefined
                }
                onComplete={
                  onCompleteActionItem && item.id
                    ? () => onCompleteActionItem(item.id!)
                    : undefined
                }
                onDelete={
                  onDeleteActionItem && item.id
                    ? () => onDeleteActionItem(item.id!)
                    : undefined
                }
              />
            </View>
          ))}
        </View>
      )}

      {(note.people.length > 0 || note.topics.length > 0) && (
        <View style={styles.tagsRow}>
          {note.people.map((p, i) => (
            <Tag key={`pe-${i}`} label={p} variant="person" />
          ))}
          {note.topics.map((t, i) => (
            <Tag key={`to-${i}`} label={t} variant="topic" />
          ))}
        </View>
      )}

      {onCopy || onShare || onSendToUser ? (
        <>
          <View style={styles.divider} />
          <View style={styles.linkRow}>
            {onCopy ? (
              <Pressable
                onPress={onCopy}
                style={({ pressed }) => [styles.transcriptToggle, pressed && styles.transcriptTogglePressed]}
              >
                <Text style={styles.transcriptToggleText}>Αντιγραφή</Text>
              </Pressable>
            ) : null}
            {onShare ? (
              <Pressable
                onPress={onShare}
                style={({ pressed }) => [styles.transcriptToggle, pressed && styles.transcriptTogglePressed]}
              >
                <Text style={styles.transcriptToggleText}>Κοινοποίηση</Text>
              </Pressable>
            ) : null}
            {onSendToUser ? (
              <Pressable
                onPress={onSendToUser}
                style={({ pressed }) => [styles.transcriptToggle, pressed && styles.transcriptTogglePressed]}
              >
                <Text style={styles.transcriptToggleText}>Αποστολή σε…</Text>
              </Pressable>
            ) : null}
          </View>
        </>
      ) : null}

      {note.transcript ? (
        <>
          <View style={styles.divider} />
          <Pressable
            onPress={() => setShowTranscript((v) => !v)}
            style={({ pressed }) => [styles.transcriptToggle, pressed && styles.transcriptTogglePressed]}
          >
            <Text style={styles.transcriptToggleText}>
              {showTranscript ? "Απόκρυψη απομαγνητοφώνησης" : "Εμφάνιση απομαγνητοφώνησης"}
            </Text>
          </Pressable>
          {showTranscript ? (
            <Text style={styles.transcriptText}>{note.transcript}</Text>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
    backgroundColor: colors.bgCard,
    borderRadius: radii.card,
    padding: spacing.lg,
  },
  summary: {
    ...type.homeBody,
    color: colors.text,
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  tagsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: spacing.lg,
    gap: spacing.sm,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },
  linkRow: {
    flexDirection: "row",
    gap: spacing.lg,
  },
  transcriptToggle: {
    paddingVertical: spacing.sm,
  },
  transcriptTogglePressed: {
    opacity: 0.6,
  },
  transcriptToggleText: {
    ...type.button,
    color: colors.textSecondary,
  },
  transcriptText: {
    ...type.homeBody,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
});
