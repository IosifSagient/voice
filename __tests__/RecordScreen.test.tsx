import * as React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { RecordScreen } from '../src/screens/RecordScreen';
import { useRecorder } from '../src/hooks/useRecorder';
import { transcribe } from '../src/services/transcription';
import { extractNote } from '../src/services/extraction';
import { notesRepository } from '../src/services/notesRepository';
import { getPermissionStatus, ensurePermission, scheduleReminder, cancelReminder } from '../src/services/notifications';
import type { Note } from '../src/types/note';
import { AccessibilityInfo, ActivityIndicator, StyleSheet, Text } from 'react-native';
import { PressableScale } from '../src/components/PressableScale';
import { NoteCard } from '../src/components/NoteCard';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useIsFocused } from '@react-navigation/native';
import { colors, type } from '../src/config/theme';

jest.mock('../src/hooks/useRecorder', () => ({
  useRecorder: jest.fn(),
}));

jest.mock('../src/services/transcription', () => ({
  transcribe: jest.fn(),
}));

jest.mock('../src/services/extraction', () => ({
  extractNote: jest.fn(),
}));

jest.mock('../src/services/notesRepository', () => ({
  notesRepository: {
    create: jest.fn(),
    get: jest.fn(),
    setNotificationId: jest.fn(),
  },
}));

jest.mock('../src/services/notifications', () => ({
  getPermissionStatus: jest.fn(),
  ensurePermission: jest.fn(),
  scheduleReminder: jest.fn(),
  cancelReminder: jest.fn(),
}));

jest.mock('../src/services/calendar', () => ({
  ensurePermission: jest.fn(),
  addReminder: jest.fn(),
  removeReminder: jest.fn(),
}));

jest.mock('@react-navigation/elements', () => {
  const actual = jest.requireActual('@react-navigation/elements');
  return {
    ...actual,
    useHeaderHeight: () => 0,
  };
});

// Pass-through spies, so the reduced-motion tests can see whether the morph,
// icon and timer animate.
const mockWithSpring = jest.fn();
const mockWithTiming = jest.fn();
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return {
    ...actual,
    __esModule: true,
    default: actual.default,
    withSpring: (value: number, config: unknown) => {
      mockWithSpring(value, config);
      return actual.withSpring(value, config);
    },
    withTiming: (value: number, config: unknown) => {
      mockWithTiming(value, config);
      return actual.withTiming(value, config);
    },
  };
});

let mockReducedMotion = false;
jest.mock('../src/lib/useReducedMotionPreference', () => ({
  useReducedMotionPreference: () => mockReducedMotion,
}));

// RecordScreen renders outside a navigator here; focus is set per test.
jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  return {
    ...actual,
    useIsFocused: jest.fn(() => true),
  };
});

const mockUseIsFocused = useIsFocused as jest.Mock;
const mockUseRecorder = useRecorder as jest.Mock;
const mockTranscribe = transcribe as jest.Mock;
const mockExtractNote = extractNote as jest.Mock;
const mockCreate = notesRepository.create as jest.Mock;
const mockGet = notesRepository.get as jest.Mock;
const mockGetPermissionStatus = getPermissionStatus as jest.Mock;

const mockStart = jest.fn();
const mockStop = jest.fn();
const mockRequestPermission = jest.fn();

function setRecorderState(overrides: Partial<ReturnType<typeof useRecorder>> = {}) {
  mockUseRecorder.mockReturnValue({
    isRecording: false,
    elapsed: 0,
    uri: null,
    permissionGranted: true,
    canAskAgain: true,
    start: mockStart,
    stop: mockStop,
    requestPermission: mockRequestPermission,
    ...overrides,
  });
}

function mkNote(overrides: Partial<Note> = {}): Note {
  return {
    id: 'n1',
    timestamp: 0,
    transcript: 't',
    summary: 'A note',
    people: [],
    topics: [],
    decisions: [],
    action_items: [],
    ...overrides,
  };
}

const navigation = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() } as any;
const route = { params: undefined } as any;

let activeRenderers: ReactTestRenderer[] = [];

async function renderScreen() {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(React.createElement(RecordScreen, { navigation, route }));
  });
  activeRenderers.push(renderer);
  return renderer;
}

async function flushMicrotasks(times = 4) {
  for (let i = 0; i < times; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

function stopButton(renderer: ReactTestRenderer) {
  return renderer.root.findByProps({ accessibilityLabel: 'Διακοπή ηχογράφησης' });
}

afterEach(async () => {
  await act(async () => {
    activeRenderers.forEach((r) => r.unmount());
  });
  activeRenderers = [];
});

beforeEach(() => {
  jest.clearAllMocks();
  mockUseIsFocused.mockReturnValue(true);
  mockGetPermissionStatus.mockResolvedValue({ granted: true });
  setRecorderState();
});

describe('RecordScreen — tap-through to the finished note', () => {
  it('tapping the finished card navigates to NoteDetail with the note id', async () => {
    setRecorderState({ isRecording: true, uri: 'file://rec.m4a' });
    mockStop.mockResolvedValue(undefined);
    mockTranscribe.mockResolvedValue('a transcript');
    mockExtractNote.mockResolvedValue({ summary: 'S', people: [], topics: [], action_items: [] });
    mockCreate.mockResolvedValue('n42');
    mockGet.mockResolvedValue(mkNote({ id: 'n42', summary: 'S' }));

    const renderer = await renderScreen();

    await act(async () => {
      stopButton(renderer).props.onPress();
    });
    await flushMicrotasks();

    const card = renderer.root.findByProps({ testID: 'record-note-card' });
    await act(async () => {
      card.props.onPress();
    });

    expect(navigation.navigate).toHaveBeenCalledWith('NoteDetail', { id: 'n42' });
  });

  it('does not navigate and shows no card before phase is done', async () => {
    setRecorderState({ isRecording: true, uri: 'file://rec.m4a' });
    mockStop.mockResolvedValue(undefined);
    let resolveTranscribe!: (v: string) => void;
    mockTranscribe.mockImplementation(
      () => new Promise<string>((resolve) => { resolveTranscribe = resolve; })
    );

    const renderer = await renderScreen();

    await act(async () => {
      stopButton(renderer).props.onPress();
    });
    await flushMicrotasks();

    expect(renderer.root.findAllByProps({ testID: 'record-note-card' })).toHaveLength(0);
    expect(navigation.navigate).not.toHaveBeenCalled();

    // Let the pending transcription resolve so the pipeline (and any
    // outstanding act()) settles cleanly before unmount.
    mockExtractNote.mockResolvedValue({ summary: 'S', people: [], topics: [], action_items: [] });
    mockCreate.mockResolvedValue('n42');
    mockGet.mockResolvedValue(mkNote({ id: 'n42' }));
    await act(async () => {
      resolveTranscribe('t');
    });
    await flushMicrotasks();
  });
});

describe('RecordScreen — inputs disabled while the pipeline is running', () => {
  it('disables the record button while transcribing, and does not start a new run on tap', async () => {
    setRecorderState({ isRecording: true, uri: 'file://rec.m4a' });
    mockStop.mockResolvedValue(undefined);
    let resolveTranscribe!: (v: string) => void;
    mockTranscribe.mockImplementation(
      () => new Promise<string>((resolve) => { resolveTranscribe = resolve; })
    );

    const renderer = await renderScreen();

    await act(async () => {
      stopButton(renderer).props.onPress();
    });
    await flushMicrotasks();

    // Recorder state moved back to idle (recording already stopped) —
    // matches the real useRecorder transition once stop() resolves.
    setRecorderState({ isRecording: false, uri: 'file://rec.m4a' });
    await act(async () => {
      renderer.update(React.createElement(RecordScreen, { navigation, route }));
    });

    const button = renderer.root.findByProps({ accessibilityLabel: 'Έναρξη ηχογράφησης' });
    expect(button.props.disabled).toBe(true);

    const startCallsBefore = mockStart.mock.calls.length;
    await act(async () => {
      button.props.onPress();
    });
    expect(mockStart).toHaveBeenCalledTimes(startCallsBefore);

    // Text-entry toggle is not offered while a run is in flight either.
    expect(
      renderer.root.findAllByProps({ accessibilityLabel: 'Γράψε σημείωση με πληκτρολόγιο' })
    ).toHaveLength(0);

    mockExtractNote.mockResolvedValue({ summary: 'S', people: [], topics: [], action_items: [] });
    mockCreate.mockResolvedValue('n42');
    mockGet.mockResolvedValue(mkNote({ id: 'n42' }));
    await act(async () => {
      resolveTranscribe('t');
    });
    await flushMicrotasks();
  });

  it('re-enables the record button once the pipeline finishes (done)', async () => {
    setRecorderState({ isRecording: true, uri: 'file://rec.m4a' });
    mockStop.mockResolvedValue(undefined);
    mockTranscribe.mockResolvedValue('a transcript');
    mockExtractNote.mockResolvedValue({ summary: 'S', people: [], topics: [], action_items: [] });
    mockCreate.mockResolvedValue('n42');
    mockGet.mockResolvedValue(mkNote({ id: 'n42' }));

    const renderer = await renderScreen();
    await act(async () => {
      stopButton(renderer).props.onPress();
    });
    await flushMicrotasks();

    setRecorderState({ isRecording: false, uri: 'file://rec.m4a' });
    await act(async () => {
      renderer.update(React.createElement(RecordScreen, { navigation, route }));
    });

    const button = renderer.root.findByProps({ accessibilityLabel: 'Έναρξη ηχογράφησης' });
    expect(button.props.disabled).toBe(false);
  });

  it('re-enables the record button on a pipeline error', async () => {
    setRecorderState({ isRecording: true, uri: 'file://rec.m4a' });
    mockStop.mockResolvedValue(undefined);
    mockTranscribe.mockResolvedValue('a transcript');
    mockExtractNote.mockRejectedValue(new Error('boom'));

    const renderer = await renderScreen();
    await act(async () => {
      stopButton(renderer).props.onPress();
    });
    await flushMicrotasks();

    setRecorderState({ isRecording: false, uri: 'file://rec.m4a' });
    await act(async () => {
      renderer.update(React.createElement(RecordScreen, { navigation, route }));
    });

    const button = renderer.root.findByProps({ accessibilityLabel: 'Έναρξη ηχογράφησης' });
    expect(button.props.disabled).toBe(false);
  });
});

describe('RecordScreen — microphone permission denied (#4)', () => {
  it('disables the record button and offers to grant access when the OS can still be asked', async () => {
    setRecorderState({ permissionGranted: false, canAskAgain: true });

    const renderer = await renderScreen();

    const button = renderer.root.findByProps({ accessibilityLabel: 'Έναρξη ηχογράφησης' });
    expect(button.props.disabled).toBe(true);

    const action = renderer.root.findByProps({ accessibilityLabel: 'Παραχώρηση πρόσβασης' });
    await act(async () => {
      action.props.onPress();
    });
    expect(mockRequestPermission).toHaveBeenCalledTimes(1);
  });

  it('offers to open Settings instead once the OS permission is permanently determined', async () => {
    setRecorderState({ permissionGranted: false, canAskAgain: false });

    const renderer = await renderScreen();

    const button = renderer.root.findByProps({ accessibilityLabel: 'Έναρξη ηχογράφησης' });
    expect(button.props.disabled).toBe(true);

    const action = renderer.root.findByProps({ accessibilityLabel: 'Άνοιγμα Ρυθμίσεων iPhone' });
    await act(async () => {
      action.props.onPress();
    });
    expect(mockRequestPermission).not.toHaveBeenCalled();
  });

  it('does not disable the button once permission is granted', async () => {
    setRecorderState({ permissionGranted: true, canAskAgain: true });

    const renderer = await renderScreen();

    const button = renderer.root.findByProps({ accessibilityLabel: 'Έναρξη ηχογράφησης' });
    expect(button.props.disabled).toBe(false);
    expect(
      renderer.root.findAllByProps({ accessibilityLabel: 'Παραχώρηση πρόσβασης' })
    ).toHaveLength(0);
  });

  it('shows the start-error message when start() throws', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    mockStart.mockRejectedValueOnce(new Error('prepare failed'));

    const renderer = await renderScreen();

    const button = renderer.root.findByProps({ accessibilityLabel: 'Έναρξη ηχογράφησης' });
    await act(async () => {
      await button.props.onPress();
    });

    expect(
      renderer.root.findAll(
        (node) => node.children.includes('Δεν ήταν δυνατή η έναρξη της ηχογράφησης.')
      ).length
    ).toBeGreaterThan(0);
    consoleError.mockRestore();
  });
});

describe('RecordScreen — empty transcript (#3)', () => {
  it('shows a "nothing captured" state and does not create a note when transcription returns whitespace', async () => {
    setRecorderState({ isRecording: true, uri: 'file://rec.m4a' });
    mockStop.mockResolvedValue(undefined);
    mockTranscribe.mockResolvedValue('   ');

    const renderer = await renderScreen();

    await act(async () => {
      stopButton(renderer).props.onPress();
    });
    await flushMicrotasks();

    expect(mockExtractNote).not.toHaveBeenCalled();
    expect(mockCreate).not.toHaveBeenCalled();

    // Recorder state moved back to idle (recording already stopped) — same
    // real-useRecorder-transition rule the "inputs disabled" tests above follow.
    setRecorderState({ isRecording: false, uri: 'file://rec.m4a' });
    await act(async () => {
      renderer.update(React.createElement(RecordScreen, { navigation, route }));
    });

    expect(renderer.root.findByProps({ children: 'Δεν ακούστηκε τίποτα. Ηχογράφησε ξανά.' })).toBeTruthy();
  });
});

describe('RecordScreen — transcription failure retry (#2)', () => {
  it('preserves the recording uri and offers a retry that re-runs against the SAME file', async () => {
    setRecorderState({ isRecording: true, uri: 'file://rec.m4a' });
    mockStop.mockResolvedValue(undefined);
    mockTranscribe.mockRejectedValueOnce(new Error('network down'));

    const renderer = await renderScreen();

    await act(async () => {
      stopButton(renderer).props.onPress();
    });
    await flushMicrotasks();

    expect(mockTranscribe).toHaveBeenCalledTimes(1);
    const retryBtn = renderer.root.findByProps({ testID: 'record-retry' });

    mockTranscribe.mockResolvedValueOnce('a transcript');
    mockExtractNote.mockResolvedValue({ summary: 'S', people: [], topics: [], action_items: [] });
    mockCreate.mockResolvedValue('n42');
    mockGet.mockResolvedValue(mkNote({ id: 'n42' }));

    await act(async () => {
      retryBtn.props.onPress();
    });
    await flushMicrotasks();

    expect(mockTranscribe).toHaveBeenCalledTimes(2);
    expect(mockTranscribe).toHaveBeenNthCalledWith(2, 'file://rec.m4a');
    expect(mockCreate).toHaveBeenCalledWith(
      { summary: 'S', people: [], topics: [], action_items: [] },
      'a transcript',
    );
  });

  it('does not show a retry affordance for a non-transcription pipeline error', async () => {
    setRecorderState({ isRecording: true, uri: 'file://rec.m4a' });
    mockStop.mockResolvedValue(undefined);
    mockTranscribe.mockResolvedValue('a transcript');
    mockExtractNote.mockRejectedValue(new Error('boom'));

    const renderer = await renderScreen();

    await act(async () => {
      stopButton(renderer).props.onPress();
    });
    await flushMicrotasks();

    expect(renderer.root.findAllByProps({ testID: 'record-retry' })).toHaveLength(0);
  });
});

describe('RecordScreen — B2 static screen (5a)', () => {
  function fillColor(renderer: ReactTestRenderer) {
    const fill = renderer.root.findByProps({ testID: 'record-button-fill' });
    return StyleSheet.flatten(fill.props.style).backgroundColor;
  }

  it('renders a plain inverseBg ground with no gradient', async () => {
    const renderer = await renderScreen();

    expect(renderer.root.findAllByType(LinearGradient)).toHaveLength(0);
    const ground = renderer.root.findByProps({ testID: 'record-ground' });
    expect(StyleSheet.flatten(ground.props.style).backgroundColor).toBe(colors.inverseBg);
  });

  it('titles the body «Νέα σημείωση» as a header in displaySmall on ink', async () => {
    const renderer = await renderScreen();

    const title = renderer.root
      .findAllByType(Text)
      .find((node) => node.props.children === 'Νέα σημείωση');
    expect(title).toBeDefined();
    expect(title!.props.accessibilityRole).toBe('header');
    expect(StyleSheet.flatten(title!.props.style)).toMatchObject({
      fontFamily: type.displaySmall.fontFamily,
      fontSize: 28,
      lineHeight: 34,
      color: colors.inverseText,
    });
  });

  it('renders a light status bar while focused', async () => {
    const renderer = await renderScreen();

    const bars = renderer.root.findAllByType(StatusBar);
    expect(bars).toHaveLength(1);
    expect(bars[0].props.style).toBe('light');
  });

  it('renders no status bar of its own while a screen is pushed on top', async () => {
    mockUseIsFocused.mockReturnValue(false);
    const renderer = await renderScreen();

    expect(renderer.root.findAllByType(StatusBar)).toHaveLength(0);
  });

  it('fills the hero button paper when idle and inverseError while recording', async () => {
    const idle = await renderScreen();
    expect(fillColor(idle)).toBe(colors.inverseText);

    setRecorderState({ isRecording: true, uri: 'file://rec.m4a' });
    const recording = await renderScreen();
    expect(fillColor(recording)).toBe(colors.inverseError);
  });

  it('renders no background glow behind the button', async () => {
    const renderer = await renderScreen();

    const glows = renderer.root.findAll(
      (node) =>
        typeof node.type === 'function' &&
        (node.type as { name?: string }).name === 'RecordBackgroundGlow'
    );
    expect(glows).toHaveLength(0);
  });
});

describe('RecordScreen — interaction, accessibility, motion and copy (5c)', () => {
  let announce: jest.SpyInstance;
  let sendEvent: jest.SpyInstance;
  let consoleError: jest.SpyInstance;

  beforeEach(() => {
    mockReducedMotion = false;
    mockWithSpring.mockClear();
    mockWithTiming.mockClear();
    announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    sendEvent = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    announce.mockRestore();
    sendEvent.mockRestore();
    consoleError.mockRestore();
  });

  // Refs need a host instance for the focus move.
  async function renderWithNodes() {
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(React.createElement(RecordScreen, { navigation, route }), {
        createNodeMock: () => ({}),
      });
    });
    activeRenderers.push(renderer);
    return renderer;
  }

  async function rerender(renderer: ReactTestRenderer) {
    await act(async () => {
      renderer.update(React.createElement(RecordScreen, { navigation, route }));
    });
  }

  function statusText(renderer: ReactTestRenderer): string {
    return renderer.root
      .findByProps({ testID: 'record-status' })
      .findAllByType(Text)
      .flatMap((node) => React.Children.toArray(node.props.children))
      .filter((child): child is string => typeof child === 'string')
      .join('');
  }

  function allStrings(renderer: ReactTestRenderer): string[] {
    return renderer.root
      .findAllByType(Text)
      .flatMap((node) => React.Children.toArray(node.props.children))
      .filter((child): child is string => typeof child === 'string');
  }

  function announced(): string[] {
    return announce.mock.calls.map((call) => call[0]);
  }

  // Stops a recording and leaves the recorder idle, as useRecorder does.
  async function stopRecording(renderer: ReactTestRenderer) {
    await act(async () => {
      stopButton(renderer).props.onPress();
    });
    await flushMicrotasks();
    setRecorderState({ isRecording: false, uri: 'file://rec.m4a' });
    await rerender(renderer);
  }

  it('renders no pulse rings and no recording arc', async () => {
    const named = (renderer: ReactTestRenderer) =>
      renderer.root.findAll((node) => {
        const name = typeof node.type === 'function' ? (node.type as { name?: string }).name : undefined;
        return name === 'PulseRings' || name === 'RotatingRing' || name === 'Ring';
      });
    expect(named(await renderScreen())).toHaveLength(0);
    setRecorderState({ isRecording: true, uri: 'file://rec.m4a' });
    expect(named(await renderScreen())).toHaveLength(0);
  });

  it('reads «Πάτα για ηχογράφηση» while idle', async () => {
    expect(statusText(await renderScreen())).toBe('Πάτα για ηχογράφηση');
  });

  it('reads «Ηχογράφηση 0:07» while recording, in tabular digits beside an inverseError dot', async () => {
    setRecorderState({ isRecording: true, elapsed: 7, uri: 'file://rec.m4a' });
    const renderer = await renderScreen();

    expect(statusText(renderer)).toBe('Ηχογράφηση 0:07');
    const timer = renderer.root
      .findByProps({ testID: 'record-status' })
      .findAllByType(Text)
      .find((node) => React.Children.toArray(node.props.children).includes('0:07'))!;
    const style = StyleSheet.flatten(timer.props.style);
    expect(style.fontVariant).toEqual(['tabular-nums']);
    expect(style.color).toBe(colors.inverseText);
    expect(timer.props.maxFontSizeMultiplier).toBe(1.3);
    const dot = renderer.root
      .findByProps({ testID: 'record-status' })
      .findAll((node) => StyleSheet.flatten(node.props.style)?.backgroundColor === colors.inverseError);
    expect(dot.length).toBeGreaterThan(0);
  });

  it('reads «Μεταγραφή…» then «Οργάνωση σημείωσης…», with a spinner and a busy, dimmed hero', async () => {
    setRecorderState({ isRecording: true, uri: 'file://rec.m4a' });
    mockStop.mockResolvedValue(undefined);
    let resolveTranscribe!: (v: string) => void;
    mockTranscribe.mockImplementation(() => new Promise<string>((r) => { resolveTranscribe = r; }));
    let resolveExtract!: (v: unknown) => void;
    mockExtractNote.mockImplementation(() => new Promise((r) => { resolveExtract = r; }));

    const renderer = await renderScreen();
    await stopRecording(renderer);

    expect(statusText(renderer)).toBe('Μεταγραφή…');
    const status = renderer.root.findByProps({ testID: 'record-status' });
    const spinner = status.findByType(ActivityIndicator);
    expect(spinner.props.color).toBe(colors.inverseText);
    const hero = renderer.root.findByProps({ testID: 'record-button' });
    expect(hero.props.accessibilityState).toEqual({ disabled: true, busy: true });
    expect(StyleSheet.flatten(hero.props.contentStyle).opacity).toBe(0.4);
    expect(renderer.root.findAllByProps({ testID: 'record-text-toggle' })).toHaveLength(0);

    await act(async () => {
      resolveTranscribe('a transcript');
    });
    await flushMicrotasks();
    expect(statusText(renderer)).toBe('Οργάνωση σημείωσης…');
    expect(renderer.root.findByProps({ testID: 'record-button' }).props.accessibilityState).toEqual({
      disabled: true,
      busy: true,
    });

    mockCreate.mockResolvedValue('n42');
    mockGet.mockResolvedValue(mkNote({ id: 'n42' }));
    await act(async () => {
      resolveExtract({ summary: 'S', people: [], topics: [], action_items: [] });
    });
    await flushMicrotasks();
  });

  it('shows one empty message, and no «Δεν καταγράφηκε ομιλία»', async () => {
    setRecorderState({ isRecording: true, uri: 'file://rec.m4a' });
    mockStop.mockResolvedValue(undefined);
    mockTranscribe.mockResolvedValue('   ');

    const renderer = await renderScreen();
    await stopRecording(renderer);

    expect(statusText(renderer)).toBe('Δεν ακούστηκε τίποτα. Ηχογράφησε ξανά.');
    const strings = allStrings(renderer);
    expect(strings.filter((s) => s === 'Δεν ακούστηκε τίποτα. Ηχογράφησε ξανά.')).toHaveLength(1);
    expect(strings).not.toContain('Δεν καταγράφηκε ομιλία');
  });

  it('shows the fixed error copy and «Δοκίμασε ξανά», never «Σφάλμα» or the raw message, and logs the raw error', async () => {
    setRecorderState({ isRecording: true, uri: 'file://rec.m4a' });
    mockStop.mockResolvedValue(undefined);
    mockTranscribe.mockRejectedValueOnce(new Error('network down'));

    const renderer = await renderScreen();
    await stopRecording(renderer);

    expect(statusText(renderer)).toBe('Κάτι πήγε στραβά, δοκίμασε ξανά.');
    const strings = allStrings(renderer);
    expect(strings).not.toContain('Σφάλμα');
    expect(strings.join('|')).not.toContain('network down');
    expect(renderer.root.findByProps({ testID: 'record-retry' }).props.label).toBe('Δοκίμασε ξανά');
    expect(consoleError).toHaveBeenCalledWith(expect.stringContaining('[RecordScreen:'), 'network down');
  });

  it('says «Ρυθμίσεις iPhone» in the denied-permission explanation', async () => {
    setRecorderState({ permissionGranted: false, canAskAgain: false });
    expect(statusText(await renderScreen())).toBe(
      'Η πρόσβαση στο μικρόφωνο έχει απορριφθεί. Ενεργοποίησέ την από τις Ρυθμίσεις iPhone.'
    );
  });

  it('announces nothing on mount or a re-render, even when it mounts mid-recording', async () => {
    const renderer = await renderScreen();
    await rerender(renderer);
    setRecorderState({ isRecording: true, elapsed: 3, uri: 'file://rec.m4a' });
    const recording = await renderScreen();
    await rerender(recording);
    expect(announce).not.toHaveBeenCalled();
  });

  it('announces «Ηχογράφηση» once when recording starts, and never the ticking timer', async () => {
    const renderer = await renderScreen();
    setRecorderState({ isRecording: true, elapsed: 0, uri: 'file://rec.m4a' });
    await rerender(renderer);
    for (const elapsed of [1, 2, 3]) {
      setRecorderState({ isRecording: true, elapsed, uri: 'file://rec.m4a' });
      await rerender(renderer);
    }
    expect(announced()).toEqual(['Ηχογράφηση']);
  });

  it('announces each pipeline state once, through to «Η σημείωση αποθηκεύτηκε»', async () => {
    setRecorderState({ isRecording: true, uri: 'file://rec.m4a' });
    mockStop.mockResolvedValue(undefined);
    let resolveTranscribe!: (v: string) => void;
    mockTranscribe.mockImplementation(() => new Promise<string>((r) => { resolveTranscribe = r; }));
    let resolveExtract!: (v: unknown) => void;
    mockExtractNote.mockImplementation(() => new Promise((r) => { resolveExtract = r; }));
    mockCreate.mockResolvedValue('n42');
    mockGet.mockResolvedValue(mkNote({ id: 'n42', summary: 'S' }));

    const renderer = await renderScreen();
    await stopRecording(renderer);
    expect(announced()).toEqual(['Μεταγραφή']);

    await act(async () => {
      resolveTranscribe('a transcript');
    });
    await flushMicrotasks();
    await act(async () => {
      resolveExtract({ summary: 'S', people: [], topics: [], action_items: [] });
    });
    await flushMicrotasks();
    await rerender(renderer);

    expect(announced()).toEqual(['Μεταγραφή', 'Οργάνωση σημείωσης', 'Η σημείωση αποθηκεύτηκε']);
  });

  it('announces the error and the empty status text once each', async () => {
    setRecorderState({ isRecording: true, uri: 'file://rec.m4a' });
    mockStop.mockResolvedValue(undefined);
    mockTranscribe.mockRejectedValueOnce(new Error('network down'));
    const failing = await renderScreen();
    await stopRecording(failing);
    await rerender(failing);
    expect(announced().filter((m) => m === 'Κάτι πήγε στραβά, δοκίμασε ξανά.')).toHaveLength(1);

    announce.mockClear();
    setRecorderState({ isRecording: true, uri: 'file://rec.m4a' });
    mockTranscribe.mockResolvedValue('  ');
    const empty = await renderScreen();
    await stopRecording(empty);
    await rerender(empty);
    expect(announced().filter((m) => m === 'Δεν ακούστηκε τίποτα. Ηχογράφησε ξανά.')).toHaveLength(1);
  });

  it('moves VoiceOver focus to the card\'s open-note element once after a save', async () => {
    setRecorderState({ isRecording: true, uri: 'file://rec.m4a' });
    mockStop.mockResolvedValue(undefined);
    mockTranscribe.mockResolvedValue('a transcript');
    mockExtractNote.mockResolvedValue({ summary: 'S', people: [], topics: [], action_items: [] });
    mockCreate.mockResolvedValue('n42');
    mockGet.mockResolvedValue(mkNote({ id: 'n42', summary: 'S' }));

    const renderer = await renderWithNodes();
    await stopRecording(renderer);
    await rerender(renderer);

    const focusCalls = sendEvent.mock.calls.filter((call) => call[1] === 'focus');
    expect(focusCalls).toHaveLength(1);
  });

  it('puts the hero and the text toggle on PressableScale, the toggle keeping its full label', async () => {
    const renderer = await renderScreen();
    const hero = renderer.root.findByProps({ testID: 'record-button' });
    expect(hero.type).toBe(PressableScale);
    expect(hero.props.accessibilityRole).toBe('button');
    expect(hero.props.accessibilityState).toEqual({ disabled: false, busy: false });

    const toggle = renderer.root.findByProps({ testID: 'record-text-toggle' });
    expect(toggle.type).toBe(PressableScale);
    expect(toggle.props.accessibilityLabel).toBe('Γράψε σημείωση με πληκτρολόγιο');
    // No pressed-opacity style functions left on either.
    expect(typeof hero.props.style).not.toBe('function');
    expect(typeof toggle.props.style).not.toBe('function');
  });

  it('labels the text-mode input «Κείμενο σημείωσης»', async () => {
    const renderer = await renderScreen();
    await act(async () => {
      renderer.root.findByProps({ testID: 'record-text-toggle' }).props.onPress();
    });
    expect(renderer.root.findAllByProps({ accessibilityLabel: 'Κείμενο σημείωσης' }).length).toBeGreaterThan(0);
  });

  it('keeps the result card un-grouped: the card is no VoiceOver element of its own, NoteCard\'s open-note element is', async () => {
    setRecorderState({ isRecording: true, uri: 'file://rec.m4a' });
    mockStop.mockResolvedValue(undefined);
    mockTranscribe.mockResolvedValue('a transcript');
    mockExtractNote.mockResolvedValue({ summary: 'S', people: [], topics: [], action_items: [] });
    mockCreate.mockResolvedValue('n42');
    mockGet.mockResolvedValue(mkNote({ id: 'n42', summary: 'S' }));

    const renderer = await renderScreen();
    await stopRecording(renderer);

    const card = renderer.root.findByProps({ testID: 'record-note-card' });
    expect(card.type).toBe(PressableScale);
    expect(card.props.accessible).toBe(false);
    expect(card.findByType(NoteCard).props.onOpen).toEqual(expect.any(Function));
    const open = renderer.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'note-card-open');
    expect(open[0].props.accessibilityLabel).toBe('Άνοιγμα σημείωσης, S');
  });

  describe('reduced motion', () => {
    it('morphs and crossfades with animation normally', async () => {
      setRecorderState({ isRecording: true, uri: 'file://rec.m4a' });
      await renderScreen();
      expect(mockWithSpring).toHaveBeenCalled();
      expect(mockWithTiming).toHaveBeenCalled();
    });

    it('skips the morph spring, icon crossfade and timer entry', async () => {
      mockReducedMotion = true;
      setRecorderState({ isRecording: true, elapsed: 7, uri: 'file://rec.m4a' });
      const renderer = await renderScreen();
      setRecorderState({ isRecording: false, uri: 'file://rec.m4a' });
      await rerender(renderer);
      setRecorderState({ isRecording: true, elapsed: 0, uri: 'file://rec.m4a' });
      await rerender(renderer);

      expect(mockWithSpring).not.toHaveBeenCalled();
      expect(mockWithTiming).not.toHaveBeenCalled();
    });
  });
});
