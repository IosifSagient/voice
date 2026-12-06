import { duration } from "../config/motion";

// How many rows, counted from the top, take part in the initial-mount /
// pull-to-refresh stagger (ANIMATION_SPEC.md NOTES > Note Rows — Staggered
// Entry). The spec gives no count; 8 is about one screenful.
export const STAGGERED_CARD_COUNT = 8;

export type NoteEntryPlan = {
  // note.id -> entry delay (ms) for the rows that animate in on this update.
  // A row absent from the map never animates, however late FlatList mounts it.
  delays: Map<string, number>;
  // Every id placed in the list so far, this update included.
  seen: Set<string>;
};

// `restagger` is the initial load or a pull-to-refresh: the first
// STAGGERED_CARD_COUNT rows stagger in whether or not they were seen before.
// Otherwise (search-as-you-type, focus refetch) only a never-seen note gets an
// entrance, with no stagger: one new card, not a re-stagger of the list.
export function planNoteEntry(
  notes: readonly { id: string }[],
  seen: ReadonlySet<string>,
  restagger: boolean,
): NoteEntryPlan {
  const delays = new Map<string, number>();
  if (restagger) {
    notes.slice(0, STAGGERED_CARD_COUNT).forEach((n, i) => {
      delays.set(n.id, i * duration.cardEntryStagger);
    });
  } else {
    for (const n of notes) {
      if (!seen.has(n.id)) delays.set(n.id, 0);
    }
  }
  const nextSeen = new Set(seen);
  for (const n of notes) nextSeen.add(n.id);
  return { delays, seen: nextSeen };
}
