import * as React from 'react';
import { AppState } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { useRecorder, type RecorderState } from '../src/hooks/useRecorder';
import { ensurePermission, getPermissionStatus } from '../src/services/microphone';
import { deleteRecording } from '../src/services/recordingFiles';

// One stable recorder, as useAudioRecorder gives, and a state the tests set
// between renders the way the 500ms poll would.
const mockRecorder = {
  uri: null as string | null,
  prepareToRecordAsync: jest.fn(() => Promise.resolve()),
  record: jest.fn(),
  stop: jest.fn(() => Promise.resolve()),
  pause: jest.fn(),
};
let mockRecorderStatus = { isRecording: false, durationMillis: 0 };
jest.mock('expo-audio', () => ({
  useAudioRecorder: jest.fn(() => mockRecorder),
  useAudioRecorderState: jest.fn(() => mockRecorderStatus),
  RecordingPresets: { HIGH_QUALITY: {} },
  setAudioModeAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock('../src/services/recordingFiles', () => ({
  deleteRecording: jest.fn(),
}));

jest.mock('../src/services/microphone', () => ({
  ensurePermission: jest.fn(),
  getPermissionStatus: jest.fn(),
}));

const mockEnsurePermission = ensurePermission as jest.Mock;
const mockGetPermissionStatus = getPermissionStatus as jest.Mock;

let latest: RecorderState;
const capture = (state: RecorderState) => {
  latest = state;
};
function Harness() {
  capture(useRecorder());
  return null;
}

const remove = jest.fn();
let appStateListener: (state: string) => void;
let renderer: ReactTestRenderer;

// refreshPermission's only observable effect on the service layer is one
// getPermissionStatus() call, so that call count stands in for it.
async function emitAppState(state: string) {
  await act(async () => {
    appStateListener(state);
  });
}

beforeEach(async () => {
  jest.clearAllMocks();
  mockRecorder.uri = null;
  mockRecorder.stop.mockImplementation(() => Promise.resolve());
  mockRecorderStatus = { isRecording: false, durationMillis: 0 };
  mockEnsurePermission.mockResolvedValue(false);
  mockGetPermissionStatus.mockResolvedValue({ granted: false, canAskAgain: false });
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, listener: any) => {
    appStateListener = listener;
    return { remove };
  }) as any);

  await act(async () => {
    renderer = create(React.createElement(Harness));
  });
  mockGetPermissionStatus.mockClear(); // drop the on-mount refresh
});

afterEach(async () => {
  await act(async () => {
    renderer.unmount();
  });
});

describe('useRecorder — AppState permission refresh', () => {
  it('refreshes permission on a change to active', async () => {
    await emitAppState('active');
    expect(mockGetPermissionStatus).toHaveBeenCalledTimes(1);
  });

  it.each(['inactive', 'background'])('does not refresh on a change to %s', async (state) => {
    await emitAppState(state);
    expect(mockGetPermissionStatus).not.toHaveBeenCalled();
  });

  it('picks up a mic enabled in Settings without a remount', async () => {
    expect(latest.permissionGranted).toBe(false);
    mockGetPermissionStatus.mockResolvedValue({ granted: true, canAskAgain: false });

    await emitAppState('active');

    expect(latest.permissionGranted).toBe(true);
  });

  it('logs instead of rejecting when the refresh fails', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    const failure = new Error('status failed');
    mockGetPermissionStatus.mockRejectedValue(failure);

    await emitAppState('active');

    expect(consoleError).toHaveBeenCalledWith(
      '[useRecorder:refreshPermission] failed to refresh permission',
      failure,
    );
    consoleError.mockRestore();
  });

  it('removes the listener on unmount', async () => {
    expect(remove).not.toHaveBeenCalled();
    await act(async () => {
      renderer.unmount();
    });
    expect(remove).toHaveBeenCalledTimes(1);
    await act(async () => {
      renderer = create(React.createElement(Harness));
    });
  });
});

describe('useRecorder — the current take', () => {
  const mockDeleteRecording = deleteRecording as jest.Mock;

  // A new poll result, as useAudioRecorderState would deliver it.
  async function poll(status: { isRecording: boolean; durationMillis: number }) {
    mockRecorderStatus = status;
    await act(async () => {
      renderer.update(React.createElement(Harness));
    });
  }

  async function startTake() {
    await act(async () => {
      await latest.start();
    });
  }

  it('starts a take: prepare, record, and reads as recording before the poll catches up', async () => {
    await startTake();

    expect(mockRecorder.prepareToRecordAsync).toHaveBeenCalledTimes(1);
    expect(mockRecorder.record).toHaveBeenCalledTimes(1);
    expect(latest.isRecording).toBe(true);
    expect(latest.paused).toBe(false);
  });

  it('starts no second take while one is starting, recording or paused', async () => {
    let finishPrepare!: () => void;
    mockRecorder.prepareToRecordAsync.mockImplementationOnce(
      () => new Promise<void>((resolve) => { finishPrepare = resolve; })
    );
    let first!: Promise<void>;
    await act(async () => {
      first = latest.start();
      await latest.start();
    });
    await act(async () => {
      finishPrepare();
      await first;
    });
    expect(mockRecorder.prepareToRecordAsync).toHaveBeenCalledTimes(1);

    await poll({ isRecording: true, durationMillis: 3000 });
    await startTake();
    await poll({ isRecording: false, durationMillis: 5000 });
    expect(latest.paused).toBe(true);
    await startTake();

    expect(mockRecorder.prepareToRecordAsync).toHaveBeenCalledTimes(1);
    expect(mockRecorder.record).toHaveBeenCalledTimes(1);
  });

  it('stop resolves with the uri read after the native stop finishes', async () => {
    await startTake();
    mockRecorder.stop.mockImplementation(async () => {
      mockRecorder.uri = 'file://take.m4a';
    });

    let uri: string | null = null;
    await act(async () => {
      uri = await latest.stop();
    });

    expect(uri).toBe('file://take.m4a');
  });

  it('runs one native stop for two stop calls, and both get the same uri', async () => {
    await startTake();
    mockRecorder.uri = 'file://take.m4a';

    let results: (string | null)[] = [];
    await act(async () => {
      results = await Promise.all([latest.stop(), latest.stop()]);
    });

    expect(mockRecorder.stop).toHaveBeenCalledTimes(1);
    expect(results).toEqual(['file://take.m4a', 'file://take.m4a']);
  });

  it('stops nothing without a take', async () => {
    let uri: string | null = 'unset';
    await act(async () => {
      uri = await latest.stop();
    });
    expect(uri).toBeNull();
    expect(mockRecorder.stop).not.toHaveBeenCalled();
  });

  it('hands the take off at once on stop, even while the poll still says recording', async () => {
    await startTake();
    await poll({ isRecording: true, durationMillis: 4000 });
    let finishStop!: () => void;
    mockRecorder.stop.mockImplementationOnce(
      () => new Promise<void>((resolve) => { finishStop = resolve; })
    );

    let pending!: Promise<string | null>;
    await act(async () => {
      pending = latest.stop();
    });
    expect(latest.isRecording).toBe(false);
    expect(latest.paused).toBe(false);

    // No new take while the stop is still in flight.
    await startTake();
    expect(mockRecorder.prepareToRecordAsync).toHaveBeenCalledTimes(1);

    await act(async () => {
      finishStop();
      await pending;
    });
  });

  it('takes elapsed whole seconds from the recorder, not a JS timer', async () => {
    const setIntervalSpy = jest.spyOn(globalThis, 'setInterval');
    await startTake();
    await poll({ isRecording: true, durationMillis: 7900 });

    expect(latest.elapsed).toBe(7);
    expect(setIntervalSpy).not.toHaveBeenCalled();
    setIntervalSpy.mockRestore();
  });

  it('reads a system pause as paused, keeping the time', async () => {
    await startTake();
    await poll({ isRecording: true, durationMillis: 20000 });
    await poll({ isRecording: false, durationMillis: 42400 });

    expect(latest.paused).toBe(true);
    expect(latest.isRecording).toBe(false);
    expect(latest.elapsed).toBe(42);
  });

  it('resumes the same take with record() alone: no prepare, nothing reset', async () => {
    await startTake();
    await poll({ isRecording: true, durationMillis: 20000 });
    await poll({ isRecording: false, durationMillis: 20000 });

    await act(async () => {
      latest.resume();
    });

    expect(mockRecorder.prepareToRecordAsync).toHaveBeenCalledTimes(1);
    expect(mockRecorder.record).toHaveBeenCalledTimes(2);
    expect(latest.isRecording).toBe(true);
    expect(latest.paused).toBe(false);
    expect(latest.elapsed).toBe(20);
  });

  it('shows the continued time when the system resumes on its own', async () => {
    await startTake();
    await poll({ isRecording: true, durationMillis: 15000 });
    await poll({ isRecording: false, durationMillis: 20000 });
    expect(latest.paused).toBe(true);
    await poll({ isRecording: true, durationMillis: 21000 });

    expect(latest.isRecording).toBe(true);
    expect(latest.elapsed).toBe(21);
  });

  it('discards: stops, then deletes the file, and leaves no take', async () => {
    const order: string[] = [];
    mockRecorder.uri = 'file://take.m4a';
    mockRecorder.stop.mockImplementation(async () => {
      order.push('stop');
    });
    mockDeleteRecording.mockImplementation(() => {
      order.push('deleteRecording');
    });
    await startTake();
    await poll({ isRecording: false, durationMillis: 9000 });

    await act(async () => {
      await latest.discard();
    });

    expect(order).toEqual(['stop', 'deleteRecording']);
    expect(mockDeleteRecording).toHaveBeenCalledWith('file://take.m4a');
    expect(latest.isRecording).toBe(false);
    expect(latest.paused).toBe(false);
    expect(latest.elapsed).toBe(0);
  });

  it('discards when the native stop throws: logs, still deletes the file, leaves no take, never rejects', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    const failure = new Error('native stop failed');
    mockRecorder.uri = 'file://take.m4a';
    mockRecorder.stop.mockImplementation(() => Promise.reject(failure));
    await startTake();
    await poll({ isRecording: true, durationMillis: 4000 });

    await act(async () => {
      await expect(latest.discard()).resolves.toBeUndefined();
    });

    expect(consoleError).toHaveBeenCalledWith(
      '[useRecorder:discard] failed to stop recording',
      failure,
    );
    expect(mockDeleteRecording).toHaveBeenCalledWith('file://take.m4a');
    expect(latest.isRecording).toBe(false);
    expect(latest.paused).toBe(false);
    consoleError.mockRestore();
  });

  it('discards nothing once the take is handed off', async () => {
    await startTake();
    await act(async () => {
      await latest.stop();
    });
    await act(async () => {
      await latest.discard();
    });

    expect(mockRecorder.stop).toHaveBeenCalledTimes(1);
    expect(mockDeleteRecording).not.toHaveBeenCalled();
  });
});
