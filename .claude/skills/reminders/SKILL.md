---
name: reminders
description: How task side effects work in the Ask Lisa app (local notifications, calendar events, the widget, completing/reopening/deleting tasks). Use whenever code creates, edits, completes, reopens, deletes or reschedules an action item, or touches notifications.ts, calendar.ts, reminderDiff.ts or taskCompletion.ts.
---

# Reminders and task side effects

A task can have three things outside the database: a scheduled local notification
(`notification_id`), a calendar event (`calendar_event_id`) and a row in the iOS widget. Each must
follow the task: when a task is completed, deleted or its due date changes, the old reminder must go.
An orphaned reminder for a finished task is the worst bug this app can ship.

## The rules
1. **Hooks-only scheduling.** `scheduleReminder` / `cancelReminder` and the calendar equivalents are
   called only from hooks: `useNotificationSettings`, `useAllTasks`,
   `src/hooks/taskCompletion.ts`, `useNoteActionItems`, `PipelineRunProvider`, `useDeleteNote`,
   `src/hooks/reminderDiff.ts` (run by `useSaveNote` and `useRegenerateSummary` after a save).
   Screens can't import a service at all (lint). Never from `db/`, never from a service acting alone.
   A new caller must be added to this list in AGENTS.md.
2. **`db/` returns, the caller cancels.** A db write that removes or replaces an action item returns its
   `ReminderIds` (`notification_id` + `calendar_event_id`). The hook that called it cancels them.
3. **One completion path.** Complete and reopen go only through `completeTask` / `reopenTask` in
   `src/hooks/taskCompletion.ts`. They resolve `false` only when the status write fails and never
   reject; failures after the write are logged.
4. **Edits go through `reminderDiff.ts`**: compare old and new tasks, cancel what changed or vanished,
   schedule what's new.
5. **Permission is soft.** `ensurePermission()` / `getPermissionStatus()`; denied or undetermined makes
   scheduling a silent no-op, never a throw. Permission is asked from the pipeline only while Record is
   focused.
6. **Fire time** comes from `computeFireTime(item)`: 09:00 local on `due_date` for all-day, `due_time`
   minus `REMINDER_OFFSET_MINUTES` for timed, `null` if already past (no immediate-fire fallback).
7. **Tap routing**: `data.noteId` → `navigationRef` → `NoteDetail`, warm
   (`addNotificationResponseReceivedListener`) and cold (`handleInitialNotification` from `onReady`).
8. **Widget**: `notesRepository` write methods that change the open-task set call
   `scheduleWidgetSync()`. The widget never reads stars. `WidgetSnapshot` v1 (`src/types/widget.ts`) is
   a contract with `targets/widget/WidgetSnapshot.swift`: change both or neither.

## Tests
- Mock `../src/services/notifications` and `../src/services/calendar`; assert exactly which ids were
  cancelled and which reminders scheduled (`__tests__/reminderDiff.test.ts`,
  `__tests__/taskCompletion.test.ts`).
- Cover: delete a task with both ids, edit a due date, complete then reopen, permission denied, a past
  fire time.

## On device
Schedule a reminder a few minutes out, then complete/delete/edit the task and confirm nothing fires.
Tap a notification from a cold start and from the background.
