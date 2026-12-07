import * as React from "react";
import { Alert } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { useNoteDetailMode } from "../src/hooks/useNoteDetailMode";
import type { Note } from "../src/types/note";

const NOTE: Note = {
  id: "n1",
  timestamp: 0,
  transcript: "Να πάρω τον γιατρό αύριο",
  summary: "Τηλέφωνο στον γιατρό",
  people: ["Μαρία"],
  topics: ["Υγεία"],
  decisions: [],
  action_items: [{ id: "a1", text: "Να πάρω τον γιατρό", due_date: null, status: "open" }],
};

type Options = Parameters<typeof useNoteDetailMode>[0];
type Result = ReturnType<typeof useNoteDetailMode>;

const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});

let activeRenderers: ReactTestRenderer[] = [];

afterEach(async () => {
  await act(async () => {
    activeRenderers.forEach((r) => r.unmount());
  });
  activeRenderers = [];
});

beforeEach(() => {
  jest.clearAllMocks();
});

async function renderMode(overrides: Partial<Options> = {}) {
  const options: Options = {
    noteId: NOTE.id,
    note: NOTE,
    taskBusy: false,
    dropUndo: jest.fn(),
    saveNote: jest.fn(async () => true),
    regenerate: jest.fn(async () => {}),
    ...overrides,
  };
  const latest: { current: Result | null } = { current: null };
  function Harness(props: Options) {
    latest.current = useNoteDetailMode(props);
    return null;
  }
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(React.createElement(Harness, options));
  });
  activeRenderers.push(renderer);
  return {
    options,
    // Re-renders with some options changed, as a new route param would.
    rerender: (changes: Partial<Options>) =>
      act(async () => {
        renderer.update(React.createElement(Harness, { ...options, ...changes }));
      }),
    get result(): Result {
      // Set by the harness on its first render, inside the act above.
      return latest.current as Result;
    },
  };
}

async function pressConfirm() {
  const [, , buttons] = alertSpy.mock.calls[alertSpy.mock.calls.length - 1];
  const confirm = (buttons as { style?: string; onPress?: () => Promise<void> }[]).find(
    (b) => b.style === "destructive",
  );
  await act(async () => {
    await confirm?.onPress?.();
  });
}

describe("useNoteDetailMode", () => {
  it("starts in view mode with no drafts", async () => {
    const hook = await renderMode();
    expect(hook.result.mode).toBe("view");
    expect(hook.result.draft).toBeNull();
    expect(hook.result.transcriptDraft).toBe("");
  });

  it("enterEdit opens a copy of the note, and updateDraft changes the copy only", async () => {
    const hook = await renderMode();
    await act(async () => hook.result.enterEdit());
    expect(hook.result.mode).toBe("edit");
    expect(hook.result.draft).toEqual(NOTE);

    await act(async () => hook.result.updateDraft((d) => ({ ...d, summary: "Νέα περίληψη" })));
    expect(hook.result.draft?.summary).toBe("Νέα περίληψη");
    expect(NOTE.summary).toBe("Τηλέφωνο στον γιατρό");
  });

  it("saveEdit returns to view mode when the save succeeds", async () => {
    const hook = await renderMode();
    await act(async () => hook.result.enterEdit());
    await act(async () => hook.result.updateDraft((d) => ({ ...d, summary: "Νέα περίληψη" })));
    await act(async () => hook.result.saveEdit());

    expect(hook.options.saveNote).toHaveBeenCalledWith(
      expect.objectContaining({ summary: "Νέα περίληψη" }),
    );
    expect(hook.result.mode).toBe("view");
    expect(hook.result.draft).toBeNull();
  });

  it("saveEdit keeps edit mode and the typed draft when the save fails", async () => {
    const hook = await renderMode({ saveNote: jest.fn(async () => false) });
    await act(async () => hook.result.enterEdit());
    await act(async () => hook.result.updateDraft((d) => ({ ...d, summary: "Νέα περίληψη" })));
    await act(async () => hook.result.saveEdit());

    expect(hook.result.mode).toBe("edit");
    expect(hook.result.draft?.summary).toBe("Νέα περίληψη");
  });

  it("cancelEdit drops the draft and returns to view mode", async () => {
    const hook = await renderMode();
    await act(async () => hook.result.enterEdit());
    await act(async () => hook.result.cancelEdit());
    expect(hook.result.mode).toBe("view");
    expect(hook.result.draft).toBeNull();
  });

  it("neither edit mode opens while a task is mid-completion", async () => {
    const hook = await renderMode({ taskBusy: true });
    await act(async () => hook.result.enterEdit());
    expect(hook.result.mode).toBe("view");
    await act(async () => hook.result.enterTranscript());
    expect(hook.result.mode).toBe("view");
    expect(hook.result.transcriptDraft).toBe("");
  });

  it("enterTranscript starts from the stored transcript, and cancelTranscript clears it", async () => {
    const hook = await renderMode();
    await act(async () => hook.result.enterTranscript());
    expect(hook.result.mode).toBe("transcript");
    expect(hook.result.transcriptDraft).toBe("Να πάρω τον γιατρό αύριο");

    await act(async () => hook.result.cancelTranscript());
    expect(hook.result.mode).toBe("view");
    expect(hook.result.transcriptDraft).toBe("");
  });

  it("confirmRegenerate asks first, then regenerates the edited transcript and returns to view", async () => {
    const hook = await renderMode();
    await act(async () => hook.result.enterTranscript());
    await act(async () => hook.result.setTranscriptDraft("Να πάρω τον γιατρό μεθαύριο"));
    await act(async () => hook.result.confirmRegenerate());

    expect(alertSpy).toHaveBeenCalledWith(
      "Ενημέρωση περίληψης",
      expect.any(String),
      expect.any(Array),
    );
    expect(hook.options.regenerate).not.toHaveBeenCalled();

    await pressConfirm();
    expect(hook.options.regenerate).toHaveBeenCalledWith("Να πάρω τον γιατρό μεθαύριο");
    expect(hook.result.mode).toBe("view");
    expect(hook.result.transcriptDraft).toBe("");
  });

  it("a failed regenerate keeps transcript mode and the edited text", async () => {
    const hook = await renderMode({
      regenerate: jest.fn(async () => {
        throw new Error("network down");
      }),
    });
    await act(async () => hook.result.enterTranscript());
    await act(async () => hook.result.setTranscriptDraft("Να πάρω τον γιατρό μεθαύριο"));
    await act(async () => hook.result.confirmRegenerate());
    await pressConfirm();

    expect(hook.result.mode).toBe("transcript");
    expect(hook.result.transcriptDraft).toBe("Να πάρω τον γιατρό μεθαύριο");
  });

  it("drops the task undo whenever edit or transcript edit opens", async () => {
    const hook = await renderMode();
    await act(async () => hook.result.enterEdit());
    expect(hook.options.dropUndo).toHaveBeenCalledTimes(1);

    await act(async () => hook.result.cancelEdit());
    await act(async () => hook.result.enterTranscript());
    expect(hook.options.dropUndo).toHaveBeenCalledTimes(2);
  });

  it("keeps the task undo when a busy task or a missing note stops the edit opening", async () => {
    const busy = await renderMode({ taskBusy: true });
    await act(async () => busy.result.enterEdit());
    await act(async () => busy.result.enterTranscript());
    expect(busy.options.dropUndo).not.toHaveBeenCalled();

    const empty = await renderMode({ note: null });
    await act(async () => empty.result.enterEdit());
    await act(async () => empty.result.enterTranscript());
    expect(empty.options.dropUndo).not.toHaveBeenCalled();
  });

  it("another note drops edit mode and its draft", async () => {
    const hook = await renderMode();
    await act(async () => hook.result.enterEdit());
    await act(async () => hook.result.updateDraft((d) => ({ ...d, summary: "Για το Α" })));

    await hook.rerender({ noteId: "n2", note: { ...NOTE, id: "n2" } });
    expect(hook.result.mode).toBe("view");
    expect(hook.result.draft).toBeNull();

    await act(async () => hook.result.saveEdit());
    expect(hook.options.saveNote).not.toHaveBeenCalled();
  });

  it("another note drops transcript mode and its draft, even before that note loads", async () => {
    const hook = await renderMode();
    await act(async () => hook.result.enterTranscript());
    await act(async () => hook.result.setTranscriptDraft("Κείμενο για το Α"));

    await hook.rerender({ noteId: "n2" });
    expect(hook.result.mode).toBe("view");
    expect(hook.result.transcriptDraft).toBe("");
  });

  it("going back to the first note doesn't bring its old draft back", async () => {
    const hook = await renderMode();
    await act(async () => hook.result.enterEdit());
    await hook.rerender({ noteId: "n2" });
    await hook.rerender({ noteId: NOTE.id });
    expect(hook.result.mode).toBe("view");
    expect(hook.result.draft).toBeNull();
  });

  it("does nothing without a note", async () => {
    const hook = await renderMode({ note: null });
    await act(async () => hook.result.enterEdit());
    await act(async () => hook.result.enterTranscript());
    expect(hook.result.mode).toBe("view");
  });
});
