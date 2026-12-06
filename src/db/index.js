// db/index.js — local-first persistence for notes + action items (expo-sqlite, SDK 54 async API)
import {
  parseDueDate,
  normalizeAndDedupeNames,
  hydrateNote,
  stemKey,
  canonicalizeTopics,
} from "./shared";
import { migrate, backfill, initDb } from "./connection";
import { saveNote, updateNote, deleteNote } from "./notesWrite";
import {
  completeActionItem,
  setActionCalendarEvent,
  setActionNotificationId,
  setActionItemStarred,
  reorderStarredActionItems,
  reopenActionItem,
  deleteActionItem,
} from "./actionItems";
import { searchNotes, searchNotesInRange, searchNotesLiteral } from "./fts";
import {
  getActionItemsFiltered,
  getTasksWithDueDates,
  getAllOpenTasks,
  getAllDoneTasks,
  countOpenActionItems,
  getOpenActionItemsForWidget,
} from "./agentQueries";
import {
  getNote,
  getRecentNotes,
  getAllNotes,
  getNotesByDateRange,
  getNotesByTag,
  getRecentNotesByDays,
} from "./notesRead";

export { parseDueDate, normalizeAndDedupeNames, hydrateNote, stemKey, canonicalizeTopics };
export { migrate, backfill, initDb };
export { saveNote, updateNote, deleteNote };
export {
  completeActionItem,
  setActionCalendarEvent,
  setActionNotificationId,
  setActionItemStarred,
  reorderStarredActionItems,
  reopenActionItem,
  deleteActionItem,
};
export { searchNotes, searchNotesInRange, searchNotesLiteral };
export {
  getActionItemsFiltered,
  getTasksWithDueDates,
  getAllOpenTasks,
  getAllDoneTasks,
  countOpenActionItems,
  getOpenActionItemsForWidget,
};
export {
  getNote,
  getRecentNotes,
  getAllNotes,
  getNotesByDateRange,
  getNotesByTag,
  getRecentNotesByDays,
};
