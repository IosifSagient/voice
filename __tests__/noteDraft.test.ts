import {
  addActionItem,
  addPerson,
  addTopic,
  removeActionItem,
  removePerson,
  removeTopic,
  replaceActionItem,
  setSummary,
} from "../src/lib/noteDraft";
import type { Note } from "../src/types/note";

function mkDraft(): Note {
  return {
    id: "n1",
    timestamp: 0,
    transcript: "t",
    summary: "Να πάρω τον γιατρό",
    people: ["Μαρία", "Γιώργος"],
    topics: ["Σπίτι", "Υγεία"],
    decisions: [],
    action_items: [
      { id: "a1", text: "Να πάρω τον γιατρό", due_date: null, status: "open" },
      { id: "a2", text: "Πληρωμή ΔΕΗ", due_date: "2026-12-10", status: "open" },
    ],
  };
}

describe("noteDraft", () => {
  it("setSummary replaces the summary only", () => {
    const draft = mkDraft();
    const next = setSummary(draft, "Νέα περίληψη");
    expect(next.summary).toBe("Νέα περίληψη");
    expect(next.action_items).toBe(draft.action_items);
    expect(draft.summary).toBe("Να πάρω τον γιατρό");
  });

  it("replaceActionItem swaps the item at the index and leaves the others", () => {
    const draft = mkDraft();
    const item = { id: "a2", text: "Πληρωμή νερού", due_date: null, status: "open" as const };
    const next = replaceActionItem(draft, 1, item);
    expect(next.action_items).toEqual([draft.action_items[0], item]);
    expect(draft.action_items[1].text).toBe("Πληρωμή ΔΕΗ");
  });

  it("removeActionItem drops the item at the index", () => {
    const draft = mkDraft();
    expect(removeActionItem(draft, 0).action_items.map((a) => a.id)).toEqual(["a2"]);
    expect(draft.action_items).toHaveLength(2);
  });

  it("addActionItem appends an empty task with no due date", () => {
    const next = addActionItem(mkDraft());
    expect(next.action_items).toHaveLength(3);
    expect(next.action_items[2]).toEqual({ text: "", due_date: null });
  });

  it("removePerson and addPerson change people only", () => {
    const draft = mkDraft();
    expect(removePerson(draft, 0).people).toEqual(["Γιώργος"]);
    expect(addPerson(draft, "Ελένη").people).toEqual(["Μαρία", "Γιώργος", "Ελένη"]);
    expect(draft.people).toEqual(["Μαρία", "Γιώργος"]);
  });

  it("removeTopic and addTopic change topics only", () => {
    const draft = mkDraft();
    expect(removeTopic(draft, 1).topics).toEqual(["Σπίτι"]);
    expect(addTopic(draft, "Δουλειά").topics).toEqual(["Σπίτι", "Υγεία", "Δουλειά"]);
    expect(draft.topics).toEqual(["Σπίτι", "Υγεία"]);
  });

  it("an out-of-range remove leaves the list as it was", () => {
    const draft = mkDraft();
    expect(removePerson(draft, 5).people).toEqual(draft.people);
  });
});
