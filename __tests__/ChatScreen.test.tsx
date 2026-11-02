import * as React from 'react';
import { Alert, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { ChatScreen } from '../src/screens/ChatScreen';
import { useAgentChat } from '../src/hooks/useAgentChat';
import type { VisibleMessage } from '../src/types/agent';

jest.mock('../src/hooks/useAgentChat', () => ({ useAgentChat: jest.fn() }));

jest.mock('../src/hooks/useMessageActions', () => ({
  useMessageActions: () => ({
    onLongPress: jest.fn(),
    snackbarVisible: false,
    dismissSnackbar: jest.fn(),
  }),
}));

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

// The screen renders outside any navigator here, so there is no header or
// SafeAreaProvider to measure.
jest.mock('@react-navigation/elements', () => ({
  ...jest.requireActual('@react-navigation/elements'),
  useHeaderHeight: () => 0,
}));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 34, left: 0 }),
}));

const mockUseAgentChat = useAgentChat as jest.Mock;
const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

let activeRenderers: ReactTestRenderer[] = [];

afterEach(async () => {
  await act(async () => {
    activeRenderers.forEach((r) => r.unmount());
  });
  activeRenderers = [];
  alertSpy.mockClear();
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
    renderer = create(
      React.createElement(ChatScreen, { navigation, route: {} } as any),
    );
  });
  activeRenderers.push(renderer);
  const options = navigation.setOptions.mock.lastCall?.[0];
  return { renderer, clear, headerRight: options?.headerRight as (() => React.ReactElement) | undefined };
}

function renderHeaderButton(headerRight: () => React.ReactElement) {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(headerRight());
  });
  activeRenderers.push(renderer);
  return renderer.root.findByProps({ testID: 'chat-new-conversation' });
}

describe('ChatScreen header button', () => {
  it('has no «Νέα συνομιλία» button while the conversation is empty, and shows the empty state', () => {
    const { renderer, headerRight } = render([]);
    expect(headerRight).toBeUndefined();
    const texts = renderer.root.findAllByType(Text).map((t: any) => t.props.children);
    expect(texts).toContain('Ρώτησε για τις σημειώσεις σου');
  });

  it('shows «Νέα συνομιλία» as a button once there are messages', () => {
    const { headerRight } = render([{ role: 'user', content: 'Γεια' }]);
    expect(headerRight).toBeDefined();
    const button = renderHeaderButton(headerRight!);
    expect(button.props.accessibilityRole).toBe('button');
    expect(button.props.accessibilityLabel).toBe('Νέα συνομιλία');
  });

  it('asks for confirmation before clearing, and clears only on «Νέα συνομιλία»', () => {
    const { headerRight, clear } = render([{ role: 'user', content: 'Γεια' }]);
    const button = renderHeaderButton(headerRight!);

    act(() => button.props.onPress());
    expect(clear).not.toHaveBeenCalled();
    expect(alertSpy).toHaveBeenCalledTimes(1);

    const [title, , buttons] = alertSpy.mock.lastCall!;
    expect(title).toBe('Νέα συνομιλία;');
    const options = buttons as Array<{ text: string; style?: string; onPress?: () => void }>;
    expect(options.map((b) => b.text)).toEqual(['Άκυρο', 'Νέα συνομιλία']);
    expect(options[0].style).toBe('cancel');

    act(() => options[1].onPress?.());
    expect(clear).toHaveBeenCalledTimes(1);
  });
});
