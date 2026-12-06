import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  View,
  Text,
  FlatList,
  TextInput,
  KeyboardAvoidingView,
  StyleSheet,
  Alert,
} from "react-native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import { useHeaderHeight } from "@react-navigation/elements";
import { useAgentChat } from "../hooks/useAgentChat";
import { useMessageActions } from "../hooks/useMessageActions";
import { ChatBubble } from "../components/ChatBubble";
import { ChatSendButton } from "../components/ChatSendButton";
import { ClarificationChips } from "../components/ClarificationChips";
import { HomeEmptyState } from "../components/HomeEmptyState";
import { PressableScale } from "../components/PressableScale";
import { TextField } from "../components/TextField";
import { ThinkingDots } from "../components/ThinkingDots";
import { Snackbar } from "../components/Snackbar";
import { useFloatingBarLayout } from "../lib/floatingBar";
import { markdownToPlainText } from "../lib/markdownToPlainText";
import { useReducedMotionPreference } from "../lib/useReducedMotionPreference";
import { colors, field, spacing, type } from "../config/theme";
import type { MainTabParamList } from "../types/navigation";
import type { VisibleMessage, LiteralMatchCandidate } from "../types/agent";

type Props = BottomTabScreenProps<MainTabParamList, "Chat">;

const NEW_CONVERSATION = "Νέα συνομιλία";
const CHROME_MAX_FONT_SCALE = 1.3;
// The composer grows with its text up to this, then scrolls.
const COMPOSER_MAX_HEIGHT = 120;

function MessageGap() {
  return <View style={styles.messageGap} />;
}

export function ChatScreen({ navigation }: Props) {
  const { messages, isThinking, send, clear } = useAgentChat();
  const { onLongPress, snackbarVisible, dismissSnackbar } = useMessageActions();
  const [input, setInput] = useState("");
  const listRef = useRef<FlatList<VisibleMessage>>(null);
  const inputRef = useRef<TextInput>(null);
  const headerHeight = useHeaderHeight();
  const { chatDock } = useFloatingBarLayout();
  const reducedMotion = useReducedMotionPreference();
  const hasMessages = messages.length > 0;

  // Message Appear (ANIMATION_SPEC.md CHAT): only messages at or past
  // `appearedCount` slide in, on their first mount. Messages already here on
  // mount count as appeared, and the count rises to the whole conversation as
  // each new one shows, so a row remounted by virtualisation stays at rest.
  const appearedCount = useRef(messages.length);
  const messageCount = useRef(messages.length);
  // Before the rows' own effects, so onAppear sees this commit's count.
  useLayoutEffect(() => {
    messageCount.current = messages.length;
    // A cleared conversation counts again from its first message.
    appearedCount.current = Math.min(appearedCount.current, messages.length);
  });
  const markAppeared = useCallback(() => {
    appearedCount.current = messageCount.current;
  }, []);

  // DESIGN_SPEC.md section 6 Chat: each new reply, the error turn included, is
  // announced once as plain text. Not on mount, and never for the user's own.
  const announcedCount = useRef(messages.length);
  useEffect(() => {
    const isNew = messages.length > announcedCount.current;
    announcedCount.current = messages.length;
    const last = messages[messages.length - 1];
    if (isNew && last?.role === "assistant") {
      AccessibilityInfo.announceForAccessibility(markdownToPlainText(last.content));
    }
  }, [messages]);

  // useAgentChat hands back a new clear on every render; the ref keeps the
  // header button from being set again on each keystroke.
  const clearRef = useRef(clear);
  useEffect(() => {
    clearRef.current = clear;
  });

  const confirmNewConversation = useCallback(() => {
    Alert.alert(`${NEW_CONVERSATION};`, undefined, [
      { text: "Άκυρο", style: "cancel" },
      { text: NEW_CONVERSATION, onPress: () => clearRef.current() },
    ]);
  }, []);

  // DESIGN_SPEC.md section 6 Chat: the header button shows only while there
  // is a conversation to clear.
  useEffect(() => {
    navigation.setOptions({
      headerRightContainerStyle: styles.headerRight,
      headerRight: hasMessages
        ? () => (
            <PressableScale
              testID="chat-new-conversation"
              accessibilityRole="button"
              accessibilityLabel={NEW_CONVERSATION}
              onPress={confirmNewConversation}
              contentStyle={styles.headerButton}
            >
              <Text style={styles.headerButtonText} maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}>
                {NEW_CONVERSATION}
              </Text>
            </PressableScale>
          )
        : undefined,
    });
  }, [navigation, hasMessages, confirmNewConversation]);

  const handleSelectCandidate = useCallback(
    (candidate: LiteralMatchCandidate) => {
      send(`Εννοώ αυτή τη σημείωση: «${candidate.summary}» (${candidate.date})`);
    },
    [send],
  );
  const handleNoneOfThese = useCallback(() => {
    send("Καμία από αυτές.");
  }, [send]);
  const handleRetryDifferently = useCallback(() => {
    inputRef.current?.focus();
  }, []);

  const handleSend = () => {
    const text = input.trim();
    if (!text || isThinking) return;
    setInput("");
    send(text);
  };

  const renderItem = useCallback(
    ({ item, index }: { item: VisibleMessage; index: number }) => (
      // The user's message hugs the trailing edge; the reply takes the full width.
      <View style={item.role === "user" ? styles.userTurn : undefined}>
        <ChatBubble
          role={item.role}
          content={item.content}
          onLongPress={onLongPress}
          animateIn={index >= appearedCount.current}
          onAppear={markAppeared}
        />
        {item.role === "assistant" && item.clarification && (
          <ClarificationChips
            candidates={item.clarification.candidates}
            onSelect={handleSelectCandidate}
            onNone={handleNoneOfThese}
            onRetry={handleRetryDifferently}
          />
        )}
      </View>
    ),
    [handleSelectCandidate, handleNoneOfThese, handleRetryDifferently, onLongPress, markAppeared]
  );

  return (
    <KeyboardAvoidingView
      style={styles.kav}
      behavior="padding"
      // The input keeps its chatDock margin at all times, so subtracting it here
      // lands the input exactly on the keyboard, with no keyboard state.
      keyboardVerticalOffset={headerHeight - chatDock}
    >
      <FlatList
        ref={listRef}
        data={messages}
        // Index-based keys are only safe while this list is append-only —
        // switch to a stable message id before any action can delete, retry,
        // or reorder messages.
        keyExtractor={(_, i) => String(i)}
        contentContainerStyle={[styles.list, !hasMessages && styles.listEmpty]}
        // Scroll (ANIMATION_SPEC.md CHAT): a jump under reduced motion.
        onContentSizeChange={() =>
          listRef.current?.scrollToEnd({ animated: !reducedMotion })
        }
        onLayout={() => listRef.current?.scrollToEnd({ animated: false })}
        ItemSeparatorComponent={MessageGap}
        ListEmptyComponent={
          <HomeEmptyState
            title="Ρώτησε για τις σημειώσεις σου"
            hint="Για παράδειγμα: «Τι έχω να κάνω αυτή την εβδομάδα;»"
          />
        }
        // Sits where the reply will appear.
        ListFooterComponent={
          isThinking ? (
            <View style={styles.thinking}>
              <ThinkingDots />
              <Text style={styles.thinkingText}>Σκέφτεται…</Text>
            </View>
          ) : null
        }
        renderItem={renderItem}
      />

      <View style={[styles.dock, { marginBottom: chatDock }]}>
        <TextField
          ref={inputRef}
          multiline
          maxHeight={COMPOSER_MAX_HEIGHT}
          accessibilityLabel="Ερώτηση"
          style={styles.composer}
          value={input}
          onChangeText={setInput}
          placeholder="Ρώτησε κάτι…"
          maxLength={500}
          returnKeyType="send"
          blurOnSubmit
          onSubmitEditing={handleSend}
          editable={!isThinking}
        />
        <ChatSendButton enabled={!!input.trim() && !isThinking} onPress={handleSend} />
      </View>

      {/* Anchored via `top`, not `bottom` — a `bottom` inset on an absolute
          child of KeyboardAvoidingView is measured against its fixed outer
          height and ignores the paddingBottom it adds for the keyboard (see
          Phase 2C), so it wouldn't move as the keyboard raises/lowers. `top`
          has no such issue: KeyboardAvoidingView's top edge/padding never
          changes for the keyboard, so this stays put regardless of keyboard
          state. Declared last so it paints above FlatList's content without
          needing zIndex — later JSX siblings paint on top of earlier ones. */}
      <View pointerEvents="box-none" style={styles.snackbarFloat}>
        <Snackbar
          visible={snackbarVisible}
          message="Αντιγράφηκε"
          durationMs={1800}
          onDismiss={dismissSnackbar}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  kav: { flex: 1, backgroundColor: colors.bg },

  headerRight: {
    paddingRight: spacing.xl,
  },
  headerButton: {
    minHeight: field.height,
    justifyContent: "center",
  },
  headerButtonText: {
    ...type.button,
    color: colors.text,
  },

  // Newest at the bottom while there are messages; the empty state sits at the top.
  list: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.base,
    paddingBottom: spacing.base,
    flexGrow: 1,
    justifyContent: "flex-end",
  },
  listEmpty: {
    justifyContent: "flex-start",
  },
  messageGap: {
    height: spacing.base,
  },
  userTurn: {
    alignSelf: "flex-end",
    maxWidth: "80%",
  },

  thinking: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: spacing.base,
  },
  thinkingText: {
    ...type.homeMeta,
    color: colors.textMuted,
  },

  // top/left/right all reuse spacing.base — the snackbar's 16 side margins,
  // with the same breathing room below the nav header as Notes.
  snackbarFloat: {
    position: "absolute",
    top: spacing.base,
    left: spacing.base,
    right: spacing.base,
  },

  // Paper, with no band or hairline: the field's fill ground marks it.
  dock: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
  },
  composer: {
    flex: 1,
  },
});
