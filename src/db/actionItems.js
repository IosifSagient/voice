import { getDb } from "./connection";

export async function completeActionItem(id) {
  const db = await getDb();
  await db.runAsync(`UPDATE action_items SET status = 'done' WHERE id = ?`, id);
}

export async function setActionCalendarEvent(id, calendarEventId) {
  const db = await getDb();
  await db.runAsync(
    `UPDATE action_items SET calendar_event_id = ? WHERE id = ?`,
    calendarEventId,
    id,
  );
}

export async function setActionNotificationId(id, notificationId) {
  const db = await getDb();
  await db.runAsync(
    `UPDATE action_items SET notification_id = ? WHERE id = ?`,
    notificationId,
    id,
  );
}

// Starring an unstarred task puts it at the top of «Με αστέρι»: one below the
// lowest sort_order among the other open starred tasks, or 0 when none has one.
// Starring a starred task keeps its place. Unstarring clears the position, so a
// later star starts at the top again. One statement, so the read and the write
// can't straddle another write.
export async function setActionItemStarred(id, starred) {
  const db = await getDb();
  if (!starred) {
    await db.runAsync(
      `UPDATE action_items SET starred = 0, sort_order = NULL WHERE id = ?`,
      id,
    );
    return;
  }
  await db.runAsync(
    `UPDATE action_items
     SET sort_order = CASE WHEN starred = 1 THEN sort_order ELSE COALESCE(
           (SELECT MIN(o.sort_order) - 1 FROM action_items o
            WHERE o.status = 'open' AND o.starred = 1 AND o.sort_order IS NOT NULL AND o.id != ?),
           0) END,
         starred = 1
     WHERE id = ?`,
    id,
    id,
  );
}

// Writes the manual order of «Με αστέρι»: sort_order 0..n-1 in the order given,
// in one transaction. Ids that aren't open and starred are skipped and returned
// in `ignored` rather than thrown, so a list that went stale is still saved.
export async function reorderStarredActionItems(ids) {
  const db = await getDb();
  const updated = [];
  const ignored = [];
  await db.withTransactionAsync(async () => {
    for (const id of ids) {
      const row = await db.getFirstAsync(
        `SELECT id FROM action_items WHERE id = ? AND status = 'open' AND starred = 1`,
        id,
      );
      if (!row || updated.includes(id)) {
        ignored.push(id);
        continue;
      }
      await db.runAsync(`UPDATE action_items SET sort_order = ? WHERE id = ?`, updated.length, id);
      updated.push(id);
    }
  });
  return { updated, ignored };
}

export async function reopenActionItem(id) {
  const db = await getDb();
  await db.runAsync(`UPDATE action_items SET status = 'open' WHERE id = ?`, id);
}

export async function deleteActionItem(id) {
  const db = await getDb();
  let row;
  // Same atomicity concern as deleteNote — read-then-delete must not straddle
  // a concurrent write.
  await db.withTransactionAsync(async () => {
    row = await db.getFirstAsync(
      `SELECT calendar_event_id, notification_id FROM action_items WHERE id = ?`,
      id,
    );
    if (row) {
      await db.runAsync(`DELETE FROM action_items WHERE id = ?`, id);
    }
  });
  if (!row) return null;
  return {
    calendarEventId: row.calendar_event_id ?? null,
    notificationId: row.notification_id ?? null,
  };
}
