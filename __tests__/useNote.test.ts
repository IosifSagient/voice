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
  function TestComponent() {
    hookResult = useNote(id);
    return null;
  }
  await act(async () => {
    activeRenderers.push(create(React.createElement(TestComponent)));
  });
  return () => hookResult;
}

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
});
