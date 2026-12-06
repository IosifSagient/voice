import { useState, type Ref } from "react";
import { View, Text, StyleSheet } from "react-native";
import type { AccessibilityActionEvent } from "react-native";
import type { Note } from "../types/note";
import { FollowUpRow } from "./FollowUpRow";
import { HomeSectionLabel } from "./HomeSectionLabel";
import { PressableScale } from "./PressableScale";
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
  // The card's open-note element for VoiceOver: the summary area, read as
  // "Άνοιγμα σημείωσης, <summary>". The caller owns the tap target around the
  // card, so this element takes no touches of its own.
  onOpen?: () => void;
  openRef?: Ref<View>;
};

const CHROME_MAX_FONT_SCALE = 1.3;
// The 44pt minimum target (DESIGN_SPEC.md section 5).
const MIN_TARGET = 44;
const ACTIVATE = [{ name: "activate" }];

// DESIGN_SPEC.md section 6, Record: a light panel on the ink ground.
export function NoteCard({
  note,
  onToggleCalendar,
  onCompleteActionItem,
  onDeleteActionItem,
  onCopy,
  onShare,
  onSendToUser,
  now = new Date(),
  onOpen,
  openRef,
}: Props) {
  const [showTranscript, setShowTranscript] = useState(false);
  const tasks = new Map(noteTasks(note).map((task) => [task.id, task]));
  const summary = note.summary ? <Text style={styles.summary}>{note.summary}</Text> : null;

  const handleOpenAction = (event: AccessibilityActionEvent) => {
    if (event.nativeEvent.actionName === "activate") onOpen?.();
  };

  return (
    <View testID="note-card" style={styles.card}>
      {onOpen ? (
        <View
          testID="note-card-open"
          ref={openRef}
          accessible
          accessibilityRole="button"
          accessibilityLabel={
            note.summary ? `Άνοιγμα σημείωσης, ${note.summary}` : "Άνοιγμα σημείωσης"
          }
          accessibilityActions={ACTIVATE}
          onAccessibilityAction={handleOpenAction}
        >
          {summary}
        </View>
      ) : (
        summary
      )}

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
                  onCompleteActionItem && item.id ? () => onCompleteActionItem(item.id!) : undefined
                }
                onDelete={
                  onDeleteActionItem && item.id ? () => onDeleteActionItem(item.id!) : undefined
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
              <PressableScale
                onPress={onCopy}
                accessibilityRole="button"
                accessibilityLabel="Αντιγραφή"
                style={styles.linkTarget}
              >
                <Text style={styles.linkText} maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}>
                  Αντιγραφή
                </Text>
              </PressableScale>
            ) : null}
            {onShare ? (
              <PressableScale
                onPress={onShare}
                accessibilityRole="button"
                accessibilityLabel="Κοινοποίηση"
                style={styles.linkTarget}
              >
                <Text style={styles.linkText} maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}>
                  Κοινοποίηση
                </Text>
              </PressableScale>
            ) : null}
            {onSendToUser ? (
              <PressableScale
                onPress={onSendToUser}
                accessibilityRole="button"
                accessibilityLabel="Αποστολή σε…"
                style={styles.linkTarget}
              >
                <Text style={styles.linkText} maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}>
                  Αποστολή σε…
                </Text>
              </PressableScale>
            ) : null}
          </View>
        </>
      ) : null}

      {note.transcript ? (
        <>
          <View style={styles.divider} />
          <PressableScale
            testID="note-card-transcript-toggle"
            onPress={() => setShowTranscript((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showTranscript }}
            style={styles.linkTarget}
          >
            <Text style={styles.linkText} maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}>
              {showTranscript ? "Απόκρυψη απομαγνητοφώνησης" : "Εμφάνιση απομαγνητοφώνησης"}
            </Text>
          </PressableScale>
          {showTranscript ? <Text style={styles.transcriptText}>{note.transcript}</Text> : null}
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
    marginBottom: spacing.xs,
  },
  linkRow: {
    flexDirection: "row",
    gap: spacing.lg,
  },
  // Text buttons: at least 44 high, hugging their text.
  linkTarget: {
    alignSelf: "flex-start",
    minHeight: MIN_TARGET,
    justifyContent: "center",
  },
  linkText: {
    ...type.button,
    color: colors.textSecondary,
  },
  transcriptText: {
    ...type.homeBody,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
});
