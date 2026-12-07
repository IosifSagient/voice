import { restoreActionItem } from "../src/lib/restoreActionItem";
import type { ActionItem, Note } from "../src/types/note";

const item = (id: string, overrides: Partial<ActionItem> = {}): ActionItem => ({
  id,
  text: `Εργασία ${id}`,
  due_date: null,
  status: "open",
  ...overrides,
});

const note = (items: ActionItem[], overrides: Partial<Note> = {}): Note => ({
  id: "n1",
  timestamp: 0,
  transcript: "t",
  summary: "Να πάρω τον γιατρό",
  people: [],
  topics: [],
  decisions: [],
  action_items: items,
  ...overrides,
});

const ids = (n: Note) => n.action_items.map((it) => it.id);

describe("restoreActionItem", () => {
  it("puts the restored item back in its stored place", () => {
    const shown = note([item("a1"), item("a3")]);
    const fresh = note([item("a1"), item("a2"), item("a3")]);
    expect(ids(restoreActionItem(shown, fresh, "a2"))).toEqual(["a1", "a2", "a3"]);
  });

  it("appends it when nothing after it is still shown", () => {
    const shown = note([item("a1")]);
    const fresh = note([item("a1"), item("a2"), item("a3")]);
    expect(ids(restoreActionItem(shown, fresh, "a2"))).toEqual(["a1", "a2"]);
  });

  it("takes the item from the re-read, with its new reminder", () => {
    const shown = note([]);
    const fresh = note([item("a1", { notification_id: "notif-new" })]);
    expect(restoreActionItem(shown, fresh, "a1").action_items).toEqual([
      item("a1", { notification_id: "notif-new" }),
    ]);
  });

  it("replaces the item in place when it is still shown", () => {
    const shown = note([item("a1", { notification_id: "notif-old" }), item("a2")]);
    const fresh = note([item("a1", { notification_id: "notif-new" }), item("a2")]);
    const restored = restoreActionItem(shown, fresh, "a1");
    expect(ids(restored)).toEqual(["a1", "a2"]);
    expect(restored.action_items[0].notification_id).toBe("notif-new");
  });

  it("keeps every other item as shown, not as re-read", () => {
    // a2 was starred after the re-read, and a3 completed and dismissed.
    const shown = note([item("a2", { starred: true })], { summary: "Shown summary" });
    const fresh = note([item("a1"), item("a2"), item("a3")], { summary: "Read summary" });
    const restored = restoreActionItem(shown, fresh, "a1");
    expect(restored.action_items).toEqual([item("a1"), item("a2", { starred: true })]);
    expect(restored.summary).toBe("Shown summary");
  });

  it("returns the shown note unchanged when the re-read lacks the item", () => {
    const shown = note([item("a2")]);
    expect(restoreActionItem(shown, note([item("a2")]), "a1")).toBe(shown);
  });
});
