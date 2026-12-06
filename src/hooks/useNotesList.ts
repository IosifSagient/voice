import { useCallback, useRef, useState } from "react";
import { notesRepository } from "../services/notesRepository";
import { planNoteEntry } from "../lib/noteEntryPlan";
import type { Note } from "../types/note";

// The fetched notes travel with their entry plan in one state value, so a new
// result set and the rows it animates always land in the same render
// (ANIMATION_SPEC.md NOTES).
type ShownNotes = {
  notes: Note[];
  // note.id -> entry delay (ms) for rows that animate in on this update.
  entryDelays: Map<string, number>;
  // Bumped with every new plan: the row's replay signal, since a delay value
  // can repeat across two separate stagger runs.
  entryToken: number;
};

const INITIAL: ShownNotes = { notes: [], entryDelays: new Map(), entryToken: 0 };

async function fetchNotes(query: string): Promise<{ results: Note[]; isFullList: boolean }> {
  const q = query.trim();
  if (q.length === 0) return { results: await notesRepository.listAll(), isFullList: true };
  return { results: await notesRepository.search(q), isFullList: false };
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

// The Notes list's data: the shown notes (a search result or the full list),
// the chip snapshot, load / search / pull-to-refresh, and which rows animate in.
export function useNotesList() {
  const [shown, setShown] = useState<ShownNotes>(INITIAL);
  // Only ever replaced by an unfiltered, un-searched fetch, never by a search
  // result, so the chips on offer don't change while the user searches
  // (LOCKED DECISION 4).
  const [allNotesSnapshot, setAllNotesSnapshot] = useState<Note[]>([]);
  const [error, setError] = useState<string | null>(null);
  // True until the first load settles, so the list can't flash its
  // empty-account copy before notes arrive.
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // Every id ever shown, to tell a genuinely new note apart from one re-fetched
  // after a search or focus.
  const seenIdsRef = useRef<Set<string>>(new Set());
  const hasShownRef = useRef(false);

  const show = useCallback((results: Note[], isFullList: boolean, restagger: boolean) => {
    const { delays, seen } = planNoteEntry(
      results,
      seenIdsRef.current,
      restagger || !hasShownRef.current,
    );
    seenIdsRef.current = seen;
    hasShownRef.current = true;
    setShown((prev) => ({
      notes: results,
      entryDelays: delays,
      entryToken: prev.entryToken + 1,
    }));
    if (isFullList) setAllNotesSnapshot(results);
    setError(null);
  }, []);

  const clearWithError = useCallback((e: unknown) => {
    setShown((prev) => ({ ...prev, notes: [] }));
    setError(errorText(e));
  }, []);

  // Focus load: always the full list, whatever the search box holds.
  const load = useCallback(async () => {
    try {
      const { results, isFullList } = await fetchNotes("");
      show(results, isFullList, false);
    } catch (e) {
      console.error("[useNotesList:load] failed", e);
      clearWithError(e);
    }
    setLoading(false);
  }, [show, clearWithError]);

  const search = useCallback(
    async (query: string) => {
      try {
        const { results, isFullList } = await fetchNotes(query);
        show(results, isFullList, false);
      } catch (e) {
        console.error("[useNotesList:search] failed", e);
        clearWithError(e);
      }
    },
    [show, clearWithError],
  );

  // Pull-to-refresh always replays the stagger. A failure keeps the list shown.
  const refresh = useCallback(
    async (query: string) => {
      setRefreshing(true);
      try {
        const { results, isFullList } = await fetchNotes(query);
        show(results, isFullList, true);
      } catch (e) {
        console.error("[useNotesList:refresh] failed", e);
        setError(errorText(e));
      }
      setRefreshing(false);
    },
    [show],
  );

  return {
    notes: shown.notes,
    entryDelays: shown.entryDelays,
    entryToken: shown.entryToken,
    allNotesSnapshot,
    error,
    loading,
    refreshing,
    load,
    search,
    refresh,
  };
}
