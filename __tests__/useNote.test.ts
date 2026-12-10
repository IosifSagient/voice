import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { useNote } from "../src/hooks/useNote";
import { notesRepository } from "../src/services/notesRepository";
import type { Note } from "../src/types/note";

jest.mock("../src/services/notesRepository", () => ({
  notesRepository: {
    get: jest.fn(),
  },
}));

const mockGet = notesRepository.get as jest.Mock;
const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

const NOTE: Note = {
  id: "n1",
  timestamp: 0,
  summary: "summary",
  people: [],
  topics: [],
  decisions: [],
  action_items: [],
  transcript: "t",
};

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

// Manual render-hook helper — no @testing-library/react-hooks is installed.
async function renderUseNote(id = "n1") {
  let hookResult!: ReturnType<typeof useNote>;
  function TestComponent({ noteId }: { noteId: string }) {
    hookResult = useNote(noteId);
    return null;
  }
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(React.createElement(TestComponent, { noteId: id }));
  });
  activeRenderers.push(renderer);
  const result = () => hookResult;
  // The route's id changing under the same screen, as a notification tap does.
  result.changeId = (noteId: string) =>
    act(async () => {
      renderer.update(React.createElement(TestComponent, { noteId }));
    });
  return result;
}

function deferredNote() {
  let resolve!: (note: Note | null) => void;
  let reject!: (e: Error) => void;
  const promise = new Promise<Note | null>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const NOTE_2: Note = { ...NOTE, id: "n2", summary: "second" };

describe("useNote", () => {
  it("starts loading, then is ready with the note", async () => {
    let resolveGet!: (note: Note) => void;
    mockGet.mockReturnValueOnce(new Promise<Note>((resolve) => (resolveGet = resolve)));
    const result = await renderUseNote();
    expect(result().status).toBe("loading");
    expect(result().note).toBeNull();

    await act(async () => {
      resolveGet(NOTE);
    });
    expect(result().status).toBe("ready");
    expect(result().note).toBe(NOTE);
    expect(mockGet).toHaveBeenCalledWith("n1");
  });

  it("is notFound when the note no longer exists", async () => {
    mockGet.mockResolvedValueOnce(null);
    const result = await renderUseNote();
    expect(result().status).toBe("notFound");
    expect(result().note).toBeNull();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("is error when the read fails, and logs it", async () => {
    mockGet.mockRejectedValueOnce(new Error("db down"));
    const result = await renderUseNote();
    expect(result().status).toBe("error");
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "[useNote:reload] failed",
      expect.objectContaining({ message: "db down" }),
    );
  });

  it("reload after an error reads again and becomes ready", async () => {
    mockGet.mockRejectedValueOnce(new Error("db down"));
    const result = await renderUseNote();
    expect(result().status).toBe("error");

    mockGet.mockResolvedValueOnce(NOTE);
    await act(async () => {
      await result().reload();
    });
    expect(result().status).toBe("ready");
    expect(result().note).toBe(NOTE);
    expect(mockGet).toHaveBeenCalledTimes(2);
  });

  it("setNote replaces the note on screen", async () => {
    mockGet.mockResolvedValueOnce(NOTE);
    const result = await renderUseNote();
    const edited = { ...NOTE, summary: "edited" };
    await act(async () => {
      result().setNote(edited);
    });
    expect(result().note).toBe(edited);
  });

  describe("after the id changes", () => {
    it("ignores setNote with the old note, e.g. a save that lands late", async () => {
      mockGet.mockResolvedValueOnce(NOTE).mockResolvedValueOnce(NOTE_2);
      const result = await renderUseNote();
      await result.changeId("n2");
      expect(result().note).toBe(NOTE_2);

      await act(async () => {
        result().setNote({ ...NOTE, summary: "late save" });
      });
      expect(result().note).toBe(NOTE_2);
      expect(result().status).toBe("ready");
    });

    it("still takes setNote with the current note and with an updater", async () => {
      mockGet.mockResolvedValueOnce(NOTE).mockResolvedValueOnce(NOTE_2);
      const result = await renderUseNote();
      await result.changeId("n2");

      const edited = { ...NOTE_2, summary: "edited" };
      await act(async () => {
        result().setNote(edited);
      });
      expect(result().note).toBe(edited);
      await act(async () => {
        result().setNote((prev) => (prev ? { ...prev, summary: "updated" } : null));
      });
      expect(result().note?.summary).toBe("updated");
    });

    it("drops a load for the old id that lands after the new one", async () => {
      const first = deferredNote();
      mockGet.mockReturnValueOnce(first.promise).mockResolvedValueOnce(NOTE_2);
      const result = await renderUseNote();
      await result.changeId("n2");
      expect(result().note).toBe(NOTE_2);

      await act(async () => first.resolve(NOTE));
      expect(result().note).toBe(NOTE_2);
      expect(result().status).toBe("ready");
    });

    it("logs a failed load for the old id, but shows no error for it", async () => {
      const first = deferredNote();
      mockGet.mockReturnValueOnce(first.promise).mockResolvedValueOnce(NOTE_2);
      const result = await renderUseNote();
      await result.changeId("n2");

      await act(async () => first.reject(new Error("db down")));
      expect(result().status).toBe("ready");
      expect(result().note).toBe(NOTE_2);
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        "[useNote:reload] failed",
        expect.objectContaining({ message: "db down" }),
      );
    });

    it("a reload kept from the old id neither reads nor shows loading", async () => {
      mockGet.mockResolvedValueOnce(NOTE).mockResolvedValueOnce(NOTE_2);
      const result = await renderUseNote();
      const oldReload = result().reload;
      await result.changeId("n2");
      expect(mockGet).toHaveBeenCalledTimes(2);

      let reloading!: Promise<void>;
      await act(async () => {
        reloading = oldReload();
      });
      expect(result().status).toBe("ready");
      expect(result().note).toBe(NOTE_2);
      await act(async () => reloading);
      expect(mockGet).toHaveBeenCalledTimes(2);
    });
  });
});
