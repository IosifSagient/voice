import type { ActionItem, Note } from "../types/note";

// The edit draft's updates, one per NoteEditForm callback. Each returns a new
// Note and leaves the one it was given untouched, so a React state updater can
// call them directly.

export function setSummary(draft: Note, summary: string): Note {
  return { ...draft, summary };
}

export function replaceActionItem(draft: Note, index: number, item: ActionItem): Note {
  const items = [...draft.action_items];
  items[index] = item;
  return { ...draft, action_items: items };
}

export function removeActionItem(draft: Note, index: number): Note {
  return { ...draft, action_items: draft.action_items.filter((_, i) => i !== index) };
}

// A new task starts empty and undated; the form fills it in.
export function addActionItem(draft: Note): Note {
  return { ...draft, action_items: [...draft.action_items, { text: "", due_date: null }] };
}

export function removePerson(draft: Note, index: number): Note {
  return { ...draft, people: draft.people.filter((_, i) => i !== index) };
}

export function addPerson(draft: Note, person: string): Note {
  return { ...draft, people: [...draft.people, person] };
}

export function removeTopic(draft: Note, index: number): Note {
  return { ...draft, topics: draft.topics.filter((_, i) => i !== index) };
}

export function addTopic(draft: Note, topic: string): Note {
  return { ...draft, topics: [...draft.topics, topic] };
}
