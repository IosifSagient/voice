import { memo, useEffect, useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  type AccessibilityActionEvent,
} from "react-native";
import Markdown from "react-native-markdown-display";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { colors, spacing, type, radii } from "../config/theme";
import { duration, easing } from "../config/motion";
import { markdownToPlainText } from "../lib/markdownToPlainText";
import { useReducedMotionPreference } from "../lib/useReducedMotionPreference";
import type { VisibleMessage } from "../types/agent";

// DESIGN_SPEC.md section 6 Chat: replies are body text in `text`. Headings and
// code, which the agent prompt doesn't ask for, fall back to this too.
const BODY_TEXT = {
  fontFamily: type.homeBody.fontFamily,
  fontSize: type.homeBody.fontSize,
  lineHeight: type.homeBody.lineHeight,
  color: colors.text,
};
const PLAIN_CODE = {
  ...BODY_TEXT,
  backgroundColor: "transparent",
  borderWidth: 0,
  padding: 0,
};

// react-native-markdown-display's `body` style targets its outer View
// container (layout only) — text never renders through it, so the base
// typography has to live on `textgroup` instead, the Text wrapper each
// paragraph's inline runs actually render into. strong/em explicitly
// clear the library's default fontWeight ('bold') by overriding it to
// undefined: with named-weight font files (see theme.ts's type.* comment),
// any fontWeight alongside a specific font family makes Android synthesize
// a wrong-looking weight on top of the loaded file, so bold/italic must
// come from a font-family swap, never fontWeight/fontStyle-on-top-of-weight.
const markdownStyles = {
  textgroup: BODY_TEXT,
  paragraph: {
    marginTop: 0,
    marginBottom: spacing.xs,
  },
  strong: {
    // Inter_600SemiBold.
    fontFamily: type.title.fontFamily,
    // eslint-disable-next-line no-restricted-syntax -- sanctioned exception: clears the markdown lib's default bold, not a real weight
    fontWeight: undefined,
  },
  em: {
    fontFamily: type.homeBody.fontFamily,
    fontStyle: "italic" as const,
  },
  link: {
    color: colors.accent,
    textDecorationLine: "underline" as const,
  },
  bullet_list: {
    marginBottom: spacing.xs,
  },
  list_item: {
    marginBottom: spacing.xs,
  },
  bullet_list_icon: {
    marginLeft: spacing.xs,
    marginRight: spacing.xs,
    color: colors.text,
  },
  ordered_list_icon: {
    color: colors.text,
  },
  heading1: BODY_TEXT,
  heading2: BODY_TEXT,
  heading3: BODY_TEXT,
  heading4: BODY_TEXT,
  heading5: BODY_TEXT,
  heading6: BODY_TEXT,
  code_inline: PLAIN_CODE,
  code_block: PLAIN_CODE,
  fence: PLAIN_CODE,
};

// Message Appear (ANIMATION_SPEC.md CHAT): translateX start, px, on the side
// the speaker talks from.
const APPEAR_OFFSET = 40;

const COPY_ACTION = "copy";
const ACCESSIBILITY_ACTIONS = [{ name: COPY_ACTION, label: "Αντιγραφή" }];

// Message Appear (ANIMATION_SPEC.md CHAT): a slide in from the speaker's side.
// `animateIn` is read once, at mount, so a row that re-renders or is remounted
// by list virtualisation with it false shows at rest. None under reduced
// motion. `onAppear` tells the caller the message has been shown.
function MessageBubble({
  role,
  animateIn,
  onAppear,
  children,
}: {
  role: VisibleMessage["role"];
  animateIn: boolean;
  onAppear?: () => void;
  children: React.ReactNode;
}) {
  const reducedMotion = useReducedMotionPreference();
  const [isNew] = useState(animateIn);
  const progress = useSharedValue(isNew && !reducedMotion ? 0 : 1);

  useEffect(() => {
    if (!isNew) return;
    onAppear?.();
    if (reducedMotion) return;
    progress.value = withTiming(1, { duration: duration.slow, easing: easing.out });
    // Mount only: the message appears once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [
      { translateX: (1 - progress.value) * (role === "user" ? APPEAR_OFFSET : -APPEAR_OFFSET) },
    ],
  }));

  return <Animated.View style={style}>{children}</Animated.View>;
}

type Props = {
  role: VisibleMessage["role"];
  content: string;
  onLongPress?: (text: string) => void;
  // True only for a message added while the screen is open.
  animateIn?: boolean;
  onAppear?: () => void;
};

function ChatBubbleImpl({ role, content, onLongPress, animateIn = false, onAppear }: Props) {
  // DESIGN_SPEC.md section 6 Chat: VoiceOver names the speaker and reads the
  // reply without its Markdown; "Αντιγραφή" does what long-press does.
  const accessibilityLabel =
    role === "user" ? `Εσύ: ${content}` : `Απάντηση: ${markdownToPlainText(content)}`;
  const handleAccessibilityAction = (event: AccessibilityActionEvent) => {
    if (event.nativeEvent.actionName === COPY_ACTION) onLongPress?.(content);
  };

  return (
    <MessageBubble role={role} animateIn={animateIn} onAppear={onAppear}>
      <Pressable
        testID="chat-bubble-pressable"
        accessible
        accessibilityLabel={accessibilityLabel}
        accessibilityActions={ACCESSIBILITY_ACTIONS}
        onAccessibilityAction={handleAccessibilityAction}
        onLongPress={() => onLongPress?.(content)}
      >
        {role === "user" ? (
          <View style={styles.userMessage}>
            <Text style={styles.userText}>{content}</Text>
          </View>
        ) : (
          <Markdown style={markdownStyles}>{content}</Markdown>
        )}
      </Pressable>
    </MessageBubble>
  );
}

// renderItem in ChatScreen currently re-renders every mounted row on each
// keystroke, because `input` is screen-level state there. Memoizing here
// keeps a keystroke from re-running this component's render/animation setup
// for rows whose role/content haven't changed.
export const ChatBubble = memo(ChatBubbleImpl);

// DESIGN_SPEC.md section 6 Chat: the user's message on a flat fill ground,
// shaped like the composer; the reply has no ground at all.
const styles = StyleSheet.create({
  userMessage: {
    backgroundColor: colors.fill,
    borderRadius: radii.fieldMultiline,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
  },
  userText: {
    ...type.homeBody,
    color: colors.text,
  },
});
