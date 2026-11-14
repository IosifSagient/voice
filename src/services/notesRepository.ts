// Thin async wrapper around db.js — swap the backend by editing db.js, not this file.
import {
  saveNote,
  getRecentNotes,
  getAllNotes,
  searchNotes,
  searchNotesInRange,
  searchNotesLiteral,
  getNote,
  deleteNote,
  updateNote,
  setActionCalendarEvent,
  setActionNotificationId,
  setActionItemStarred,
  reorderStarredActionItems,
  getActionItemsFiltered,
  getNotesByDateRange,
  getNotesByTag,
  getRecentNotesByDays,
  completeActionItem,
  reopenActionItem,
  deleteActionItem,
  getTasksWithDueDates,
  getAllOpenTasks,
  getAllDoneTasks,
} from "../db";
import type { Note, ReminderIds, UpdateNoteDiff } from "../types/note";
import type { ExtractedNote } from "./extraction";
import type { StarredReorderResult, TaskWithContext, TaskWithDueDate } from "../types/tasks";
import type { LiteralSearchResult } from "../types/agent";
import { scheduleWidgetSync } from "./widgetSync";

// The repository's only side effect: any method that changes the open-task set
// wraps its write in this, so the widget refreshes only after the write succeeds.
function syncWidgetAfter<T>(write: Promise<T>): Promise<T> {
  return write.then((result) => {
    scheduleWidgetSync();
    return result;
  });
}

export const notesRepository = {
  create: (extraction: ExtractedNote, transcript: string): Promise<string> =>
    syncWidgetAfter(saveNote(extraction, transcript)),
  list: (): Promise<Note[]> => getRecentNotes(),
  listAll: (): Promise<Note[]> => getAllNotes(),
  search: (terms: string | string[]): Promise<Note[]> => searchNotes(terms),
  searchInRange: (terms: string | string[], from: string, to: string): Promise<Note[]> =>
    searchNotesInRange(terms, from, to),
  searchLiteral: (term: string | string[], limit?: number): Promise<LiteralSearchResult> =>
    searchNotesLiteral(term, limit) as Promise<LiteralSearchResult>,
  get: (id: string): Promise<Note | null> => getNote(id),
  delete: (id: string): Promise<ReminderIds[]> =>
    syncWidgetAfter(deleteNote(id)),
  save: (note: Note): Promise<UpdateNoteDiff> =>
    syncWidgetAfter(updateNote(note)),
  setCalendarEvent: (
    actionItemId: string,
    eventId: string | null,
  ): Promise<void> => setActionCalendarEvent(actionItemId, eventId),
  setNotificationId: (
    actionItemId: string,
    notificationId: string | null,
  ): Promise<void> => setActionNotificationId(actionItemId, notificationId),
  // No widget sync: a star doesn't change the open-task set, and the widget ignores it.
  setStarred: (actionItemId: string, starred: boolean): Promise<void> =>
    setActionItemStarred(actionItemId, starred),
  // No widget sync, for the same reason: the widget ignores the starred order.
  reorderStarred: (ids: string[]): Promise<StarredReorderResult> =>
    reorderStarredActionItems(ids),
  getActionItems: (filter: {
    status?: string;
    dueBefore?: string;
    dueAfter?: string;
    overdue?: boolean;
    todayAthens?: string;
  }) => getActionItemsFiltered(filter),
  getNotesByDateRange: (from: string, to: string): Promise<Note[]> =>
    getNotesByDateRange(from, to),
  getNotesByTag: (
    tagType: "person" | "topic",
    value: string,
  ): Promise<Note[]> => getNotesByTag(tagType, value),
  getRecentByDays: (days: number): Promise<Note[]> =>
    getRecentNotesByDays(days),
  completeActionItem: (id: string): Promise<void> =>
    syncWidgetAfter(completeActionItem(id)),
  reopenActionItem: (id: string): Promise<void> =>
    syncWidgetAfter(reopenActionItem(id)),
  deleteActionItem: (id: string): Promise<ReminderIds | null> =>
    syncWidgetAfter(deleteActionItem(id)),
  getTasksWithDueDates: (): Promise<TaskWithDueDate[]> =>
    getTasksWithDueDates(),
  getAllOpenTasks: (): Promise<TaskWithContext[]> => getAllOpenTasks(),
  getAllDoneTasks: (): Promise<TaskWithContext[]> => getAllDoneTasks(),
};
