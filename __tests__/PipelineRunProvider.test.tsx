// The app-level pipeline run (6b): it outlives Record, shows a message for a
// run that finished away from Record, keeps a failed run until the user acts,
// and stops writing on sign-out.
import * as React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { usePipelineRun, type PipelineRunState } from '../src/hooks/usePipelineRun';
import {
  PipelineRunProvider,
  usePipelineMessage,
  usePipelineShell,
} from '../src/hooks/PipelineRunProvider';
import { transcribe } from '../src/services/transcription';
import { extractNote } from '../src/services/extraction';
import { notesRepository } from '../src/services/notesRepository';
import {
  getPermissionStatus,
  ensurePermission,
  scheduleReminder,
} from '../src/services/notifications';
import { deleteRecording } from '../src/services/recordingFiles';
import type { Note } from '../src/types/note';

jest.mock('../src/services/transcription', () => ({ transcribe: jest.fn() }));
jest.mock('../src/services/extraction', () => ({ extractNote: jest.fn() }));
jest.mock('../src/services/notesRepository', () => ({
  notesRepository: { create: jest.fn(), get: jest.fn(), setNotificationId: jest.fn() },
}));
jest.mock('../src/services/notifications', () => ({
  getPermissionStatus: jest.fn(),
  ensurePermission: jest.fn(),
  scheduleReminder: jest.fn(),
  cancelReminder: jest.fn(),
}));
jest.mock('../src/services/recordingFiles', () => ({ deleteRecording: jest.fn() }));

const mockTranscribe = transcribe as jest.Mock;
const mockExtractNote = extractNote as jest.Mock;
const mockCreate = notesRepository.create as jest.Mock;
const mockGet = notesRepository.get as jest.Mock;
const mockGetPermissionStatus = getPermissionStatus as jest.Mock;
const mockEnsurePermission = ensurePermission as jest.Mock;
const mockScheduleReminder = scheduleReminder as jest.Mock;
const mockDeleteRecording = deleteRecording as jest.Mock;

const URI = 'file://take.m4a';

function mkNote(actionItems: Note['action_items'] = []): Note {
  return {
    id: 'n1',
    timestamp: 0,
    summary: 's',
    people: [],
    topics: [],
    decisions: [],
    action_items: actionItems,
    transcript: 't',
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

let record: PipelineRunState | null;
let shell: ReturnType<typeof usePipelineShell>;
let messages: ReturnType<typeof usePipelineMessage>;
let renderer: ReactTestRenderer | null;

type RecordProps = { focused: boolean; takeOpen: boolean };

function Record({ focused, takeOpen }: RecordProps) {
  record = usePipelineRun({ focused, takeOpen });
  return null;
}

function Probe() {
  shell = usePipelineShell();
  messages = usePipelineMessage();
  return null;
}

// `record: null` is Record not mounted (the user left it, or the lock screen).
function tree(recordProps: RecordProps | null) {
  return React.createElement(
    PipelineRunProvider,
    null,
    React.createElement(Probe),
    recordProps ? React.createElement(Record, recordProps) : null,
  );
}

async function render(recordProps: RecordProps | null = { focused: true, takeOpen: false }) {
  await act(async () => {
    renderer = create(tree(recordProps));
  });
}

async function show(recordProps: RecordProps | null) {
  if (!recordProps) record = null;
  await act(async () => {
    renderer!.update(tree(recordProps));
  });
}

async function flush(times = 6) {
  for (let i = 0; i < times; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

// Starts a run from Record without awaiting it, as handleStop's caller may
// leave before it resolves.
async function startRun(uri = URI) {
  const runFromUri = record!.runFromUri;
  await act(async () => {
    runFromUri(uri);
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  record = null;
  renderer = null;
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockTranscribe.mockResolvedValue('a transcript');
  mockExtractNote.mockResolvedValue({ summary: 's', people: [], topics: [], action_items: [] });
  mockCreate.mockResolvedValue('n1');
  mockGet.mockResolvedValue(mkNote());
  mockGetPermissionStatus.mockResolvedValue({ granted: true, canAskAgain: true });
});

afterEach(async () => {
  if (renderer) {
    await act(async () => {
      renderer!.unmount();
    });
  }
  jest.restoreAllMocks();
});

describe('PipelineRunProvider — a run outlives Record', () => {
  it('keeps running after Record unmounts mid-run: saves once, deletes the file, leaves «saved»', async () => {
    const stt = deferred<string>();
    mockTranscribe.mockReturnValueOnce(stt.promise);
    await render();
    await startRun();
    expect(record!.phase).toBe('transcribing');

    await show(null);
    await act(async () => {
      stt.resolve('a transcript');
    });
    await flush();

    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(mockDeleteRecording).toHaveBeenCalledWith(URI);
    expect(messages.message?.kind).toBe('saved');
  });

  it('reopening Record mid-run shows that run\'s processing phase', async () => {
    const stt = deferred<string>();
    mockTranscribe.mockReturnValueOnce(stt.promise);
    await render();
    await startRun();
    await show(null);
    await show({ focused: true, takeOpen: false });

    expect(record!.phase).toBe('transcribing');
    await act(async () => {
      stt.resolve('a transcript');
    });
    await flush();
    expect(record!.phase).toBe('done');
    expect(messages.message).toBeNull();
  });

  it('a run that finishes with Record focused shows its result there and leaves no message', async () => {
    await render();
    await act(async () => {
      await record!.runFromUri(URI);
    });

    expect(record!.phase).toBe('done');
    expect(record!.note).not.toBeNull();
    expect(messages.message).toBeNull();
    expect(mockDeleteRecording).toHaveBeenCalledWith(URI);
  });

  it('a save that finished away from Record reopens Record idle, never on the old result', async () => {
    const stt = deferred<string>();
    mockTranscribe.mockReturnValueOnce(stt.promise);
    await render();
    await startRun();
    await show({ focused: false, takeOpen: false });
    await act(async () => {
      stt.resolve('a transcript');
    });
    await flush();
    await show({ focused: true, takeOpen: false });

    expect(record!.phase).toBe('idle');
    expect(record!.note).toBeNull();
  });

  it('Record unmounting after a done result reopens idle', async () => {
    await render();
    await act(async () => {
      await record!.runFromUri(URI);
    });
    await show(null);
    await show({ focused: true, takeOpen: false });

    expect(record!.phase).toBe('idle');
    expect(record!.note).toBeNull();
  });

  it('empty while away: «empty» message, file deleted, nothing saved', async () => {
    mockTranscribe.mockResolvedValueOnce('   ');
    await render({ focused: false, takeOpen: false });
    await act(async () => {
      await record!.runFromUri(URI);
    });

    expect(messages.message?.kind).toBe('empty');
    expect(record!.phase).toBe('idle');
    expect(mockCreate).not.toHaveBeenCalled();
    expect(mockDeleteRecording).toHaveBeenCalledWith(URI);
  });

  it('reports an open take to the shell, and clears it when Record unmounts', async () => {
    await render({ focused: true, takeOpen: true });
    expect(shell.takeOpen).toBe(true);

    await show({ focused: true, takeOpen: false });
    expect(shell.takeOpen).toBe(false);

    await show({ focused: true, takeOpen: true });
    await show(null);
    expect(shell.takeOpen).toBe(false);
  });
});

describe('PipelineRunProvider — failed runs stay until the user acts', () => {
  it('failed while away: message times out → reopen Record → error with retry → retry saves; file deleted only after success', async () => {
    mockTranscribe.mockRejectedValueOnce(new Error('network down'));
    await render();
    await show({ focused: false, takeOpen: false });
    await act(async () => {
      await record!.runFromUri(URI);
    });

    expect(messages.message?.kind).toBe('failed');
    expect(record!.phase).toBe('error');
    expect(mockDeleteRecording).not.toHaveBeenCalled();

    // The snackbar timing out.
    await act(async () => {
      messages.dismissMessage();
    });
    expect(messages.message).toBeNull();
    expect(mockDeleteRecording).not.toHaveBeenCalled();

    await show(null);
    await show({ focused: true, takeOpen: false });
    expect(record!.phase).toBe('error');
    expect(record!.canRetry).toBe(true);
    expect(mockDeleteRecording).not.toHaveBeenCalled();

    await act(async () => {
      await record!.retry();
    });
    expect(mockTranscribe).toHaveBeenNthCalledWith(2, URI);
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(record!.phase).toBe('done');
    expect(mockDeleteRecording).toHaveBeenCalledTimes(1);
    expect(mockDeleteRecording).toHaveBeenCalledWith(URI);
  });

  it('opening Record clears a failed run\'s message, since Record shows the error itself', async () => {
    mockTranscribe.mockRejectedValueOnce(new Error('network down'));
    await render({ focused: false, takeOpen: false });
    await act(async () => {
      await record!.runFromUri(URI);
    });
    expect(messages.message?.kind).toBe('failed');

    await show({ focused: true, takeOpen: false });
    expect(messages.message).toBeNull();
    expect(record!.phase).toBe('error');
  });

  it('a failure shown on Record survives leaving and reopening Record', async () => {
    mockExtractNote.mockRejectedValueOnce(new Error('boom'));
    await render();
    await act(async () => {
      await record!.runFromUri(URI);
    });
    await show(null);
    await show({ focused: true, takeOpen: false });

    expect(record!.phase).toBe('error');
    expect(record!.canRetry).toBe(true);
    expect(messages.message).toBeNull();
    expect(mockDeleteRecording).not.toHaveBeenCalled();
  });

  it('the message\'s retry re-runs the stored step: extraction only, with the known transcript', async () => {
    mockExtractNote.mockRejectedValueOnce(new Error('boom'));
    await render({ focused: false, takeOpen: false });
    await act(async () => {
      await record!.runFromUri(URI);
    });
    expect(messages.message?.kind).toBe('failed');

    await act(async () => {
      messages.retryFromMessage();
    });
    await flush();

    expect(mockTranscribe).toHaveBeenCalledTimes(1);
    expect(mockExtractNote).toHaveBeenNthCalledWith(2, 'a transcript');
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(messages.message?.kind).toBe('saved');
    expect(mockDeleteRecording).toHaveBeenCalledWith(URI);
  });

  it('a new take (reset) deletes the failed run\'s file and clears it', async () => {
    mockTranscribe.mockRejectedValueOnce(new Error('network down'));
    await render();
    await act(async () => {
      await record!.runFromUri(URI);
    });

    await act(async () => {
      record!.reset();
    });

    expect(mockDeleteRecording).toHaveBeenCalledWith(URI);
    expect(record!.phase).toBe('idle');
    expect(record!.canRetry).toBe(false);
  });

  it('a new run abandons a failed run\'s file', async () => {
    mockTranscribe.mockRejectedValueOnce(new Error('network down'));
    await render();
    await act(async () => {
      await record!.runFromUri(URI);
    });

    await act(async () => {
      await record!.runFromText('typed');
    });
    expect(mockDeleteRecording).toHaveBeenCalledWith(URI);
  });

  it('retry while a run is in flight does nothing', async () => {
    mockTranscribe.mockRejectedValueOnce(new Error('network down'));
    await render();
    await act(async () => {
      await record!.runFromUri(URI);
    });

    const stt = deferred<string>();
    mockTranscribe.mockReturnValueOnce(stt.promise);
    await act(async () => {
      record!.retry();
    });
    await act(async () => {
      await record!.retry();
    });
    expect(mockTranscribe).toHaveBeenCalledTimes(2);

    await act(async () => {
      stt.resolve('a transcript');
    });
    await flush();
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  it('runs one at a time: a second run while one is in flight is refused and its file kept', async () => {
    const stt = deferred<string>();
    mockTranscribe.mockReturnValueOnce(stt.promise);
    await render();
    await startRun();
    await act(async () => {
      await record!.runFromUri('file://second.m4a');
    });

    expect(mockTranscribe).toHaveBeenCalledTimes(1);
    expect(mockDeleteRecording).not.toHaveBeenCalled();
    await act(async () => {
      stt.resolve('a transcript');
    });
    await flush();
    expect(mockDeleteRecording).toHaveBeenCalledTimes(1);
    expect(mockDeleteRecording).toHaveBeenCalledWith(URI);
  });
});

describe('PipelineRunProvider — after the note is saved', () => {
  it('get failing after create: done without a note on Record, never retryable', async () => {
    mockGet.mockRejectedValueOnce(new Error('read failed'));
    await render();
    await act(async () => {
      await record!.runFromUri(URI);
    });

    expect(record!.phase).toBe('done');
    expect(record!.note).toBeNull();
    expect(record!.canRetry).toBe(false);
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  it('get failing after create away from Record: the saved message', async () => {
    mockGet.mockRejectedValueOnce(new Error('read failed'));
    await render({ focused: false, takeOpen: false });
    await act(async () => {
      await record!.runFromUri(URI);
    });

    expect(messages.message?.kind).toBe('saved');
  });
});

describe('PipelineRunProvider — notification permission (decision 15)', () => {
  const dueNote = () => mkNote([{ id: 'a1', text: 'x', due_date: '2099-06-15' }]);

  it('never asks for permission while Record isn\'t focused', async () => {
    mockGetPermissionStatus.mockResolvedValue({ granted: false, canAskAgain: true });
    mockGet.mockResolvedValue(dueNote());
    await render({ focused: false, takeOpen: false });
    await act(async () => {
      await record!.runFromText('t');
    });

    expect(mockEnsurePermission).not.toHaveBeenCalled();
    expect(messages.message?.kind).toBe('saved');
  });

  it('asks while Record is focused, as before', async () => {
    mockGetPermissionStatus.mockResolvedValue({ granted: false, canAskAgain: true });
    mockGet.mockResolvedValue(dueNote());
    await render();
    await act(async () => {
      await record!.runFromText('t');
    });

    expect(mockEnsurePermission).toHaveBeenCalledTimes(1);
  });

  it('still schedules away from Record when permission is already granted', async () => {
    mockGet.mockResolvedValue(dueNote());
    mockScheduleReminder.mockResolvedValue(null);
    await render({ focused: false, takeOpen: false });
    await act(async () => {
      await record!.runFromText('t');
    });

    expect(mockScheduleReminder).toHaveBeenCalledTimes(1);
  });
});

describe('PipelineRunProvider — sign-out cancels the run', () => {
  it('during transcription: no create, file deleted, no message', async () => {
    const stt = deferred<string>();
    mockTranscribe.mockReturnValueOnce(stt.promise);
    await render();
    await startRun();
    await show(null);

    await act(async () => {
      shell.cancelForSignOut();
    });
    expect(mockDeleteRecording).toHaveBeenCalledWith(URI);

    await act(async () => {
      stt.resolve('a transcript');
    });
    await flush();

    expect(mockExtractNote).not.toHaveBeenCalled();
    expect(mockCreate).not.toHaveBeenCalled();
    expect(messages.message).toBeNull();
  });

  it('during extraction: no create, file deleted, no message', async () => {
    const extraction = deferred<unknown>();
    mockExtractNote.mockReturnValueOnce(extraction.promise);
    await render({ focused: false, takeOpen: false });
    await startRun();
    await flush();
    expect(mockExtractNote).toHaveBeenCalledTimes(1);

    await act(async () => {
      shell.cancelForSignOut();
    });
    await act(async () => {
      extraction.resolve({ summary: 's', people: [], topics: [], action_items: [] });
    });
    await flush();

    expect(mockCreate).not.toHaveBeenCalled();
    expect(mockDeleteRecording).toHaveBeenCalledWith(URI);
    expect(messages.message).toBeNull();
  });

  it('after create: nothing more is scheduled and no message is left', async () => {
    const read = deferred<Note>();
    mockGet.mockReturnValueOnce(read.promise);
    await render({ focused: false, takeOpen: false });
    await startRun();
    await flush();
    expect(mockCreate).toHaveBeenCalledTimes(1);

    await act(async () => {
      shell.cancelForSignOut();
    });
    await act(async () => {
      read.resolve(mkNote([{ id: 'a1', text: 'x', due_date: '2099-06-15' }]));
    });
    await flush();

    expect(mockScheduleReminder).not.toHaveBeenCalled();
    expect(messages.message).toBeNull();
  });

  it('clears a failed run and its file, and a new run can start', async () => {
    mockTranscribe.mockRejectedValueOnce(new Error('network down'));
    await render({ focused: false, takeOpen: false });
    await act(async () => {
      await record!.runFromUri(URI);
    });

    await act(async () => {
      shell.cancelForSignOut();
    });

    expect(mockDeleteRecording).toHaveBeenCalledWith(URI);
    expect(messages.message).toBeNull();
    expect(record!.phase).toBe('idle');
    expect(record!.canRetry).toBe(false);
  });

  it('a run hung at sign-out doesn\'t block the next one', async () => {
    mockTranscribe.mockReturnValueOnce(new Promise<string>(() => {}));
    await render();
    await startRun();
    await act(async () => {
      shell.cancelForSignOut();
    });

    await act(async () => {
      await record!.runFromUri('file://next.m4a');
    });
    expect(record!.phase).toBe('done');
  });

  it('cancelled mid-transcription: the next run completes, and the cancelled run\'s late result changes nothing', async () => {
    const NEXT = 'file://next.m4a';
    const oldStt = deferred<string>();
    const newStt = deferred<string>();
    mockTranscribe.mockReturnValueOnce(oldStt.promise).mockReturnValueOnce(newStt.promise);
    await render();
    await startRun();
    await act(async () => {
      shell.cancelForSignOut();
    });
    expect(mockDeleteRecording).toHaveBeenCalledTimes(1);
    expect(mockDeleteRecording).toHaveBeenCalledWith(URI);

    await startRun(NEXT);
    expect(mockTranscribe).toHaveBeenNthCalledWith(2, NEXT);
    expect(record!.phase).toBe('transcribing');

    // The cancelled run's transcription lands while the new run is in flight.
    await act(async () => {
      oldStt.resolve('old transcript');
    });
    await flush();
    expect(mockExtractNote).not.toHaveBeenCalled();
    expect(mockCreate).not.toHaveBeenCalled();
    expect(record!.phase).toBe('transcribing');
    expect(mockDeleteRecording).not.toHaveBeenCalledWith(NEXT);

    await act(async () => {
      newStt.resolve('a transcript');
    });
    await flush();

    expect(mockExtractNote).toHaveBeenCalledTimes(1);
    expect(mockExtractNote).toHaveBeenCalledWith('a transcript');
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(record!.phase).toBe('done');
    expect(mockDeleteRecording).toHaveBeenCalledTimes(2);
    expect(mockDeleteRecording).toHaveBeenLastCalledWith(NEXT);
    expect(mockDeleteRecording.mock.invocationCallOrder[1]).toBeGreaterThan(
      mockCreate.mock.invocationCallOrder[0],
    );
    expect(messages.message).toBeNull();
  });
});
