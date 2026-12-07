import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo } from "react-native";
import * as Haptics from "expo-haptics";
import { duration } from "../config/motion";
import { moveItem } from "../lib/starredReorder";
import { useReducedMotionPreference } from "../lib/useReducedMotionPreference";
import type { TaskPhase, TaskWithContext } from "../types/tasks";

type Actions = {
  complete: (task: TaskWithContext) => Promise<boolean>;
  reopen: (id: string) => Promise<boolean>;
  remove: (task: TaskWithContext) => Promise<boolean>;
  dismiss: (id: string) => void;
  star: (task: TaskWithContext, starred: boolean) => Promise<boolean>;
  // Home only: NoteDetail has no manual order.
  reorderStarred?: (ids: string[]) => Promise<boolean>;
};

export type HomeSnackbar = {
  key: number;
  visible: boolean;
  message: string;
  actionLabel?: string;
};

// What one row is busy with. A task with a run is ignored by further taps, except
// a "reversal": the failed completion is already over, so it can be tried again.
type Run = {
  kind: "completion" | "reversal" | "undo" | "reopen" | "delete";
  timers: ReturnType<typeof setTimeout>[];
  write: Promise<boolean> | null;
  cancelled: boolean;
};

const COPY = {
  completed: "Η εργασία ολοκληρώθηκε",
  completeFailed: "Η εργασία δεν ολοκληρώθηκε",
  undo: "Αναίρεση",
  undone: "Η ολοκλήρωση αναιρέθηκε",
  undoFailed: "Η αναίρεση απέτυχε",
  deleteFailed: "Η διαγραφή απέτυχε",
  starFailed: "Το αστέρι δεν αποθηκεύτηκε",
  reorderFailed: "Η σειρά δεν αποθηκεύτηκε",
} as const;

// Home's completion and delete timelines (ANIMATION_SPEC.md TASKS). Everything is
// timed here in JS: the row and checkbox only draw the phase they're given.
export function useHomeCompletion({
  complete,
  reopen,
  remove,
  dismiss,
  star,
  reorderStarred,
}: Actions) {
  const reducedMotion = useReducedMotionPreference();
  const [phases, setPhases] = useState<Record<string, TaskPhase>>({});
  // Rows with a delete running, from the confirmation until the row is dismissed
  // or the delete fails. Wider than the "deleting" phase, which starts only once
  // the write has landed.
  const [deletingIds, setDeletingIds] = useState<Record<string, true>>({});
  const [snackbar, setSnackbar] = useState<HomeSnackbar>({
    key: 0,
    visible: false,
    message: "",
  });

  const runs = useRef(new Map<string, Run>());
  // The task behind the undo snackbar on screen. Only the latest one is undoable.
  const undoTarget = useRef<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    const active = runs.current;
    mounted.current = true;
    return () => {
      mounted.current = false;
      active.forEach((run) => {
        run.cancelled = true;
        run.timers.forEach(clearTimeout);
      });
      active.clear();
    };
  }, []);

  const setPhase = useCallback((id: string, phase: TaskPhase) => {
    setPhases((current) => {
      const next = { ...current };
      if (phase === "idle") delete next[id];
      else next[id] = phase;
      return next;
    });
  }, []);

  const setDeleting = useCallback((id: string, deleting: boolean) => {
    setDeletingIds((current) => {
      if (deleting === id in current) return current;
      const next = { ...current };
      if (deleting) next[id] = true;
      else delete next[id];
      return next;
    });
  }, []);

  const endRun = useCallback((id: string, run: Run) => {
    run.cancelled = true;
    run.timers.forEach(clearTimeout);
    if (runs.current.get(id) === run) runs.current.delete(id);
  }, []);

  const beginRun = useCallback(
    (id: string, kind: Run["kind"]) => {
      const previous = runs.current.get(id);
      if (previous) endRun(id, previous);
      const run: Run = { kind, timers: [], write: null, cancelled: false };
      runs.current.set(id, run);
      return run;
    },
    [endRun],
  );

  const showSnackbar = useCallback((message: string, undoId: string | null = null) => {
    undoTarget.current = undoId;
    setSnackbar((current) => ({
      key: current.key + 1,
      visible: true,
      message,
      actionLabel: undoId ? COPY.undo : undefined,
    }));
  }, []);

  const dismissSnackbar = useCallback(() => {
    undoTarget.current = null;
    setSnackbar((current) => ({ ...current, visible: false }));
  }, []);

  const dropUndoFor = useCallback(
    (id: string) => {
      if (undoTarget.current === id) dismissSnackbar();
    },
    [dismissSnackbar],
  );

  const finishRow = useCallback(
    (id: string, run: Run) => {
      endRun(id, run);
      setPhase(id, "idle");
      dismiss(id);
    },
    [endRun, setPhase, dismiss],
  );

  const startCompletion = useCallback(
    (task: TaskWithContext) => {
      const { id } = task;
      const run = beginRun(id, "completion");
      let holdOver = reducedMotion;
      let written = false;

      const collapse = () => {
        showSnackbar(COPY.completed, id);
        AccessibilityInfo.announceForAccessibility(COPY.completed);
        if (reducedMotion) {
          finishRow(id, run);
          return;
        }
        setPhase(id, "collapsing");
        run.timers.push(setTimeout(() => finishRow(id, run), duration.completionCollapse));
      };

      const fail = () => {
        endRun(id, run);
        showSnackbar(COPY.completeFailed);
        if (reducedMotion) {
          setPhase(id, "idle");
          return;
        }
        const reversal = beginRun(id, "reversal");
        setPhase(id, "reversing");
        reversal.timers.push(
          setTimeout(() => {
            endRun(id, reversal);
            setPhase(id, "idle");
          }, duration.checkboxUnfill),
        );
      };

      setPhase(id, reducedMotion ? "holding" : "filling");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch((e) => {
        console.error("[useHomeCompletion:startCompletion] haptic failed", e);
      });
      if (!reducedMotion) {
        run.timers.push(
          setTimeout(() => setPhase(id, "holding"), duration.completionFill),
          setTimeout(() => {
            holdOver = true;
            if (written) collapse();
          }, duration.completionHoldEnd),
        );
      }

      run.write = complete(task);
      run.write.then((ok) => {
        if (run.cancelled) return;
        if (!ok) {
          fail();
          return;
        }
        written = true;
        if (holdOver) collapse();
      });
    },
    [reducedMotion, complete, beginRun, endRun, setPhase, showSnackbar, finishRow],
  );

  const startReopen = useCallback(
    async (id: string) => {
      const run = beginRun(id, "reopen");
      dropUndoFor(id);
      setPhase(id, "reopening");
      const ok = await reopen(id);
      if (!mounted.current) return;
      endRun(id, run);
      setPhase(id, "idle");
      if (!ok) showSnackbar(COPY.undoFailed);
    },
    [reopen, beginRun, endRun, setPhase, dropUndoFor, showSnackbar],
  );

  const onToggle = useCallback(
    (task: TaskWithContext) => {
      const run = runs.current.get(task.id);
      if (run && run.kind !== "reversal") return;
      if (task.status === "done") startReopen(task.id);
      else startCompletion(task);
    },
    [startCompletion, startReopen],
  );

  // The task on the snackbar, whatever else is running. With no snackbar up, the
  // newest completion still in progress.
  const undo = useCallback(async () => {
    const newestCompletion = () =>
      Array.from(runs.current)
        .reverse()
        .find(([, run]) => run.kind === "completion")?.[0] ?? null;
    const id = undoTarget.current ?? newestCompletion();
    if (!id) return;

    dismissSnackbar();
    const prior = runs.current.get(id);
    const run = beginRun(id, "undo");
    setPhase(id, "undoing");

    // A write still in flight has to land before it can be undone.
    const written = prior?.write ? await prior.write : true;
    const ok = written && (await reopen(id));
    if (!mounted.current) return;
    endRun(id, run);
    setPhase(id, "idle");
    if (!written) return;
    if (ok) {
      AccessibilityInfo.announceForAccessibility(COPY.undone);
    } else {
      // Still completed, so the open row it may have kept has to go.
      dismiss(id);
      showSnackbar(COPY.undoFailed);
    }
  }, [reopen, dismiss, beginRun, endRun, setPhase, dismissSnackbar, showSnackbar]);

  const onDelete = useCallback(
    async (task: TaskWithContext) => {
      const { id } = task;
      const prior = runs.current.get(id);
      if (prior && prior.kind !== "completion" && prior.kind !== "reversal") return;

      const run = beginRun(id, "delete");
      setDeleting(id, true);
      dropUndoFor(id);
      // The confirmation can land mid-completion: let that write finish first.
      const wasCompleted = prior?.write ? await prior.write : false;
      const ok = await remove(task);
      if (!mounted.current) return;

      if (!ok) {
        endRun(id, run);
        setPhase(id, "idle");
        setDeleting(id, false);
        if (wasCompleted) dismiss(id);
        showSnackbar(COPY.deleteFailed);
        return;
      }
      const finishDelete = () => {
        finishRow(id, run);
        setDeleting(id, false);
      };
      if (reducedMotion) {
        finishDelete();
        return;
      }
      setPhase(id, "deleting");
      run.timers.push(setTimeout(finishDelete, duration.taskDelete));
    },
    [
      reducedMotion,
      remove,
      dismiss,
      beginRun,
      endRun,
      setPhase,
      setDeleting,
      dropUndoFor,
      showSnackbar,
      finishRow,
    ],
  );

  // The data hook shows the star at once and reverts it on failure. A row that
  // is completing, undoing, reopening or being deleted ignores it.
  const onStar = useCallback(
    async (task: TaskWithContext) => {
      const run = runs.current.get(task.id);
      if (run && run.kind !== "reversal") return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch((e) => {
        console.error("[useHomeCompletion:onStar] haptic failed", e);
      });
      const ok = await star(task, !task.starred);
      if (!mounted.current) return;
      if (!ok) showSnackbar(COPY.starFailed);
    },
    [star, showSnackbar],
  );

  // «Με αστέρι»'s drag and its VoiceOver move actions: `ids` is the block's
  // order on screen, and the row at `from` goes to `to`. No move, no write. The
  // data hook shows the new order at once and puts the old one back on failure.
  const onReorderStarred = useCallback(
    async (ids: string[], from: number, to: number) => {
      if (!reorderStarred) return;
      const next = moveItem(ids, from, to);
      if (next === ids) return;
      const ok = await reorderStarred(next);
      if (!mounted.current) return;
      if (!ok) showSnackbar(COPY.reorderFailed);
    },
    [reorderStarred, showSnackbar],
  );

  // A starred row lifting for a drag (ANIMATION_SPEC.md TASKS, Starred Drag).
  const onDragLift = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch((e) => {
      console.error("[useHomeCompletion:onDragLift] haptic failed", e);
    });
  }, []);

  const phaseOf = useCallback((id: string): TaskPhase => phases[id] ?? "idle", [phases]);

  // These rows are in doneTasks but still showing as open.
  const isCompleting = useCallback(
    (id: string) => {
      const phase = phases[id];
      return (
        phase === "filling" || phase === "holding" || phase === "collapsing" || phase === "undoing"
      );
    },
    [phases],
  );

  // NoteDetail blocks its edits while any row is busy: the note on screen is
  // about to change (a row leaving after a completion or delete, a row coming
  // back after an undo), so a draft taken now would be stale. Home doesn't read it.
  const isAnyTaskBusy = Object.keys(phases).length > 0 || Object.keys(deletingIds).length > 0;

  return {
    phaseOf,
    isCompleting,
    isAnyTaskBusy,
    onToggle,
    onDelete,
    onStar,
    onReorderStarred,
    onDragLift,
    undo,
    snackbar,
    dismissSnackbar,
  };
}
