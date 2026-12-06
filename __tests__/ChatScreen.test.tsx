import * as React from "react";
import { AccessibilityInfo, Alert, Text } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { ChatScreen } from "../src/screens/ChatScreen";
import { ChatBubble } from "../src/components/ChatBubble";
import { useAgentChat } from "../src/hooks/useAgentChat";
import type { VisibleMessage } from "../src/types/agent";

jest.mock("../src/hooks/useAgentChat", () => ({ useAgentChat: jest.fn() }));

jest.mock("../src/hooks/useMessageActions", () => ({
  useMessageActions: () => ({
    onLongPress: jest.fn(),
    snackbarVisible: false,
    dismissSnackbar: jest.fn(),
  }),
}));

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

// The screen renders outside any navigator here, so there is no header or
// SafeAreaProvider to measure.
jest.mock("@react-navigation/elements", () => ({
  ...jest.requireActual("@react-navigation/elements"),
  useHeaderHeight: () => 0,
}));
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 34, left: 0 }),
}));

const mockUseAgentChat = useAgentChat as jest.Mock;
const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
const announceSpy = jest
  .spyOn(AccessibilityInfo, "announceForAccessibility")
  .mockImplementation(() => {});

let activeRenderers: ReactTestRenderer[] = [];

afterEach(async () => {
  await act(async () => {
    activeRenderers.forEach((r) => r.unmount());
  });
  activeRenderers = [];
  alertSpy.mockClear();
  announceSpy.mockClear();
});

function render(messages: VisibleMessage[]) {
  const clear = jest.fn();
  mockUseAgentChat.mockReturnValue({
    messages,
    isThinking: false,
    error: null,
    send: jest.fn(),
    clear,
  });
  const navigation = { setOptions: jest.fn() };
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(React.createElement(ChatScreen, { navigation, route: {} } as any));
  });
  activeRenderers.push(renderer);
  const options = navigation.setOptions.mock.lastCall?.[0];
  return {
    renderer,
    clear,
    headerRight: options?.headerRight as (() => React.ReactElement) | undefined,
  };
}

function renderHeaderButton(headerRight: () => React.ReactElement) {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(headerRight());
  });
  activeRenderers.push(renderer);
  return renderer.root.findByProps({ testID: "chat-new-conversation" });
}

describe("ChatScreen header button", () => {
  it("has no «Νέα συνομιλία» button while the conversation is empty, and shows the empty state", () => {
    const { renderer, headerRight } = render([]);
    expect(headerRight).toBeUndefined();
    const texts = renderer.root.findAllByType(Text).map((t: any) => t.props.children);
    expect(texts).toContain("Ρώτησε για τις σημειώσεις σου");
  });

  it("shows «Νέα συνομιλία» as a button once there are messages", () => {
    const { headerRight } = render([{ role: "user", content: "Γεια" }]);
    expect(headerRight).toBeDefined();
    const button = renderHeaderButton(headerRight!);
    expect(button.props.accessibilityRole).toBe("button");
    expect(button.props.accessibilityLabel).toBe("Νέα συνομιλία");
  });

  it("asks for confirmation before clearing, and clears only on «Νέα συνομιλία»", () => {
    const { headerRight, clear } = render([{ role: "user", content: "Γεια" }]);
    const button = renderHeaderButton(headerRight!);

    act(() => button.props.onPress());
    expect(clear).not.toHaveBeenCalled();
    expect(alertSpy).toHaveBeenCalledTimes(1);

    const [title, , buttons] = alertSpy.mock.lastCall!;
    expect(title).toBe("Νέα συνομιλία;");
    const options = buttons as { text: string; style?: string; onPress?: () => void }[];
    expect(options.map((b) => b.text)).toEqual(["Άκυρο", "Νέα συνομιλία"]);
    expect(options[0].style).toBe("cancel");

    act(() => options[1].onPress?.());
    expect(clear).toHaveBeenCalledTimes(1);
  });
});

function mockChat(messages: VisibleMessage[]) {
  mockUseAgentChat.mockReturnValue({
    messages,
    isThinking: false,
    error: null,
    send: jest.fn(),
    clear: jest.fn(),
  });
}

function rerender(renderer: ReactTestRenderer, messages: VisibleMessage[]) {
  mockChat(messages);
  act(() => {
    renderer.update(
      React.createElement(ChatScreen, { navigation: { setOptions: jest.fn() }, route: {} } as any),
    );
  });
}

describe("ChatScreen announcements", () => {
  const question: VisibleMessage = { role: "user", content: "Τι έχω αύριο;" };

  it("does not announce the messages already there on mount", () => {
    render([question, { role: "assistant", content: "Τίποτα." }]);
    expect(announceSpy).not.toHaveBeenCalled();
  });

  it("announces a new reply once, as plain text, and never the user's own message", () => {
    const { renderer } = render([]);

    rerender(renderer, [question]);
    expect(announceSpy).not.toHaveBeenCalled();

    const reply: VisibleMessage = { role: "assistant", content: "**Αύριο:**\n- γιατρός" };
    rerender(renderer, [question, reply]);
    expect(announceSpy).toHaveBeenCalledTimes(1);
    expect(announceSpy).toHaveBeenCalledWith("Αύριο:\nγιατρός");

    // A re-render with the same conversation, e.g. a keystroke, stays quiet.
    rerender(renderer, [question, reply]);
    expect(announceSpy).toHaveBeenCalledTimes(1);
  });

  it("announces the error turn", () => {
    const { renderer } = render([question]);
    rerender(renderer, [
      question,
      { role: "assistant", content: "Κάτι πήγε στραβά, δοκίμασε ξανά." },
    ]);
    expect(announceSpy).toHaveBeenCalledTimes(1);
    expect(announceSpy).toHaveBeenCalledWith("Κάτι πήγε στραβά, δοκίμασε ξανά.");
  });
});

describe("ChatScreen message appear", () => {
  // ChatBubble is memo-wrapped, so its rendered node carries the inner type.
  const bubbleType = (ChatBubble as unknown as { type: React.ComponentType }).type;
  const animateInOf = (renderer: ReactTestRenderer) =>
    renderer.root.findAllByType(bubbleType).map((b) => b.props.animateIn);

  it("shows messages already there on mount at rest, and slides in only a new one", () => {
    const first: VisibleMessage = { role: "user", content: "Γεια" };
    const reply: VisibleMessage = { role: "assistant", content: "Γεια σου" };
    const { renderer } = render([first, reply]);
    expect(animateInOf(renderer)).toEqual([false, false]);

    rerender(renderer, [first, reply, { role: "user", content: "Τι έχω αύριο;" }]);
    expect(animateInOf(renderer)).toEqual([false, false, true]);
  });

  it("keeps an appeared message at rest on later renders", () => {
    const first: VisibleMessage = { role: "user", content: "Γεια" };
    const { renderer } = render([]);
    rerender(renderer, [first]);
    expect(animateInOf(renderer)).toEqual([true]);

    rerender(renderer, [first]);
    expect(animateInOf(renderer)).toEqual([false]);
  });
});

describe("ChatScreen after «Νέα συνομιλία»", () => {
  const bubbleType = (ChatBubble as unknown as { type: React.ComponentType }).type;
  const animateInOf = (renderer: ReactTestRenderer) =>
    renderer.root.findAllByType(bubbleType).map((b) => b.props.animateIn);

  const oldQuestion: VisibleMessage = { role: "user", content: "Γεια" };
  const oldReply: VisibleMessage = { role: "assistant", content: "Γεια σου" };

  // Mounted with a conversation already there, then cleared to empty.
  function renderCleared() {
    const { renderer } = render([oldQuestion, oldReply]);
    rerender(renderer, []);
    return renderer;
  }

  it("announces nothing on the clear itself", () => {
    renderCleared();
    expect(announceSpy).not.toHaveBeenCalled();
  });

  it("slides in the first message of the new conversation", () => {
    const renderer = renderCleared();
    rerender(renderer, [{ role: "user", content: "Τι έχω αύριο;" }]);
    expect(animateInOf(renderer)).toEqual([true]);
  });

  it("announces the first reply of the new conversation once", () => {
    const renderer = renderCleared();
    const question: VisibleMessage = { role: "user", content: "Τι έχω αύριο;" };
    const reply: VisibleMessage = { role: "assistant", content: "Γιατρός στις 10:00." };

    rerender(renderer, [question]);
    expect(announceSpy).not.toHaveBeenCalled();

    rerender(renderer, [question, reply]);
    rerender(renderer, [question, reply]);
    expect(announceSpy).toHaveBeenCalledTimes(1);
    expect(announceSpy).toHaveBeenCalledWith("Γιατρός στις 10:00.");
  });
});
