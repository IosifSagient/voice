import type { Note } from "../types/note";

// Puts a reopened action item back into the note on screen, taken from a fresh
// read (it carries the reminder the reopen scheduled), and placed before the
// first item that follows it in the stored order and is still shown. Every
// other item stays as shown: a re-read can predate a newer completion, delete
// or star, and must not undo them. Unchanged when the read lacks the item.
export function restoreActionItem(note: Note, fresh: Note, id: string): Note {
  const index = fresh.action_items.findIndex((item) => item.id === id);
  if (index === -1) return note;

  const following = new Set(fresh.action_items.slice(index + 1).map((item) => item.id));
  const others = note.action_items.filter((item) => item.id !== id);
  const at = others.findIndex((item) => following.has(item.id));
  const restored = fresh.action_items[index];
  const actionItems =
    at === -1 ? [...others, restored] : [...others.slice(0, at), restored, ...others.slice(at)];
  return { ...note, action_items: actionItems };
}
