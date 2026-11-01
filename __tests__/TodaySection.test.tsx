import * as React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet } from 'react-native';
import { TodaySection } from '../src/components/TodaySection';
import { colors } from '../src/config/theme';
import { toLocalDateString } from '../src/lib/localDate';
import type { TaskWithDueDate } from '../src/types/tasks';

// Real behaviour by default. Setting process.env.TZ doesn't change the zone
// inside a Jest worker, so the overdue tests override this to act as a device
// whose local date differs from Athens.
jest.mock('../src/lib/localDate', () => {
  const actual = jest.requireActual('../src/lib/localDate');
  return { toLocalDateString: jest.fn(actual.toLocalDateString) };
});

function mkTask(overrides: Partial<TaskWithDueDate> = {}): TaskWithDueDate {
  return {
    id: 't1',
    noteId: 'n1',
    text: 'Call the plumber',
    dueDate: '2026-07-08',
    dueTime: null,
    allDay: true,
    status: 'open',
    calendarEventId: null,
    notificationId: null,
    createdAt: 0,
    noteSummary: 'summary',
    notePeople: [],
    ...overrides,
  };
}

type Props = React.ComponentProps<typeof TodaySection>;

function renderTodaySection(overrides: Partial<Props> = {}) {
  const props: Props = {
    overdue: [],
    today: [],
    upcoming: [],
    loading: false,
    error: null,
    onPressTask: jest.fn(),
    onComplete: jest.fn().mockResolvedValue(true),
    onUndo: jest.fn().mockResolvedValue(true),
    ...overrides,
  };
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(React.createElement(TodaySection, props));
  });
  return { renderer, props };
}

function collectText(node: unknown): string[] {
  if (node == null) return [];
  if (typeof node === 'string') return [node];
  if (Array.isArray(node)) return node.flatMap(collectText);
  if (typeof node === 'object' && node !== null && 'children' in node) {
    return collectText((node as { children: unknown }).children);
  }
  return [];
}

function renderedText(renderer: ReactTestRenderer): string {
  return collectText(renderer.toJSON()).join(' | ');
}

describe('TodaySection — bucket visibility', () => {
  it('shows only the header for a non-empty bucket', () => {
    const { renderer } = renderTodaySection({ today: [mkTask({ id: 't1' })] });
    const text = renderedText(renderer);
    expect(text).toContain('Σήμερα');
    expect(text).not.toContain('Εκπρόθεσμα');
    expect(text).not.toContain('Προσεχώς');
  });

  it('shows headers for every non-empty bucket at once', () => {
    const { renderer } = renderTodaySection({
      overdue: [mkTask({ id: 't1' })],
      today: [mkTask({ id: 't2' })],
      upcoming: [mkTask({ id: 't3' })],
    });
    const text = renderedText(renderer);
    expect(text).toContain('Εκπρόθεσμα');
    expect(text).toContain('Σήμερα');
    expect(text).toContain('Προσεχώς');
  });
});

describe('TodaySection — empty state', () => {
  it('renders the empty state when all buckets are empty and not loading', () => {
    const { renderer } = renderTodaySection({ loading: false });
    expect(renderedText(renderer)).toContain('Τίποτα για σήμερα');
  });

  it('does not render the empty state while loading, even if all buckets are empty', () => {
    const { renderer } = renderTodaySection({ loading: true });
    expect(renderedText(renderer)).not.toContain('Τίποτα για σήμερα');
  });

  it('does not render the empty state when any bucket has items', () => {
    const { renderer } = renderTodaySection({ today: [mkTask()] });
    expect(renderedText(renderer)).not.toContain('Τίποτα για σήμερα');
  });
});

describe('TodaySection — snackbar waits for the write', () => {
  // Only timers are faked, so the Snackbar's 4000ms dismiss timer can't outlive
  // the test while the awaited write still resolves.
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate', 'clearImmediate'] });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const pressCheckbox = (renderer: ReactTestRenderer) =>
    act(async () => {
      renderer.root.findByProps({ testID: 'task-checkbox-t1' }).props.onPress();
    });

  it('shows no snackbar until the write resolves, then shows it', async () => {
    let resolveWrite!: (ok: boolean) => void;
    const onComplete = jest.fn(
      () =>
        new Promise<boolean>((resolve) => {
          resolveWrite = resolve;
        }),
    );
    const { renderer } = renderTodaySection({ today: [mkTask()], onComplete });

    await pressCheckbox(renderer);
    expect(onComplete).toHaveBeenCalledWith('t1');
    expect(renderedText(renderer)).not.toContain('ολοκληρώθηκε');

    await act(async () => {
      resolveWrite(true);
    });
    expect(renderedText(renderer)).toContain('ολοκληρώθηκε');
  });

  it('shows no snackbar when the write fails', async () => {
    const { renderer } = renderTodaySection({
      today: [mkTask()],
      onComplete: jest.fn().mockResolvedValue(false),
    });

    await pressCheckbox(renderer);

    expect(renderedText(renderer)).not.toContain('ολοκληρώθηκε');
  });

  it('undo reopens the task and dismisses the snackbar', async () => {
    const onUndo = jest.fn().mockResolvedValue(true);
    const { renderer } = renderTodaySection({ today: [mkTask()], onUndo });

    await pressCheckbox(renderer);
    await act(async () => {
      renderer.root.findAll(
        (n) => typeof n.props.onPress === 'function' && n.findAll((c) => c.children.includes('Αναίρεση')).length > 0,
      ).pop()!.props.onPress();
    });

    expect(onUndo).toHaveBeenCalledWith('t1');
    expect(renderedText(renderer)).not.toContain('ολοκληρώθηκε');
  });
});

describe('TaskRow — overdue in device-local time', () => {
  const overdueLabels = (renderer: ReactTestRenderer) =>
    renderer.root.findAll(
      (n) =>
        (n.type as unknown) === 'Text' &&
        StyleSheet.flatten(n.props.style)?.color === colors.destructive,
    );

  // 12:00 UTC on 8 July is still 8 July in Athens; the device reports 9 July.
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-07-08T12:00:00.000Z') });
    (toLocalDateString as jest.Mock).mockReturnValue('2026-07-09');
  });

  afterEach(() => {
    jest.useRealTimers();
    (toLocalDateString as jest.Mock).mockReset();
    (toLocalDateString as jest.Mock).mockImplementation(
      jest.requireActual('../src/lib/localDate').toLocalDateString,
    );
  });

  it('marks a task overdue by the device date, not the Athens date', () => {
    const { renderer } = renderTodaySection({ today: [mkTask({ dueDate: '2026-07-08' })] });
    expect(overdueLabels(renderer)).toHaveLength(1);
  });

  it('does not mark a task due on the device date as overdue', () => {
    const { renderer } = renderTodaySection({ today: [mkTask({ dueDate: '2026-07-09' })] });
    expect(overdueLabels(renderer)).toHaveLength(0);
  });
});

describe('TodaySection — snackbar replacement on rapid completion', () => {
  // Only timers are faked: the snackbar now appears after an awaited write, so
  // microtasks have to keep running.
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate', 'clearImmediate'] });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('gives a second completion its own full-duration timer instead of inheriting the first one\'s', async () => {
    const taskA = mkTask({ id: 'a', text: 'Task A' });
    const taskB = mkTask({ id: 'b', text: 'Task B' });
    const { renderer } = renderTodaySection({ today: [taskA, taskB] });

    // Complete A at t=0 (4000ms default duration -> would fire at t=4000).
    await act(async () => {
      renderer.root.findByProps({ testID: 'task-checkbox-a' }).props.onPress();
    });
    expect(renderedText(renderer)).toContain('ολοκληρώθηκε');

    // Complete B at t=1000, before A's timer would have fired — this must
    // replace the pending snackbar and reset the window.
    await act(async () => {
      jest.advanceTimersByTime(1000);
      renderer.root.findByProps({ testID: 'task-checkbox-b' }).props.onPress();
    });

    // t=4000 total: A's original timer would have fired here if it hadn't
    // been cleared. B's fresh window only started at t=1000, so it needs
    // until t=5000 — the snackbar must still be visible.
    act(() => {
      jest.advanceTimersByTime(3000);
    });
    expect(renderedText(renderer)).toContain('ολοκληρώθηκε');

    // t=5000 total: B's own full duration has now elapsed — dismissed.
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(renderedText(renderer)).not.toContain('ολοκληρώθηκε');
  });

  it('clears the timer on unmount without throwing or firing after unmount', async () => {
    const taskA = mkTask({ id: 'a' });
    const { renderer } = renderTodaySection({ today: [taskA] });

    await act(async () => {
      renderer.root.findByProps({ testID: 'task-checkbox-a' }).props.onPress();
    });

    act(() => {
      renderer.unmount();
    });

    expect(() => {
      act(() => {
        jest.advanceTimersByTime(10000);
      });
    }).not.toThrow();
  });
});
