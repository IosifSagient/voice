import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { useNotesList } from "../src/hooks/useNotesList";
import { notesRepository } from "../src/services/notesRepository";
import { STAGGERED_CARD_COUNT } from "../src/lib/noteEntryPlan";
import { duration } from "../src/config/motion";
import type { Note } from "../src/types/note";

jest.mock("../src/services/notesRepository", () => ({
  notesRepository: {
    listAll: jest.fn(),
    search: jest.fn(),
  },
}));

const mockListAll = notesRepository.listAll as jest.Mock;
const mockSearch = notesRepository.search as jest.Mock;
const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

function mkNote(id: string, overrides: Partial<Note> = {}): Note {
  return {
    id,
    timestamp: 0,
    transcript: "",
    summary: `Σημείωση ${id}`,
    people: [],
    topics: [],
    decisions: [],
    action_items: [],
    ...overrides,
  };
}

const ALL = [
  mkNote("n1", { people: ["Μαρία"] }),
  mkNote("n2", { topics: ["γιατρός"] }),
  mkNote("n3"),
];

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

async function renderUseNotesList() {
  let hookResult!: ReturnType<typeof useNotesList>;
  function TestComponent() {
    hookResult = useNotesList();
    return null;
  }
  await act(async () => {
    activeRenderers.push(create(React.createElement(TestComponent)));
  });
  return () => hookResult;
}

async function loadedList(notes: Note[] = ALL) {
  mockListAll.mockResolvedValueOnce(notes);
  const result = await renderUseNotesList();
  await act(async () => {
    await result().load();
  });
  return result;
}

describe("useNotesList — load (open, focus)", () => {
  it("is loading with no notes before the first load", async () => {
    const result = await renderUseNotesList();

    expect(result().loading).toBe(true);
    expect(result().notes).toEqual([]);
    expect(result().allNotesSnapshot).toEqual([]);
    expect(result().error).toBeNull();
  });

  it("shows every note, fills the chip snapshot and staggers the first load", async () => {
    const result = await loadedList();

    expect(mockListAll).toHaveBeenCalledTimes(1);
    expect(result().notes).toEqual(ALL);
    expect(result().allNotesSnapshot).toEqual(ALL);
    expect(result().loading).toBe(false);
    expect(result().error).toBeNull();
    expect(result().entryDelays.get("n1")).toBe(0);
    expect(result().entryDelays.get("n2")).toBe(duration.cardEntryStagger);
    expect(result().entryDelays.get("n3")).toBe(2 * duration.cardEntryStagger);
  });

  it("staggers only the first STAGGERED_CARD_COUNT notes", async () => {
    const many = Array.from({ length: STAGGERED_CARD_COUNT + 2 }, (_, i) => mkNote(`m${i}`));

    const result = await loadedList(many);

    expect(result().entryDelays.size).toBe(STAGGERED_CARD_COUNT);
  });

  it("a focus reload animates only notes it hasn't shown before, with no stagger", async () => {
    const result = await loadedList();
    const firstToken = result().entryToken;
    mockListAll.mockResolvedValueOnce([mkNote("n4"), ...ALL]);

    await act(async () => {
      await result().load();
    });

    expect([...result().entryDelays.entries()]).toEqual([["n4", 0]]);
    expect(result().entryToken).toBe(firstToken + 1);
  });

  it("an empty account loads to no notes and no error", async () => {
    const result = await loadedList([]);

    expect(result().notes).toEqual([]);
    expect(result().loading).toBe(false);
    expect(result().error).toBeNull();
  });

  it("a failed load clears the notes, sets the error, stops loading and logs its tag", async () => {
    const result = await renderUseNotesList();
    mockListAll.mockRejectedValueOnce(new Error("db closed"));

    await act(async () => {
      await result().load();
    });

    expect(result().notes).toEqual([]);
    expect(result().error).toBe("db closed");
    expect(result().loading).toBe(false);
    expect(consoleErrorSpy).toHaveBeenCalledWith("[useNotesList:load] failed", expect.any(Error));
  });
});

describe("useNotesList — search", () => {
  it("shows the search results and leaves the chip snapshot alone", async () => {
    const result = await loadedList();
    mockSearch.mockResolvedValueOnce([ALL[1]]);

    await act(async () => {
      await result().search("  γιατρό ");
    });

    expect(mockSearch).toHaveBeenCalledWith("γιατρό");
    expect(result().notes).toEqual([ALL[1]]);
    expect(result().allNotesSnapshot).toEqual(ALL);
    expect(result().entryDelays.size).toBe(0);
  });

  it.each(["", "   "])(
    "an empty query (%j) fetches the full list and resets the snapshot",
    async (q) => {
      const result = await loadedList();
      const updated = [mkNote("n5"), ...ALL];
      mockListAll.mockResolvedValueOnce(updated);

      await act(async () => {
        await result().search(q);
      });

      expect(mockSearch).not.toHaveBeenCalled();
      expect(result().notes).toEqual(updated);
      expect(result().allNotesSnapshot).toEqual(updated);
    },
  );

  it("a failed search clears the notes, sets the error and logs its tag", async () => {
    const result = await loadedList();
    mockSearch.mockRejectedValueOnce(new Error("fts broke"));

    await act(async () => {
      await result().search("γιατρό");
    });

    expect(result().notes).toEqual([]);
    expect(result().error).toBe("fts broke");
    expect(result().allNotesSnapshot).toEqual(ALL);
    expect(consoleErrorSpy).toHaveBeenCalledWith("[useNotesList:search] failed", expect.any(Error));
  });

  it("a later successful search clears the error", async () => {
    const result = await loadedList();
    mockSearch.mockRejectedValueOnce(new Error("fts broke"));
    await act(async () => {
      await result().search("γιατρό");
    });
    mockSearch.mockResolvedValueOnce([ALL[1]]);

    await act(async () => {
      await result().search("γιατρό");
    });

    expect(result().error).toBeNull();
    expect(result().notes).toEqual([ALL[1]]);
  });
});

describe("useNotesList — refresh (pull to refresh)", () => {
  it("replays the stagger over notes already shown, with a new token", async () => {
    const result = await loadedList();
    const tokenBefore = result().entryToken;
    mockListAll.mockResolvedValueOnce(ALL);

    await act(async () => {
      await result().refresh("");
    });

    expect(result().entryDelays.get("n1")).toBe(0);
    expect(result().entryDelays.get("n3")).toBe(2 * duration.cardEntryStagger);
    expect(result().entryToken).toBe(tokenBefore + 1);
    expect(result().allNotesSnapshot).toEqual(ALL);
  });

  it("is refreshing until the fetch resolves", async () => {
    const result = await loadedList();
    let resolveList!: (notes: Note[]) => void;
    mockListAll.mockReturnValueOnce(new Promise<Note[]>((resolve) => (resolveList = resolve)));

    let pending!: Promise<void>;
    await act(async () => {
      pending = result().refresh("");
    });
    expect(result().refreshing).toBe(true);

    await act(async () => {
      resolveList(ALL);
      await pending;
    });
    expect(result().refreshing).toBe(false);
  });

  it("refreshing mid-search re-runs the search and keeps the chip snapshot", async () => {
    const result = await loadedList();
    mockSearch.mockResolvedValueOnce([ALL[0]]);

    await act(async () => {
      await result().refresh(" Μαρία ");
    });

    expect(mockSearch).toHaveBeenCalledWith("Μαρία");
    expect(result().notes).toEqual([ALL[0]]);
    expect(result().allNotesSnapshot).toEqual(ALL);
  });

  it("a failed refresh keeps the shown notes, sets the error and logs its tag", async () => {
    const result = await loadedList();
    mockListAll.mockRejectedValueOnce(new Error("db closed"));

    await act(async () => {
      await result().refresh("");
    });

    expect(result().notes).toEqual(ALL);
    expect(result().error).toBe("db closed");
    expect(result().refreshing).toBe(false);
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "[useNotesList:refresh] failed",
      expect.any(Error),
    );
  });
});

describe("useNotesList — stable handlers", () => {
  it("keeps load, search and refresh the same across renders", async () => {
    const result = await renderUseNotesList();
    const { load, search, refresh } = result();
    mockListAll.mockResolvedValueOnce(ALL);

    await act(async () => {
      await load();
    });

    expect(result().load).toBe(load);
    expect(result().search).toBe(search);
    expect(result().refresh).toBe(refresh);
  });
});
